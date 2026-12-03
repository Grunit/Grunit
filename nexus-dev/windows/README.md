# NEXUS DEV for Windows

This is the Windows desktop shell. It reuses the NEXUS DEV WebView interface as a renderer and packages it with Electron.

## Local development

Requirements: Windows 10/11 x64, Node.js 20+.

```powershell
cd nexus-dev/windows
npm install
npm start
```

Build the NSIS installer:

```powershell
npm run dist:win
```

The installer is written to `dist/NEXUS-DEV-Setup-0.1.0-x64.exe`.

## Security boundary

- Renderer runs with context isolation, sandbox enabled and Node integration disabled.
- The preload exposes only a small, explicit IPC API.
- New windows and navigation away from the local app are blocked.
- The renderer can list folders and read/write UTF-8 text files only inside the selected workspace; symbolic links are skipped in listings and resolved paths are checked against the workspace root.
- File reads and writes are limited to 1 MiB per file. The renderer receives no direct filesystem or process API.
- The Windows-only workspace panel supports folder selection, browsing, opening, creating and saving text files.
- Build-environment diagnostics inspect `JAVA_HOME`, Android SDK platforms/build-tools folders, and Gradle wrapper presence. They do not execute Gradle or project scripts.
- Project preflight checks Gradle project files, wrapper components, symbolic links/junctions and bounded file/size limits. It is read-only.
- The Windows workspace panel can prepare a user-confirmed temporary copy outside the source workspace and display file count, total size and SHA-256. The digest is framed over sorted relative paths, entry types, file sizes and file contents (including empty files/directories); ignored build caches are excluded. It rejects links, hard links and special files, checks file identity/metadata during copying, and cleans the copy on request or during normal app shutdown.
- Snapshot cleanup is constrained to the app's dedicated temporary snapshot directory. The snapshot is a detached working copy, not an immutable filesystem snapshot.
- Snapshot preparation does not execute project code, invoke Gradle, or start a build worker. A successful snapshot must not be interpreted as build readiness.
- The build execution threat model and mandatory sandbox requirements are documented in [BUILD_EXECUTION_SECURITY.md](./BUILD_EXECUTION_SECURITY.md).
- Do not execute generated or imported project code on the host until a separately reviewed OS/container sandbox is available.

## Current limitations

This is an initial desktop shell and installer pipeline, not feature parity with Android. The local GGUF inference bridge is now exposed in the Windows desktop panel: choose a GGUF file and a trusted local llama.cpp executable, validate the GGUF header, submit a prompt, cancel generation, and clear the selected model. The CLI loads the model into memory for each one-shot generation (it is not kept resident between requests). The selected executable and model remain local; the adapter passes prompts using llama.cpp's documented -p / -st arguments, launches without a shell, and enables --offline. This is an integration seam, not a bundled inference distribution: users must supply a compatible llama-cli.exe and GGUF model. Native vision/mmproj path, camera integration, workspace-wide review/apply flow, a safe OS/container command executor, and desktop build executor still need Windows-specific implementation and tests. Toolchain diagnostics are read-only and do not prove that a build can complete. Android remains independently built by its existing workflow.
