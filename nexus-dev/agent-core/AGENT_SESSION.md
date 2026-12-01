# Agent session lifecycle

This module manages the pure session state, not the execution of tools.

## State flow
`idle → planning → (awaiting_approval) → executing → reviewing → completed`
Planning can restart after a failed check; failed sessions may return to planning. Cancel is supported before terminal completion. Completed/cancelled sessions are terminal.

## Bounds
- Task: 4,000 characters.
- Context: 24,000 characters.
- History: latest 80 events.
- Actions per session: 40.
- Retries: 3.
These are conservative defaults for prototype sessions; hosts should tune them and enforce their own resource limits.

## Integration
Orchestrator should:
1. Create session and record task.
2. Enter planning; generate and validate a plan.
3. Request explicit approval for gated capabilities.
4. Execute one approved bounded action at a time.
5. Record results and enter reviewing.
6. Complete only after review checks pass; otherwise retry within limit or fail.
7. Persist snapshots only through host storage; never serialize secrets.

The state manager does not call a model, terminal, network, or filesystem.
