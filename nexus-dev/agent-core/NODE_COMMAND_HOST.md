# Node Command Host

A host-side subprocess adapter for the NEXUS command-runner contract.

- Uses `spawn` with `shell:false`; the executable must be allowlisted.
- Working directory is pinned to the configured workspace root.
- Timeout and output capture are bounded.
- Dangerous command patterns are rejected.
- Approval must be enforced by `createCommandRunner` before invoking this host.
- This is not an OS sandbox. Run it in a restricted account/container with filesystem, network, and process limits. Arguments can still invoke powerful behavior in allowlisted tools.

Tests are authored but have not been run in this environment.
