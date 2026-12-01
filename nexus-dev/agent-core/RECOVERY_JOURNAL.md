# Recovery journal

Offline, bounded journal for file operations, backed by host-injected key/value storage.

- Records operation intent with original and proposed text snapshots before mutation.
- Tracks `prepared`, `applied`, `rolled_back`, and `rollback_failed` statuses.
- Pending view includes prepared and failed-recovery records.
- JSON import/export for moving recovery data between offline environments.
- Maximum 100 entries, 100 KB serialized journal, and 20 KB per text snapshot.
- Storage is injected; no filesystem or network access is performed.

**Important:** This module is not yet wired into `patch-apply.js`. A host adapter must persist the journal reliably and connect status transitions around patch mutations. Journal entries may contain source code, so protect the host storage and exports.
