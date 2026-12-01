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
