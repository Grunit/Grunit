# Workspace Manager

This module provides a host-injected workspace facade with path validation and explicit approval gates for writes/removes.

- Relative paths only; rejects traversal, empty segments, dot segments, absolute paths and Windows drive paths.
- Host adapter is responsible for mapping the virtual workspace root to storage, enforcing permissions, and handling atomic writes.
- Listing is bounded to 2,000 paths.
- Writes/removes require an explicit approval boolean.
- No disk or filesystem APIs are called by this module.

This is a policy/facade prototype, not a sandbox. The host must enforce approvals and sandbox execution.