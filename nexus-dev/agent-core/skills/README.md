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
