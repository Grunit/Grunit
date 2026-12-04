/**
 * Docker-backed offline Android build adapter for NEXUS DEV.
 *
 * Generated Gradle scripts execute inside a disposable Linux container, not
 * in the desktop process. Requires Docker Desktop in Linux-container mode and
 * a preloaded builder image containing JDK, Android SDK, Gradle and offline
 * dependency caches. This is a defense-in-depth boundary, not a VM guarantee.
 */
"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const DEFAULT_IMAGE = "nexus-android-builder:offline";
const APK_RELATIVE_PATH = path.posix.join("app", "build", "outputs", "apk", "debug", "app-debug.apk");
const MAX_LOG_BYTES = 256 * 1024;

function validateImageName(value) {
  const image = String(value || DEFAULT_IMAGE);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/:@-]{0,180}$/.test(image)) {
    throw new TypeError("Invalid Android builder image name");
  }
  return image;
}

function dockerPath(value) {
  // Docker Desktop accepts forward slashes for Windows bind-mount sources.
  return path.resolve(value).replace(/\\/g, "/");
}

function appendBounded(current, chunk, limit = MAX_LOG_BYTES) {
  const next = current + chunk.toString("utf8");
  if (Buffer.byteLength(next, "utf8") <= limit) return next;
  const bytes = Buffer.from(next, "utf8");
  return bytes.subarray(bytes.length - limit).toString("utf8");
}

function runProcess(command, args, options = {}) {
  const timeoutMs = options.timeoutMs || 10 * 60 * 1000;
  const maxLogBytes = options.maxLogBytes || MAX_LOG_BYTES;
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let child;
    try {
      child = spawn(command, args, {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: options.env || process.env
      });
    } catch (error) {
      reject(error);
      return;
    }
    const finish = (error, code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve({ exitCode: code, stdout, stderr, timedOut });
    };
    child.stdout.on("data", chunk => { stdout = appendBounded(stdout, chunk, maxLogBytes); });
    child.stderr.on("data", chunk => { stderr = appendBounded(stderr, chunk, maxLogBytes); });
    child.on("error", error => finish(error));
    child.on("close", code => finish(null, code));
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill("SIGTERM"); } catch (_) {}
      const hardStop = setTimeout(() => {
        try { child.kill("SIGKILL"); } catch (_) {}
      }, 5000);
      if (hardStop.unref) hardStop.unref();
    }, timeoutMs);
    if (timer.unref) timer.unref();
  });
}

async function writeProjectFiles(projectDir, files) {
  for (const [relative, source] of Object.entries(files)) {
    if (typeof relative !== "string" || !relative || relative.startsWith("/") ||
        relative.includes("\\") || relative.split("/").some(part => !part || part === "." || part === "..")) {
      throw new Error("Unsafe project path rejected: " + String(relative));
    }
    if (typeof source !== "string") throw new TypeError("Project files must contain UTF-8 text");
    const destination = path.join(projectDir, ...relative.split("/"));
    const parent = path.dirname(destination);
    await fs.mkdir(parent, { recursive: true });
    const realParent = await fs.realpath(parent);
    const projectRoot = await fs.realpath(projectDir);
    const relativeParent = path.relative(projectRoot, realParent);
    if (relativeParent === ".." || relativeParent.startsWith(".." + path.sep) || path.isAbsolute(relativeParent)) {
      throw new Error("Project path escaped temporary workspace");
    }
    await fs.writeFile(destination, source, { encoding: "utf8", flag: "wx" });
  }
}

