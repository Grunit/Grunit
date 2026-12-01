# Implementation status

## Implemented in repository
- Offline-first architecture and no-network-by-default policy (design documents).
- Initial coding-agent operating rules and learning plan.
- Dependency-free task workflow core (`task-engine.js`) with task states, checklist, attempt counter, and lesson notes.
- Automated Node test suite (`task-engine.test.js`) for task creation, transitions, validation, and checklist behavior.


## Not implemented yet
- Local LLM inference/runtime and model selection.
- Full autonomous orchestration that invokes a real model and edits project files (only bounded host-injected workflow glue exists).
- Sandbox/permission enforcement and real terminal integration.
- Persistent local storage UI, project editor, Android build pipeline, installable Android app.

## Verification
Run from this directory using Node.js: `node --test task-engine.test.js`. Test results must be recorded only after actually running the tests in the target environment.


## New runtime preparation modules
- `model-runtime-contract.js`: validates a host-injected offline runtime and bounds prompts/output; it does not run a model.
- `prompt-builder.js`: bounded context composition and separates repository content as untrusted; includes verified lessons only.
- `skills/model-runtime/SKILL.md`: local model setup and safety/verification checklist.
- Added tests for both modules; tests have not been executed in this environment.


## Learning progress and security curriculum
- Added `learning-progress.js`: injected-storage tracker for candidate/started/practiced/verified statuses, exercise IDs, evidence notes, JSON export/import.
- Added `learning-progress.test.js` and schema/verification rules. Tests have not been executed in this environment.
- Added `skills/security-practice/SKILL.md` covering trust boundaries, injection, path traversal, secret hygiene, approvals, and bounded tool use.


## Capability safety gate
- Added `agent-capabilities.js` as an authorization decision helper: known capability allowlist, exact scope grant, explicit approval checks for write/edit/delete/terminal/network/dependency install.
- Added tests and `CAPABILITY_POLICY.md`. This is not a sandbox or executor; host enforcement is still required. Tests have not been executed.


## Bounded agent session
- Added `agent-session.js`: explicit session lifecycle, bounded event history/context/task, action cap, retry cap, and snapshots.
- Added `agent-session.test.js` and `AGENT_SESSION.md`. Tests are authored but not run here.


## Bounded workflow prototype
- Added `agent-workflow.js`: coordinates host-provided plan/approval/execute/review handlers, caps review cycles at 3, stops on denied approval, and accepts completion only from explicit review.
- Added `agent-workflow.test.js` and `AGENT_WORKFLOW.md`. Tests are authored but not run here. This module has no model, filesystem, shell, or network access.


## Session persistence prototype
- Added `session-store.js`: bounded snapshots via injected offline storage, list/get/remove, import/export with validation; max 20 snapshots and 60 KB serialized cap.
- Added `session-store.test.js` and `SESSION_STORE.md`. Tests are authored but not run here.


## Offline project map analyzer
- Added `project-map.js`: analyzes host-provided listings, classifies file extensions, summarizes likely entry points, estimates bytes, and warns about missing lockfiles/Gradle wrappers. It does not access the filesystem.
- Added `project-map.test.js` and `PROJECT_MAP.md`. Tests are authored but not run.


## Patch proposal validation
- Added `patch-validator.js`: validates bounded patch text, paths, duplicate operations, file/line limits, and update hunk markers; does not apply patches.
- Added `patch-validator.test.js` and `PATCH_VALIDATOR.md`. Tests authored but not executed.


## Advisory test catalog
- Added `test-catalog.js`: bounded file-list analysis suggests likely Node, Gradle, Python, and npm lint commands. Candidates always require review; it does not read scripts or execute commands.
- Added `test-catalog.test.js` and `TEST_CATALOG.md`. Tests are authored but not executed.


## Verification report prototype
- Added `verification-report.js`: summarizes bounded host-reported test outcomes and prevents success claims when results are failed, skipped, not run, or absent. It does not execute tests or independently verify host evidence.
- Added `verification-report.test.js` and `VERIFICATION_REPORT.md`. Tests are authored but not executed.


