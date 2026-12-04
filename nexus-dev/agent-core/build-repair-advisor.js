// Safe Gradle failure triage. This module proposes bounded repairs; it never edits files or reruns builds.
const MAX_LOG_CHARS = 100000;
export const AUTO_REPAIR_LIMITS = Object.freeze({ maxRetries: 2, maxLogChars: MAX_LOG_CHARS, maxFindingChars: 500 });

const RULES = [
  {
    id: "sdk-not-found",
    pattern: /SDK location not found|ANDROID_HOME.*not set|SDK directory .* does not exist/i,
    title: "Не найден Android SDK",
    diagnosis: "Gradle не видит установленный Android SDK.",
    action: "Проверить ANDROID_HOME/ANDROID_SDK_ROOT и путь local.properties; повторить сборку после подтверждения корректного пути.",
    retryable: true
  },
  {
    id: "dependency-resolution",
    pattern: /Could not resolve .*|Could not find .* required by|Failed to resolve:|Could not GET .* (?:status code|timed out)/i,
    title: "Не разрешилась зависимость",
    diagnosis: "Gradle не смог получить одну из зависимостей или артефактов.",
    action: "Проверить координаты зависимости, репозитории и доступность сети; не менять версии автоматически без согласования.",
    retryable: true
  },
  {
    id: "compile-symbol",
    pattern: /cannot find symbol|Unresolved reference:|symbol:\s+(?:class|method|variable)/i,
    title: "Ошибка символа или импорта",
    diagnosis: "Исходный код ссылается на неизвестный класс, метод или переменную.",
    action: "Открыть файл и строку из сообщения компилятора, проверить импорт, имя и доступность API; предложить минимальный diff.",
    retryable: true
  },
  {
    id: "manifest-merge",
    pattern: /Manifest merger failed|uses-sdk:minSdkVersion .* cannot be smaller|Attribute .* is also present/i,
    title: "Конфликт AndroidManifest",
    diagnosis: "Манифесты приложения и библиотек содержат несовместимые атрибуты или требования SDK.",
    action: "Показать конфликтующие manifest-узлы и предложить точечное исправление; не добавлять tools:replace без проверки.",
    retryable: true
  },
  {
    id: "resource-link",
    pattern: /Android resource linking failed|AAPT: error|resource .* not found|error: resource .* not found/i,
    title: "Ошибка ресурсов Android",
    diagnosis: "Не найден ресурс или некорректен XML в res/.",
    action: "Проверить имя ресурса, регистр, XML и ссылку из ошибки; предложить исправление только затронутого файла.",
    retryable: true
  },
  {
    id: "duplicate-class",
    pattern: /Duplicate class .* found in modules|Program type already present/i,
    title: "Дублирующийся класс",
    diagnosis: "Две зависимости включают один и тот же класс.",
    action: "Построить дерево зависимостей и определить конфликтующий модуль; исключение зависимости требует подтверждения.",
    retryable: false
  },
  {
    id: "out-of-memory",
    pattern: /Java heap space|GC overhead limit exceeded|OutOfMemoryError/i,
    title: "Недостаточно памяти сборщику",
    diagnosis: "Процесс Gradle исчерпал доступную память.",
    action: "Проверить gradle.properties и лимиты памяти исполнителя; увеличивать heap только в пределах доступной памяти.",
    retryable: true
  }
];

