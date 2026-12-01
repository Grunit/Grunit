# Language diagnostics

Bounded deterministic checks for host-supplied source snapshots:
- Java/Kotlin declared package versus conventional `src/main/java|kotlin` directory;
- Gradle version-catalog `libs.*` and `libs.plugins.*` references versus simple aliases in `gradle/libs.versions.toml`;
- Python relative imports versus supplied `.py` modules and package `__init__.py` files.

The checks are advisory. They do not parse full Java/Kotlin/Python/Gradle/TOML grammars, resolve dependencies, inspect generated sources, or invoke compilers. Partial source snapshots can cause false positives.
