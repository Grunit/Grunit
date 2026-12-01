# JavaScript web development skill
## Architecture
Inspect entry points, package scripts, dependency versions and framework before proposing changes. Prefer small modules and stable contracts.
## Reliability
- Handle async work with awaited calls and explicit failure states.
- Validate external and user inputs.
- Avoid unsafe DOM injection and eval.
- Use event delegation only when it improves clarity; clean up listeners.
- Keep loading, empty, success and error states explicit.
## Offline-first
Use service workers/cache only when project context warrants it; version caches and provide a fallback when offline. Do not assume caching makes all API data available.
## Tests
Test logic separately from DOM where possible; cover edge cases and asynchronous failure. Verify responsive layouts and accessibility basics.