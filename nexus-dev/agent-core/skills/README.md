# NEXUS local skill library

Skills are reusable offline workflows. They are not model-weight training. Retrieve relevant skills before planning and apply their checklists. Skills can be updated after verified outcomes; safety rules require review.

- [Android debugging](android-debugging/SKILL.md)
- [Offline web apps](web-offline/SKILL.md)
- [Testing and repair](testing-and-repair/SKILL.md)
- [Project analysis](project-analysis/SKILL.md)
- [Game development](game-development/SKILL.md)
- [UI design](ui-design/SKILL.md)
- [Git workflow](git-workflow/SKILL.md)
- [Security review](security-review/SKILL.md)
- [Security practice exercises](security-practice/SKILL.md)
- [Database](database/SKILL.md)
- [Performance](performance/SKILL.md)
- [Algorithms and data structures](algorithms/SKILL.md)
- [Kotlin and Android](kotlin-android/SKILL.md)
- [JavaScript web](javascript-web/SKILL.md)
- [Python automation](python-automation/SKILL.md)

## Runtime modules
- `skill-loader.js`: fetches allow-listed local skill files, never executes them.
- `task-context.js`: combines routed skills with verified local lessons to create a bounded task context.
- `learning-progress.js`: tracks learning statuses, exercise IDs, notes, and portable JSON backup using injected storage.
- `agent-capabilities.js`: evaluates exact-scope capability grants and explicit approval gates; does not execute tools.
- `agent-session.js`: bounded session state machine, event history, action/retry counters; no execution.
- `agent-workflow.js`: injected plan/approval/execute/review coordinator with at most 3 review cycles; no actual tool execution.
- `session-store.js`: bounded snapshot persistence and JSON portability through an injected offline storage adapter.
- `project-map.js`: offline inventory analysis of host-provided project listings; no disk scanning.
- `patch-validator.js`: bounded validation of proposed patch metadata and paths; it never applies changes.
- `test-catalog.js`: bounded advisory detection of test/lint command candidates; no command execution.
- `verification-report.js`: builds a truthful bounded report from host-supplied test results; does not execute or independently verify them.
- `workspace-manager.js`: host-injected workspace path/list/read/write/remove facade with approval checks; no filesystem access.
- `patch-apply.js`: host-injected approved create/update/delete helper with exact-content conflict guards; no shell/filesystem access.
- `command-executor.js`: approved host command delegation with argv allowlist and bounded settings; host sandbox remains mandatory.
- `coding-pipeline.js`: bounded coordinator for analysis, planning, proposal, approval, application, test, review and repair stages; requires host/model handlers.
- [Agent session lifecycle](../AGENT_SESSION.md)
- [Capability policy](../CAPABILITY_POLICY.md)
- [Learning progress schema](LEARNING_PROGRESS_SCHEMA.md)

## Curriculum
- [Advanced curriculum](ADVANCED_CURRICULUM.md)
- [Core curriculum](../CURRICULUM.md)

- [Workflow coordinator](../AGENT_WORKFLOW.md)

- [Session snapshot store](../SESSION_STORE.md)

- [Project map analyzer](../PROJECT_MAP.md)

- [Patch proposal validator](../PATCH_VALIDATOR.md)
- [Test command catalog](../TEST_CATALOG.md)
- [Verification report](../VERIFICATION_REPORT.md)
- [Workspace manager](../WORKSPACE_MANAGER.md)
- [Patch application](../PATCH_APPLY.md)
- [Command executor](../COMMAND_EXECUTOR.md)
- [Coding pipeline](../CODING_PIPELINE.md)

- `command-runner.js`: approved argv-based command validation and host delegation; sandbox must be enforced by host.
- `project-task-queue.js`: bounded task queue metadata with storage injection; does not execute or schedule tasks.
- [Command runner contract](../COMMAND_RUNNER.md)
- [Project task queue](../TASK_QUEUE.md)

- `core-facade.js`: central dependency-injected composition facade; pipeline remains proposal-only until proposal-bound approval is implemented.
- `local-runtime-setup.js`: offline local-model configuration validation only, not inference.
- [Core facade](../CORE_FACADE.md)
- [Local runtime configuration](../LOCAL_RUNTIME_SETUP.md)

- `pipeline-contract.js`: validates plan IDs, dependency graphs/cycles and exact-content preconditions for update/delete proposals.
- [Pipeline contract](../PIPELINE_CONTRACT.md)
