# Offline Web App Skill

## Goal
Create web projects that can work after initial installation with network disconnected.

## Procedure
1. Inspect existing structure and package scripts.
2. Avoid adding dependencies unless necessary; prefer existing packages.
3. Provide a real entry point and error handling, not placeholder interactions.
4. For offline support, implement a service worker with a versioned cache and explicit precache list. Never cache secrets or user data in the public asset cache.
5. Provide manifest, icons, and secure-context expectations for installation; service workers generally require HTTPS or localhost.
6. Test fresh load, offline reload, cache update, and recovery from an old cache where possible.
7. Report what was tested and platform limitations.

## Offline design
- App shell assets should be local.
- Network requests should be optional and clearly separated from core features.
- Use a versioned cache; remove only caches owned by the app.
- Avoid claiming offline capability unless the offline test was performed.
