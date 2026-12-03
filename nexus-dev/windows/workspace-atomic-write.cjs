"use strict";
const fs = require("node:fs/promises");
const fsConstants = require("node:fs").constants;
const path = require("node:path");
const {randomUUID} = require("node:crypto");

function sameFile(before, after) {
  return before.isFile() && after.isFile() && before.dev === after.dev &&
    before.ino === after.ino && before.nlink === after.nlink &&
    before.size === after.size && before.mtimeMs === after.mtimeMs &&
    before.ctimeMs === after.ctimeMs;
}

async function writeWorkspaceFileAtomic(target, parent, content) {
  if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > 1024 * 1024) {
    throw new Error("Размер текстового файла должен быть не более 1 МБ");
  }
  const canonicalParent = await fs.realpath(parent);
  const targetParent = await fs.realpath(path.dirname(path.resolve(target)));
  // Windows paths are case-insensitive; compare canonical path identity with path.relative.
  if (path.relative(canonicalParent, targetParent) !== "") {
    throw new Error("Файл должен находиться непосредственно в проверенной папке");
  }
  let existingBefore = null;
  try {
    existingBefore = await fs.lstat(target);
    if (!existingBefore.isFile() || existingBefore.isSymbolicLink() || existingBefore.nlink > 1) {
      throw new Error("Запись разрешена только в безопасные обычные файлы");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const temporaryPath = path.join(canonicalParent, `.nexus-write-${randomUUID()}.tmp`);
  let handle;
  try {
    handle = await fs.open(temporaryPath,
      fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL, 0o600);
    await handle.writeFile(content, {encoding: "utf8"});
    await handle.sync();
    const staged = await handle.stat();
    if (!staged.isFile() || staged.nlink !== 1 ||
        staged.size !== Buffer.byteLength(content, "utf8")) {
      throw new Error("Временный файл изменился во время записи");
    }
    await handle.close();
    handle = null;
    if (await fs.realpath(path.dirname(temporaryPath)) !== canonicalParent) {
      throw new Error("Родительская папка проекта изменилась перед сохранением");
    }
    if (existingBefore) {
      const current = await fs.lstat(target);
      if (!sameFile(existingBefore, current)) {
        throw new Error("Файл изменился перед атомарным сохранением");
      }
      await fs.rename(temporaryPath, target);
    } else {
      try {
        await fs.link(temporaryPath, target);
      } catch (error) {
        if (error.code === "EEXIST") throw new Error("Файл появился перед сохранением; обновите список файлов");
        throw error;
      }
      await fs.unlink(temporaryPath);
    }
    return {saved: true, bytes: Buffer.byteLength(content, "utf8"), created: !existingBefore, atomic: true};
  } finally {
    if (handle) await handle.close().catch(() => {});
    await fs.unlink(temporaryPath).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}
module.exports = {writeWorkspaceFileAtomic};
