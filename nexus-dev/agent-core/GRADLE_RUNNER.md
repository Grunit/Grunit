# NEXUS DEV connected Gradle runner

The Android app itself does not contain a JDK or Android SDK and does not execute Gradle. This runner is a real Node.js host-side component for a connected computer that has the JDK, Android SDK, and project dependencies installed.

## Requirements

- Node.js 20+
- JDK compatible with the project's Android Gradle Plugin
- Android SDK and required build-tools installed
- A trusted Android project in the selected workspace with Gradle wrapper files

## Run

From a trusted checkout:

```sh
node nexus-dev/agent-core/run-gradle-build.mjs \
  --workspace /absolute/path/to/android-project \
  --session-id nexus-build-001 \
  --approve
```

The `--approve` flag is mandatory. Review the selected project before using it: Gradle build scripts are executable project code and may access the host's files or network. Run untrusted projects in a disposable VM/container with restricted credentials and network access.

The runner invokes only `./gradlew --no-daemon --stacktrace :app:assembleDebug` with shell spawning disabled. It caps execution at 20 minutes and captured output at 100 KB. It requires the wrapper files to resolve inside the selected workspace. Success is reported only when the expected debug APK exists inside the workspace, is a ZIP archive, and has a consistent central directory containing `AndroidManifest.xml`.

This does not yet connect the Android WebView button to a remote host. A secure pairing/transport protocol, host identity, user consent UI, cancellation channel, and artifact transfer are still required before the mobile app can start builds on another computer.
