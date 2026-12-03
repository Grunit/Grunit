"use strict";

const path = require("node:path");
const ALLOWED_TASKS = new Set(["assembleDebug"]);
const MAX_AUTHORIZATION_LIFETIME_MS = 5 * 60 * 1000;

function isAbsolutePath(value) {
  return typeof value === "string" && (path.isAbsolute(value) || path.win32.isAbsolute(value));
}

function samePath(left, right) {
  const windowsPaths = path.win32.isAbsolute(left) && path.win32.isAbsolute(right);
  const api = windowsPaths ? path.win32 : path;
  const a = api.resolve(left);
  const b = api.resolve(right);
  return windowsPaths ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function evaluateBuildPolicy({task, snapshot, consent, sandbox, networkAccess = false, nowMs = Date.now()} = {}) {
  const reasons = [];
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) reasons.push("Некорректное системное время для проверки срока подтверждения.");
  const validTask = ALLOWED_TASKS.has(task);
  if (!validTask) reasons.push("Задача сборки не входит в разрешённый список.");
  if (networkAccess !== false) reasons.push("Сеть должна быть отключена по умолчанию.");

  const validSnapshot = !!snapshot && snapshot.detached === true &&
    snapshot.executionStarted === false &&
    snapshot.integrityVerified === true &&
    typeof snapshot.sha256 === "string" && /^[a-f0-9]{64}$/i.test(snapshot.sha256) &&
    isAbsolutePath(snapshot.source);
  if (!validSnapshot) reasons.push("Нет проверенной отдельной копии проекта с SHA-256, подтверждённой целостностью и исходным путём.");

  const validConsent = !!consent && consent.confirmed === true &&
    consent.task === task && validSnapshot &&
    consent.snapshotSha256 === snapshot.sha256 &&
    isAbsolutePath(consent.workspacePath) && samePath(consent.workspacePath, snapshot.source) &&
    typeof consent.authorizationId === "string" && consent.authorizationId.length >= 16 &&
    Number.isSafeInteger(consent.expiresAt) && consent.expiresAt > nowMs &&
    consent.expiresAt <= nowMs + MAX_AUTHORIZATION_LIFETIME_MS;
  if (!validConsent) reasons.push("Нет действующего подтверждения, привязанного к этой задаче, проекту и контрольной сумме копии.");

  const validSandbox = !!sandbox && sandbox.available === true && sandbox.isolationVerified === true;
  if (!validSandbox) reasons.push("Изоляция среды сборки не подтверждена.");

  return Object.freeze({
    allowed: reasons.length === 0,
    task: validTask ? task : null,
    networkAccess: false,
    executionStarted: false,
    reasons: Object.freeze(reasons)
  });
}

module.exports = {evaluateBuildPolicy, ALLOWED_TASKS, MAX_AUTHORIZATION_LIFETIME_MS};
