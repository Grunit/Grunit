// Safe host-injected command runner. No shell is created here.
const DEFAULT_LIMITS = Object.freeze({ timeoutMs: 120000, outputBytes: 20000, maxArgs: 64 });
const ALLOWED = new Set(["node","npm","npx","python","python3","pytest","git","gradle","./gradlew"]);

export function validateCommand(spec, limits = DEFAULT_LIMITS) {
  if (!spec || typeof spec !== "object") throw new TypeError("Command spec required");
  const executable = String(spec.executable || "");
  if (!ALLOWED.has(executable)) throw new Error("Executable is not allowlisted");
  if (!Array.isArray(spec.args) || spec.args.length > limits.maxArgs) throw new Error("Invalid arguments");
  const args = spec.args.map(x => {
    if (typeof x !== "string" || x.length > 2000 || /[\0]/.test(x)) throw new Error("Invalid argument");
    return x;
  });
  const timeoutMs = Number(spec.timeoutMs ?? limits.timeoutMs);
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > limits.timeoutMs) throw new Error("Timeout out of bounds");
  return Object.freeze({ executable, args, timeoutMs, cwd: spec.cwd || "." });
}

export function createCommandRunner({ hostRun, approval, limits = DEFAULT_LIMITS } = {}) {
  if (typeof hostRun !== "function" || typeof approval !== "function") throw new TypeError("Host runner and approval required");
  const effectiveLimits = Object.freeze({...DEFAULT_LIMITS,...limits});
  return async spec => {
    const command = validateCommand(spec, effectiveLimits);
    if (!await approval(command)) return Object.freeze({ status: "denied" });
    // Host must enforce OS sandboxing, timeout, cwd containment and output caps.
    const result = await hostRun(command, { outputBytes: effectiveLimits.outputBytes });
    if (!result || !Number.isInteger(result.exitCode)) throw new Error("Malformed host result");
    return Object.freeze({ status: result.exitCode === 0 ? "passed" : "failed", exitCode: result.exitCode,
      stdout: String(result.stdout || "").slice(0, effectiveLimits.outputBytes), stderr: String(result.stderr || "").slice(0, effectiveLimits.outputBytes) });
  };
}
