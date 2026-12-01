# Workflow coordinator

`agent-workflow.js` connects the session state machine to host-provided functions:
- `plan({session, cycle})`
- `approve({proposal, steps, cycle})`
- `execute({proposal, session, cycle})`
- `review({proposal, execution, session, cycle})`

Control-flow prototype only: it does not call a model or execute tools itself.

## Boundaries
- Maximum three review cycles.
- Plans containing approval-required steps pause before execution.
- Approval must be exactly `true`; denial ends without execution.
- Review must return `{accepted:true}` to complete.
- Actual host must enforce capability grants, sandboxing, path rules and approvals.

Test command: `node --test agent-workflow.test.js` (not executed here).
