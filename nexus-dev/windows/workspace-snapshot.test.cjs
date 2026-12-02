"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {createWorkspaceSnapshot, hashWorkspaceSnapshot, resolveLimits} = require("./workspace-snapshot.cjs");

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-snapshot-test-"));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const source = path.join(root, "project");
  await fs.mkdir(source);
  return {root, source, destination: path.join(root, "snapshot")};
}

test("snapshot copies ordinary project files and returns a digest without executing code", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.source, "app"));
  await fs.writeFile(path.join(f.source, "settings.gradle"), "rootProject.name='demo'");
  await fs.writeFile(path.join(f.source, "app", "build.gradle"), "plugins {}");
  await fs.mkdir(path.join(f.source, "app", "node_modules"));
  await fs.writeFile(path.join(f.source, "app", "node_modules", "cache.bin"), "skip nested cache");
  await fs.mkdir(path.join(f.source, ".gradle"));
  await fs.writeFile(path.join(f.source, ".gradle", "cache.bin"), "skip");
  const result = await createWorkspaceSnapshot(f.source, f.destination);
  assert.equal(result.files, 2);
  assert.equal(result.detached, true);
  assert.equal(result.executionStarted, false);
  assert.equal(await fs.readFile(path.join(f.destination, "settings.gradle"), "utf8"), "rootProject.name='demo'");
  await assert.rejects(fs.access(path.join(f.destination, ".gradle")));
  await assert.rejects(fs.access(path.join(f.destination, "app", "node_modules")));
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
});

test("snapshot validates every resource limit before creating a destination", async (t) => {
  const f = await fixture(t);
  for (const overrides of [
    {maxEntries: 0},
    {maxDepth: -1},
    {maxTotalBytes: 1.5},
    {maxFileBytes: Number.NaN}
  ]) {
    await assert.rejects(createWorkspaceSnapshot(f.source, f.destination, overrides), /Invalid snapshot limit/);
    await assert.rejects(fs.access(f.destination));
  }
  assert.throws(() => resolveLimits({maxEntries: 0}), /Invalid snapshot limit/);
});

test("snapshot rejects a destination inside the source workspace", async (t) => {
  const f = await fixture(t);
  await assert.rejects(createWorkspaceSnapshot(f.source, path.join(f.source, "snapshot")), /outside the source/);
});

test("snapshot rejects symbolic links and removes its partial destination", async (t) => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.root, "outside.txt"), "secret");
  try {
    await fs.symlink(path.join(f.root, "outside.txt"), path.join(f.source, "escape.txt"));
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip("Symlink creation is unavailable");
    throw error;
  }
  await assert.rejects(createWorkspaceSnapshot(f.source, f.destination), /symbolic link or junction/);
  await assert.rejects(fs.access(f.destination));
});

test("snapshot rejects hard-linked files and removes its partial destination", async (t) => {
  const f = await fixture(t);
  const original = path.join(f.source, "original.txt");
  const linked = path.join(f.source, "linked.txt");
  await fs.writeFile(original, "shared data");
  try {
    await fs.link(original, linked);
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP", "EOPNOTSUPP"].includes(error.code)) {
      return t.skip("Hard-link creation is unavailable");
    }
    throw error;
  }
  await assert.rejects(createWorkspaceSnapshot(f.source, f.destination), /hard-linked file/);
  await assert.rejects(fs.access(f.destination));
});

test("snapshot enforces entry and file-size limits", async (t) => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.source, "large.txt"), "12345");
  await assert.rejects(createWorkspaceSnapshot(f.source, f.destination, {maxFileBytes: 4}), /file size limit/);
  await assert.rejects(fs.access(f.destination));
});

test("snapshot digest includes empty files, relative paths and empty directories", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.source, "empty-dir"));
  await fs.writeFile(path.join(f.source, "empty.txt"), "");
  const first = await createWorkspaceSnapshot(f.source, f.destination);
  assert.equal(first.files, 1);
  assert.match(first.sha256, /^[a-f0-9]{64}$/);

  await fs.rm(f.destination, {recursive: true, force: true});
  await fs.rename(path.join(f.source, "empty.txt"), path.join(f.source, "renamed-empty.txt"));
  const second = await createWorkspaceSnapshot(f.source, f.destination);
  assert.notEqual(second.sha256, first.sha256, "renaming an empty file must change the snapshot digest");
});


