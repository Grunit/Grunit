# NEXUS execution controller status

## Added
- Bounded injected-handler controller (24 step maximum).
- Approval gates for writes/deletes/installs/network/publish/credentials.
- Bounded retries and explicit failed/blocked states.
- Safe workspace adapter wrapper using workspace path policy.
- Command policy builder with allowlisted executable/argument pairs, timeout/output caps, and network approval check.
- Agent loop integration blueprint.

## Not yet connected
- Host filesystem adapter and real workspace.
- Process spawn runner and cancellation.
- Model runtime/inference and planner parser.
- Approval UX and diff viewer.
- Test/build execution from host.
- Android packaging and device installation.

Tests exist but are not executed in this environment. These modules are policies/adapters; they do not grant the repository agent real filesystem or terminal access by themselves.
