"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

async function probeSandboxCapability(options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const lstat = options.lstat || fs.lstat;
  if (platform !== "win32") {
    return {
      checked: true,
      backend: "windows-sandbox",
      supportedPlatform: false,
      executableFound: false,
      isolationVerified: false,
      available: false,
      executionStarted: false,
      reason: "Windows Sandbox доступна только в Windows."
    };
  }

  const systemRoot = env.SystemRoot || env.WINDIR || "";
  if (!systemRoot) {
    return {
      checked: true,
      backend: "windows-sandbox",
      supportedPlatform: true,
      executableFound: false,
      isolationVerified: false,
      available: false,
      executionStarted: false,
      reason: "Не задан SystemRoot; путь к Windows Sandbox определить нельзя."
    };
  }

  const executable = path.join(systemRoot, "System32", "WindowsSandbox.exe");
  let executableFound = false;
  try {
    const info = await lstat(executable);
    executableFound = info.isFile() && !info.isSymbolicLink();
  } catch (_) {
    // Absence is a normal diagnostic result; never fall back to host execution.
  }

  return {
    checked: true,
    backend: "windows-sandbox",
    supportedPlatform: true,
    executableFound,
    executable,
    isolationVerified: false,
    available: false,
    executionStarted: false,
    reason: executableFound
      ? "Файл Windows Sandbox найден, но включённость компонента, гипервизор и параметры изоляции не подтверждены. Запуск сборки заблокирован."
      : "WindowsSandbox.exe не найден. Безопасный исполнитель недоступен; запуск Gradle на хосте запрещён."
  };
}

module.exports = {probeSandboxCapability};
