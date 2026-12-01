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
  ["continue", /(?<![\p{L}\p{N}])(продолж\w*|дальше|с того места|возобнов\w*|продолжай работу)(?![\p{L}\p{N}])/u],
  ["create_project", /(?:(?<![\p{L}\p{N}])(созда\w*|сдела\w*|разработа\w*|постро\w*|нужн\w* мне|хочу|мне надо|мне нужно)(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])(прилож\w*|сайт\w*|игр\w*|проект\w*|программ\w*)(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(прилож\w*|сайт\w*|игр\w*|проект\w*)(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])(сдела\w*|созда\w*|нужн\w*|хочу)(?![\p{L}\p{N}]))/u],
  ["fix_bug", /(?<![\p{L}\p{N}])(исправ\w*|почин\w*|устран\w*|не работа\w*|не запуска\w*|вылета\w*|закрыва\w*|сломал\w*|ошибк\w*|баг\w*)(?![\p{L}\p{N}])/u],
  ["add_feature", /(?<![\p{L}\p{N}])(добав\w*|внедр\w*|подключ\w*|можешь добавить|добавь возможность|сделай еще)(?![\p{L}\p{N}])/u],
  ["improve_design", /(?<![\p{L}\p{N}])(красив\w*|дизайн\w*|оформлен\w*|интерфейс\w*|стиль\w*|лаконич\w*|современ\w*|попроще|поудобнее)(?![\p{L}\p{N}])/u],
  ["build_apk", /(?<![\p{L}\p{N}])(apk|собер\w*|сборк\w*|установочн\w* файл|андроид пакет)(?![\p{L}\p{N}])/u],
  ["inspect_project", /(?<![\p{L}\p{N}])(проверь\w*|посмотр\w*|проанализ\w*|изуч\w*|найди проблем\w*|что не так)(?![\p{L}\p{N}])/u],
  ["explain", /(?<![\p{L}\p{N}])(объясн\w*|расскаж\w*|покаж\w*|что такое|как работа\w*)(?![\p{L}\p{N}])/u]
]);

export function analyzeNaturalLanguage(input, { context = null, feedbackMemory = null, projectId = "" } = {}) {
  const { original, normalized } = normalizeRussianText(input);
  const intents = INTENTS.filter(([, pattern]) => pattern.test(normalized)).map(([id]) => id);
  const platform = /(?<![\p{L}\p{N}])(android|андроид\w*|apk|kotlin)(?![\p{L}\p{N}])/u.test(normalized) ? "android"
    : /(?<![\p{L}\p{N}])(ios|iphone|айфон|веб|сайт|браузер)(?![\p{L}\p{N}])/u.test(normalized) ? "web" : null;
  const offline = /(?<![\p{L}\p{N}])(без интернета|офлайн|offline|локальн\w* режим)(?![\p{L}\p{N}])/u.test(normalized);
  const asksForAutonomy = /(?<![\p{L}\p{N}])(сам\w*|автоматическ\w*|автономн\w*|без моег\w* участи\w*)(?![\p{L}\p{N}])/u.test(normalized);
  const features = [];
  const featureRules = [
    ["database", /(?<![\p{L}\p{N}])(баз\w* данн\w*|бд|sqlite|хранен\w*|сохраня\w*)(?![\p{L}\p{N}])/u],
    ["authentication", /(?<![\p{L}\p{N}])(вход\w*|авторизац\w*|регистрац\w*|аккаунт\w*)(?![\p{L}\p{N}])/u],
    ["payments", /(?<![\p{L}\p{N}])(оплат\w*|платеж\w*|платежн\w*)(?![\p{L}\p{N}])/u],
    ["notifications", /(?<![\p{L}\p{N}])(уведомлен\w*|напоминан\w*)(?![\p{L}\p{N}])/u],
    ["camera", /(?<![\p{L}\p{N}])(камер\w*|фото\w*|сним\w*)(?![\p{L}\p{N}])/u],
    ["voice", /(?<![\p{L}\p{N}])(голос\w*|микрофон\w*|реч\w*)(?![\p{L}\p{N}])/u],
    ["analytics", /(?<![\p{L}\p{N}])(график\w*|аналитик\w*|статистик\w*)(?![\p{L}\p{N}])/u],
    ["security", /(?<![\p{L}\p{N}])(безопас\w*|защит\w*|шифрован\w*)(?![\p{L}\p{N}])/u],
    ["design", /(?<![\p{L}\p{N}])(дизайн\w*|интерфейс\w*|красив\w*|лаконич\w*)(?![\p{L}\p{N}])/u]
  ];
  for (const [id, pattern] of featureRules) if (pattern.test(normalized)) features.push(id);
  const confidence = intents.length >= 2 || (intents.length === 1 && normalized.split(" ").length >= 4)
    ? "high" : intents.length === 1 ? "medium" : "low";
  const clarification = confidence === "low" && !context;\n  let learnedExamples = [];\n  if (feedbackMemory && typeof feedbackMemory.search === "function") {\n    try { learnedExamples = feedbackMemory.search(normalized, { projectId, limit: 3 }); } catch { learnedExamples = []; }\n  }
  return Object.freeze({
    original, normalized, intents: Object.freeze(intents),
    primaryIntent: intents[0] || "unknown", platform, offline, asksForAutonomy,
    features: Object.freeze(features), learnedExamples: Object.freeze(learnedExamples), confidence, needsClarification: clarification,
    requiresApproval: true, networkAllowed: false
  });
}

export { MAX_TEXT_LENGTH, normalizeRussianText };
