# NEXUS DEV for Windows

This is the first Windows desktop shell. It reuses the current NEXUS DEV WebView interface as a renderer and packages it with Electron.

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
- Selecting a workspace currently records its path in the desktop main process; broad filesystem access and command execution are not exposed to the renderer.
- Do not execute generated or imported project code on the host until a separately reviewed OS/container sandbox is available.

## Current limitations

This is an initial desktop shell and installer pipeline, not feature parity with Android. The local GGUF inference backend, native vision/mmproj path, camera integration, full workspace review/apply flow, and desktop build executor still need Windows-specific implementation and tests. Android remains independently built by its existing workflow.
