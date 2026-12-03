# NEXUS DEV

Автономный AI coding agent — проектируемая система для создания приложений, написания кода, запуска тестов, исправления ошибок и сборки APK/Web.

## Прототип 0.1
- Dashboard UI
- Task queue (in-memory prototype)
- System log
- Mobile-responsive layout

## Roadmap
1. Persistent task storage and project registry
2. AI provider configuration (API keys stored server-side, never in client code)
3. Agent planning + coding tools
4. Sandboxed execution
5. Build/test pipeline (Android APK, web apps)
6. GitHub integration and release artifact delivery
7. Permission gates and audit logs

## Security
Do not run generated code on the host without sandboxing. Keep secrets server-side. Require approval for destructive actions, deployments, publishing, or external purchases.


## Isolated Android APK builder (Windows)

The Windows desktop can build the generated Android scaffold only through the Docker sandbox adapter. It never falls back to running generated Gradle scripts directly on Windows.

One-time setup (requires Docker Desktop in Linux-container mode, internet access for downloading the toolchain, and several GB of free disk space):

1. Install and start Docker Desktop.
2. Open PowerShell in `nexus-dev/agent-core`.
3. Run `./build-android-builder.ps1`.
4. Wait until the local image `nexus-android-builder:offline` is created.

The image pins JDK 17, Gradle 8.10.2, Android SDK Platform 35 and Build Tools 35.0.0. It warms the Gradle dependency cache during image creation. Subsequent project builds use `--offline`, `--network=none`, a read-only container root, dropped Linux capabilities, bounded memory/CPU/PIDs, and a temporary project directory that is deleted after the build.

The first image setup needs internet. Actual project compilation does not. If Docker or the local image is missing, NEXUS refuses to run Gradle on the Windows host.
