# NEXUS DEV for Windows

This is the first Windows desktop shell. It reuses the current NEXUS DEV WebView interface as a renderer and packages it with Electron.

## Local development

Requirements: Windows 10/11 x64, Node.js 20+.

\`\`\`powershell
cd nexus-dev/windows
npm install
npm start
\`\`\`

Build the NSIS installer:

\`\`\`powershell
npm run dist:win
\`\`\`

The installer is written to \`dist/NEXUS-DEV-Setup-0.1.0-x64.exe\`.

## Security boundary

- Renderer runs with context isolation, sandbox enabled and Node integration disabled.
- The preload exposes only a small, explicit IPC API.
- New windows and navigation away from the local app are blocked.
- The renderer can list folders and read/write UTF-8 text files only inside the selected workspace; symbolic links are skipped in listings and resolved paths are checked against the workspace root.
- File reads and writes are limited to 1 MiB per file. The renderer receives no direct filesystem or process API.
- The Windows-only workspace panel supports folder selection, browsing, opening, creating and saving text files.
- Build-environment diagnostics inspect \`JAVA_HOME\`, Android SDK platforms/build-tools folders, and Gradle wrapper presence. They do not execute Gradle or project scripts.
- Project preflight checks Gradle project files, wrapper components, symbolic links/junctions and bounded file/size limits. It is read-only.
- A standalone snapshot module now copies a bounded workspace into a new destination outside the source, skips common caches, rejects links, hard links and special files, checks file identity/metadata during copying, and returns a SHA-256 digest. It never executes project code. It is not yet connected to the UI or a build worker.
- The build execution threat model and mandatory sandbox requirements are documented in [BUILD_EXECUTION_SECURITY.md](./BUILD_EXECUTION_SECURITY.md).
- Do not execute generated or imported project code on the host until a separately reviewed OS/container sandbox is available.

## Current limitations

This is an initial desktop shell and installer pipeline, not feature parity with Android. The local GGUF inference backend, native vision/mmproj path, camera integration, workspace-wide review/apply flow, a safe OS/container command executor, and desktop build executor still need Windows-specific implementation and tests. Toolchain diagnostics are read-only and do not prove that a build can complete. Android remains independently built by its existing workflow.