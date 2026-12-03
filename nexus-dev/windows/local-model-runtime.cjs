const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { StringDecoder } = require("node:string_decoder");

const LIMITS = Object.freeze({
  maxModelBytes: 10 * 1024 * 1024 * 1024,
  maxPromptChars: 12000,
  maxContext: 8192,
  maxOutputTokens: 2048,
  maxOutputBytes: 64 * 1024,
  maxTimeoutMs: 180000
});

async function inspectGgufModel(modelPath) {
  if (typeof modelPath !== "string" || !modelPath.trim()) {
    throw new Error("Путь к GGUF-модели не указан");
  }
  const absolutePath = path.resolve(modelPath);
  const before = await fs.lstat(absolutePath);
  if (!before.isFile() || before.isSymbolicLink()) {
    throw new Error("Модель должна быть обычным файлом, не ссылкой");
  }
  if (before.size < 8 || before.size > LIMITS.maxModelBytes) {
    throw new Error("Размер GGUF-модели вне допустимого диапазона");
  }
  const handle = await fs.open(absolutePath, "r");
  let header;
  try {
    header = Buffer.alloc(8);
    const { bytesRead } = await handle.read(header, 0, 8, 0);
    const after = await handle.stat();
    if (bytesRead !== 8 || before.dev !== after.dev || before.ino !== after.ino ||
        before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
      throw new Error("Файл модели изменился во время проверки");
    }
  } finally {
    await handle.close();
  }
  const version = header.readUInt32LE(4);
  if (header.toString("ascii", 0, 4) !== "GGUF" || version < 2 || version > 3) {
    throw new Error("Файл не прошёл проверку формата GGUF v2/v3");
  }
  return Object.freeze({
    path: absolutePath,
    name: path.basename(absolutePath),
    sizeBytes: before.size,
    version
  });
}

function boundedInteger(value, fallback, min, max, label) {
  const number = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new RangeError(label + " вне допустимого диапазона");
  }
  return number;
}

