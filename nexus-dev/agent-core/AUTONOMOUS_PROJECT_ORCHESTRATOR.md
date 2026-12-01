# Autonomous project orchestrator

`autonomous-project-orchestrator.js` coordinates one bounded workflow:

1. Inspect the existing workspace and produce a bounded project context.
2. Ask the configured offline model for a validated project plan.
3. Pass only the validated project configuration to the existing project factory. The factory still applies its quality gate and requests explicit approval for the complete file manifest.
4. Run one predefined verification profile through the host command runner, which separately requests approval.

The controller itself has no filesystem, shell, or network access. It accepts injected handlers only, rejects planner results that do not explicitly declare `networkAllowed: false` and `requiresApproval: true`, and stops before verification when creation is denied or blocked. Completion is reported only when the host verifier returns `passed: true`.

The model's 3-8 plan steps are retained as a dependency-aware design plan; this first orchestrator version does not pretend to execute each prose step as an independent tool action. The deterministic project factory creates the currently supported starter, screen, SQLite schema, and API adapter files as one approved manifest. Verification profiles are fixed allowlisted commands; no model-authored shell command is run.

This remains a controlled local workflow, not an OS sandbox. Production use still needs OS-level isolation, secret scanning, SAST, real llama.cpp/device compatibility checks, and build/test runs on the target host.