## Workspace and patch application prototypes
- Added `workspace-manager.js`: host-injected workspace list/read/write/remove facade with relative-path validation and approval gates; no filesystem access.
- Added `workspace-manager.test.js` and `WORKSPACE_MANAGER.md`. Tests are authored but not executed.
- Added `patch-apply.js`: applies create/update/delete operations through an injected adapter after approval, with exact-content conflict checks for updates/deletes and bounded operations/content.
- Added `patch-apply.test.js` and `PATCH_APPLY.md`. Tests are authored but not executed. This is not transactional and does not provide a sandbox.


## Command executor facade
- Added `command-executor.js`: host-injected command delegation using executable/argv, allowlist, approval gate, bounded timeout and outputs. It does not spawn processes itself and is not a sandbox.
- Added `command-executor.test.js` and `COMMAND_EXECUTOR.md`. Tests authored but not run.


## Coding pipeline coordinator
- Added `coding-pipeline.js`: coordinates injected analysis, plan, proposal, explicit approval, apply, test, review, and bounded repair stages (max 2 repair cycles).
- Added `coding-pipeline.test.js` and `CODING_PIPELINE.md`. Tests authored but not executed; handlers are not yet connected to a model or host runtime.


## Latest priority work
- `command-runner.js`: executable/argv validator and approval-gated host runner facade with bounded timeout/output. Host must supply sandbox enforcement; no shell/process spawning here.
- `project-task-queue.js`: bounded storage-injected task metadata queue with status updates. Does not schedule or execute work.
- `COMMAND_RUNNER.md`, `TASK_QUEUE.md`, and queue tests added. All new tests are authored but not executed in this environment.


## Core integration and local runtime config
- `core-facade.js`: composition facade for task queue, workspace, command delegation, session factory and proposal-only coding pipeline. The facade currently forces approval=false for pipeline, preventing auto-apply; explicit file operations use an approval callback. Adapter wiring remains unexecuted and should be audited/tested.
- `local-runtime-setup.js`: validates runtime choice, model path string, and token/context bounds; configuration-only, no model load or inference.
- `CORE_FACADE.md`, `LOCAL_RUNTIME_SETUP.md`, and config tests added; tests not executed.


## Pipeline contract hardening
- `pipeline-contract.js`: bounded normalization/validation of model-generated plan steps and file-operation proposals. Integrated at the core facade boundary before proposal-only pipeline processing.
- `pipeline-contract.test.js` and `PIPELINE_CONTRACT.md` added. Tests are not run here.

- `pipeline-contract.js` hardened: rejects empty plans, duplicate IDs, unknown dependencies, cycles; requires expected content for update/delete proposals. Integrated in facade. Tests expanded, not executed.


## Integration audit fixes
- Audited `coding-pipeline.js`: repair loop could call missing optional `proposeRepair` before checking availability. Fixed guard and added regression test for rejected review without repair handler.
- This is a source-level fix; test execution remains unverified.

- Runtime contract hardened: local inference adapter must explicitly declare `networkEnabled: false`; otherwise rejected. Request generation always disables network and bounds prompt/output/token parameters. Tests updated but not run.


## Input-boundary audit (2026-12-01)
- Reviewed coding pipeline, core facade, workspace manager, patch apply, agent session, session store, project map, command runner, patch validator and pipeline contract at source level.
- Hardened project-map listing limits: invalid maxFiles values now fail closed; drive-absolute paths are rejected; byte estimates are capped/normalized.
- Added regression tests for Windows drive path rejection, invalid maxFiles, and byte-size handling.
- Found unresolved integration limitation: the facade currently requires commandHost even for proposal-only usage, and its runTask pipeline intentionally never applies changes (approved=false). Approval-bound execution needs an explicit workflow design and adapter integration tests.
- No runtime/test execution was available; commits are source changes, not verified execution.

