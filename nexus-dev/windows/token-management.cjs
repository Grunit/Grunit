const LIMITS = Object.freeze({
  minContext: 512,
  maxContext: 8192,
  minOutputTokens: 96,
  maxOutputTokens: 2048
});

function chooseTokenSettings(profile = {}) {
  const total = Math.max(0, Number(profile.totalRamBytes) || 0);
  const free = Math.max(0, Number(profile.freeRamBytes) || 0);
  const promptChars = Math.max(0, Number(profile.promptChars) || 0);
  const task = String(profile.task || "").toLowerCase();
  const available = free || total * 0.5;
  const gib = 1024 ** 3;
  let contextSize = available < 1.5 * gib ? 1024
    : available < 2.5 * gib ? 2048
    : available < 4.5 * gib ? 3072
    : available < 7 * gib ? 4096
    : 8192;
  if (profile.lowMemory === true) contextSize = Math.min(contextSize, 1024);
  const promptPressure = promptChars > 9000 ? 0.65 : promptChars > 5000 ? 0.8 : 1;
  let outputTokens = /коротк|brief|summary|суммир|перечисли|только ответ/.test(task) ? 192
    : /анализ|архитектур|проект|подроб|реализ|код|файл|ошибк|исправ/.test(task) ? 768
    : 384;
  if (available < 2 * gib) outputTokens = Math.min(outputTokens, 192);
  else if (available < 3.5 * gib) outputTokens = Math.min(outputTokens, 384);
  outputTokens = Math.max(LIMITS.minOutputTokens, Math.floor(outputTokens * promptPressure));
  outputTokens = Math.min(outputTokens, LIMITS.maxOutputTokens);
  return Object.freeze({ contextSize, outputTokens, automatic: true, availableRamBytes: available });
}

module.exports = { LIMITS, chooseTokenSettings };
