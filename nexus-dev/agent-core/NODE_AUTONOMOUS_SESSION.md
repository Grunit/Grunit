# Node Autonomous Session

Composition facade connecting the local planner, approval-gated Node host, dependency scheduler, predefined verifier, and bounded repair loop.

- `plan(task, context)`: invokes the configured local runtime and validates its JSON plan.
- `run(task, context)`: schedules validated steps serially through a host-injected stepExecutor.
- `verify(profile)`: runs a fixed project verification profile through the host's approval gate.
- `runAndVerify(task, profile, context)`: executes the plan and only then invokes verification; if execution fails, verification is skipped. The overall result is complete only when the verifier explicitly reports passed.
- `repair(task, plan, context)`: uses the existing bounded repair loop; repairPlanner must be injected.
- `host`: filesystem and command capabilities require approval.

The step executor is intentionally injected; this module does not convert arbitrary model text into shell commands. Implementors must translate approved structured actions and independently validate them. A verification denial or failed command never counts as success.

Tests authored; not run in this environment.
