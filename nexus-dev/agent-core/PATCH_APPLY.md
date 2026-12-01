# Approved Patch Application

Apply file-operation objects through a host-injected storage adapter. Only create/update/delete are supported. The caller must provide approval before the operation list is applied.

- Max 25 operations and 20,000 characters per new content.
- Create refuses existing targets.
- Update/delete require exact expected current content to prevent stale-write conflicts.
- Paths are validated as relative safe workspace paths.
- Adapter must implement atomic writes and enforce its own workspace boundary.
- This is not a transactional multi-file operation; a later operation may fail after earlier ones have succeeded.
- This module never invokes shell, network, or filesystem APIs.