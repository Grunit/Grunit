# Node Autonomous Session

Composition facade connecting the local planner, node host, dependency scheduler, and bounded repair loop.

- `plan(task, context)`: invokes the configured local runtime and validates its JSON plan.
- `run(task, context)`: schedules validated steps serially through a host-injected stepExecutor.
- `repair(task, plan, context)`: uses the existing bounded repair loop; repairPlanner must be injected.
- `host`: filesystem and command capabilities require approval.

The step executor is intentionally injected; this module does not convert arbitrary model text into shell commands. Implementors must translate approved structured actions and independently validate them. Tests authored; not run.
