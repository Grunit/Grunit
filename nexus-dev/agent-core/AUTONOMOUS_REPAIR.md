# Autonomous Repair

`autonomous-repair.js` runs validated plans using the dependency scheduler and retries through a host-injected replanner after execution failures. Repair cycles are capped at 2 (default 1); plan validation runs on each revised plan. No commands or file operations are performed directly. Host callback must provide actual execution evidence.
