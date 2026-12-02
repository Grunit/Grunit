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
    pattern: /cannot find symbol|Unresolved reference:|symbol:\\s+(?:class|method|variable)/i,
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