function createWindowsLlamaRuntime(config = {}, dependencies = {}) {
  const executable = String(config.executable || "llama-cli.exe");
  const executableName = path.basename(executable);
  if (!/^[A-Za-z0-9_. -]+$/.test(executableName) || executableName.includes("..")) {
    throw new Error("Некорректный исполняемый файл llama.cpp");
  }
  const contextSize = boundedInteger(config.contextSize, 4096, 512, LIMITS.maxContext, "Размер контекста");
  const outputTokens = boundedInteger(config.outputTokens, 512, 1, LIMITS.maxOutputTokens, "Лимит токенов");
  const timeoutMs = boundedInteger(config.timeoutMs, 120000, 1000, LIMITS.maxTimeoutMs, "Тайм-аут");
  const maxOutputBytes = boundedInteger(config.maxOutputBytes, LIMITS.maxOutputBytes, 256, LIMITS.maxOutputBytes, "Лимит вывода");
  const argsPrefix = config.argsPrefix === undefined ? [] : config.argsPrefix;
  if (!Array.isArray(argsPrefix) || argsPrefix.some(value => typeof value !== "string" || value.length > 1024)) {
    throw new Error("Некорректные аргументы запуска runtime");
  }
  const spawnProcess = dependencies.spawn || spawn;
  let model = null;
  let activeChild = null;
  let activeAbort = null;

  function runtimeEnvironment() {
    const runtimeDirectory = path.dirname(path.resolve(executable));
    const inheritedPath = process.env.PATH || "";
    return {
      PATH: runtimeDirectory + path.delimiter + inheritedPath,
      SystemRoot: process.env.SystemRoot || "C:\\\\Windows",
      TEMP: process.env.TEMP || "",
      TMP: process.env.TMP || "",
      USERPROFILE: process.env.USERPROFILE || ""
    };
  }

  async function verifyRuntimeStartup() {
    const runtimeDirectory = path.dirname(path.resolve(executable));
    const child = spawnProcess(executable, ["--version"], {
      shell: false,
      windowsHide: true,
      cwd: runtimeDirectory,
      stdio: ["ignore", "pipe", "pipe"],
      env: runtimeEnvironment()
    });
    return new Promise((resolve, reject) => {
      let settled = false;
      let stdout = "";
      let stderr = "";
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      };
      const timer = setTimeout(() => {
        try { child.kill(); } catch (_) { /* process may have exited */ }
        finish(new Error("llama.cpp не прошёл проверку запуска --version за 15 секунд"));
      }, 15000);
      timer.unref?.();
      child.stdout?.on("data", chunk => { stdout = (stdout + chunk.toString("utf8")).slice(-2048); });
      child.stderr?.on("data", chunk => { stderr = (stderr + chunk.toString("utf8")).slice(-2048); });
      child.on("error", error => finish(new Error("Не удалось запустить llama.cpp: " + error.message)));
      child.on("close", code => {
        if (code !== 0) {
          const detail = stderr.trim() || stdout.trim();
          finish(new Error("llama.cpp не запускается (код " + code + ")" + (detail ? ": " + detail : "") +
            ". Проверь комплект DLL рядом с llama-cli.exe."));
        } else finish();
      });
    });
  }

  async function loadModel() {
    if (activeChild) throw new Error("Нельзя сменить модель во время генерации");
    const inspectedModel = await inspectGgufModel(config.modelPath);
    await verifyRuntimeStartup();
    model = inspectedModel;
    return { ready: true, ...model };
  }

  function generate(prompt, options = {}) {
    if (!model) return Promise.reject(new Error("Сначала проверь GGUF-модель"));
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > LIMITS.maxPromptChars) {
      return Promise.reject(new RangeError("Запрос пустой или превышает лимит 12 000 символов"));
    }
    if (activeChild) return Promise.reject(new Error("Локальная модель уже выполняет задачу"));
    const signal = options.signal;
    if (signal?.aborted) return Promise.reject(new Error("Генерация отменена"));
    const maxTokens = boundedInteger(options.maxTokens, outputTokens, 1, outputTokens, "Лимит токенов");
    const args = [
      ...argsPrefix,
      "-m", model.path,
      "-c", String(contextSize),
      "-n", String(maxTokens),
      "--temp", "0.2",
      "--no-display-prompt",
      "--offline",
      "--simple-io",
      "-st",
      "-p", prompt
    ];

    return new Promise((resolve, reject) => {
      let settled = false;
      let timedOut = false;
      let cancelled = false;
      let outputLimitReached = false;
      let outputBytes = 0;
      const stdout = [];
      const stdoutDecoder = new StringDecoder("utf8");
      const stderr = [];
      const child = spawnProcess(executable, args, {
        shell: false,
        windowsHide: true,
        cwd: path.dirname(model.path),
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          PATH: process.env.PATH || "",
          SystemRoot: process.env.SystemRoot || "C:\\Windows",
          TEMP: process.env.TEMP || "",
          TMP: process.env.TMP || "",
          USERPROFILE: process.env.USERPROFILE || ""
        }
      });
      activeChild = child;

      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        activeChild = null;
        activeAbort = null;
        if (error) reject(error);
        else resolve(result);
      };
      const stop = (reason) => {
        if (settled) return;
        if (reason === "timeout") timedOut = true;
        else if (reason === "output-limit") outputLimitReached = true;
        else cancelled = true;
        try { child.kill(); } catch (_) { /* process may already have exited */ }
        const killTimer = setTimeout(() => {
          if (!settled) {
            try { child.kill("SIGKILL"); } catch (_) { /* process already exited */ }
          }
        }, 1500);
        killTimer.unref?.();
      };
      const abort = () => stop("cancel");
      activeAbort = abort;
      const timer = setTimeout(() => stop("timeout"), timeoutMs);
      timer.unref?.();
      signal?.addEventListener("abort", abort, { once: true });

      child.stdout?.on("data", chunk => {
        if (settled) return;
        const remaining = maxOutputBytes - outputBytes;
        if (remaining <= 0) return stop("output-limit");
        const part = Buffer.from(chunk).subarray(0, remaining);
        stdout.push(part);
        outputBytes += part.length;
        const decoded = stdoutDecoder.write(part);
        if (decoded && typeof options.onChunk === "function") {
          try { options.onChunk(decoded); } catch (_) { /* UI callbacks cannot break inference */ }
        }
        if (chunk.length > remaining) stop("output-limit");
      });
      child.stderr?.on("data", chunk => {
        const remaining = 4096 - Buffer.concat(stderr).length;
        if (remaining > 0) stderr.push(Buffer.from(chunk).subarray(0, remaining));
      });
      child.on("error", error => finish(error));
      child.on("close", (code, processSignal) => {
        const trailingText = stdoutDecoder.end();
        if (trailingText && typeof options.onChunk === "function") {
          try { options.onChunk(trailingText); } catch (_) { /* UI callbacks cannot break inference */ }
        }
        if (timedOut) return finish(new Error("Локальная модель превысила лимит времени"));
        if (cancelled) return finish(new Error("Генерация отменена"));
        if (outputLimitReached || outputBytes >= maxOutputBytes) return finish(new Error("Лимит вывода модели достигнут"));
        if (code !== 0) {
          const detail = Buffer.concat(stderr).toString("utf8").slice(0, 2000);
          return finish(new Error("llama.cpp завершился с кодом " + code + (detail ? ": " + detail : "")));
        }
        finish(null, {
          text: Buffer.concat(stdout).toString("utf8"),
          model: model.name,
          offline: true,
          networkAllowed: false,
          exitSignal: processSignal || null,
          outputBytes
        });
      });

    });
  }

  async function unloadModel() {
    if (activeChild && activeAbort) activeAbort();
    model = null;
    return { unloaded: true };
  }

  function getStatus() {
    return {
      runtime: "llama.cpp",
      ready: !!model,
      modelName: model?.name || null,
      offline: true,
      networkAllowed: false,
      generating: !!activeChild
    };
  }

  return Object.freeze({ loadModel, generate, unloadModel, getStatus });
}

module.exports = { LIMITS, inspectGgufModel, createWindowsLlamaRuntime };
