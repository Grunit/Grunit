import test from "node:test";
import assert from "node:assert/strict";
import { buildVerificationReport, getVerificationReportLimits } from "./verification-report.js";

test("reports host test results and truthful overall state", () => {
  const report = buildVerificationReport([
    { id: "unit", command: "npm test", status: "passed", exitCode: 0, output: "ok" },
    { id: "lint", command: "npm run lint", status: "failed", exitCode: 2, output: "errors" },
    { id: "build", status: "not_run" }
  ]);
  assert.equal(report.overall, "failed");
  assert.equal(report.counts.passed, 1);
  assert.equal(report.counts.failed, 1);
  assert.equal(report.counts.not_run, 1);
  assert.equal(report.entries[0].verifiedByHost, true);
});

test("does not claim success when tests are skipped or not run", () => {
  assert.equal(buildVerificationReport([{ status: "skipped" }]).overall, "incomplete");
  assert.equal(buildVerificationReport([]).overall, "incomplete");
});

test("rejects contradictory or malformed result evidence", () => {
  assert.throws(() => buildVerificationReport([{ status: "passed", exitCode: 1 }]), /exit code 0/);
  assert.throws(() => buildVerificationReport([{ status: "failed", exitCode: 0 }]), /cannot have exit code 0/);
  assert.throws(() => buildVerificationReport([{ status: "passed" }]), /require an exit code/);
  assert.throws(() => buildVerificationReport([{ status: "unknown" }]), /Unsupported test status/);
});

test("bounds output and number of results", () => {
  const report = buildVerificationReport([{ status: "not_run", output: "x".repeat(13000) }]);
  assert.equal(report.entries[0].output.length, getVerificationReportLimits().maxOutputPerResult);
  assert.throws(() => buildVerificationReport(new Array(getVerificationReportLimits().maxResults + 1).fill({ status: "not_run" })), RangeError);
});
