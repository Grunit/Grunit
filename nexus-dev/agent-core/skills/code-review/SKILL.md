---
name: code-review
description: Review changes for correctness, security, maintainability, regressions, and test coverage.
---
# Code review

Review in priority order:
1. Correctness: does the change satisfy the request and edge cases?
2. Security: injection, unsafe paths, secrets, privilege boundaries, unexpected network access.
3. Reliability: failure handling, retries, resource limits, cancellation, partial writes.
4. Compatibility: API behavior, platform versions, migration and dependencies.
5. Maintainability: clear names, small functions, no duplicated logic, useful comments.
6. Tests: meaningful success/failure/edge cases and regression coverage.

Report findings first, sorted by severity, with file and line references. Separate confirmed defects from questions or suggestions. Avoid style-only comments unless the style harms readability. Check diff scope and ensure no unrelated edits. Do not approve a change just because tests pass; inspect what tests do and what they omit.