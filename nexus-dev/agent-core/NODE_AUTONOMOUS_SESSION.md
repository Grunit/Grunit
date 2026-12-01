# Node Autonomous Session

Composition facade connecting the offline local planner, model-backed file proposer, approval-gated Node host, dependency scheduler, predefined verifier, and bounded repair loop.

- `plan(task, context)`: invokes the configured offline runtime and validates its JSON plan.
- `run(task, context)`: schedules validated steps serially. Unless a custom `stepExecutor` is injected, it uses `createLocalCodeProposer` plus `createSafeStepExecutor` to generate structured file operations.
- The default proposer reads a bounded workspace snapshot, marks project contents as untrusted, requests JSON-only file operations from the local model, and supplies fresh expected file contents for update/delete conflict checks.
- Every proposed patch requires explicit approval before application. Arbitrary model-generated shell commands are not executed.
- A denied proposal or empty proposal fails the current step rather than being counted as completed.
- `verify(profile)`: runs a fixed project verification profile through the host approval gate.
- `runAndVerify(task, profile, context)`: executes the plan and only then invokes verification; if execution fails, verification is skipped. Overall completion requires an explicit passing verification result.
- `repair(task, plan, context)`: uses the bounded repair loop and the same checked step executor; repairPlanner must be injected.
- `host`: filesystem and command capabilities require approval.

The default executor is a controlled file-editing bridge, not a security sandbox. Production use still requires OS-level isolation, safe local model installation, real adapter tests, and review of each patch. Tests are authored; not run in this environment.
