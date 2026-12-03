const fs = require("node:fs/promises");
const {createReadStream} = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MODELS = Object.freeze({
  fast: {
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
    file: "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
    minFree: 1350 * 1024 ** 2
  },
  balanced: {
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/main/qwen2.5-coder-3b-instruct-q4_k_m.gguf",
    file: "qwen2.5-coder-3b-instruct-q4_k_m.gguf",
    minFree: 2500 * 1024 ** 2
  },
  pro: {
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf",
    file: "qwen2.5-coder-7b-instruct-q4_k_m.gguf",
    minFree: 5200 * 1024 ** 2
  }
});
const MIN_MODEL_BYTES = 100 * 1024 ** 2;
const MAX_MODEL_BYTES = 10 * 1024 ** 3;

async function inspectGguf(file) {
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size < MIN_MODEL_BYTES || stat.size > MAX_MODEL_BYTES) {
    throw new Error("Размер GGUF-файла вне допустимого диапазона");
  }
  const handle = await fs.open(file, "r");
  try {
    const header = Buffer.alloc(8);
    const {bytesRead} = await handle.read(header, 0, 8, 0);
    const version = header.readUInt32LE(4);
    if (bytesRead !== 8 || header.toString("ascii", 0, 4) !== "GGUF" || version < 2 || version > 3) {
      throw new Error("Файл не прошёл проверку формата GGUF v2/v3");
    }
  } finally {
    await handle.close();
  }
  return stat;
}

