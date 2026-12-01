# Recurring error index

NEXUS DEV can retain bounded diagnostic signatures to identify repeated failures across attempts.

- Error text is bounded and common token/password patterns are redacted.
- Signatures normalize paths, line numbers, numeric values, and long hashes so the same failure can be grouped across builds.
- Records are scoped by project and contain counts/timestamps, not full stack traces.
- A repeated error is diagnostic evidence only; it is not a verified fix and does not authorize retries or commands.
- Reuse a repair only by separately retrieving a verified solution from `verified-solution-library.js`.

Inject asynchronous storage with `get(key)` and `set(key,value)`. The module does not access files, network, or the process environment. Storage encryption, concurrency control, and retention policy remain host responsibilities.
