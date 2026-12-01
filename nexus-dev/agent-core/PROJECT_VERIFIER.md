# Project Verifier

Predefined verification profiles routed through the existing approval-gated command runner:
- `node-test`: `npm test`
- `web-build`: `npm run build`
- `android-debug`: `./gradlew assembleDebug`
- `android-test`: `./gradlew test`

No arbitrary command strings or model-generated command arguments are accepted. Each run still requires the command runner's approval callback. Android profiles require a Gradle wrapper and Android SDK in the host environment. Tests authored, not run.