function createModelDownloader({directory, fetchImpl = globalThis.fetch, onProgress = () => {}} = {}) {
  if (typeof directory !== "string" || !path.isAbsolute(directory)) throw new Error("Каталог моделей должен быть абсолютным");
  if (typeof fetchImpl !== "function") throw new Error("Загрузка по HTTPS недоступна");
  let controller = null;
  let active = false;

  async function download(modelId) {
    const model = MODELS[modelId];
    if (!model) throw new Error("Неизвестный профиль GGUF-модели");
    if (active) throw new Error("Загрузка GGUF уже выполняется");
    active = true;
    controller = new AbortController();
    const signal = controller.signal;
    const target = path.join(directory, model.file);
    const partial = target + ".part";
    const backup = target + ".bak";
    const publish = (state, percent, received, total, message) => {
      try { onProgress({state, percent, received, total, message}); } catch (_) {}
    };
    try {
      await fs.mkdir(directory, {recursive: true});
      try {
        const existing = await inspectGguf(target);
        publish("complete", 100, existing.size, existing.size, "Модель уже установлена; повторная загрузка не требуется.");
        return {path: target, name: model.file, size: existing.size, alreadyInstalled: true};
      } catch (error) {
        if (error && error.code !== "ENOENT") {
          try { await fs.unlink(target); } catch (unlinkError) { if (unlinkError.code !== "ENOENT") throw unlinkError; }
        }
      }
      try {
        const backupStat = await inspectGguf(backup);
        await fs.rename(backup, target);
        publish("complete", 100, backupStat.size, backupStat.size, "Восстановлена ранее установленная модель.");
        return {path: target, name: model.file, size: backupStat.size, recovered: true};
      } catch (error) {
        if (error && error.code !== "ENOENT") {
          try { await fs.unlink(backup); } catch (unlinkError) { if (unlinkError.code !== "ENOENT") throw unlinkError; }
        }
      }
      const statfs = await fs.statfs(directory);
      const freeBytes = Number(statfs.bavail) * Number(statfs.bsize);
      const currentPart = await fs.stat(partial).catch(error => error.code === "ENOENT" ? null : Promise.reject(error));
      let offset = currentPart?.size || 0;
      if (offset > MAX_MODEL_BYTES) { await fs.unlink(partial); offset = 0; }
      const required = Math.max(64 * 1024 ** 2, model.minFree - Math.min(model.minFree, offset));
      if (freeBytes < required) throw new Error("Недостаточно свободного места для GGUF-модели и резерва 64 МБ");
      publish("connecting", 0, offset, 0, offset ? "Продолжаю ранее прерванную загрузку…" : "Подключаюсь к Hugging Face…");
      const headers = { "User-Agent": "NEXUS-DEV-Windows/0.1", "Accept": "application/octet-stream" };
      if (offset) headers.Range = "bytes=" + offset + "-";
      let response = await fetchImpl(model.url, {method: "GET", headers, redirect: "follow", signal});
      let append = offset > 0 && response.status === 206;
      if (append) {
        const range = response.headers.get("content-range") || "";
        if (!range.startsWith("bytes " + offset + "-")) throw new Error("Сервер возобновил загрузку с неверного смещения");
      } else if (offset && response.status === 200) {
        offset = 0;
      } else if (response.status !== 200) {
        throw new Error("Сервер модели ответил HTTP " + response.status);
      }
      if (!response.body) throw new Error("Сервер не передал тело GGUF-файла");
      const responseLength = Number(response.headers.get("content-length") || 0);
      const total = append && responseLength ? offset + responseLength : responseLength;
      if (total > MAX_MODEL_BYTES || (total > 0 && total < MIN_MODEL_BYTES)) throw new Error("Неожиданный размер GGUF-файла");
      const available = await fs.statfs(directory);
      const availableBytes = Number(available.bavail) * Number(available.bsize);
      if (total && availableBytes < Math.max(0, total - offset) + 64 * 1024 ** 2) throw new Error("Недостаточно места для завершения загрузки");
      const digest = crypto.createHash("sha256");
      if (append) {
        let hashed = 0;
        for await (const chunk of createReadStream(partial)) {
          hashed += chunk.length;
          digest.update(chunk);
        }
        if (hashed !== offset) throw new Error("Временный GGUF-файл изменился перед продолжением");
      }
      let received = offset;
      let lastPublish = 0;
      const transferStartedAt = Date.now();
      let lastRateSampleAt = transferStartedAt;
      let lastRateSampleBytes = received;
      let smoothedBytesPerSecond = 0;
      const handle = await fs.open(partial, append ? "a" : "w");
      try {
        const reader = response.body.getReader();
        while (true) {
          if (signal.aborted) throw new Error("Загрузка отменена");
          const {done, value} = await reader.read();
          if (done) break;
          const chunk = Buffer.from(value);
          received += chunk.length;
          if (received > MAX_MODEL_BYTES) throw new Error("GGUF-файл превышает лимит 10 ГБ");
          digest.update(chunk);
          await handle.write(chunk);
          const now = Date.now();
          if (now - lastPublish >= 700) {
            const sampleSeconds = Math.max(0.001, (now - lastRateSampleAt) / 1000);
            const instantRate = (received - lastRateSampleBytes) / sampleSeconds;
            smoothedBytesPerSecond = smoothedBytesPerSecond ? smoothedBytesPerSecond * 0.65 + instantRate * 0.35 : instantRate;
            lastRateSampleAt = now;
            lastRateSampleBytes = received;
            const percent = total ? Math.min(99, Math.floor(received * 100 / total)) : 0;
            const speed = smoothedBytesPerSecond > 0 ? (smoothedBytesPerSecond / 1024 ** 2).toFixed(1) + " МБ/с" : "расчёт скорости…";
            const remainingSeconds = total && smoothedBytesPerSecond > 0 ? Math.ceil((total - received) / smoothedBytesPerSecond) : null;
            const eta = remainingSeconds === null ? "" : " · осталось " + Math.floor(remainingSeconds / 60) + " мин " + (remainingSeconds % 60) + " с";
            const message = percent + "% · " + (received / 1024 ** 3).toFixed(2) + " из " + (total ? (total / 1024 ** 3).toFixed(2) + " ГБ" : "неизвестного объёма") + " · " + speed + eta;
            publish("downloading", percent, received, total, message);
            lastPublish = now;
          }
        }
        await handle.sync();
      } finally {
        await handle.close();
      }
      if (received < MIN_MODEL_BYTES || (total && received !== total)) throw new Error("Загрузка неполная: " + received + " из " + total + " байт");
      await inspectGguf(partial);
      const sha256 = digest.digest("hex");
      await fs.unlink(backup).catch(error => { if (error.code !== "ENOENT") throw error; });
      const previous = await fs.stat(target).then(() => true, error => error.code === "ENOENT" ? false : Promise.reject(error));
      if (previous) await fs.rename(target, backup);
      try {
        await fs.rename(partial, target);
      } catch (error) {
        if (previous) await fs.rename(backup, target).catch(() => {});
        throw error;
      }
      if (previous) await fs.unlink(backup).catch(() => {});
      publish("complete", 100, received, total || received, "GGUF скачан и проверен. SHA-256: " + sha256);
      return {path: target, name: model.file, size: received, sha256};
    } catch (error) {
      const saved = await fs.stat(partial).then(stat => stat.size, () => 0);
      if (signal.aborted) publish("cancelled", 0, saved, 0, saved ? "Загрузка приостановлена. Сохранено " + (saved / 1024 ** 2).toFixed(0) + " МБ; повторная попытка продолжит её." : "Загрузка отменена.");
      else publish("error", 0, saved, 0, "Не удалось скачать GGUF: " + error.message + (saved ? ". Частичный файл сохранён для продолжения." : ""));
      throw error;
    } finally {
      active = false;
      controller = null;
    }
  }

  function cancel() {
    if (!controller) return false;
    controller.abort();
    return true;
  }
  return Object.freeze({download, cancel, getStatus: () => ({active})});
}

module.exports = {MODELS, createModelDownloader, inspectGguf};
