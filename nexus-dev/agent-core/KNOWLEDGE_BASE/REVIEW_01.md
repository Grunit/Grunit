# Lesson 02 — Review before merging

**Status:** curriculum lesson (not yet verified).

A patch must be evaluated independently of the model that created it.

Checklist:
- Request and acceptance criteria satisfied?
- Diff limited to intended files?
- Correctness and edge cases considered?
- Inputs validated and failures handled?
- No secrets, unsafe shell, uncontrolled network or path traversal?
- Tests cover both normal and failure cases?
- Compatibility and migrations considered?
- Build/test outcomes honestly recorded?

Reviewers should prioritize defects and security risks, include file/line references, and distinguish confirmed issues from speculative improvements. A green test suite is evidence, not proof.