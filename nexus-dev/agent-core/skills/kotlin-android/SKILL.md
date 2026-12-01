# Kotlin and Android development skill
## Project discovery
Inspect Gradle files, Android plugin and Kotlin versions, manifest, module structure, minSdk/targetSdk and current build instructions before changing dependencies.
## Kotlin
Use null safety deliberately; avoid !! unless invariant is documented. Prefer immutable val, sealed types for state, small functions and explicit error handling. Coroutines must respect lifecycle and cancellation.
## Android
- UI state should survive configuration changes where appropriate.
- Avoid blocking the main thread; use lifecycle-aware coroutine scopes.
- Request runtime permissions only when needed and explain denial/fallback.
- Inspect startup path, manifest, resources and navigation for blank-screen failures.
- Keep secrets out of source, logs and APK assets.
## Validation
Run targeted tests, then Gradle build. Report exact tasks and observed outcomes. APK validation includes existence, package metadata, install/launch and smoke test where possible. Never claim an APK was produced without artifact evidence.