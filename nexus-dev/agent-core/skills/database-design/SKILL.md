# Database Design
- Model entities, relationships, constraints, and indexes around real use cases.
- Use parameterized queries; never concatenate user input into SQL.
- Migrations must be reversible or have a documented recovery plan.
- Preserve data on upgrades and test migration from prior schema.
- Add transaction boundaries for multi-step writes.
- Test empty, duplicate, malformed, and large inputs.
