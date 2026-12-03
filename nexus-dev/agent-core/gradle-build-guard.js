// Build failure classification and bounded retry gate. This module never edits or executes project code.
const MAX_LOG_CHARS = 50000;
const MAX_RETRIES = 2;
const patterns = [
  { kind: "dependency-resolution", re: /could not resolve|failed to resolve|no matching variant|could not find .* artifact|dependency .* not found/i },
  { kind: "toolchain-configuration", re: /android sdk not found|sdk location not found|ndk .* not found|cmake .* not found|unsupported class file major version|invalid source release/i },
  { kind: "resource-limit", re: /outofmemoryerror|java heap space|not enough space|no space left on device|disk quota exceeded/i },
  { kind: "daemon-or-native-crash", re: /gradle daemon.*disappeared|daemon disappeared unexpectedly|segmentation fault|fatal signal|process finished with non-zero exit value 137/i },
  { kind: "test-failure", re: /tests? failed|there were failing tests|assertionerror|expected: .* but was:/i },
  { kind: "source-compilation", re: /compilation failed|:compile\w*java.*failed|:compile\w*kotlin.*failed|cannot find symbol|unresolved reference|incompatible types|error: .*\.java:\d+|e: file:.*\.kt:\d+/i }
];

export function classifyGradleFailure(input = {}) {
  const raw = String(input.log ?? input.errorLog ?? "").slice(0, MAX_LOG_CHARS);
  const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const matched = patterns.find(item => item.re.test(raw));
  const failedTask = raw.match(/> Task (:[^\s]+) FAILED/i)?.[1]
    ?? raw.match(/Execution failed for task '(:[^']+)'/i)?.[1]
    ?? null;
  const evidence = lines.filter(line => /\b(failed|failure|error|exception|could not|not found)\b/i.test(line)).slice(-5).map(line => line.slice(0, 300));
  return {
    kind: matched?.kind ?? (raw ? "unknown" : "missing-log"),
    failedTask,
    evidence,
    logTruncated: String(input.log ?? input.errorLog ?? "").length > MAX_LOG_CHARS,
    automaticRetryEligible: Boolean(matched && ["source-compilation", "test-failure"].includes(matched.kind))
  };
}

export function decideGradleRetry(input = {}) {
  const retryCount = Number.isInteger(input.retryCount) && input.retryCount >= 0 ? input.retryCount : 0;
  const failure = input.failure ?? classifyGradleFailure({ log: input.log ?? input.errorLog });
  if (retryCount >= MAX_RETRIES) return { retry: false, retryCount, maxRetries: MAX_RETRIES, reason: "Retry limit reached" };
  if (!failure.automaticRetryEligible) return { retry: false, retryCount, maxRetries: MAX_RETRIES, reason: "Failure is environmental, unknown, or not safe for automatic retry" };
  if (input.patchApproved !== true) return { retry: false, retryCount, maxRetries: MAX_RETRIES, reason: "Human approval of the proposed patch is required" };
  if (input.workspaceRescanned !== true) return { retry: false, retryCount, maxRetries: MAX_RETRIES, reason: "Workspace must be rescanned after applying the approved patch" };
  return { retry: true, retryCount: retryCount + 1, maxRetries: MAX_RETRIES, reason: "Approved patch may be verified with one bounded retry" };
}

export const GRADLE_BUILD_GUARD_LIMITS = Object.freeze({ maxLogChars: MAX_LOG_CHARS, maxRetries: MAX_RETRIES, maxEvidenceLines: 5 });
