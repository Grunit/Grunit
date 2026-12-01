# Node Agent Workspace

`node-agent-workspace.js` composes the Node filesystem host with the workspace manager and patch application. Direct writes, deletes, and patch application require the caller to pass `approved: true`; patch operations retain expected-content checks and rollback. An optional approval callback is exposed for host UI integration but must be invoked by the host. Tests authored, not executed.
