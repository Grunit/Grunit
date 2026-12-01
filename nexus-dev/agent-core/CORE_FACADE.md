# NEXUS Core Facade

`core-facade.js` is the composition root for injected adapters. It exposes task queue, session, workspace, patch applier, approved command delegation and coding pipeline. All I/O and model inference must be provided by host adapters.

## Approval flow
`runTask` first analyzes, plans, and creates a validated proposal. It then calls the injected `approve` adapter with the task, plan, and proposed operations. Only an exact `true` result permits the pipeline to invoke its internal approved-apply function. Denial returns `approval_denied`; missing approval returns `awaiting_approval`. The public `applyOperations` method separately requests approval for direct operation calls.

This is a wiring prototype, not a ready runtime. Adapter signatures must be reconciled and tested. The facade does not provide filesystem, shell, model, sandbox, or Android access.
