"use strict";

const ALLOWED_TASKS = new Set(["assembleDebug"]);

function evaluateBuildPolicy({task, snapshot, consent, sandbox, networkAccess = false} = {}) {
  const reasons = [];
  if (!ALLOWED_TASKS.has(task)) reasons.push("Задача сборки не входит в разрешённый список.");
  if (consent !== true) reasons.push("Нет одноразового подтверждения именно этой сборки.");
  if (networkAccess !== false) reasons.push("Сеть должна быть отключена по умолчанию.");
  if (!snapshot || snapshot.detached !== true || snapshot.executionStarted !== false ||
      typeof snapshot.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(snapshot.sha256)) {
    reasons.push("Нет проверенной отдельной копии проекта с SHA-256.");
  }
  if (!sandbox || sandbox.available !== true || sandbox.isolationVerified !== true) {
    reasons.push("Изоляция среды сборки не подтверждена.");
  }
  return Object.freeze({
    allowed: reasons.length === 0,
    task: ALLOWED_TASKS.has(task) ? task : null,
    networkAccess: false,
    executionStarted: false,
    reasons: Object.freeze(reasons)
  });
}

module.exports = {evaluateBuildPolicy, ALLOWED_TASKS};
