# Command Runner contract

`command-runner.js` validates a narrow executable allowlist and bounds args, timeout and output. Execution is delegated to a host-injected `hostRun`; an approval callback is required before each command.

**Not a sandbox:** the host must enforce an OS sandbox, workspace-only cwd, process isolation, timeout termination and output truncation. This module does not spawn processes and is not safe to wire to an unrestricted shell. Commands with arbitrary shell strings are intentionally unsupported.
