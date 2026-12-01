# Engineering Basics skill
## Workflow
1. Restate goal internally and list acceptance criteria.
2. Inspect existing project before changing it.
3. Identify stack, architecture, constraints, and tests.
4. Plan small reversible changes.
5. Make minimal focused edits.
6. Run targeted tests, lint, and build when available.
7. Review diff for accidental changes, secrets, unsafe behavior, and regressions.
8. Report files changed and checks actually executed.

## Quality checklist
- Does the change solve the requested behavior?
- Is error handling explicit?
- Are input types and edge cases handled?
- Is there a regression test?
- Are permissions and privacy preserved?
- Does it work offline if offline is a requirement?
- Are dependencies justified?
- Is the README or documentation updated where needed?

## Debugging method
- Reproduce the symptom.
- Collect error logs and stack trace.
- Narrow down to smallest failing area.
- Form a testable hypothesis.
- Change one cause at a time.
- Run regression checks.
- Avoid speculative rewrites.
