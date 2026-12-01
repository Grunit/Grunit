# Plan scheduler

A dependency-aware execution-state tracker for validated plans. It does not execute tasks or call models.

- Keeps step order and dependencies.
- Promotes pending steps to ready when all dependencies are done.
- Supports ready/running/done/blocked/failed transitions, retry, bounded error text, and attempt count.
- Rejects missing dependencies, duplicate IDs, self-dependencies, cycles, and plans over 30 steps.
- Intended to be connected to the orchestrator after interface tests; currently standalone.
