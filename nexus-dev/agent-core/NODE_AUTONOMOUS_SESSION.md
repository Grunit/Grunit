# Node Autonomous Session

Composition facade connecting the offline local planner, model-backed file proposer, approval-gated Node host, dependency scheduler, predefined verifier, and bounded repair loop.

- `plan(task, context)`: invokes the configured offline runtime and validates its JSON plan.
- `run(task, context)`: schedules validated steps serially. Unless a custom `stepExecutor` is injected, it uses `createLocalCodeProposer` plus `createSafeStepExecutor` to generate structured file operations.
- The default proposer reads a bounded workspace snapshot, marks project contents as untrusted, requests JSON-only file operations from the local model, and supplies fresh expected file contents for update/delete conflict checks.
- Every proposed patch requires explicit approval before application. Arbitrary model-generated shell commands are not executed.
- A denied proposal or empty proposal fails the current step rather than being counted as completed.
- `verify(profile)`: runs a fixed project verification profile through the host approval gate.
- `runAndVerify(task, profile, context)`: executes the plan and only then invokes verification; if execution fails, verification is skipped. Overall completion requires an explicit passing verification result.
- `repair(task, plan, context)`: uses the bounded repair loop and same checked step executor. If no custom `repairPlanner` is supplied, the configured offline local model creates a replacement plan from bounded failure feedback, recurring error signatures, project diagnostics, and advisory verified lessons.\n- `repairAndVerify(task, plan, profile, context, lesson)`: runs bounded repair, then invokes the host verification profile. A lesson is stored only when host verification explicitly passes.
- `host`: filesystem and command capabilities require approval.

The default executor is a controlled file-editing bridge, not a security sandbox. Production use still requires OS-level isolation, safe local model installation, real adapter tests, and review of each patch. Tests are authored; not run in this environment.


## Full project workflow
- `inspectProject()` reads a bounded workspace listing and source snapshot, then builds a compact project context with import/code intelligence, Android structure, source, and UI diagnostics.
- `orchestrateProject(task, {profile})` performs inspection, offline local-model planning, one approved project-factory application, and one predefined build/test verification.
- A creation denial/block stops the workflow before verification. A build is considered complete only when the host verifier explicitly returns `passed: true`. The verification command itself requires host approval.
- The plan's natural-language steps are preserved for audit; only supported factory actions and fixed verifier profiles execute. Arbitrary model-generated commands remain prohibited.


## Checkpointing and recovery
Pass an injected `workflowStorage` adapter with `getItem(key)` and `setItem(key,value)` to `createNodeAutonomousSession`. Use `listWorkflowCheckpoints()` to review saved workflows and `resumeProjectWorkflow(id,{approved:true})` to explicitly resume an inspected, planned, or created workflow. The orchestrator skips stages already completed in the saved checkpoint. An interrupted `creating` phase is intentionally not auto-replayed; inspect the workspace manually before starting a new workflow, because file application may have been partially completed.
