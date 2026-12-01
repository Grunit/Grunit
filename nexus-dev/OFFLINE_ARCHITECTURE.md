# NEXUS DEV — Offline-first architecture

## Goal
NEXUS DEV is a local coding agent. After setup, it must work without a server, cloud model, or internet connection.

## Local components
- **Model runtime:** local inference process (initial integration target: Ollama or llama.cpp; no mandatory cloud endpoint).
- **Model:** choose based on device RAM/CPU/GPU. Download once, then store locally. Model files can also be transferred manually.
- **Workspace:** local project folders, source files, task history, notes, and checkpoints.
- **Agent loop:** Plan → inspect workspace → propose changes → execute approved tools → test → diagnose → retry → summarize.
- **Tools:** filesystem access restricted to workspace; terminal commands allowlisted; tests and builds run locally.
- **Offline build:** local JDK, Android SDK, Gradle dependencies and Web tooling must be installed/cached before offline builds can work.
- **Sync:** GitHub is optional and disabled unless user explicitly asks and connectivity is available.

## Offline guarantee
The app must not silently call remote APIs, telemetry, model endpoints, or download packages. Network access is off by default. A task that needs missing dependencies reports exactly what is missing and offers a manual import/setup route.

## Safety
- Keep secrets out of logs and model context where possible.
- Require confirmation before deleting files, changing files outside the workspace, running untrusted scripts, or publishing.
- Make a checkpoint before edits; provide diff and rollback.
- Never claim a build/test passed unless the command actually ran and its result was captured.

## Device reality
Local model speed and quality depend on RAM, CPU/GPU and storage. Android phones may be suitable for smaller models and lightweight edits, but a phone may not have enough memory or storage for larger models or full Android builds. NEXUS should detect capabilities before choosing a model or build path.

## Modes
1. **Offline-only (default):** network disabled; local model/tools only.
2. **Manual import:** user transfers model, SDK or dependencies by file.
3. **Optional Git sync:** explicit user action; never required for core operation.