function createDockerSandboxAdapter(options = {}) {
  const docker = options.dockerPath || "docker";
  const image = validateImageName(options.image || process.env.NEXUS_ANDROID_BUILDER_IMAGE || DEFAULT_IMAGE);
  const spawnProcess = options.runProcess || runProcess;
  const temp = options.tempDir || os.tmpdir();

  return {
    isolated: true,
    networkAccess: false,

    async buildAndroidProject(input) {
      if (!input || !input.files || !input.limits || input.limits.networkAccess !== false) {
        throw new TypeError("Invalid isolated build request");
      }
      const timeoutMs = input.limits.timeoutMs || 10 * 60 * 1000;
      const maxApkBytes = input.limits.maxApkBytes || 300 * 1024 * 1024;
      const maxLogBytes = input.limits.maxLogBytes || MAX_LOG_BYTES;
      const projectDir = await fs.mkdtemp(path.join(temp, "nexus-build-"));
      let logs = "";
      try {
        await writeProjectFiles(projectDir, input.files);

        const inspect = await spawnProcess(docker, ["image", "inspect", image], {
          timeoutMs: 15000, maxLogBytes
        });
        if (inspect.exitCode !== 0) {
          throw new Error("Не найден локальный образ " + image +
            ". Сборка требует заранее установленного офлайн-образа NEXUS Android Builder. " +
            String(inspect.stderr || inspect.stdout || "").slice(-3000));
        }

        const mountSource = dockerPath(projectDir);
        const runArgs = [
          "run", "--rm", "--pull=never",
          "--network=none",
          "--read-only",
          "--cap-drop=ALL",
          "--security-opt=no-new-privileges:true",
          "--pids-limit=128",
          "--memory=4g",
          "--cpus=2",
          "--tmpfs", "/tmp:rw,nosuid,size=2g",
          "--mount", "type=bind,source=" + mountSource + ",target=/workspace",
          "--workdir", "/workspace",
          "--env", "GRADLE_USER_HOME=/tmp/gradle-home",
          "--env", "HOME=/tmp/home",
          "--env", "ANDROID_USER_HOME=/tmp/android-home",
          "--entrypoint", "sh",
          image,
          "-lc",
          "mkdir -p /tmp/gradle-home /tmp/home /tmp/android-home && " +
          "if [ -d /opt/nexus-gradle-cache ]; then cp -a /opt/nexus-gradle-cache/. /tmp/gradle-home/; fi && " +
          "gradle --no-daemon --offline assembleDebug"
        ];

        const built = await spawnProcess(docker, runArgs, { timeoutMs, maxLogBytes });
        logs = String(built.stdout || "") + "\n" + String(built.stderr || "");
        if (built.timedOut) {
          return { exitCode: 124, logs: logs + "\nСборка остановлена по тайм-ауту." };
        }
        if (built.exitCode !== 0) {
          return { exitCode: Number.isInteger(built.exitCode) ? built.exitCode : 1, logs };
        }

        const apkPath = path.join(projectDir, ...APK_RELATIVE_PATH.split("/"));
        const stat = await fs.lstat(apkPath).catch(() => null);
        if (!stat || !stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1 ||
            stat.size < 4 || stat.size > maxApkBytes) {
          return { exitCode: 1, logs: logs + "\nAPK не найден, является ссылкой или превышает допустимый размер." };
        }
        const realApkPath = await fs.realpath(apkPath);
        const relativeApkPath = path.relative(await fs.realpath(projectDir), realApkPath);
        if (relativeApkPath === ".." || relativeApkPath.startsWith(".." + path.sep) || path.isAbsolute(relativeApkPath)) {
          return { exitCode: 1, logs: logs + "\nAPK указывает за пределы временного проекта." };
        }
        const apk = await fs.readFile(realApkPath);
        if (apk[0] !== 0x50 || apk[1] !== 0x4b) {
          return { exitCode: 1, logs: logs + "\nРезультат сборки не является ZIP/APK." };
        }
        return { exitCode: 0, apkBase64: apk.toString("base64"), logs };
      } finally {
        await fs.rm(projectDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  };
}

module.exports = {
  DEFAULT_IMAGE,
  APK_RELATIVE_PATH,
  validateImageName,
  dockerPath,
  writeProjectFiles,
  createDockerSandboxAdapter
};
