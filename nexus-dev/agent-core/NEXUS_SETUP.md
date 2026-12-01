# NEXUS DEV setup checker

Run with Node.js 20 or newer:

```sh
node nexus-setup.js
node nexus-setup.js --json
node --test nexus-setup.test.js
```

The checker reports Node.js, llama.cpp CLI, Java, Gradle, and an optional explicitly supplied model path. It does not install packages, download models, modify shell profiles, or contact a network service. The current CLI uses no model-path flag yet; call `inspectEnvironment({modelPath})` from an integrating host to include a local model file check.

A missing Java/Gradle check is informational for non-Android work. A missing llama.cpp executable or model path means local inference is not ready. The report is a prerequisite diagnostic, not proof that the model loads or that a build works.

For Android APK builds, also configure Android SDK/Build Tools and verify the project's Gradle wrapper. OS-level isolation is still required before exposing project files or commands to an autonomous agent.
