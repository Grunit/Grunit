# NEXUS DEV roadmap

## Phase 1 — Offline foundation
- [x] Project inspector and deterministic skill router
- [x] Local lesson memory and verified lesson manager
- [x] Workspace path policy
- [x] Execution controller with bounded retries
- [x] Skill/context loader
- [x] Structured model output validator
- [x] Bounded repair-loop abstraction
- [x] Orchestrator glue for model proposal, host approval, and execution
- [ ] Host tests and static validation

## Phase 2 — Real local runtime
- [ ] Package model runtime (llama.cpp or platform-native equivalent)
- [ ] Model selection, storage management, and compatibility check
- [ ] Prompt/context assembly and JSON decoding integration
- [ ] Device benchmark and memory guardrails

## Phase 3 — Real workspace capabilities
- [ ] Host-provided workspace file APIs with symlink containment
- [ ] Diff/patch preview, approve, apply, rollback
- [ ] Process runner with strict executable allowlist, cancellation, timeout, output caps
- [ ] Offline command mode and dependency cache check

## Phase 4 — Autonomous development loop
- [ ] Inspect project -> plan -> approve -> edit -> test/build -> repair -> review
- [ ] Model-directed repair limited to 3 attempts
- [ ] Verified learning store wired to successful results
- [ ] Human-readable run log and export

## Phase 5 — Android packaging
- [ ] Android UI for task entry, project picker, run status, approvals, logs
- [ ] Background-work constraints and cancellation
- [ ] APK packaging, install, offline smoke test
- [ ] Benchmark on target device; adjust model size and context

## Completion criteria
NEXUS is not autonomous until real host adapters, local inference, approvals, tests, build, and device smoke test are all wired and verified. Checkboxes describe source status, not assumed results.
