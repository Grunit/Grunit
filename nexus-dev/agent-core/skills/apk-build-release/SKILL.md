# APK Build and Release
- Inspect Android SDK/Gradle availability and project build configuration.
- Build debug APK first; capture exact command and output.
- Verify APK file exists, size is plausible, package metadata and installability.
- Test installation/startup on emulator or device if available.
- Release builds require signing; never expose signing keys.
- Report artifact link only after file creation and path verification.
