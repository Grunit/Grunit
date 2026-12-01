const MAX_TEXT_LENGTH = 4000;

const WORD_ALIASES = Object.freeze({
  "зделай": "сделай",
  "сделат": "сделать",
  "сделайй": "сделай",
  "приложуху": "приложение",
  "приложеньку": "приложение",
  "андройд": "андроид",
  "андройда": "андроида",
  "андройде": "андроиде",
  "андройду": "андроиду",
  "андройдом": "андроидом",
  "андроидд": "андроид",
  "интеренет": "интернет",
  "интеренета": "интернета",
  "интеренете": "интернете",
  "интырнет": "интернет",
  "ошипка": "ошибка",
  "ошипки": "ошибки",
  "пажалуйста": "пожалуйста",
  "пж": "пожалуйста",
  "красивеее": "красивее",
  "переделайй": "переделай"
});

const FILLER = /(?<![\p{L}\p{N}])(?:пожалуйста|пж|ну|короче|в общем|как бы|вот|это самое)(?![\p{L}\p{N}])/giu;

function normalizeRussianText(value) {
  const original = String(value ?? "").trim();
  if (!original || original.length > MAX_TEXT_LENGTH) {
    throw new RangeError("Text must contain 1 to " + MAX_TEXT_LENGTH + " characters");
  }
  let normalized = original
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[—–−]/g, "-")
    .replace(/[«»„“”]/g, '"')
    .replace(/[^\p{L}\p{N}\s+#.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  normalized = normalized.split(" ").map(word => WORD_ALIASES[word] || word).join(" ");
  normalized = normalized.replace(FILLER, " ").replace(/\s+/g, " ").trim();
  return Object.freeze({ original, normalized });
}

const INTENTS = Object.freeze([
  ["continue", /(?<![\p{L}\p{N}])(продолж\p{L}*|дальше|с того места|возобнов\p{L}*|продолжай работу)(?![\p{L}\p{N}])/u],
  ["create_project", /(?:(?<![\p{L}\p{N}])(созда\p{L}*|сдела\p{L}*|разработа\p{L}*|постро\p{L}*|нужн\p{L}* мне|хочу|мне надо|мне нужно)(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])(прилож\p{L}*|сайт\p{L}*|игр\p{L}*|проект\p{L}*|программ\p{L}*)(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(прилож\p{L}*|сайт\p{L}*|игр\p{L}*|проект\p{L}*)(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])(сдела\p{L}*|созда\p{L}*|нужн\p{L}*|хочу)(?![\p{L}\p{N}]))/u],
  ["fix_bug", /(?<![\p{L}\p{N}])(исправ\p{L}*|почин\p{L}*|устран\p{L}*|не работа\p{L}*|не запуска\p{L}*|вылета\p{L}*|закрыва\p{L}*|сломал\p{L}*|ошибк\p{L}*|баг\p{L}*)(?![\p{L}\p{N}])/u],
  ["add_feature", /(?<![\p{L}\p{N}])(добав\p{L}*|внедр\p{L}*|подключ\p{L}*|можешь добавить|добавь возможность|сделай еще)(?![\p{L}\p{N}])/u],
  ["improve_design", /(?<![\p{L}\p{N}])(красив\p{L}*|дизайн\p{L}*|оформлен\p{L}*|интерфейс\p{L}*|стиль\p{L}*|лаконич\p{L}*|современ\p{L}*|попроще|поудобнее)(?![\p{L}\p{N}])/u],
  ["build_apk", /(?<![\p{L}\p{N}])(apk|собер\p{L}*|сборк\p{L}*|установочн\p{L}* файл|андроид пакет)(?![\p{L}\p{N}])/u],
  ["inspect_project", /(?<![\p{L}\p{N}])(проверь\p{L}*|посмотр\p{L}*|проанализ\p{L}*|изуч\p{L}*|найди проблем\p{L}*|что не так)(?![\p{L}\p{N}])/u],
  ["explain", /(?<![\p{L}\p{N}])(объясн\p{L}*|расскаж\p{L}*|покаж\p{L}*|что такое|как работа\p{L}*)(?![\p{L}\p{N}])/u]
]);

