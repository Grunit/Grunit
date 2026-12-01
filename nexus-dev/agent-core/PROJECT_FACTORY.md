# Unified project factory

`generateProjectBlueprint(options)` composes the existing deterministic project generators into one create-only proposal:

1. Android Kotlin or offline web starter.
2. Platform-matched screen and assets.
3. SQLite schema and JavaScript repository.
4. JSON API contract and injected-transport CRUD service.

The default blueprint includes all four layers. Set `includeDatabase` or `includeApi` to `false` to omit an optional layer. The factory detects path collisions before returning.

The factory itself does not write files, execute commands, install dependencies, start a server, or access the network. The autonomous session's `createProject(options)` method validates the complete proposal, runs one quality-gate assessment, asks for one explicit approval covering the full manifest, and then applies the combined create-only operations through the workspace. A denial or quality-gate block writes nothing.

The Android template still requires a trusted Gradle wrapper/bootstrap and an installed Android SDK. Generated Android layout resources are not automatically wired into Activity navigation. The generated API is a client contract/adapter, not a deployed backend.
