# Patch preflight safety

Before mutating the injected workspace, `applyFileOperations` validates every operation's path, type, target existence, exact expected content, adapter capability, duplicate-path exclusion, and content size. This prevents a validation error in a later operation from leaving earlier operations applied.

This is **not a transactional filesystem guarantee**. If a host adapter fails during the actual write/remove phase, earlier mutations may already have succeeded. A future host adapter should provide transactional staging or rollback if crash-safe all-or-nothing behavior is required. Approval must be enforced by the caller, and the adapter must scope paths to its workspace root.


During application, each prepared target is re-read immediately before its mutation. Create targets must still be absent; update/delete targets must still exactly match the preflight snapshot. If the content drifted, the operation fails with `concurrent_create_conflict` or `concurrent_content_conflict` before that operation is added to rollback tracking. This reduces the preflight-to-write race, but cannot eliminate races between the last read and adapter mutation unless the host adapter provides atomic compare-and-swap/locking.
