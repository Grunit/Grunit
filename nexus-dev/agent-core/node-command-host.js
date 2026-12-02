import {spawn} from "node:child_process";
import path from "node:path";

const ALLOWED = new Set(["node", "npm", "npx", "python", "python3", "pytest", "git", "gradle", "./gradlew"]);
const DENIED = /\b(rm\s+-rf|sudo|shutdown|reboot|mkfs|dd\s+if=|curl\s+.*\|\s*(sh|bash)|wget\s+.*\|\s*(sh|bash))\b/i;

export function createNodeCommandHost(workspaceRoot, {
  timeoutMs = 120000,
  outputBytes = 20000,
  authorizeCommand = async () => false
} = {}) {
  if (!workspaceRoot) throw new TypeError("workspace root required");
  if (typeof authorizeCommand !== "function") throw new TypeError("authorizeCommand must be a function");
  const root = path.resolve(workspaceRoot);

  async function run(command, {outputBytes: cap = outputBytes} = {}) {
    if (!command || !ALLOWED.has(command.executable)) throw new Error("Executable denied");
    if (!Array.isArray(command.args) || command.args.some(arg => typeof arg !== "string" || arg.includes("\0"))) {
      throw new Error("Invalid arguments");
    }
    if (command.args.some(arg => DENIED.test(arg))) throw new Error("Dangerous command pattern denied");

    // Approval is supplied by the trusted host UI, never inferred from the command payload.
    const request = Object.freeze({
      executable: command.executable,
      args: Object.freeze([...command.args]),
      cwd: root,
      timeoutMs: Math.max(1, Math.min(timeoutMs, command.timeoutMs || timeoutMs))
    });
    if (await authorizeCommand(request) !== true) throw new Error("Command not approved");

    const limit = Math.max(1, Math.min(outputBytes, cap));
    return await new Promise((resolve, reject) => {
      const child = spawn(request.executable, request.args, {
        cwd: request.cwd,
        shell: false,
        windowsHide: true,
        env: {
          PATH: process.env.PATH || "",
          HOME: process.env.HOME || "",
          TMPDIR: process.env.TMPDIR || "/tmp"
        }
      });
      let stdout = "";
      let stderr = "";
      let bytes = 0;
      let timedOut = false;
      let closed = false;
      const collect = (stream, target) => stream.on("data", chunk => {
        if (bytes >= limit) return;
        const kept = chunk.subarray(0, limit - bytes);
        let decoded = kept.toString("utf8");
        while (decoded && Buffer.byteLength(decoded) > kept.length) decoded = decoded.slice(0, -1);
        target(decoded);
        bytes += kept.length;
      });
      collect(child.stdout, value => { stdout += value; });
      collect(child.stderr, value => { stderr += value; });
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
        setTimeout(() => { if (!closed) child.kill("SIGKILL"); }, 1000);
      }, request.timeoutMs);
      child.on("error", error => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("close", (exitCode, signal) => {
        closed = true;
        clearTimeout(timer);
        resolve({exitCode: timedOut ? 124 : (exitCode ?? 1), signal, timedOut, stdout, stderr});
      });
    });
  }

  return Object.freeze({run, root});
}
