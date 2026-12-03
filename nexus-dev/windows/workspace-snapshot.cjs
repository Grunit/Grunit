"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const DEFAULT_LIMITS = Object.freeze({
  maxEntries: 15000,
  maxDepth: 64,
  maxTotalBytes: 300 * 1024 * 1024,
  maxFileBytes: 50 * 1024 * 1024
});
const IGNORED_DIRS = new Set([".git", ".gradle", ".idea", "build", "node_modules"]);
const NOFOLLOW = fs.constants ? (fs.constants.O_NOFOLLOW || 0) : 0;

function inside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep));
}

function sameFile(before, after) {
  return before.dev === after.dev && before.ino === after.ino &&
    before.size === after.size && before.mtimeNs === after.mtimeNs &&
    before.ctimeNs === after.ctimeNs && before.nlink === after.nlink;
}

function resolveLimits(overrides) {
  const limits = {...DEFAULT_LIMITS, ...overrides};
  for (const key of Object.keys(DEFAULT_LIMITS)) {
    if (!Number.isSafeInteger(limits[key]) || limits[key] < 1) {
      throw new Error("Invalid snapshot limit: " + key);
    }
  }
  return limits;
}

async function createWorkspaceSnapshot(sourcePath, destinationPath, overrides = {}) {
  const limits = resolveLimits(overrides);
  const sourceInputStat = await fs.lstat(sourcePath, {bigint: true});
  if (!sourceInputStat.isDirectory() || sourceInputStat.isSymbolicLink()) throw new Error("Workspace root must be a real directory");
  const source = await fs.realpath(sourcePath);
  const sourceStat = await fs.lstat(source, {bigint: true});
  if (!sourceStat.isDirectory() || sourceStat.isSymbolicLink() || !sameFile(sourceInputStat, sourceStat)) {
    throw new Error("Workspace root changed during snapshot initialization");
  }

  const destination = path.resolve(destinationPath);
  // Check the caller-provided lexical paths before realpath normalization. On Windows,
  // realpath may add a \\\\?\\ prefix, so comparing only canonical and lexical paths
  // can miss a destination nested beneath the source and recurse into itself.
  const lexicalSource = path.resolve(sourcePath);
  if (inside(lexicalSource, destination) || inside(destination, lexicalSource) ||
      inside(source, destination) || inside(destination, source)) {
    throw new Error("Snapshot destination must be outside the source workspace");
  }
  const parent = await fs.realpath(path.dirname(destination));
  const safeDestination = path.resolve(parent, path.basename(destination));
  // safeDestination is constructed from the canonical parent and a single basename.
  // Do not compare dirname strings directly: Windows realpath can return extended-length
  // paths (\\\\?\\) whose textual form differs from path.resolve output.
  await fs.mkdir(safeDestination, {recursive: false});

  let entriesSeen = 0;
  let files = 0;
  let totalBytes = 0;
  const digest = crypto.createHash("sha256");

  async function walk(from, to, relativeDir = ".", depth = 0) {
    if (depth > limits.maxDepth) throw new Error("Snapshot depth limit exceeded");
    const names = await fs.readdir(from);
    names.sort();
    for (const name of names) {
      entriesSeen += 1;
      if (entriesSeen > limits.maxEntries) throw new Error("Snapshot entry limit exceeded");
      if (IGNORED_DIRS.has(name)) continue;
      const src = path.join(from, name);
      const rel = relativeDir === "." ? name : path.join(relativeDir, name);
      const dst = path.join(to, name);
      if (!inside(source, src) || !inside(safeDestination, dst)) throw new Error("Snapshot path escaped its root: " + rel);
      const before = await fs.lstat(src, {bigint: true});
      if (before.isSymbolicLink()) throw new Error("Snapshot rejected a symbolic link or junction: " + rel);
      if (before.isDirectory()) {
        digest.update("directory\0");
        digest.update(rel.replace(/\\/g, "/"));
        digest.update("\0");
        await fs.mkdir(dst, {recursive: false});
        await walk(src, dst, rel, depth + 1);
        const afterDir = await fs.lstat(src, {bigint: true});
        if (!sameFile(before, afterDir)) throw new Error("Workspace changed during snapshot: " + rel);
        continue;
      }
      if (!before.isFile()) throw new Error("Snapshot rejected a special file: " + rel);
      if (before.nlink > 1n) throw new Error("Snapshot rejected a hard-linked file: " + rel);
      if (before.size > BigInt(limits.maxFileBytes)) throw new Error("Snapshot file size limit exceeded: " + rel);
      totalBytes += Number(before.size);
      if (totalBytes > limits.maxTotalBytes) throw new Error("Snapshot total size limit exceeded");

      const input = await fs.open(src, fs.constants.O_RDONLY | NOFOLLOW);
      let output;
      try {
        const opened = await input.stat({bigint: true});
        if (!sameFile(before, opened)) throw new Error("Workspace file changed before snapshot: " + rel);
        output = await fs.open(dst, "wx");
        const normalizedRelativePath = rel.replace(/\\/g, "/");
        // Frame every file record so empty files and file boundaries affect the digest.
        digest.update("file\0");
        digest.update(normalizedRelativePath);
        digest.update("\0");
        digest.update(String(before.size));
        digest.update("\0");
        const buffer = Buffer.allocUnsafe(64 * 1024);
        let position = 0;
        while (true) {
          const {bytesRead} = await input.read(buffer, 0, buffer.length, position);
          if (!bytesRead) break;
          const chunk = buffer.subarray(0, bytesRead);
          let written = 0;
          while (written < bytesRead) {
            const result = await output.write(chunk, written, bytesRead - written);
            if (!result.bytesWritten) throw new Error("Snapshot destination write made no progress: " + rel);
            written += result.bytesWritten;
          }
          
          digest.update(chunk);
          position += bytesRead;
        }
        const after = await input.stat({bigint: true});
        if (!sameFile(before, after) || position !== Number(before.size)) {
          throw new Error("Workspace file changed during snapshot: " + rel);
        }
        digest.update("\0end-file\0");
        await output.sync();
      } finally {
        if (output) await output.close();
        await input.close();
      }
      files += 1;
    }
  }

  try {
    await walk(source, safeDestination);
    const finalSourceStat = await fs.lstat(source, {bigint: true});
    if (!sameFile(sourceStat, finalSourceStat)) {
      throw new Error("Workspace root changed during snapshot: .");
    }
    return {
      source,
      destination: safeDestination,
      files,
      entriesSeen,
      totalBytes,
      sha256: digest.digest("hex"),
      detached: true,
      executionStarted: false
    };
  } catch (error) {
    await fs.rm(safeDestination, {recursive: true, force: true});
    throw error;
  }
}


