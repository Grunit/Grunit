# NEXUS DEV Learning Progress

This tracker stores learning state only. It does not imply that an exercise was executed or independently verified.

## Record schema
- `skillId`: stable, lowercase-friendly identifier (1–80 characters; letters, numbers, dot, underscore, hyphen).
- `status`: one of `candidate`, `started`, `practiced`, `verified`.
- `completedExercises`: deduplicated list of exercise IDs, capped at 100.
- `evidenceNotes`: optional notes, max 2,000 characters; do not put secrets here.
- `updatedAt`: parseable date string.

## Suggested transitions
`candidate → started → practiced → verified`. Status changes may be reset when later evidence contradicts a prior result. `verified` must only be set after actual host-run checks and a human/agent review of the evidence. The tracker does not enforce this trust decision; the integration layer must.

## Storage and import
The module receives a host-injected storage interface (`get(key)`, `set(key,value)`). It performs no filesystem or network operations. JSON import accepts schema version 1, caps payload size, validates every record, and merges by skill ID. Export is portable JSON. Never store credentials, tokens, private keys, or sensitive personal data.

## Status meaning
- Candidate: skill/lesson identified, not practiced.
- Started: learning or exercises underway.
- Practiced: practice was performed, but verification criteria have not all passed.
- Verified: evidence-based checks passed and review was completed.
