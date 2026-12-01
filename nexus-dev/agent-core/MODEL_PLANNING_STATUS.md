# Local-model planning pipeline

Added:
- planner-output.js: strict JSON parsing, supported-step validation, step limits, and approvalRequired annotations.
- repair-loop.js: injected execution/replanning loop with a hard maximum of three repairs.
- local-model-planning skill: format and safety instructions.

Security invariant: model output cannot self-approve sensitive actions. Parsed steps always have approved=false. The host must display and request approvals before execution. These modules are not connected to local inference and their tests are not run in this environment.
