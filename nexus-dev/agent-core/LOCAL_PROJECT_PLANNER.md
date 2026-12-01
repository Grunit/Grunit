# Local project planner

`planProjectWithLocalModel(runtime, task, projectContext, options)` asks the configured local model to interpret a software request and return a constrained project configuration plus a dependency-aware implementation plan.

The planner validates the JSON, platform, names, identifiers, component flags, step count, and dependency graph before returning a blueprint configuration. Supported targets are the existing Kotlin Android starter and offline web starter. It does not write files or execute commands.

The autonomous session routes the validated configuration into the unified project factory. The existing change-quality gate and single explicit workspace approval remain mandatory. The runtime must explicitly declare `networkEnabled:false`; no cloud fallback is performed. Context is bounded and treated as untrusted data.

This is model-driven planning, not model training. Output quality depends on the actual local model and still requires review and build/test verification.
