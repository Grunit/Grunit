# Node Agent Host

Composes the Node workspace adapter and bounded subprocess host into one local host facade.

`createNodeAgentHost(workspaceRoot, { approval, commandLimits })` returns:
- `workspace`: read/list plus approval-gated write, delete, and patch application.
- `commandHost`: low-level bounded subprocess host.
- `runCommand`: command-runner API that requires approval.

All commands use the fixed workspace as cwd, spawn without a shell, and are subject to allowlist, timeout, and output limits. This is defense-in-depth, not a secure sandbox; host deployments still need OS-level isolation and network policy.

Tests authored; not executed in this environment.
