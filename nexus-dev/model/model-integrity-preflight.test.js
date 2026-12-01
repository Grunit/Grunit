import test from "node:test";
import assert from "node:assert/strict";
import { estimateModelResources, verifyModelSha256 } from "./model-integrity-preflight.js";

const digestA = "a".repeat(64);
function hashFactory(digest = digestA) {
  return { async create() { return { update() {}, async digest() { return digest; }, destroy() {} }; } };
}
async function* chunks(...values) { for (const value of values) yield new Uint8Array(value); }

test("estimates resources conservatively and refuses insufficient devices", () => {
  const good = estimateModelResources({ fileBytes: 1000, availableRamBytes: 3000, availableStorageBytes: 2000 });
  assert.equal(good.status, "candidate");
  assert.equal(good.estimatedRamBytes, 1800);
  const bad = estimateModelResources({ fileBytes: 1000, availableRamBytes: 100, availableStorageBytes: 2000 });
  assert.equal(bad.status, "not-recommended");
});

test("returns unknown when hardware measurements are missing", () => {
  assert.equal(estimateModelResources({ fileBytes: 1024 }).status, "unknown");
});

test("verifies streaming digest and exact byte count", async () => {
  const result = await verifyModelSha256({ expectedSha256: digestA, fileSize: 3, chunks: chunks([1], [2, 3]), hashFactory: hashFactory(), onProgress() {} });
  assert.equal(result.valid, true);
  assert.equal(result.bytesProcessed, 3);
});

test("rejects digest mismatch, malformed hash and incorrect byte count", async () => {
  const mismatch = await verifyModelSha256({ expectedSha256: digestA, fileSize: 1, chunks: chunks([1]), hashFactory: hashFactory("b".repeat(64)) });
  assert.equal(mismatch.valid, false);
  await assert.rejects(() => verifyModelSha256({ expectedSha256: "bad", fileSize: 1, chunks: chunks([1]), hashFactory: hashFactory() }), /64 hexadecimal/);
  await assert.rejects(() => verifyModelSha256({ expectedSha256: digestA, fileSize: 2, chunks: chunks([1]), hashFactory: hashFactory() }), /does not match/);
});

test("stops on cancellation and rejects oversized chunk", async () => {
  const controller = new AbortController(); controller.abort();
  await assert.rejects(() => verifyModelSha256({ expectedSha256: digestA, fileSize: 1, chunks: chunks([1]), hashFactory: hashFactory(), signal: controller.signal }), /cancelled/);
  await assert.rejects(() => verifyModelSha256({ expectedSha256: digestA, fileSize: 5 * 1024 * 1024, chunks: chunks(new Uint8Array(5 * 1024 * 1024)), hashFactory: hashFactory() }), /chunk size/);
});