## Patch preflight improvement (2026-12-01)
- `patch-apply.js` now preflights all operations before the first mutation: validates operation types/paths, duplicate paths, existence/conflicts, adapter support, and content bounds.
- Regression tests verify a later stale-content failure does not leave earlier create operations applied, and duplicate target paths are rejected.
- `PATCH_PREFLIGHT.md` documents the behavior and the remaining non-transactional limitation: adapter failures during mutation can still leave partial writes. No tests executed in this environment.

## Best-effort rollback (2026-12-01)
- `patch-apply.js` now retains snapshots and attempts reverse-order rollback when a host write/remove fails after preflight.
- Rollback distinguishes complete recovery (`patch_failed_rolled_back`) from recovery with errors (`patch_failed_rollback_incomplete`); error details include failed rollback paths and attempted operations.
- Added tests for a mid-batch mutation failure and for rollback failure reporting. Source/test edits are committed; tests have not been executed.
- This is best-effort recovery, not an atomic filesystem transaction. Crash recovery, sandboxing, and host adapter enforcement remain external.

## Proposal approval integration (2026-12-01)
- `coding-pipeline.js` supports an injected `approveProposal` callback; exact `true` is required to proceed to apply. Denial returns `approval_denied`, absent approval remains `awaiting_approval`.
- `core-facade.js` now connects the pipeline gate to the host approval adapter and routes approved operations through a non-reprompting internal apply path. The public direct-apply method still requests approval.
- Regression tests added for callback approval and denial. Test execution remains unavailable; adapters are not connected to a real host UI/runtime.

## Rollback capability preflight (2026-12-01)
- Patch application now checks required rollback adapter methods before mutation: create requires remove, update requires write, delete requires write+remove.
- Added a regression test for missing remove capability on create; tests remain unexecuted in this environment.
- Documentation added in `ROLLBACK_CAPABILITIES.md`.

## Recovery journal prototype (2026-12-01)
- Added `recovery-journal.js`: injected-storage journal for file-operation snapshots, bounded history, statuses, and JSON export/import.
- Added `recovery-journal.test.js` and `RECOVERY_JOURNAL.md`.
- Journal is not yet integrated with patch-apply; runtime/tests are not executed in this environment. Storage durability and encryption are host responsibilities.

## Dependency-aware plan scheduler (2026-12-01)
- Added `plan-scheduler.js`: bounded DAG scheduler state transitions; ready promotion after dependencies complete; blocked/retry/failed handling and summaries.
- Added `plan-scheduler.test.js` and `PLAN_SCHEDULER.md`.
- Standalone prototype, not yet connected to orchestrator; tests authored but not executed in this environment.

## Code intelligence prototype (2026-12-01)
- Added bounded static analyzer for supplied JS/TS source file listings: relative import mapping, missing-local-import reporting, file/extension summaries and entrypoint hints.
- Added tests and documentation. It does not read files or execute code; host supplies content. Test execution is not verified here.

## Scheduler execution integration (2026-12-01)
- Added `scheduled-executor.js`: serially executes dependency-ready plan steps through a host-injected executor, records results, and stops on the first failure. It is connected to `plan-scheduler.js` but does not invoke shell/filesystem/model itself.
- Added `scheduled-executor.test.js` and `SCHEDULED_EXECUTOR.md`; authored tests are not executed here.


## Patch race mitigation (2026-12-01)
- `patch-apply.js` now re-reads each operation target immediately before mutation, rejecting create/update/delete drift with explicit concurrent conflict errors.
- Regression test simulates external content drift and confirms the adapter write is not called and concurrent content is preserved. Test not executed.
- This narrows but does not eliminate the race; true compare-and-swap or locking is required from host adapter.

## Recovery journal integration (2026-12-01)
- `patch-apply.js` now accepts optional `opts.journal`/`opts.taskId`; it persists original/proposed snapshots before each mutation and tracks applied/rollback statuses.
- Journal persistence failure stops before the corresponding write; mutation failures attempt rollback and record `rolled_back` or `rollback_failed`.
- Tests added for journaled create success and update rollback. Test execution remains unverified.

