# Lesson 01 — Debugging from evidence

**Status:** curriculum lesson (not yet verified in a project build).

A bug report is a symptom, not a root cause. Reliable repair requires reproduction, observation, a hypothesis, a targeted change, and regression testing.

## Workflow
- Reproduce and record the smallest steps.
- Locate the first failure in logs or stack traces.
- Inspect surrounding code and state transitions.
- Write a hypothesis that can be disproved.
- Add a regression test.
- Fix narrowly and run tests/build.
- Review the diff and test a restart/clean path if relevant.

## Common traps
- Fixing the last error instead of the first root error.
- Changing many unrelated files at once.
- Removing a feature to hide a failure.
- Assuming successful compilation means correct runtime behavior.
- Reporting a test as passed without actually executing it.

This lesson becomes verified only after a reproducible exercise and review.