// Deterministic build-session state machine for the future in-app Gradle runner.
// This module models lifecycle only; it does not execute Gradle or claim an APK exists.
const MAX_LOG_CHARS = 100000;
const STATES = Object.freeze(["idle", "preparing", "running", "verifying", "succeeded", "failed", "cancelled"]);
const TERMINAL = new Set(["succeeded", "failed", "cancelled"]);
const ALLOWED = Object.freeze({
  idle: new Set(["preparing"]),
  preparing: new Set(["running", "failed", "cancelled"]),
  running: new Set(["verifying", "failed", "cancelled"]),
  verifying: new Set(["succeeded", "failed"]),
  succeeded: new Set(), failed: new Set(), cancelled: new Set()
});

export function createBuildSession(input = {}) {
  const id = String(input.id ?? "").trim();
  if (!id || id.length > 128) throw new Error("Build session requires an id (1–128 characters)");
  return Object.freeze({
    id,
    state: "idle",
    progress: 0,
    phase: "queued",
    log: "",
    logTruncated: false,
    artifact: null,
    failure: null,
    updatedAt: Number.isFinite(input.now) ? input.now : 0
  });
}

export function transitionBuildSession(session, nextState, input = {}) {
  if (!session || !STATES.includes(session.state)) throw new Error("Invalid build session");
  if (!ALLOWED[session.state].has(nextState)) throw new Error(`Invalid build transition: ${session.state} -> ${nextState}`);
  const next = { ...session, state: nextState, updatedAt: Number.isFinite(input.now) ? input.now : session.updatedAt };
  if (nextState === "preparing") { next.phase = "preparing workspace"; next.progress = Math.max(session.progress, 2); }
  if (nextState === "running") { next.phase = "Gradle build"; next.progress = Math.max(session.progress, 5); }
  if (nextState === "verifying") { next.phase = "verifying APK"; next.progress = Math.max(session.progress, 90); }
  if (nextState === "succeeded") {
    const artifact = String(input.artifact ?? "").trim();
    if (!artifact) throw new Error("A verified artifact reference is required for success");
    next.phase = "complete"; next.progress = 100; next.artifact = artifact; next.failure = null;
  }
  if (nextState === "failed") {
    next.phase = "failed"; next.failure = String(input.reason ?? "Build failed").slice(0, 1000); next.artifact = null;
  }
  if (nextState === "cancelled") { next.phase = "cancelled"; next.failure = "Cancelled by user"; next.artifact = null; }
  return Object.freeze(next);
}

export function updateBuildProgress(session, input = {}) {
  if (!session || session.state !== "running") throw new Error("Progress can only be updated while the build is running");
  const progress = Number(input.progress);
  if (!Number.isFinite(progress) || progress < session.progress || progress > 89) throw new Error("Build progress must be monotonic and between current progress and 89");
  const phase = String(input.phase ?? session.phase).trim().slice(0, 80);
  return Object.freeze({ ...session, progress, phase: phase || session.phase, updatedAt: Number.isFinite(input.now) ? input.now : session.updatedAt });
}

export function appendBuildLog(session, chunk) {
  if (!session || TERMINAL.has(session.state)) throw new Error("Cannot append to a terminal build session");
  const combined = session.log + String(chunk ?? "");
  const truncated = combined.length > MAX_LOG_CHARS;
  const log = truncated ? combined.slice(-MAX_LOG_CHARS) : combined;
  return Object.freeze({ ...session, log, logTruncated: session.logTruncated || truncated });
}

export const BUILD_SESSION_LIMITS = Object.freeze({ maxLogChars: MAX_LOG_CHARS, maxFailureChars: 1000, maxPhaseChars: 80, maxProgressBeforeVerification: 89 });