## Unified project context (2026-12-01)
- Added `project-context.js` to combine project inventory and JS/TS import analysis into a bounded offline context object for future planner/model stages. Project content is labeled untrusted; source payload is omitted if context size exceeds the limit.
- Added tests and `PROJECT_CONTEXT.md`. Test execution is unverified.

## Local planner bridge (2026-12-01)
- Added `local-planner.js`: builds bounded task/context prompt, requires explicit offline local runtime, requests JSON, parses and validates plans using `pipeline-contract.js`. It returns a plan only; does not execute or apply.
- Added `local-planner.test.js` and `LOCAL_PLANNER.md`. Tests are authored, not executed.

## Autonomous task orchestration (2026-12-01)
- Added `autonomous-task.js` to connect local plan generation to dependency-aware scheduled execution using an injected host step executor. Serial execution stops at the first failure and returns an explicit incomplete status; no shell or filesystem effects occur in this module.
- Added `autonomous-task.test.js` and `AUTONOMOUS_TASK.md`. Tests authored but not executed.

## Autonomous repair orchestration (2026-12-01)
- Added `autonomous-repair.js`: validated scheduled plan execution with bounded re-planning after failures, capped at 2 repair rounds (default 1), and blocked status when repair planning returns no plan.
- Added tests and `AUTONOMOUS_REPAIR.md`. Tests authored but not executed.

## Project decision memory (2026-12-01)
- Added `project-memory.js` for bounded, project-scoped architectural decision records via injected local storage, with list/search/removal and a 100-entry cap.
- Added tests and `PROJECT_MEMORY.md`. Tests authored but not executed; storage adapter durability/encryption remain host responsibilities.

## Memory-to-planner context integration (2026-12-01)
- Added `project-context-memory.js` to add bounded project-specific historical decisions to planner context (20 records, max 8 KB memory payload); decisions remain explicitly untrusted data.
- Fixed `local-planner.js` to import the CommonJS runtime contract through its default export instead of requesting unsupported named ESM exports. Static tests were not run in this environment.

## Safe session recovery (2026-12-01)
- Added `session-recovery.js` to list unfinished snapshots and prepare a resume candidate only after explicit approval; it never auto-runs tasks and requires a host executor.
- Added tests and `SESSION_RECOVERY.md`. Tests authored but not run.

## Local model readiness diagnostics (2026-12-01)
- Added `local-model-health.js` to assess an injected runtime's offline declaration, generation hook, model metadata, local path, and context capacity before treating it as ready.
- Added tests and `LOCAL_MODEL_HEALTH.md`. This is a diagnostic contract only; it does not load/probe a real model or filesystem. Tests authored, not executed.

## Real Node workspace adapter stage (2026-12-01)
- Added `node-workspace-host.js`: bounded Node filesystem adapter rooted to a workspace, with path traversal/symlink containment checks, regular-file reads/removals, size limits, and staged writes.
- Added `node-agent-workspace.js` to compose host, workspace manager and patch application with explicit approval gates for writes, deletes and patches.
- Added adapter/composition tests and documentation. Tests authored but not run; implementation is not yet runtime-validated. Filesystem race hardening beyond current path checks remains a concern for a production sandbox.

## Node command host and integrated host facade (2026-12-01)
- Added `node-command-host.js`: bounded subprocess host with allowlisted executable names, no shell, fixed working directory, timeout and output caps, and basic dangerous-argument rejection.
- Added `node-agent-host.js` to compose workspace and command hosts through approval-gated `command-runner.js`.
- Added tests and host docs; tests are authored but **not executed** in this environment.
- Fixed async approval callback handling in `node-agent-workspace.js`.
- Security note: command allowlisting is not an OS sandbox; use a restricted account/container and network/filesystem/process controls. Command arguments for allowlisted tools still require careful review.