async function hashWorkspaceSnapshot(snapshotPath, overrides = {}) {
  const limits = resolveLimits(overrides);
  const rootStat = await fs.lstat(snapshotPath, {bigint: true});
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error("Snapshot root must be a real directory");
  const root = await fs.realpath(snapshotPath);
  const resolvedRootStat = await fs.lstat(root, {bigint: true});
  if (!resolvedRootStat.isDirectory() || resolvedRootStat.isSymbolicLink() ||
      !sameFile(rootStat, resolvedRootStat)) {
    throw new Error("Snapshot root changed during verification initialization");
  }
  const digest = crypto.createHash("sha256");
  let entriesSeen = 0;
  let totalBytes = 0;

  async function walk(directory, relativeDir = ".", depth = 0) {
    if (depth > limits.maxDepth) throw new Error("Snapshot depth limit exceeded");
    const names = await fs.readdir(directory);
    names.sort();
    for (const name of names) {
      entriesSeen += 1;
      if (entriesSeen > limits.maxEntries) throw new Error("Snapshot entry limit exceeded");
      const fullPath = path.join(directory, name);
      const relative = relativeDir === "." ? name : path.join(relativeDir, name);
      if (!inside(root, fullPath)) throw new Error("Snapshot path escaped its root: " + relative);
      const before = await fs.lstat(fullPath, {bigint: true});
      if (before.isSymbolicLink()) throw new Error("Snapshot contains a symbolic link or junction: " + relative);
      if (before.isDirectory()) {
        digest.update("directory\0");
        digest.update(relative.replace(/\\/g, "/"));
        digest.update("\0");
        await walk(fullPath, relative, depth + 1);
        const after = await fs.lstat(fullPath, {bigint: true});
        if (!sameFile(before, after)) throw new Error("Snapshot changed during verification: " + relative);
        continue;
      }
      if (!before.isFile() || before.nlink > 1n) throw new Error("Snapshot contains an unsupported file: " + relative);
      if (before.size > BigInt(limits.maxFileBytes)) throw new Error("Snapshot file size limit exceeded: " + relative);
      totalBytes += Number(before.size);
      if (totalBytes > limits.maxTotalBytes) throw new Error("Snapshot total size limit exceeded");
      const input = await fs.open(fullPath, fs.constants.O_RDONLY | NOFOLLOW);
      try {
        const opened = await input.stat({bigint: true});
        if (!sameFile(before, opened)) throw new Error("Snapshot changed before verification: " + relative);
        digest.update("file\0");
        digest.update(relative.replace(/\\/g, "/"));
        digest.update("\0");
        digest.update(String(before.size));
        digest.update("\0");
        const buffer = Buffer.allocUnsafe(64 * 1024);
        let position = 0;
        while (true) {
          const {bytesRead} = await input.read(buffer, 0, buffer.length, position);
          if (!bytesRead) break;
          digest.update(buffer.subarray(0, bytesRead));
          position += bytesRead;
        }
        const after = await input.stat({bigint: true});
        if (!sameFile(before, after) || position !== Number(before.size)) {
          throw new Error("Snapshot changed during verification: " + relative);
        }
        digest.update("\0end-file\0");
      } finally {
        await input.close();
      }
    }
  }

  await walk(root);
  const finalRootStat = await fs.lstat(root, {bigint: true});
  if (!sameFile(rootStat, finalRootStat)) {
    throw new Error("Snapshot root changed during verification: .");
  }
  return {sha256: digest.digest("hex"), entriesSeen, totalBytes};
}

module.exports = {createWorkspaceSnapshot, hashWorkspaceSnapshot, DEFAULT_LIMITS, resolveLimits};