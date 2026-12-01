# Pipeline Contract

Validators bound and normalize model-generated plan steps and file-operation proposals. Plans require at least one step, unique IDs, known dependencies and no dependency cycles. Updates/deletes require expected-content preconditions. Treat all model-generated plans and patches as untrusted.

Validation is integrated at the core facade boundary. The host must enforce scope, permissions and approval against the exact validated proposal.

This module does not execute, apply or approve changes. Tests are authored but not run in this environment.
