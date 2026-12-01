# Patch preflight safety

Before mutating the injected workspace, `applyFileOperations` validates every operation's path, type, target existence, exact expected content, adapter capability, duplicate-path exclusion, and content size. This prevents a validation error in a later operation from leaving earlier operations applied.

This is **not a transactional filesystem guarantee**. If a host adapter fails during the actual write/remove phase, earlier mutations may already have succeeded. A future host adapter should provide transactional staging or rollback if crash-safe all-or-nothing behavior is required. Approval must be enforced by the caller, and the adapter must scope paths to its workspace root.
