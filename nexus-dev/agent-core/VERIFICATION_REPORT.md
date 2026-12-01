# Verification Report

This module summarizes results reported by a host executor. It does not run commands and does not independently validate logs.

## Status meanings
- **passed**: host reports exit code 0.
- **failed**: host reports non-zero exit code.
- **skipped**: test was deliberately skipped.
- **not_run**: no execution result exists.

Overall is **failed** if any failure is reported, **passed** only when all entries are passed, and **incomplete** if there are skipped/not-run entries or no results. Host-reported evidence must never be presented as independently verified by this module.

## Limits
50 result entries maximum; 12,000 output characters per result.