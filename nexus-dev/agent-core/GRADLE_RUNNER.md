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

## Command host approval boundary

`node-command-host.js` now denies execution by default and requires a trusted host-supplied `authorizeCommand` callback to approve the exact executable, argument list, working directory, and timeout immediately before process spawn. The request and its argument array are frozen before approval. The composed agent host routes direct command-host calls and predefined verification commands through this same gate.

This approval gate is **not an operating-system sandbox**. An approved `node -e`, Python script, package lifecycle script, or Gradle build can still access resources available to the host account. Keep the host private and use a disposable VM/container with least-privilege credentials, filesystem restrictions, and controlled network access for untrusted generated projects. A command approval is not proof that the command is safe.

This does not yet connect the Android WebView button to a remote host. A secure pairing/transport protocol, host identity, phone-side consent UI, cancellation channel, and artifact transfer are still required before the mobile app can start builds on another computer.

## Pairing security core (not yet a transport)

`host-pairing.js` provides a transport-independent pairing authority for the future phone-to-host protocol:

- Issues random 256-bit, client-bound challenges with a short expiry.
- Verifies HMAC-SHA256 proofs using constant-time comparison.
- Allows at most five invalid proof attempts per challenge; a valid proof consumes the challenge.
- Creates random bearer session tokens, stores only SHA-256 token hashes, and enforces session expiry.
- Supports immediate session revocation and bounded in-memory challenge/session registries.

The authority is currently a library, not a running network service. It does not provision or exchange the shared secret, persist sessions across host restarts, authenticate a real phone connection, encrypt transport, or connect to the Android UI. Do not expose it on a network or treat it as production pairing until those pieces are implemented and reviewed. The next integration milestone is a loopback-only host service with explicit phone-side approval, authenticated encrypted transport, replay protection, cancellation, and APK transfer; LAN exposure should remain disabled until that milestone is security-tested.
