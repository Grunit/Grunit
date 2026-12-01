# Test Catalog

The advisory test catalog maps observed project files to likely test/lint commands.

## Contract

- Input is a bounded file-path listing supplied by the host.
- Output is candidate commands with detected files and review-required status.
- It does not read package scripts, execute commands, or claim a test command is valid.
- Commands must be reviewed, explicitly approved, and run by a future host executor with a controlled environment.
- Project configuration and scripts are untrusted input. In particular, npm scripts may execute arbitrary code.

## Supported candidate patterns

Node package/test files, direct Node test files, Gradle wrappers/build files, Python pytest/unittest layouts, and npm lint scripts.

## Limits

- 5,000 paths maximum by default.
- 500-character path maximum.
- Root file listing is limited to 100 entries.
- Candidate list is finite and only advisory.

## Future integration

The host should provide actual directory metadata, parse package scripts and Gradle task definitions safely, select the best test command, obtain approval, execute in a disposable sandbox, capture stdout/stderr/exit code, and only then mark evidence as verified.