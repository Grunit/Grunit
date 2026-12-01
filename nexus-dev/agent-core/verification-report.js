/**
 * NEXUS DEV verification-report.js
 * Builds a truthful report from host-supplied test results; never executes tests.
 */
const MAX_RESULTS = 50;
const MAX_OUTPUT = 12000;
const STATUSES = new Set(["passed", "failed", "skipped", "not_run"]);
export function buildVerificationReport(results, options = {}) {
  if (!Array.isArray(results)) throw new TypeError("results must be an array");
  const max = Math.min(MAX_RESULTS, Math.max(0, Number(options.maxResults) || MAX_RESULTS));
  if (results.length > max) throw new RangeError("Too many test results");
  const entries = results.map((r, index) => {
    if (!r || typeof r !== "object") throw new TypeError("Each result must be an object");
    const status = String(r.status || "not_run");
    if (!STATUSES.has(status)) throw new TypeError("Unsupported test status: " + status);
    const output = String(r.output || "").slice(0, MAX_OUTPUT);
    const exitCode = r.exitCode === null || r.exitCode === undefined ? null : Number(r.exitCode);
    if (exitCode !== null && !Number.isInteger(exitCode)) throw new TypeTypeError("exitCode must be an integer or null");
    if (status === "passed" && exitCode !== 0) throw new TypeError("Passed results require exit code 0");
    if (status === "failed" && exitCode === 0) throw new TypeError("Failed results cannot have exit code 0");
    if ((status === "passed" || status === "failed") && exitCode === null) throw new TypeError("Executed results require an exit code");
    return { id: String(r.id || "test-" + (index + 1)).slice(0, 100), command: String(r.command || "").slice(0, 500), status, exitCode, output, verifiedByHost: status === "passed" || status === "failed" };
  });
  const counts = Object.fromEntries([...STATUSES].map(s => [s, entries.filter(e => e.status === s).length]));
  const overall = counts.failed ? "failed" : counts.not_run || counts.skipped ? "incomplete" : entries.length ? "passed" : "incomplete";
  return { version: 1, overall, counts, entries, limitations: ["Results are trusted host input.", "This module does not run or independently verify commands."] };
}
export function getVerificationReportLimits() { return { maxResults: MAX_RESULTS, maxOutputPerResult: MAX_OUTPUT }; }
