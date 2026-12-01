# Rollback capability preflight

The patch-apply module now requires the host adapter to expose rollback primitives before it mutates files:
- create operations require both `write` and `remove`;
- update operations require `write`;
- delete operations require both `remove` and `write` (restore capability).

These are checked during preflight, before any mutation. This prevents a predictable missing rollback method from being discovered only after a partial patch.

This still does not guarantee rollback: adapters can fail at runtime, and process interruption can occur. The implementation attempts reverse-order recovery and reports incomplete rollback errors. Host adapters should additionally use safe atomic writes and a workspace sandbox.
