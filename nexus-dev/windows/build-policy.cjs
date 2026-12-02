"use strict";

const path = require("node:path");
const ALLOWED_TASKS = new Set(["assembleDebug"]);

function evaluateBuildPolicy({
  task, snapshot, consent, sandbox, networkAccess = false, nowMs = Date.now()
} = {}) {
  const reasons = [];
  const validTask = ALLOWED_TASKS.has(task);
  if (!validTask) reasons.push("Задача сборки не входит в разрешённый список.");
  if (networkAccess !== false) reasons.push("Сеть должна быть отключена по умолчанию.");

  const validSnapshot = !!snapshot && snapshot.detached === true &&
    snapshot.executionStarted === false &&
    typeof snapshot.sha256 === "string" && /^[a-f0-9]{64}$/i.test(snapshot.sha256) &&
    typeof snapshot.source === "string" && path.isAbsolute(snapshot.source);
  if (!validSnapshot) reasons.push("Нет проверенной отдельной копии проекта с SHA-256 и исходным путём.");

  const validConsent = !!consent && consent.confirmed === true &&
    consent.task === task && validSnapshot &&
    consent.snapshotSha256 === snapshot.sha256 &&
    typeof consent.workspacePath === "string" && path.isAbsolute(consent.workspacePath) &&
    path.resolve(consent.workspacePath) === path.resolve(snapshot.source) &&
    typeof consent.authorizationId === "string" && consent.authorizationId.length >= 16 &&
    Number.isSafeInteger(consent.expiresAt) && consent.expiresAt > nowMs;
  if (!validConsent) reasons.push("Нет действующего подтверждения, привязанного к этой задаче, проекту и контрольной сумме копии.");

  const validSandbox = !!sandbox && sandbox.available === true &&
    sandbox.isolationVerified === true;
  if (!validSandbox) reasons.push("Изоляция среды сборки не подтверждена.");

  return Object.freeze({
    allowed: reasons.length === 0,
    task: validTask ? task : null,
    networkAccess: false,
    executionStarted: false,
    reasons: Object.freeze(reasons)
  });
}

module.exports = {evaluateBuildPolicy, ALLOWED_TASKS};
