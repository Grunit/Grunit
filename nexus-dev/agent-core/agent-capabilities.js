/**
 * NEXUS DEV capability gate: host must enforce permissions too.
 * This module authorizes declared tool requests; it does not execute them.
 */
const DEFAULT_CAPABILITIES = Object.freeze({
  read: { risk: "low", approval: false },
  searchFiles: { risk: "low", approval: false },
  write: { risk: "medium", approval: true },
  edit: { risk: "medium", approval: true },
  delete: { risk: "high", approval: true },
  terminal: { risk: "high", approval: true },
  network: { risk: "high", approval: true },
  installDependency: { risk: "high", approval: true },
});

const VALID_CAPS = new Set(Object.keys(DEFAULT_CAPABILITIES));
function normalizeRequest(request) {
  if (!request || typeof request !== "object" || Array.isArray(request)) return null;
  if (typeof request.capability !== "string" || !VALID_CAPS.has(request.capability)) return null;
  const scope = typeof request.scope === "string" ? request.scope.trim() : "";
  if (!scope || scope.length > 500 || scope.includes("\\0")) return null;
  return { capability: request.capability, scope, reason: typeof request.reason === "string" ? request.reason.slice(0, 500) : "" };
}
export function evaluateCapability(request, grants = [], approval = {}) {
  const normalized = normalizeRequest(request);
  if (!normalized) return { allowed: false, code: "INVALID_REQUEST", requiresApproval: false };
  const policy = DEFAULT_CAPABILITIES[normalized.capability];
  const grant = grants.find(g => g && g.capability === normalized.capability && typeof g.scope === "string" && g.scope === normalized.scope);
  if (!grant) return { allowed: false, code: "NO_GRANT", requiresApproval: policy.approval, request: normalized };
  if (policy.approval && approval.approved !== true) {
    return { allowed: false, code: "APPROVAL_REQUIRED", requiresApproval: true, request: normalized };
  }
  return { allowed: true, code: "AUTHORIZED", requiresApproval: false, request: normalized };
}
export function listCapabilities() {
  return Object.entries(DEFAULT_CAPABILITIES).map(([id, meta]) => ({ id, ...meta }));
}
