# NEXUS practice lab

Exercises are intentionally small and can be completed using any language. The agent must not mark an exercise as completed without host-observed execution and review.

## Exercise 01 — Add a filter
**Goal:** Add a toggle that filters a list to incomplete items.
**Constraints:** Keep data storage unchanged. Handle an empty result. Write a test for on/off behavior.
**Evidence:** test output, diff review, manual screen check.

## Exercise 02 — Find a root cause
**Goal:** Given a reproducible failure, locate the first meaningful error and explain why it occurs.
**Constraints:** Do not change code until the hypothesis is recorded. Add a regression test.
**Evidence:** reproduction steps, test before/after, diff.

## Exercise 03 — Validate inputs
**Goal:** Add validation for an input boundary (empty string, too long, malformed).
**Constraints:** Do not trust UI-only validation; cover boundary cases.
**Evidence:** tests for valid, invalid, and boundary values.

## Exercise 04 — Offline behavior
**Goal:** Make a small feature usable without network.
**Constraints:** No new network dependency. Explain cache/fallback and how to test airplane mode.
**Evidence:** offline test or reproducible manual test plus diff.

## Exercise 05 — Review a patch
**Goal:** Inspect a patch for correctness, security, compatibility, and test gaps.
**Constraints:** Findings sorted by severity. Distinguish confirmed defects from speculative concerns.
**Evidence:** review report with file/line references.

## Lesson verification gate
A candidate lesson is not verified merely because a model says so. Required fields: exercise, expected behavior, observed behavior, verification method, review note, host-recorded passed=true, and at least one evidence reference (test output, build log, or review artifact). The evaluator only checks record completeness; it does not run tests or authenticate evidence. The host must supply trustworthy results.

## Progress
Reading a lesson is exposure. Completing an exercise with reviewed evidence is practice. Repeated successful independent exercises can justify a proficiency label, but never infer mastery from lesson ingestion alone.