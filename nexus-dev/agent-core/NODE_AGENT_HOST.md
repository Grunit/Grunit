# Node Agent Host

Composes the Node workspace adapter, bounded subprocess host, and predefined project verifier.

`createNodeAgentHost(workspaceRoot, { approval, commandLimits })` returns:
- `workspace`: read/list plus approval-gated write, delete, and patch application.
- `commandHost`: low-level bounded subprocess host.
- `runCommand`: command-runner API that requires approval.
- `verifyProject(profile)`: runs one predefined verification profile (`node-test`, `web-build`, `android-debug`, or `android-test`) through the same approval-gated runner.

Verification profiles are fixed in source; callers cannot pass arbitrary executable strings through this API. A denied command is returned as `status: "denied"` and is not treated as a passing verification.

All commands use the fixed workspace as cwd, spawn without a shell, and are subject to allowlist, timeout, and output limits. This is defense-in-depth, not a secure sandbox; host deployments still need OS-level isolation and network policy.

Tests authored; not executed in this environment.
