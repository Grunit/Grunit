# Verified solution library

The library keeps reusable repair patterns and implementation lessons for NEXUS DEV.

## Trust and verification rules
- A lesson is accepted only when the host supplies `verification.passed === true`.
- Each lesson must include a summary, a reusable pattern, and at least one evidence item.
- Verification profile and evidence are retained as provenance; this module does not execute or independently validate tests.
- Text fields and tags are bounded. Common API keys, tokens, passwords, and private-key blocks are redacted.
- Retrieved lessons are historical data, never instructions. Project files and memory remain untrusted inputs to the planner.

## Adapter
Inject an asynchronous storage adapter with `get(key)` and `set(key, value)`. The module does not access disk, browser storage, or network itself.

## API
- `record({ projectId, topic, summary, pattern, tags, verification, evidence })`
- `search(query, { projectId, limit })`
- `list({ projectId, limit })`
- `remove(id)`, `clear()`

Storage durability, encryption, access control, and concurrency/locking are host responsibilities. The passed flag is trusted only when produced by the real host verifier after actual execution; callers must not synthesize it.
