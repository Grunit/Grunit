# Safe Step Executor

Bridges the plan scheduler to an injected change-proposal generator.

Safety properties:
- Model output is parsed as a structured file-operation proposal and validated by `pipeline-contract.js`.
- Only create/update/delete file operations are accepted; shell commands are never accepted or run here.
- Update/delete operations must include expected original content, providing stale-file conflict checks in patch-apply.
- Every non-empty patch requires a separate explicit approval callback.
- File application is delegated to the approval-gated workspace host with rollback support.
- Empty proposals return `no_changes`; they do not count as actual code modifications.

The proposal generator and approval UI are host responsibilities. Tests authored but not executed.
