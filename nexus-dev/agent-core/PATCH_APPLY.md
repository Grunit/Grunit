# Approved Patch Application

Apply file-operation objects through a host-injected storage adapter. Only create/update/delete are supported. The caller must provide approval before the operation list is applied.

- Max 25 operations and 20,000 characters per new content.
- Create refuses existing targets.
- Update/delete require exact expected current content to prevent stale-write conflicts.
- Paths are validated as relative safe workspace paths.
- Every operation is preflighted before the first mutation, and targets are re-read immediately before mutation.
- Adapter must enforce its workspace boundary; it should support atomic single-file writes.
- Best-effort rollback is attempted in reverse order on mutation failure; rollback failures are reported separately. This is not a crash-safe, atomic multi-file transaction.
- Optional recovery journal: pass `opts.journal` and `opts.taskId`. Journal snapshots are stored before each operation and status updates are recorded around application/rollback. If journal persistence fails, the operation stops before that mutation.
- Journal content may include source code. Protect storage and exports.
- This module never invokes shell, network, or filesystem APIs itself.
