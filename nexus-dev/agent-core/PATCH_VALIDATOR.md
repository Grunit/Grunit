# Patch validator

`patch-validator.js` checks proposed patch text and file operation metadata before a host considers applying it. It validates paths, duplicate operations, operation count, text size, and update hunk markers. It does not apply patches or validate actual source syntax.

Tests are authored but not run in this environment.
