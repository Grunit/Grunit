# Coding Pipeline

Injected handlers connect the analysis, planning, proposal, approved application, testing and review stages.

Sequence: analyze → plan → propose → approval gate → apply → test → review → bounded repair (maximum 2 cycles).

If approval is not supplied, the pipeline returns `awaiting_approval` without applying changes. If review cannot accept within the bounded repair cycles, it returns `needs_review` instead of claiming completion.

This coordinator is an orchestration prototype. Handlers must be backed by real model/runtime and host capabilities. The pipeline itself does not read/write files, run commands, or independently verify test results.