export function analyzeNaturalLanguage(input, { context = null, feedbackMemory = null, projectId = "" } = {}) {
  const { original, normalized } = normalizeRussianText(input);
  const intents = INTENTS.filter(([, pattern]) => pattern.test(normalized)).map(([id]) => id);
  const platform = /(?<![\p{L}\p{N}])(android|андроид\p{L}*|apk|kotlin)(?![\p{L}\p{N}])/u.test(normalized) ? "android"
    : /(?<![\p{L}\p{N}])(ios|iphone|айфон|веб|сайт|браузер)(?![\p{L}\p{N}])/u.test(normalized) ? "web" : null;
  const offline = /(?<![\p{L}\p{N}])(без интернета|офлайн|offline|локальн\p{L}* режим)(?![\p{L}\p{N}])/u.test(normalized);
  const asksForAutonomy = /(?<![\p{L}\p{N}])(сам\p{L}*|автоматическ\p{L}*|автономн\p{L}*|без моег\p{L}* участи\p{L}*)(?![\p{L}\p{N}])/u.test(normalized);
  const features = [];
  const featureRules = [
    ["database", /(?<![\p{L}\p{N}])(баз\p{L}* данн\p{L}*|бд|sqlite|хранен\p{L}*|сохраня\p{L}*)(?![\p{L}\p{N}])/u],
    ["authentication", /(?<![\p{L}\p{N}])(вход\p{L}*|авторизац\p{L}*|регистрац\p{L}*|аккаунт\p{L}*)(?![\p{L}\p{N}])/u],
    ["payments", /(?<![\p{L}\p{N}])(оплат\p{L}*|платеж\p{L}*|платежн\p{L}*)(?![\p{L}\p{N}])/u],
    ["notifications", /(?<![\p{L}\p{N}])(уведомлен\p{L}*|напоминан\p{L}*)(?![\p{L}\p{N}])/u],
    ["camera", /(?<![\p{L}\p{N}])(камер\p{L}*|фото\p{L}*|сним\p{L}*)(?![\p{L}\p{N}])/u],
    ["voice", /(?<![\p{L}\p{N}])(голос\p{L}*|микрофон\p{L}*|реч\p{L}*)(?![\p{L}\p{N}])/u],
    ["analytics", /(?<![\p{L}\p{N}])(график\p{L}*|аналитик\p{L}*|статистик\p{L}*)(?![\p{L}\p{N}])/u],
    ["security", /(?<![\p{L}\p{N}])(безопас\p{L}*|защит\p{L}*|шифрован\p{L}*)(?![\p{L}\p{N}])/u],
    ["design", /(?<![\p{L}\p{N}])(дизайн\p{L}*|интерфейс\p{L}*|красив\p{L}*|лаконич\p{L}*)(?![\p{L}\p{N}])/u]
  ];
  for (const [id, pattern] of featureRules) if (pattern.test(normalized)) features.push(id);
  const confidence = intents.length >= 2 || (intents.length === 1 && normalized.split(" ").length >= 4)
    ? "high" : intents.length === 1 ? "medium" : "low";
  const clarification = confidence === "low" && !context;
  let learnedExamples = [];
  if (feedbackMemory && typeof feedbackMemory.search === "function") {
    try { learnedExamples = feedbackMemory.search(normalized, { projectId, limit: 3 }); } catch { learnedExamples = []; }
  }
  return Object.freeze({
    original, normalized, intents: Object.freeze(intents),
    primaryIntent: intents[0] || "unknown", platform, offline, asksForAutonomy,
    features: Object.freeze(features), learnedExamples: Object.freeze(learnedExamples), confidence, needsClarification: clarification,
    requiresApproval: true, networkAllowed: false
  });
}

export { MAX_TEXT_LENGTH, normalizeRussianText };
