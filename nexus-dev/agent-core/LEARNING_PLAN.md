# NEXUS DEV — Learning plan

## What "learning" means in this project
Initially, NEXUS does not retrain model weights. It improves practical performance through local project instructions, reusable skills, task examples, error/fix notes, and retrieval of relevant history. This is cheaper, reversible, and can remain offline.

## Curriculum
### Stage 1 — Workspace literacy
- Detect project type and entry points.
- Read README, build configuration, and tests before changing code.
- Map files and dependencies without scanning secrets or unrelated directories.

### Stage 2 — Planning
- Turn requests into measurable acceptance criteria.
- Break work into small steps and identify blockers.
- Prefer minimal patches and keep a rollback checkpoint.

### Stage 3 — Coding
- Follow language/platform conventions.
- Implement functionality rather than static mock UI.
- Explain assumptions in task notes.

### Stage 4 — Debugging
- Reproduce the failure.
- Capture the exact error.
- Form a hypothesis, change one thing, and rerun.
- Save a reusable lesson only when supported by evidence.

### Stage 5 — Testing and delivery
- Run existing tests, static checks, and build commands where available.
- Inspect the resulting diff and artifacts.
- Report truthfully: tested, not tested, failed, or blocked.

## Memory record template
```yaml
lesson_id: short-unique-id
topic: build-or-bug-area
symptom: observed failure
cause: confirmed cause or unknown
fix: tested fix or workaround
prevention: future check
confidence: low|medium|high
project: project-name
created_at: local-date
```

## Skill library (first targets)
- Android build and APK diagnostics
- Web app/PWA offline packaging
- JavaScript/TypeScript debugging
- Kotlin/Android debugging
- UI accessibility and responsive layout
- Git branching, diffs, and rollback
- Test writing and failure analysis

Skills must contain steps, runnable checks, examples, and known pitfalls—not just generic prose.
