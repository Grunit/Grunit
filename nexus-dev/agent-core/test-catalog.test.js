import test from "node:test";
import assert from "node:assert/strict";
import { buildTestCatalog, getTestCatalogLimits } from "./test-catalog.js";

test("detects likely test commands but marks them advisory", () => {
  const catalog = buildTestCatalog(["package.json", "src/a.test.js", "gradlew", "build.gradle"]);
  assert.ok(catalog.candidates.some(c => c.id === "node-test"));
  assert.ok(catalog.candidates.some(c => c.id === "node-test-direct"));
  assert.ok(catalog.candidates.some(c => c.id === "gradle-test"));
  assert.ok(catalog.candidates.every(c => c.status === "candidate" && c.requiresReview));
  assert.ok(catalog.warnings.some(w => w.includes("arbitrary code")));
});

test("does not discover candidates from unsafe paths", () => {
  const catalog = buildTestCatalog(["../package.json", "/package.json", "safe/package.json"]);
  assert.equal(catalog.candidates.length, 0);
});

test("rejects non-array and over-limit file lists", () => {
  assert.throws(() => buildTestCatalog("package.json"), TypeError);
  assert.throws(() => buildTestCatalog(new Array(getTestCatalogLimits().maxFiles + 1).fill("x")), RangeError);
});

test("returns bounded root file listing and limits", () => {
  const files = Array.from({ length: 150 }, (_, i) => `root-${i}.txt`);
  const catalog = buildTestCatalog(files);
  assert.equal(catalog.rootFiles.length, 100);
  assert.equal(getTestCatalogLimits().maxCandidates, 7);
});
