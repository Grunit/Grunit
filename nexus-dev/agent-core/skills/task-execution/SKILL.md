# Task execution skill

## Goal
Execute bounded tasks using host-provided handlers; the controller itself must not assume shell or filesystem access.

## Procedure
1. Break the task into explicit, ordered steps with a clear expected result.
2. Inspect first. Do not edit before understanding files and constraints.
3. Keep steps small; use at most 24 steps per run.
4. Every write/delete/install/network/publish/credential step requires explicit approval.
5. Use only registered host handlers. If a handler is missing, block rather than improvise.
6. Retry transient failures at most twice; retain the failure text.
7. After changes, run available tests and review diffs.
8. Mark completion only when all steps return success. Otherwise use blocked/failed status.
9. Save a reusable lesson only when its fix is verified by test/build/review.

## Expected step types
Host may register: inspect, read, analyze, write, test, build, review. Dangerous types are approval-gated. This skill is reference guidance and is not executable code.
