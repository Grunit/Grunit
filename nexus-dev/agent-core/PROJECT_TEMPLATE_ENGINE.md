# Project template engine

The offline template engine returns deterministic, create-only file proposals for:
- android-kotlin-basic: Kotlin/Gradle Android starter with explicit exported launcher activity, SDK settings, Java/Kotlin 17 targets, and a minimal Activity.
- web-vanilla: dependency-free HTML/CSS/JS starter with keyboard-visible button focus and an ARIA live status region.

It never writes to disk. The caller must send returned file operations through the normal quality gate, workspace policy, and explicit approval. Existing files must not be overwritten. The Android template omits generated wrapper scripts/JAR and requires a trusted Gradle wrapper bootstrap and an installed Android SDK before a build. Plugin/dependency resolution may require network or populated caches; generation itself is offline.
