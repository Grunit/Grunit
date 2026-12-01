# Node Workspace Host Adapter

`node-workspace-host.js` provides a real Node filesystem host for NEXUS DEV, scoped to a workspace root. It rejects traversal, symlink targets, oversized reads/writes and non-regular file removal. Writes are staged in a temporary sibling then renamed. This adapter is intended for local desktop/runtime use; approval is enforced by the higher-level workspace manager/patch application. Tests are authored but not run in this environment.
