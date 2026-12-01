# Verified repair cycle

Use `runVerifiedRepairCycle` to coordinate a bounded repair loop without giving it direct host access.

- Inject diagnose/propose/apply/verify/rollback/approve callbacks.
- Diagnosis is rerun at the beginning of each attempt; a passing diagnostic ends immediately.
- Proposed changes require explicit approval and are applied through the injected host.
- Each repair must pass verification. Failed verification calls rollback.
- Rollback must return `{status:"rolled_back"}`; any uncertain rollback blocks and requires manual review.
- Attempts are capped at two repair attempts. Logs and summaries are bounded.
- The cycle never runs model-supplied commands or enables network access.

The caller must implement rollback using workspace-safe preconditions/snapshots. This helper cannot guarantee rollback safety for arbitrary external side effects.
