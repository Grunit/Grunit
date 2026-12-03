"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {writeWorkspaceFileAtomic} = require("./workspace-atomic-write.cjs");

async function withTempDir(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-atomic-write-"));
  try { await run(directory); }
  finally { await fs.rm(directory, {recursive: true, force: true}); }
}

test("atomic workspace writer replaces a verified existing file completely", async () => {
  await withTempDir(async directory => {
    const target = path.join(directory, "source.txt");
    await fs.writeFile(target, "old contents");
    const result = await writeWorkspaceFileAtomic(target, directory, "новое содержимое");
    assert.deepEqual(result, {
      saved: true,
      bytes: Buffer.byteLength("новое содержимое", "utf8"),
      created: false,
      atomic: true
    });
    assert.equal(await fs.readFile(target, "utf8"), "новое содержимое");
    assert.deepEqual((await fs.readdir(directory)).sort(), ["source.txt"]);
  });
});

test("atomic workspace writer creates a new file without leaving staging files", async () => {
  await withTempDir(async directory => {
    const target = path.join(directory, "new.txt");
    const result = await writeWorkspaceFileAtomic(target, directory, "first");
    assert.equal(result.created, true);
    assert.equal(result.atomic, true);
    assert.equal(await fs.readFile(target, "utf8"), "first");
    assert.deepEqual(await fs.readdir(directory), ["new.txt"]);
  });
});

test("atomic workspace writer rejects symbolic links without changing their destination", async t => {
  await withTempDir(async directory => {
    const outside = path.join(directory, "outside.txt");
    const link = path.join(directory, "link.txt");
    await fs.writeFile(outside, "protected");
    try { await fs.symlink(outside, link); }
    catch (error) {
      if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip("Symlink creation unavailable");
      throw error;
    }
    await assert.rejects(writeWorkspaceFileAtomic(link, directory, "attack"), /safe ordinary files|безопасные обычные файлы/);
    assert.equal(await fs.readFile(outside, "utf8"), "protected");
  });
});

test("atomic workspace writer rejects hardlinks and preserves original data", async () => {
  await withTempDir(async directory => {
    const target = path.join(directory, "target.txt");
    const alias = path.join(directory, "alias.txt");
    await fs.writeFile(target, "protected");
    await fs.link(target, alias);
    await assert.rejects(writeWorkspaceFileAtomic(target, directory, "replacement"), /hardlinks|жёсткими ссылками|безопасные обычные файлы/);
    assert.equal(await fs.readFile(target, "utf8"), "protected");
    assert.equal(await fs.readFile(alias, "utf8"), "protected");
  });
});

test("oversized content and mismatched parent fail before modifying existing data", async () => {
  await withTempDir(async directory => {
    const other = path.join(directory, "other");
    await fs.mkdir(other);
    const target = path.join(directory, "keep.txt");
    await fs.writeFile(target, "keep");
    await assert.rejects(writeWorkspaceFileAtomic(target, other, "bad"), /проверенной папке/);
    await assert.rejects(writeWorkspaceFileAtomic(target, directory, "x".repeat(1024 * 1024 + 1)), /1 МБ/);
    assert.equal(await fs.readFile(target, "utf8"), "keep");
    assert.deepEqual((await fs.readdir(directory)).sort(), ["keep.txt", "other"]);
  });
});
