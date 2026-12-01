# Android project analyzer

Pure offline analyzer for host-supplied Android project listings and bounded source snapshots. It reports conventional Gradle wrapper, module, manifest, SDK, namespace/applicationId, source-set, repository visibility, and Java/Kotlin target configuration hints.

The analyzer does not read the filesystem, execute Gradle, resolve dependencies, compile sources, or build an APK. Gradle Kotlin/Groovy DSL is only inspected with conservative patterns; version catalogs, convention plugins, generated files, and dynamic values can be missed. Findings are advisory and must be checked against a real Gradle sync/build.
