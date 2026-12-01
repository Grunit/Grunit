import test from "node:test";
import assert from "node:assert/strict";
import { inspectGgufHeader, getGgufPreflightLimits } from "./gguf-preflight-validator.js";

function header({ magic = "GGUF", version = 3, tensors = 128n, metadata = 24n } = {}) {
  const bytes = new Uint8Array(24);
  for (let i = 0; i < 4; i++) bytes[i] = magic.charCodeAt(i) || 0;
  const view = new DataView(bytes.buffer);
  view.setUint32(4, version, true);
  view.setBigUint64(8, tensors, true);
  view.setBigUint64(16, metadata, true);
  return bytes;
}

test("accepts a structurally valid GGUF v3 header", () => {
  const result = inspectGgufHeader(header());
  assert.equal(result.valid, true);
  assert.equal(result.version, 3);
  assert.equal(result.tensorCount, 128);
  assert.equal(result.metadataCount, 24);
});

test("rejects short buffers and invalid magic", () => {
  assert.equal(inspectGgufHeader(new Uint8Array(10)).valid, false);
  assert.match(inspectGgufHeader(header({ magic: "NOPE" })).errors[0], /magic/i);
});

test("rejects unsupported versions and unsafe counts", () => {
  assert.match(inspectGgufHeader(header({ version: 99 })).errors[0], /version/i);
  assert.match(inspectGgufHeader(header({ tensors: 0n })).errors[0], /Tensor count/i);
  assert.match(inspectGgufHeader(header({ metadata: 1_000_001n })).errors[0], /Metadata/i);
});

test("accepts ArrayBuffer views with offsets", () => {
  const source = new Uint8Array(40);
  source.set(header(), 8);
  const view = source.subarray(8, 32);
  assert.equal(inspectGgufHeader(view).valid, true);
});

test("exposes explicit bounded preflight limits", () => {
  const limits = getGgufPreflightLimits();
  assert.equal(limits.minimumHeaderBytes, 24);
  assert.deepEqual(limits.supportedVersions, [2, 3]);
});