## Local model runtime and autonomous session integration (2026-12-01)
- Added `node-llama-runtime.js`: host adapter for locally installed llama.cpp CLI, with offline declaration, bounded prompt/output and timeout, and no shell.
- Added `node-autonomous-session.js`: composes local planner, Node agent host, serial scheduler, and bounded repair loop. The actual step executor remains host-injected and must safely map structured actions; arbitrary model text is never executed as a command.
- Added docs and tests for runtime/session composition. Tests not executed in this environment.
- Fixed syntax errors in `pipeline-contract.js` and `plan-scheduler.js` identified during source audit.
- Real local model loading, CLI compatibility, runtime execution, and end-to-end builds remain unverified.

## Structured coding executor and project verification (2026-12-01)
- Added `safe-step-executor.js`: model-generated file proposals are schema-validated, update/delete require expected original content, and non-empty patches require explicit approval before rollback-capable patch application. Model-supplied shell commands are not executed.
- Added `project-verifier.js` with fixed, allowlisted profiles for Node tests, web build, Android debug APK build, and Android tests. All runs still pass through explicit command approval.
- Added tests and docs for both modules. Tests/builds were authored but not executed in this environment.
- Corrected workspace-manager default root to align project-relative paths with the Node host; exposed `networkEnabled:false` on llama.cpp runtime for the model runtime contract; allowed the repository Gradle wrapper in the command host.
- Remaining blockers: no confirmed local Node/llama.cpp/Gradle/Android SDK environment, no actual model loaded, no end-to-end run, and OS sandboxing is still required.


## Offline setup diagnostics (2026-12-01)
- Added `nexus-setup.js`: CLI environment report for Node.js, llama.cpp CLI, Java, Gradle, and an optional local model path; supports human-readable and JSON output.
- Added `nexus-setup.test.js` for injected prerequisite probes and report formatting, plus `NEXUS_SETUP.md`.
- The checker does not install software, download models, alter system configuration, or use network access. It is a readiness diagnostic only.
- Tests are authored but have not been run here. Local model loading and APK builds remain unverified; Android SDK/Build Tools and OS sandboxing are still outstanding.

## Integrated autonomous verification (2026-12-01)
- Extended `node-agent-host.js` with `verifyProject(profile)`, exposing only predefined Node, web-build, and Android verification profiles through the existing approval-gated command runner.
- Added host tests for unknown profile rejection and denied verification; a denied run cannot be reported as passed.
- Extended `node-autonomous-session.js` with `verify(profile)` and `runAndVerify(task, profile, context)`. Verification is skipped if planned execution fails; overall completion requires an explicit passing verification result.
- Added regression tests and updated integration documentation.
- Source changes committed to `nexus-dev`; tests remain unexecuted in this environment. This integration still requires a real local runtime, safe injected step executor, and OS-level sandboxing before production use.

## Model-backed file proposal bridge (2026-12-01)
- Added `local-code-proposer.js`: takes a bounded workspace snapshot, labels repository content untrusted, requests JSON-only create/update/delete operations from the offline runtime, validates the schema, and supplies fresh expected content for update/delete conflict checks.
- Added `local-code-proposer.test.js` for create, update snapshot, path conflict, missing target, and malformed model output cases.
- Integrated the proposer with `createSafeStepExecutor` as the default executor in `node-autonomous-session.js`; callers may still inject a custom step executor.
- Denied or empty file proposals now fail the scheduled step and cannot be reported as completed. The same checked execution path is used during bounded repair.
- Added tests and updated session documentation. Tests have not been run in this environment. The bridge requires a real offline runtime and OS-level sandboxing; no model inference or APK build was performed here.


