const HEADER_BYTES = 24;
const MAX_TENSORS = 1_000_000n;
const MAX_METADATA_ENTRIES = 1_000_000n;
const SUPPORTED_VERSIONS = new Set([2, 3]);

function asBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError("GGUF header must be supplied as bytes");
}

export function inspectGgufHeader(input, options = {}) {
  const bytes = asBytes(input);
  const fileSize = Number.isFinite(options.fileSize) ? options.fileSize : bytes.byteLength;
  const result = { valid: false, format: "GGUF", fileSize, version: null, tensorCount: null, metadataCount: null, errors: [], warnings: [] };
  if (fileSize < HEADER_BYTES || bytes.byteLength < HEADER_BYTES) {
    result.errors.push("File is too small to contain a complete GGUF header");
    return result;
  }
  if (bytes[0] !== 0x47 || bytes[1] !== 0x47 || bytes[2] !== 0x55 || bytes[3] !== 0x46) {
    result.errors.push("Invalid GGUF magic; expected GGUF");
    return result;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4, true);
  const tensorCount = view.getBigUint64(8, true);
  const metadataCount = view.getBigUint64(16, true);
  result.version = version;
  result.tensorCount = tensorCount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(tensorCount) : tensorCount.toString();
  result.metadataCount = metadataCount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(metadataCount) : metadataCount.toString();

  if (!SUPPORTED_VERSIONS.has(version)) result.errors.push(`Unsupported GGUF version: ${version}`);
  if (tensorCount === 0n || tensorCount > MAX_TENSORS) result.errors.push("Tensor count is outside safe validation limits");
  if (metadataCount > MAX_METADATA_ENTRIES) result.errors.push("Metadata entry count is outside safe validation limits");
  if (fileSize < bytes.byteLength) result.errors.push("Declared file size is smaller than supplied header buffer");
  if (fileSize > 0 && fileSize < HEADER_BYTES) result.errors.push("Invalid file size");
  if (tensorCount > 100_000n) result.warnings.push("Large tensor count; loading may require substantial memory");
  if (fileSize > 8 * 1024 ** 3) result.warnings.push("Model file exceeds 8 GiB; verify available device storage and RAM");

  result.valid = result.errors.length === 0;
  return result;
}

export function getGgufPreflightLimits() {
  return { minimumHeaderBytes: HEADER_BYTES, supportedVersions: [...SUPPORTED_VERSIONS], maxTensorCount: MAX_TENSORS.toString(), maxMetadataEntries: MAX_METADATA_ENTRIES.toString() };
}
