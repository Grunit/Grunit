# Patch rollback

Patch application now performs complete preflight checks and retains original file contents for a bounded best-effort rollback if an injected host adapter fails during mutation.

- Operations are validated before mutation.
- Applied and currently-attempted operations are tracked.
- On mutation error, recovery runs in reverse order: newly created files are removed; updated/deleted files are restored from their snapshots.
- The thrown error distinguishes `patch_failed_rolled_back` from `patch_failed_rollback_incomplete` and includes `rollbackErrors` plus `appliedBeforeFailure` fields.

**Limits:** this is not a filesystem transaction. Rollback is best effort; adapters may fail, process crashes may interrupt recovery, and this module does not create a sandbox. The host adapter must enforce workspace boundaries and secure writes. Runtime tests have not been executed in this environment.
