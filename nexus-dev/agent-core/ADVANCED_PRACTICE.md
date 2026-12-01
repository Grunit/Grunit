# Advanced practice sequence
These exercises are curriculum prompts, not completed work. Each requires implementation and host-confirmed evidence.

## 06 — Complexity comparison
Implement linear search and binary search; test empty/single/duplicate/sorted/unsorted input. Explain preconditions and Big-O.

## 07 — Async failure recovery
Build a small async task that may fail. Add bounded retries, cancellation, and a clear final error. Test success, repeated failure, and cancellation.

## 08 — Android lifecycle
Build a tiny screen with state that survives rotation. Test navigation, rotation and process recreation as feasible; document what is not covered.

## 09 — Web offline cache
Implement a small static offline fallback. Test first visit, cached revisit, cache version change and offline launch. Do not cache sensitive data.

## 10 — Python safe file operation
Create a script that reads only from an allow-listed directory, rejects path traversal and writes atomically. Test traversal, missing files, and interrupted write behavior.

## 11 — Agent tool schema
Define a typed tool request with allow-listed operations, bounded arguments and approval metadata. Test malformed and prohibited requests. The model cannot grant itself approval.

## 12 — Patch review
Review a deliberately flawed change: detect unsafe path handling, missing tests, exception swallowing, and unbounded retries. Provide severity-ranked findings and propose a regression test for each confirmed defect.

## Completion criteria
Each task has code, tests, observed test result, review, and evidence reference. Lessons remain unverified until host-confirmed.