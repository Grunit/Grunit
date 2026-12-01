# Code Intelligence

Bounded static source listing analyzer. The host provides source files; this module performs no filesystem or network access.

- Counts files and source characters by extension.
- Identifies common JS/TS entrypoint names.
- Extracts relative import/require/dynamic-import references.
- Resolves local references against known paths and reports missing ones.
- Caps files, per-file content, and total source text.

Limitations: heuristic parsing only; not a full language parser. It currently resolves JS/TS extensions and does not evaluate or execute source.