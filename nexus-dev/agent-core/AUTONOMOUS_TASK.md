# Autonomous Task Orchestrator

`autonomous-task.js` wires local plan generation to dependency-aware scheduled execution. The executor callback is host-injected; this module does not execute shell commands, modify files, or access the network. Steps are serial, dependency-aware, and execution stops on first failure. No automatic file edits are performed.
