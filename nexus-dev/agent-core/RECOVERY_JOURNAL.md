# Recovery journal

Offline, bounded journal for file operations, backed by host-injected key/value storage.

- Records operation intent with original and proposed text snapshots before mutation.
- Tracks `prepared`, `applied`, `rolled_back`, and `rollback_failed` statuses.
- Pending view includes prepared and failed-recovery records.
- JSON import/export for moving recovery data between offline environments.
- Maximum 100 entries, 100 KB serialized journal, and 20 KB per text snapshot.
- Storage is injected; no filesystem or network access is performed.

**Integration:** `patch-apply.js` accepts optional `opts.journal` and `opts.taskId`. With a journal supplied, it appends an intent snapshot immediately before each mutation, marks successful mutations `applied`, and updates entries to `rolled_back` or `rollback_failed` during recovery. If journal persistence fails, the operation fails closed before that mutation. Journal entries may contain source code, so protect host storage and exports. Without the optional journal, patch application works as before.
