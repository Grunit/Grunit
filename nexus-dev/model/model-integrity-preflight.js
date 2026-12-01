const MAX_MODEL_BYTES = 64 * 1024 ** 3;
const CHUNK_BYTES = 4 * 1024 ** 2;
const SHA256_HEX = /^[a-f0-9]{64}$/i;

function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError("Model chunk must be bytes");
}

export function estimateModelResources(input = {}) {
  const fileBytes = Number(input.fileBytes);
  const availableRamBytes = Number(input.availableRamBytes);
  const availableStorageBytes = Number(input.availableStorageBytes);
  const result = { status: "unknown", estimatedRamBytes: null, requiredStorageBytes: null, reasons: [] };
  if (!Number.isFinite(fileBytes) || fileBytes <= 0 || fileBytes > MAX_MODEL_BYTES) {
    result.reasons.push("Model file size is missing or outside supported safety limits");
    return result;
  }
  // Conservative heuristic only: actual memory depends on architecture, context, runtime and offloading.
  const ramMultiplier = Number.isFinite(input.ramMultiplier) ? Math.min(4, Math.max(1.2, input.ramMultiplier)) : 1.8;
  const storageMultiplier = 1.05;
  result.estimatedRamBytes = Math.ceil(fileBytes * ramMultiplier);
  result.requiredStorageBytes = Math.ceil(fileBytes * storageMultiplier);
  if (!Number.isFinite(availableRamBytes) || !Number.isFinite(availableStorageBytes)) {
    result.reasons.push("Device memory/storage measurements are incomplete");
    return result;
  }
  if (availableStorageBytes < result.requiredStorageBytes) result.reasons.push("Insufficient free storage for model and temporary overhead");
  if (availableRamBytes < result.estimatedRamBytes) result.reasons.push("Available RAM is below the conservative model estimate");
  result.status = result.reasons.length ? "not-recommended" : "candidate";
  return result;
}

export async function verifyModelSha256(input = {}) {
  const expected = String(input.expectedSha256 ?? "").trim();
  if (!SHA256_HEX.test(expected)) throw new Error("Expected SHA-256 must be 64 hexadecimal characters");
  const size = Number(input.fileSize);
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_MODEL_BYTES) throw new Error("Model file size is invalid or exceeds the safety limit");
  if (!input.chunks || typeof input.chunks[Symbol.asyncIterator] !== "function") throw new Error("Model chunks must be an async iterable");
  if (!input.hashFactory || typeof input.hashFactory.create !== "function") throw new Error("A streaming SHA-256 provider is required");
  const hasher = await input.hashFactory.create("SHA-256");
  if (!hasher || typeof hasher.update !== "function" || typeof hasher.digest !== "function") throw new Error("Hash provider must implement update and digest");
  let bytesProcessed = 0;
  try {
    for await (const chunkValue of input.chunks) {
      if (input.signal?.aborted) throw new Error("Verification cancelled");
      const chunk = bytesOf(chunkValue);
      if (chunk.byteLength > CHUNK_BYTES) throw new Error("Model chunk exceeds the configured chunk size");
      bytesProcessed += chunk.byteLength;
      if (bytesProcessed > size) throw new Error("Received more bytes than declared model size");
      await hasher.update(chunk);
      if (typeof input.onProgress === "function") input.onProgress({ bytesProcessed, totalBytes: size });
    }
    if (bytesProcessed !== size) throw new Error("Downloaded model size does not match declared size");
    const digest = String(await hasher.digest()).toLowerCase();
    if (!SHA256_HEX.test(digest)) throw new Error("Hash provider returned an invalid SHA-256 digest");
    return { valid: digest === expected.toLowerCase(), algorithm: "SHA-256", expected: expected.toLowerCase(), actual: digest, bytesProcessed };
  } finally {
    if (typeof hasher.destroy === "function") await hasher.destroy();
  }
}

export function getModelIntegrityLimits() {
  return { maxModelBytes: MAX_MODEL_BYTES, maxChunkBytes: CHUNK_BYTES, algorithm: "SHA-256" };
}
