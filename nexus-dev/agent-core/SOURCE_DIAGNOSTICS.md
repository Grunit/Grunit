# Source diagnostics

Offline, bounded, deterministic source/project checks for NEXUS DEV. The analyzer consumes only host-supplied file listings and source text; it never reads files, installs dependencies, invokes compilers, or runs tests.

## Checks
- unresolved relative JS/TS imports within the supplied source snapshot;
- malformed `package.json` and empty npm script definitions;
- Gradle settings module includes without a corresponding supplied module build file;
- Android activities/aliases with intent filters missing explicit `android:exported` when a supplied Gradle file indicates target SDK 31+.

Findings are sorted by severity and path. High-severity findings produce `needs_attention`; other findings require review. This is advisory static analysis, not proof of a build failure or successful build.

## Limits and false positives
Import aliases, generated code, conditional exports, Gradle conventions/plugins, and incomplete snapshots can cause false positives or missed findings. The analyzer does not parse full Gradle/Kotlin/Android XML grammars and does not replace Android Lint, compiler diagnostics, dependency audits, SAST, or actual tests. Its limitations are included in each report.
