/**
 * NEXUS DEV — guarded Android build orchestrator.
 *
 * This module never spawns a host process and never writes to the host filesystem.
 * Actual compilation is delegated to an explicitly isolated sandbox adapter.
 * The adapter must use a pre-provisioned/offline Gradle environment.
 */
"use strict";

const DEFAULT_LIMITS = Object.freeze({
  maxFiles: 200,
  maxSourceBytes: 5 * 1024 * 1024,
  maxApkBytes: 300 * 1024 * 1024,
  timeoutMs: 10 * 60 * 1000,
  maxLogBytes: 256 * 1024
});

const ALLOWED_ROOT_FILES = new Set([
  "settings.gradle",
  "build.gradle",
  "gradle.properties",
  "README.md"
]);

function safeRelativePath(value) {
  if (typeof value !== "string" || !value || value.length > 240) return false;
  if (value.includes("\\") || value.startsWith("/") || /^[a-z]:/i.test(value)) return false;
  const parts = value.split("/");
  return parts.every(part => part && part !== "." && part !== ".." && /^[a-zA-Z0-9_.@+-]+$/.test(part));
}

function validateProposal(proposal, limits = DEFAULT_LIMITS) {
  if (!proposal || proposal.kind !== "android-java" || proposal.writesFiles !== false || proposal.runsBuild !== false) {
    throw new TypeError("Ожидается безопасное предложение Android-проекта от генератора NEXUS");
  }
  if (proposal.requiresApproval !== true) throw new Error("Проект должен требовать подтверждения пользователя");
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,5}$/.test(String(proposal.packageName || ""))) {
    throw new TypeError("Некорректное имя пакета Android");
  }
  const files = proposal.files;
  if (!files || Object.getPrototypeOf(files) !== Object.prototype) throw new TypeError("Список файлов проекта некорректен");
  const entries = Object.entries(files);
  if (!entries.length || entries.length > limits.maxFiles) throw new RangeError("Превышен лимит количества файлов");
  let sourceBytes = 0;
  for (const [path, source] of entries) {
    if (!safeRelativePath(path)) throw new Error("Небезопасный путь файла: " + String(path));
    const isAppFile = path.startsWith("app/");
    if (!isAppFile && !ALLOWED_ROOT_FILES.has(path)) throw new Error("Файл вне разрешённой структуры Android-проекта: " + path);
    if (typeof source !== "string") throw new TypeError("Содержимое файла должно быть текстом: " + path);
    sourceBytes += Buffer.byteLength(source, "utf8");
    if (sourceBytes > limits.maxSourceBytes) throw new RangeError("Превышен лимит размера исходников");
  }
  return { files: Object.fromEntries(entries), fileCount: entries.length, sourceBytes };
}

function cleanLog(value, maxBytes) {
  let text = String(value || "");
  text = text.replace(/(password|token|api[_-]?key|secret)\s*[:=]\s*[^\s]+/gi, "$1=[REDACTED]");
  const bytes = Buffer.from(text, "utf8");
  if (bytes.length <= maxBytes) return text;
  return bytes.subarray(0, maxBytes).toString("utf8") + "\n[лог обрезан по лимиту]";
}

async function buildAndroidProject({ proposal, approved, sandbox, limits = {} }) {
  const policy = { ...DEFAULT_LIMITS, ...limits };
  if (approved !== true) throw new Error("Сборка отменена: требуется явное подтверждение пользователя");
  const validated = validateProposal(proposal, policy);

  if (!sandbox || sandbox.isolated !== true || sandbox.networkAccess !== false ||
      typeof sandbox.buildAndroidProject !== "function") {
    throw new Error("Безопасная сборочная среда не подключена. Запуск Gradle на хост-системе запрещён.");
  }

  const result = await sandbox.buildAndroidProject({
    appName: String(proposal.appName || "NEXUS project"),
    packageName: proposal.packageName,
    files: validated.files,
    limits: {
      timeoutMs: policy.timeoutMs,
      maxApkBytes: policy.maxApkBytes,
      maxLogBytes: policy.maxLogBytes,
      networkAccess: false,
      writableScope: "temporary-project-only",
      command: "gradle",
      args: ["--no-daemon", "--offline", "assembleDebug"]
    }
  });

  const logs = cleanLog(result && result.logs, policy.maxLogBytes);
  if (!result || result.exitCode !== 0) {
    return {
      ok: false,
      stage: "build",
      exitCode: result && Number.isInteger(result.exitCode) ? result.exitCode : null,
      logs,
      error: "Gradle не смог собрать проект. Хост-система не изменялась."
    };
  }

  const apkBase64 = result.apkBase64;
  if (typeof apkBase64 !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(apkBase64)) {
    throw new Error("Изолированная среда не вернула корректный APK");
  }
  const apk = Buffer.from(apkBase64, "base64");
  if (apk.length < 4 || apk.length > policy.maxApkBytes || apk[0] !== 0x50 || apk[1] !== 0x4b) {
    throw new Error("APK не прошёл проверку формата или размера");
  }

  return {
    ok: true,
    stage: "complete",
    appName: String(proposal.appName || "NEXUS project"),
    packageName: proposal.packageName,
    fileCount: validated.fileCount,
    sourceBytes: validated.sourceBytes,
    apkBase64: apk.toString("base64"),
    apkBytes: apk.length,
    logs
  };
}

module.exports = { DEFAULT_LIMITS, safeRelativePath, validateProposal, buildAndroidProject };
