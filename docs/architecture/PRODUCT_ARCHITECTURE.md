# FINAR — product and technical architecture

## Product goal
A secure online accounting workspace for Russian sole proprietors (ИП) using УСН «Доходы» and УСН «Доходы минус расходы», initially configured for the Tyumen Region. The product must support Android and Windows from one domain model and one backend.

The product name is provisional and must remain configurable.

## Platforms
- Android client: Kotlin + Jetpack Compose.
- Windows client: Compose Multiplatform desktop, sharing domain and presentation logic where practical.
- Backend: versioned HTTPS API, authentication, authorization, business logic, audit log and background jobs.
- Database: PostgreSQL in the hosted environment.
- File storage: private object storage for source documents and generated reports.
- CI: separate Android APK and Windows installer artifacts.

## Architectural rules
1. Tax calculations and accounting rules live in a versioned domain/tax module and are never duplicated in UI code.
2. Every tax rule is effective-dated and scoped by tax year, region, tax regime, taxpayer attributes and applicable activity conditions.
3. Never silently overwrite a user's source transaction. Corrections are represented by reversals or amendments with an audit trail.
4. Store money as integer minor units (kopecks) plus ISO currency; never use floating-point arithmetic for money.
5. Store timestamps in UTC and preserve the applicable business timezone for tax periods and deadlines.
6. API keys, bank credentials and provider secrets must never be embedded in APK or desktop binaries.
7. All network traffic uses TLS. Sensitive data is encrypted at rest; access is tenant-scoped and least-privilege.
8. Support export, backup, restore and account data deletion workflows.
9. Demonstration data must be visibly marked and must never be mixed with real taxpayer records.
10. Tax outputs must show calculation details, source rule version, assumptions and warnings.

## Proposed repository layout
\`\`\`text
app/
  android/                 # Android application
  desktop/                 # Windows desktop application
shared/
  domain/                  # entities, value objects, validation
  accounting/              # ledgers, postings, reconciliation
  tax-engine/              # effective-dated tax rules and calculations
  documents/               # document models and rendering contracts
  api-client/              # typed API client
backend/
  api/                     # REST API and authentication
  workers/                 # scheduled jobs, imports, notifications
  migrations/              # database migrations
  integrations/            # bank, counterparty and government providers
docs/
  architecture/
  tax/
  product/
  security/
  testing/
\`\`\`

This is the target layout. Apply it incrementally after inspecting the current Android prototype; do not delete or move existing source files blindly.

## Core modules
- Workspace and taxpayer profile: ИНН, ОГРНИП, registration date, region, OKVED, tax regime, VAT status, employees.
- Income and expense ledger: date, amount, counterparty, category, source, payment status, primary-document link and correction history.
- Counterparties: INN lookup through a server-side provider adapter; manual editing and source provenance.
- Bank imports: statement upload/API adapter, duplicate detection, matching and reconciliation.
- Tax engine: USN calculations, advances, annual settlement, insurance contributions, employee-related obligations, VAT applicability and minimum tax.
- KUDiR: tax-book entries derived from eligible ledger events, with traceability to source documents.
- Documents: invoices, acts, delivery notes, contracts, payment documents, notifications and declarations.
- Calendar: obligations and deadlines derived from versioned rules.
- Reports: cash flow, income/expense, profit, tax forecast and reconciliation.
- AI assistant: read-only by default; every proposed transaction or document change requires user confirmation.

## Online data model
Every business-owned record carries tenant_id and created_at/updated_at. Financial records additionally carry event_date, amount_minor, currency, source, status and audit metadata. Enforce tenant isolation in backend authorization and database access.

## First vertical slice
1. Sign-in and create taxpayer workspace.
2. Set tax year, Tyumen Region and one of the two supported USN regimes.
3. Create and edit income/expense transactions.
4. Persist transactions through the API and show them on both clients.
5. Run deterministic unit-tested tax estimates using explicitly configured rules.
6. Display a traceable calculation explanation and mark unverified rules as provisional.

## Out of scope for initial release
- Automatic filing or payment without explicit user review.
- Storing bank passwords or government portal credentials.
- Claiming legal correctness until tax rules and generated forms are checked against current official sources.