## Verified solution reuse (2026-12-01)
- Added `verified-solution-library.js`: bounded injected-storage library with relevance search, project scoping, secret-pattern redaction, and provenance/evidence fields.
- The library rejects records unless the host verification result explicitly reports `passed === true`, and requires explicit evidence plus a reusable pattern.
- Integrated optional retrieval into `node-autonomous-session.js`; matching historical solutions are passed into planner context with an untrusted-data boundary.
- `runAndVerify` can save a caller-supplied lesson only after the predefined host verifier passes. Storage errors are reported separately and do not falsify the verification result.
- Added tests and documentation. Tests are authored but have not been executed; no real model inference or project build was run in this environment.
- Storage encryption, durability, locking, and trust in the host-supplied verification result remain host responsibilities.


## Verified learning and recurring diagnostics (2026-12-01)
- Added `error-pattern-index.js`: bounded project-scoped diagnostic signatures, normalization of changing paths/line numbers/hashes, and repeated-failure counts.
- Integrated optional error indexing into autonomous runs: failed step errors are recorded as diagnostics; diagnostic persistence failures are reported without hiding the original run failure.
- Repeated errors are explicitly not treated as verified fixes and do not authorize retries or commands. Reuse remains gated by the verified-solution library.
- Added unit and integration tests plus documentation. Tests remain unexecuted in this environment.


## Static change quality gate (2026-12-01)
- Added `change-quality-gate.js`: bounded deterministic checks for path traversal, protected credential/VCS paths, likely embedded secrets, disabled TLS verification, dynamic code execution, shell-capable process execution, unsafe HTML sinks, duplicate targets, oversized changes, deletion, debugger statements, and unfinished placeholders.
- Critical and high-risk findings block before approval; medium/low findings are included in the approval review. Every accepted change still requires explicit approval.
- Integrated the gate into `safe-step-executor.js` and added regression tests.
- This is heuristic static screening only, not SAST, test coverage measurement, dependency audit, runtime verification, or a sandbox. Tests are authored but not executed here.


## Change quality gate integration hardening (2026-12-01)
- Quality-gate reports now accompany approval requests; high and critical findings stop the change before approval or mutation.
- Autonomous session treats a blocked result as a failed step, never as successful completion.
- Added regression coverage for the quality-gate stop condition. Tests remain authored but unexecuted.


## Deterministic source diagnostics (2026-12-01)
- Added `source-diagnostics.js`: bounded offline diagnostics for unresolved relative JS/TS imports, malformed package manifests, empty npm scripts, missing Gradle module build files, and Android exported-attribute requirements for target SDK 31+.
- Added `source-diagnostics.test.js` with coverage for the above and input bounds; added `SOURCE_DIAGNOSTICS.md`.
- Diagnostics are advisory and explicitly report false-positive/coverage limits. No compiler, Gradle, package manager, or test runner was executed in this environment.

## Local-model repair planning (2026-12-01)
- Added `repair-context.js`: bounded, redacted failure feedback containing failed steps, diagnostics, recurring error signatures, and a small set of historical verified patterns. Feedback is explicitly untrusted and grants no permissions.
- `node-autonomous-session.js` now has a default local-model repair planner; a custom injected planner remains supported. Repair feedback is passed to the planner, recurring errors are recorded when available, and prior verified solutions can be retrieved as advisory context.
- Added repair-context unit tests and autonomous-session integration tests.
- Every repair still passes through the existing change quality gate and explicit approval; build/test verification remains a separate host operation. No model inference or test execution was performed in this environment.

- Added `repairAndVerify(task, plan, profile, context, lesson)`: after bounded repair succeeds, it runs the host verification profile and stores a reusable lesson only on an explicit passing result. Added regression coverage for denied verification preventing learning.

## Multi-language diagnostics and CI (2026-12-01)
- Added `language-diagnostics.js` and tests for Kotlin/Java package-directory mismatches, simple Gradle version-catalog alias references, and missing Python relative-import targets.
- Integrated these findings into `source-diagnostics.js`, which already feeds bounded project context for the planner.
- Expanded `.github/workflows/build-apk.yml`: pushes to both `main` and `nexus-dev` now trigger a NEXUS DEV Node test job (`node --test nexus-dev/agent-core/*.test.js`) and a DOMIO Android job (unit tests + debug APK build + APK artifact upload).
- Workflow commit created on `nexus-dev`; GitHub Actions run has not yet appeared in the repository API, so no CI result or APK is claimed.
- Static language diagnostics are heuristic and do not replace compilers, Android Lint, Python tooling, dependency resolution, or actual builds.

