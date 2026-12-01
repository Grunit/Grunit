# Android Debugging Skill

## Purpose
Diagnose Android build/runtime failures with evidence, not guesses. Work offline unless the user explicitly authorizes network access.

## Procedure
1. Identify project stack from files (Gradle Kotlin/Groovy, AndroidManifest, source tree).
2. Reproduce using the smallest available command. Record exact command and full error excerpt.
3. Classify: dependency/cache, Gradle/JDK/SDK mismatch, manifest/permission, lifecycle, UI/rendering, runtime crash, resource issue, device compatibility.
4. Locate the first meaningful failure, not the final cascading error.
5. State a hypothesis and make one targeted patch at a time.
6. Rerun the failing check. If blocked, report missing SDK/tool/cache; never pretend it passed.
7. Inspect diff and confirm no unrelated changes.

## Offline checks
- Confirm Gradle wrapper and dependency cache exist before using offline mode.
- Use local JDK/Android SDK paths if configured.
- If required artifacts are missing, stop and report exact missing item; do not download automatically.

## Black-screen checklist
- Verify launcher Activity/entry point and exported flag.
- Inspect crash log/stack trace and startup exceptions.
- Check WebView/Compose/View initialization, blank content, theme contrast, navigation and permissions.
- Check app process and logs on device/emulator when available.
- Do not claim a fix without reproducing or verifying the startup path.

## Lesson capture
Record only confirmed causes and tested fixes in local memory. Label unresolved hypotheses as low confidence.
