# Testing and Repair Skill

## Test-first repair loop
1. Convert the user request into acceptance checks.
2. Identify the closest existing tests and validation commands.
3. Reproduce a failure before changing code when possible.
4. Add or adjust a regression test for the failure.
5. Implement a minimal change.
6. Run focused tests, then broader checks if available.
7. Review test output and diff.
8. Report exact command, outcome, and untested areas.

## Failure handling
- Never suppress or delete a failing test just to get green.
- Do not replace real validation with mock success.
- If tooling is unavailable, provide a blocked status with required tool and version.
- If an attempt fails, save a lesson only after the cause/fix is confirmed.

## Quality gate
A task is complete only when acceptance criteria are satisfied or clearly marked blocked. A code change without verification is "implemented, not verified."