## CI validation milestone (2026-12-01)
- GitHub Actions run [46668420020](https://github.com/Grunit/Grunit/actions/runs/46668420020) completed successfully for commit `30cd96cb14f6436da81e63bb351319e79aa41f47`.
- NEXUS DEV Node suite: **224 tests passed, 0 failed** on Node.js 22.
- Android job: `testDebugUnitTest assembleDebug` succeeded; APK existence check passed and artifact `DOMIO-debug-apk` (30,425,889 bytes) was uploaded. This artifact is the repository's existing DOMIO Android app, not an installable NEXUS DEV agent.
- Artifact expires 2026-12-31. This confirms a CI build for that commit only; no device install or runtime interaction test was performed.

## UI review and verified CI (2026-12-01)
- Added `ui-quality-diagnostics.mjs` with bounded accessibility heuristics for missing image alt text, unlabeled form controls, icon-only unnamed buttons, and clickable non-semantic div/span targets.
- Integrated UI findings into project diagnostics and therefore into the project context supplied to the local planner.
- Added `build-failure-analyzer.js` for common Android SDK/license/platform, Gradle plugin/dependency/compatibility, Kotlin/JVM, npm/Node, and Python build failures. `repair-context.js` now includes classified likely root causes and actionable next checks as untrusted advisory context.
- Added regression tests and documentation for both modules.
- GitHub Actions run [46668975912](https://github.com/Grunit/Grunit/actions/runs/46668975912) completed successfully: **229/229 NEXUS DEV Node tests passed** and the DOMIO Android `testDebugUnitTest assembleDebug` job plus APK existence check succeeded.
- The run uploaded artifact `DOMIO-debug-apk` (30,425,885 bytes), expiring 2026-12-31. It is the existing DOMIO app, not an installable NEXUS DEV agent. No physical-device installation test was performed.

## UI screen generation (2026-12-01)
- Added `ui-screen-generator.js`: deterministic web screen (HTML/CSS/JS) and Android XML layout proposal generation with bounded identifiers/text and markup escaping.
- Outputs are create-only operations; Android output is a layout resource only and does not wire an Activity, navigation, or view binding.
- Integrated `createUiScreen()` into the autonomous session. It validates the proposal, runs the change-quality gate, requires explicit host approval, then applies through the workspace. Network access remains disabled.
- Added generator and session integration tests plus `UI_SCREEN_GENERATOR.md`.
- GitHub Actions run `46671903847` executed the complete agent-core suite: 254 passed, 0 failed, 0 skipped. This is CI evidence, not a local-device test.

## SQLite schema and repository generation (2026-12-01)
- Added `database-schema-generator.js`: deterministic SQLite DDL and optional JavaScript repository adapter proposals.
- Validates identifiers, limits field count, permits only TEXT/INTEGER/REAL/BLOB, and requires exactly one non-null primary key.
- Repository operations use parameterized values and an injected run/all/get adapter; no driver, migration execution, or network client is included.
- Integrated `createDatabaseSchema()` into autonomous session with proposal validation, static quality gate, explicit approval, and create-only workspace application.
- Added generator and session integration tests. CI verification is pending; no local execution is claimed.


## Offline API layer generation (2026-12-01)
- Added `api-layer-generator.js`: bounded resource/field validation, JSON resource contract, and JavaScript CRUD service adapter.
- Generated service delegates to an explicitly injected `transport.request`; it does not implement fetch/network access. Resource identifiers in paths are URL-encoded.
- Integrated `createApiLayer()` into the autonomous session with pipeline-contract validation, static quality gate, explicit approval, and create-only workspace writes.
- Added generator tests and approval/denial integration tests. Latest CI run is pending; no test pass is claimed yet.
- The generator creates a client contract/adapter only; it does not deploy a backend server or provide authentication, authorization, persistence, or transport security.


## Unified project factory (2026-12-01)
- Added `project-factory.js` to compose starter templates, platform-specific screen, SQLite schema/repository, and API contract/service into one deterministic create-only blueprint.
- Detects duplicate output paths before returning the blueprint; defaults to all layers and allows database/API omission.
- Added `createProject()` to the autonomous session: validates the complete operation set, runs one quality gate, requests one approval for the complete manifest, then applies all create-only operations through the workspace. Denial/block writes nothing.
- Added factory unit tests and autonomous-session integration tests for approval, denial, full composition, and optional layers.
- The blueprint does not execute builds or install dependencies. Android Activity/layout wiring, Gradle wrapper bootstrap, API backend, authentication, and transport remain separate work.
- CI verification for this milestone is pending.


## Natural-language project orchestration (2026-12-01)
- Added `project-request-analyzer.js`: bounded deterministic intent analysis for Android/APK versus web, shopping/task screens, and database/API requirements.
- Added `createProjectFromTask(task, options)` to autonomous session. It converts a request into a reviewed configuration and delegates to the unified factory, retaining the single quality-gate/approval/write path.
- Added multilingual analyzer tests and end-to-end approval tests.
- This analyzer is a conservative keyword-based first pass, not model training or semantic LLM understanding. Ambiguous requests default to offline web starter and are marked low confidence.
- CI verification for this milestone is pending.


## Model-driven local project planning (2026-12-01)
- Added `local-project-planner.js`: asks the explicitly offline local runtime to interpret a software brief and produce a bounded project configuration plus a dependency-aware 3-8 step plan.
- Validates platform allowlist (Kotlin Android or offline web), project/screen identifiers, names, component flags, summary, step schema, dependency references, and cycles before using model output.
- Added `planProject()` to the autonomous session. `createProjectFromTask()` now uses the local model planner and passes only validated configuration to the unified project factory.
- File creation still goes through proposal validation, static change-quality gate, one explicit approval, and workspace apply. No model output can directly issue shell commands or bypass approval.
- Added planner unit tests and end-to-end session tests. CI result pending.
- This is local-model inference/planning, not fine-tuning or model training. Actual quality depends on the configured model; no model is bundled or downloaded by this code.


## Autonomous project workflow orchestration (2026-12-01)
- Added `autonomous-project-orchestrator.js`: bounded inspect → offline local plan → approved project creation → predefined verification flow.
- Integrated `inspectProject()` and `orchestrateProject(task, {profile})` into the Node autonomous session. Inspection snapshots are bounded and feed existing project-map, code-intelligence, Android, source, and UI diagnostics into the local planner.
- Creation still passes through the unified project factory's quality gate and explicit whole-manifest approval. Verification is a separate approval-gated predefined profile. Denied/blocked creation stops before build; success is reported only after verifier `passed: true`.
- The model's plan steps are retained for traceability; this release does not execute free-form step descriptions as tools. It uses the deterministic supported project factory and fixed verifier profiles.
- Added workflow and session integration tests. CI status is tracked by the commit's GitHub Actions run; this is not local-device verification or model training.


## Workflow checkpoints and safe resume (2026-12-01)
- Added `workflow-checkpoint-store.js`: bounded injected offline persistence, 20-entry retention, validation and explicit listing/removal.
- The project orchestrator records inspected, planned, creating, created, completed, denied, blocked and failed phases.
- Added explicit resume support from inspected/planned/created checkpoints. A caller must approve resume; completed stages are not repeated.
- If execution is interrupted during file creation, the checkpoint remains `creating` and is marked manual-review-only. The system deliberately does not replay a potentially partially applied write operation.
- Session integration is opt-in through an injected `workflowStorage` adapter; no browser storage or implicit filesystem persistence is assumed.
