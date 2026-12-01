# Change quality and security gate

`assessChangeQuality(operations)` performs deterministic, source-level checks before approval.

- Blocks malformed/traversal paths, protected credential and VCS paths, embedded credential patterns, disabled TLS verification, and selected dangerous code constructs.
- Flags file deletion, duplicate targets, debugger statements, placeholders, and unsafe HTML sinks for review.
- Enforces operation and content bounds.
- It never executes code, resolves dependencies, proves correctness, measures actual test coverage, or replaces human review.
- A `clear` result is not an approval. Every write still requires the existing explicit approval callback.
- Pattern matching is heuristic: false positives and false negatives are possible. Host filesystem isolation, secret scanning, SAST, tests, and review remain necessary.