test("snapshot digest is deterministic and excludes ignored cache directories", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.source, "z-folder"));
  await fs.mkdir(path.join(f.source, "a-folder"));
  await fs.writeFile(path.join(f.source, "z-folder", "z.txt"), "last");
  await fs.writeFile(path.join(f.source, "a-folder", "a.txt"), "first");
  const first = await createWorkspaceSnapshot(f.source, f.destination);

  await fs.rm(f.destination, {recursive: true, force: true});
  await fs.mkdir(path.join(f.source, ".gradle"));
  await fs.writeFile(path.join(f.source, ".gradle", "generated-cache.bin"), "ignored cache content");
  const second = await createWorkspaceSnapshot(f.source, f.destination);
  assert.equal(second.sha256, first.sha256, "ignored build caches must not affect the source snapshot digest");
});

test("snapshot digest matches an independent verification pass", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(path.join(f.source, "app"));
  await fs.writeFile(path.join(f.source, "app", "build.gradle"), "plugins {}\\n");
  await fs.writeFile(path.join(f.source, "empty.txt"), "");
  await fs.mkdir(path.join(f.source, "empty-dir"));
  const created = await createWorkspaceSnapshot(f.source, f.destination);
  const verified = await hashWorkspaceSnapshot(created.destination);
  assert.equal(verified.sha256, created.sha256);
  assert.equal(verified.totalBytes, created.totalBytes);
  assert.equal(verified.entriesSeen, created.entriesSeen);
});

test("snapshot verification rejects hard-linked files", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(f.destination);
  const original = path.join(f.destination, "original.txt");
  const linked = path.join(f.destination, "linked.txt");
  await fs.writeFile(original, "shared data");
  try {
    await fs.link(original, linked);
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP", "EOPNOTSUPP"].includes(error.code)) {
      return t.skip("Hard-link creation is unavailable");
    }
    throw error;
  }
  await assert.rejects(hashWorkspaceSnapshot(f.destination), /unsupported file/);
});

test("snapshot verification enforces resource limits independently", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(f.destination);
  await fs.writeFile(path.join(f.destination, "large.txt"), "12345");
  await fs.writeFile(path.join(f.destination, "second.txt"), "x");
  await assert.rejects(hashWorkspaceSnapshot(f.destination, {maxFileBytes: 4}), /file size limit/);
  await assert.rejects(hashWorkspaceSnapshot(f.destination, {maxTotalBytes: 4}), /total size limit/);
  await assert.rejects(hashWorkspaceSnapshot(f.destination, {maxEntries: 1}), /entry limit/);
});

test("snapshot verification rejects a symbolic-link root", async (t) => {
  const f = await fixture(t);
  await fs.mkdir(f.destination);
  const alias = path.join(f.root, "snapshot-alias");
  try {
    await fs.symlink(f.destination, alias, "junction");
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip("Directory symlink creation is unavailable");
    throw error;
  }
  await assert.rejects(hashWorkspaceSnapshot(alias), /Snapshot root must be a real directory/);
});

test("snapshot verification detects changed contents, paths and directories", async (t) => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.source, "file.txt"), "original");
  const created = await createWorkspaceSnapshot(f.source, f.destination);
  assert.equal((await hashWorkspaceSnapshot(created.destination)).sha256, created.sha256);
  await fs.writeFile(path.join(f.destination, "file.txt"), "modified");
  assert.notEqual((await hashWorkspaceSnapshot(created.destination)).sha256, created.sha256);
  await fs.rename(path.join(f.destination, "file.txt"), path.join(f.destination, "renamed.txt"));
  assert.notEqual((await hashWorkspaceSnapshot(created.destination)).sha256, created.sha256);
  await fs.mkdir(path.join(f.destination, "added-empty-directory"));
  assert.notEqual((await hashWorkspaceSnapshot(created.destination)).sha256, created.sha256);
});