function cleanLog(value) {
  return String(value ?? "").slice(-MAX_LOG_CHARS).replace(/\u001b\[[0-9;]*m/g, "");
}

export function analyzeBuildFailure(log, attempt = 0) {
  const safeAttempt = Number.isInteger(attempt) && attempt >= 0 ? attempt : 0;
  const text = cleanLog(log);
  const rule = RULES.find(item => item.pattern.test(text));
  const retryAllowed = Boolean(rule && rule.retryable && safeAttempt < AUTO_REPAIR_LIMITS.maxRetries);
  if (!rule) {
    return Object.freeze({
      kind: "unknown",
      title: "Причина не распознана",
      diagnosis: "В журнале не найдено безопасное типовое соответствие.",
      action: "Показать полный ограниченный журнал и передать ошибку на ручную диагностику.",
      attempt: safeAttempt,
      retriesRemaining: Math.max(0, AUTO_REPAIR_LIMITS.maxRetries - safeAttempt),
      retryAllowed: false,
      requiresApproval: true,
      changesFiles: false,
      matchedExcerpt: text.slice(-AUTO_REPAIR_LIMITS.maxFindingChars)
    });
  }
  return Object.freeze({
    kind: rule.id,
    title: rule.title,
    diagnosis: rule.diagnosis,
    action: rule.action,
    attempt: safeAttempt,
    retriesRemaining: Math.max(0, AUTO_REPAIR_LIMITS.maxRetries - safeAttempt),
    retryAllowed,
    requiresApproval: true,
    changesFiles: false,
    matchedExcerpt: text.slice(-AUTO_REPAIR_LIMITS.maxFindingChars)
  });
}
\n
const MAX_REPAIR_RESPONSE_CHARS = 60000;
const MAX_REPAIR_FILES = 8;
const MAX_REPAIR_FILE_BYTES = 64 * 1024;
const MAX_REPAIR_TOTAL_BYTES = 256 * 1024;

function isRepairableSourcePath(path) {
  return typeof path === "string" && path.startsWith("app/src/main/") &&
    !path.startsWith("/") && !path.includes("\\\\") &&
    path.split("/").every(part => !!part && part !== "." && part !== ".." && /^[a-zA-Z0-9_.-]+$/.test(part));
}
function redactRepairLog(value) {
  return String(value ?? "").slice(-12000)
    .replace(/((?:password|passwd|token|secret|api[_-]?key)\\s*[:=]\\s*)[^\\s]+/gi, "$1[REDACTED]")
    .replace(/Bearer\\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]");
}

/** Build a constrained prompt for a local model; it can only suggest existing app/src/main files. */
export function buildRepairPrompt(proposal, buildResult) {
  if (!proposal || !proposal.files || typeof proposal.files !== "object" || Array.isArray(proposal.files)) {
    throw new TypeError("Нет предпросмотра проекта для анализа ошибки.");
  }
  const logs = redactRepairLog(buildResult?.logs || buildResult?.error || "Gradle не вернул подробный журнал.");
  const sources = [];
  let budget = 16000;
  for (const [path, content] of Object.entries(proposal.files)) {
    if (!isRepairableSourcePath(path) || typeof content !== "string" || budget <= 0) continue;
    const source = content.slice(0, budget);
    sources.push({ path, content: source });
    budget -= source.length;
  }
  return [
    "Ты — диагност-ремонтник NEXUS DEV. Найди конкретную причину ошибки Gradle и предложи минимальные исправления исходников.",
    "Верни ТОЛЬКО JSON: {\\"summary\\":\\"краткое объяснение\\",\\"patches\\":{\\"app/src/main/java/.../File.java\\":\\"полное новое содержимое файла\\"}}.",
    "Безопасность: patches может содержать только уже существующие файлы внутри app/src/main/. Нельзя добавлять/удалять файлы, менять Gradle-файлы, зависимости, плагины, репозитории, разрешения, packageName, applicationId, namespace или launcher Activity.",
    "Не выполняй команды и не утверждай, что сборка уже успешна. Не меняй файлы, которые не связаны с ошибкой. Если безопасное исправление невозможно, верни пустой объект patches и объясни почему.",
    "Package: " + String(proposal.packageName || "").slice(0, 180),
    "ЖУРНАЛ GRADLE:\\n" + logs,
    "ИСХОДНЫЕ ФАЙЛЫ:\\n" + JSON.stringify(sources)
  ].join("\\n\\n").slice(0, 30000);
}

/** Parse and strictly constrain an AI patch proposal. This function never writes files. */
export function parseBuildRepairResponse(raw, proposal) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > MAX_REPAIR_RESPONSE_CHARS) {
    throw new TypeError("Ответ AI пустой или превышает лимит 60 КБ.");
  }
  if (!proposal || !proposal.files || typeof proposal.files !== "object" || Array.isArray(proposal.files)) {
    throw new TypeError("Нет исходного предпросмотра проекта.");
  }
  let body = raw.trim().replace(/^\\uFEFF/, "");
  body = body.replace(/^\\x60{3}(?:json)?\\s*/i, "").replace(/\\s*\\x60{3}$/, "").trim();
  const parsed = JSON.parse(body);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
      !parsed.patches || typeof parsed.patches !== "object" || Array.isArray(parsed.patches)) {
    throw new TypeError("AI должен вернуть JSON с объектом patches.");
  }
  const entries = Object.entries(parsed.patches);
  if (!entries.length) throw new Error(String(parsed.summary || "AI не предложил исправлений.") .slice(0, 500));
  if (entries.length > MAX_REPAIR_FILES) throw new RangeError("За один проход разрешено исправлять не более 8 файлов.");
  const patches = {};
  let totalBytes = 0;
  for (const [path, content] of entries) {
    if (!isRepairableSourcePath(path)) throw new Error("Запрещённый путь исправления: " + path);
    if (!Object.prototype.hasOwnProperty.call(proposal.files, path)) throw new Error("AI попытался добавить новый файл: " + path);
    if (typeof content !== "string") throw new TypeError("Содержимое исправления должно быть текстом: " + path);
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > MAX_REPAIR_FILE_BYTES) throw new RangeError("Исправление файла слишком большое: " + path);
    totalBytes += bytes;
    if (totalBytes > MAX_REPAIR_TOTAL_BYTES) throw new RangeError("Общий размер исправлений превышает 256 КБ.");
    if (content !== proposal.files[path]) patches[path] = content;
  }
  if (!Object.keys(patches).length) throw new Error("AI не предложил новых изменений относительно исходников.");
  return Object.freeze({
    summary: String(parsed.summary || "Подготовлены исправления исходников.").slice(0, 500),
    patches: Object.freeze(patches),
    changedFiles: Object.keys(patches),
    totalBytes
  });
}

/** Return a new in-memory proposal; original files are never mutated or written to disk. */
export function applyBuildRepair(proposal, repair) {
  if (!proposal || !proposal.files || !repair || !repair.patches || typeof repair.patches !== "object") {
    throw new TypeError("Неверные данные для применения исправления.");
  }
  const files = { ...proposal.files };
  for (const [path, content] of Object.entries(repair.patches)) {
    if (!isRepairableSourcePath(path) || !Object.prototype.hasOwnProperty.call(files, path) || typeof content !== "string") {
      throw new Error("Исправление не прошло повторную проверку пути: " + path);
    }
    files[path] = content;
  }
  const totalBytes = Object.values(files).reduce((sum, content) => sum + Buffer.byteLength(content, "utf8"), 0);
  if (Object.keys(files).length < 6 || Object.keys(files).length > 20 || totalBytes > 5 * 1024 * 1024) {
    throw new RangeError("Исправленный проект превышает безопасные ограничения.");
  }
  return { ...proposal, files, fileCount: Object.keys(files).length, totalBytes };
}
