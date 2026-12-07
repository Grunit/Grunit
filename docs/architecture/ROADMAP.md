# FINAR implementation roadmap

Progress is reported from verified repository changes and passing tests only. A stage is not complete merely because its UI exists.

## Stage 1 — foundation and product shell
- Inspect and preserve the current Android prototype.
- Define shared domain models, money/date conventions and API contracts.
- Establish Android and Windows build targets.
- Add CI checks and a clear development environment.
- Create design system, navigation and responsive layouts.

Acceptance: clean CI build for Android and Windows; architecture and setup docs; no secrets in source.

## Stage 2 — backend, identity and financial ledger
- Backend API, PostgreSQL schema and migrations.
- Authentication, tenant isolation, roles and audit history.
- Taxpayer profile and tax settings.
- Income/expense CRUD, categories, counterparties and attachments.
- Android/Windows synchronization and conflict handling.

Acceptance: integration tests prove that two clients see the same persisted records and that one tenant cannot access another tenant's data.

## Stage 3 — tax engine for both USN regimes
- Effective-dated rule registry for Tyumen Region and federal rules.
- USN «Доходы» and «Доходы минус расходы».
- Eligible expense rules, minimum tax, advances and annual settlement.
- Insurance contributions and permitted tax reductions.
- Employee-related calculations and VAT applicability.
- Explainable calculations and regression fixtures.

Acceptance: reviewed official-source rule set, tests for boundary cases and year transitions, reproducible calculation trace. No tax rate is hardcoded in UI.

## Stage 4 — KUDiR, documents and reporting
- KUDiR generation from eligible ledger events.
- Invoice, act, delivery note, contract and payment document templates.
- Tax notices and declaration preparation.
- PDF/XLSX export and document numbering.
- Calendar of deadlines.

Acceptance: generated documents validated against current official formats where applicable; every KUDiR line links to source transactions.

## Stage 5 — automation and integrations
- Bank statement import and reconciliation.
- Counterparty lookup through protected server-side integration.
- OCR for receipts and source documents.
- Notifications and reminders.
- AI assistant with confirmation gates and action history.

Acceptance: duplicate-safe imports, user approval for uncertain matches and auditable AI-proposed changes.

## Stage 6 — security, quality and release
- Threat model, dependency and secret scanning.
- Backup/restore drills and data export/deletion tests.
- Load, API, UI and tax regression tests.
- Accessibility and usability review.
- Signed Android APK and Windows installer.
- Release notes and support diagnostics.

Acceptance: release checklist passed, tested restore, no unresolved critical/high security findings, reproducible release artifacts.

## Status
- Stage 1: in progress — architecture baseline documented.
- Stages 2–6: not started.
- Overall progress: not yet meaningfully measurable; implementation and CI evidence are required before assigning a completion percentage.
