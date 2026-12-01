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
  ["continue", /\b(продолж\w*|дальше|с того места|возобнов\w*|продолжай работу)\b/u],
  ["create_project", /\b(созда\w*|сдела\w*|разработа\w*|постро\w*|нужн\w* мне)\b.*\b(прилож\w*|сайт\w*|игр\w*|проект\w*|программ\w*)\b/u],
  ["fix_bug", /\b(исправ\w*|почин\w*|устран\w*|не работа\w*|вылета\w*|сломал\w*|ошибк\w*|баг\w*)\b/u],
  ["add_feature", /\b(добав\w*|внедр\w*|подключ\w*|сделай еще|сделай еще)\b/u],
  ["improve_design", /\b(красив\w*|дизайн\w*|оформлен\w*|интерфейс\w*|стиль\w*|лаконич\w*|современ\w*)\b/u],
  ["build_apk", /\b(apk|собер\w*|сборк\w*|установочн\w* файл|андроид пакет)\b/u],
  ["inspect_project", /\b(проверь\w*|посмотр\w*|проанализ\w*|изуч\w*|найди проблем\w*|что не так)\b/u],
  ["explain", /\b(объясн\w*|расскаж\w*|покаж\w*|что такое|как работа\w*)\b/u]
]);

export function analyzeNaturalLanguage(input, { context = null } = {}) {
  const { original, normalized } = normalizeRussianText(input);
  const intents = INTENTS.filter(([, pattern]) => pattern.test(normalized)).map(([id]) => id);
  const platform = /\b(android|андроид\w*|apk|kotlin)\b/u.test(normalized) ? "android"
    : /\b(ios|iphone|айфон|веб|сайт|браузер)\b/u.test(normalized) ? "web" : null;
  const offline = /\b(без интернета|офлайн|offline|локальн\w* режим)\b/u.test(normalized);
  const asksForAutonomy = /\b(сам\w*|автоматическ\w*|автономн\w*|без моег\w* участи\w*)\b/u.test(normalized);
  const features = [];
  const featureRules = [
    ["database", /\b(баз\w* данн\w*|бд|sqlite|хранен\w*|сохраня\w*)\b/u],
    ["authentication", /\b(вход\w*|авторизац\w*|регистрац\w*|аккаунт\w*)\b/u],
    ["payments", /\b(оплат\w*|платеж\w*|платежн\w*)\b/u],
    ["notifications", /\b(уведомлен\w*|напоминан\w*)\b/u],
    ["camera", /\b(камер\w*|фото\w*|сним\w*)\b/u],
    ["voice", /\b(голос\w*|микрофон\w*|реч\w*)\b/u],
    ["analytics", /\b(график\w*|аналитик\w*|статистик\w*)\b/u],
    ["security", /\b(безопас\w*|защит\w*|шифрован\w*)\b/u],
    ["design", /\b(дизайн\w*|интерфейс\w*|красив\w*|лаконич\w*)\b/u]
  ];
  for (const [id, pattern] of featureRules) if (pattern.test(normalized)) features.push(id);
  const confidence = intents.length >= 2 || (intents.length === 1 && normalized.split(" ").length >= 4)
    ? "high" : intents.length === 1 ? "medium" : "low";
  const clarification = confidence === "low" && !context;
  return Object.freeze({
    original, normalized, intents: Object.freeze(intents),
    primaryIntent: intents[0] || "unknown", platform, offline, asksForAutonomy,
    features: Object.freeze(features), confidence, needsClarification: clarification,
    requiresApproval: true, networkAllowed: false
  });
}

export { MAX_TEXT_LENGTH };
