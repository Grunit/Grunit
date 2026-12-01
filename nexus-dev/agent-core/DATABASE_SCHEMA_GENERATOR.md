# SQLite schema generator

`generateDatabaseSchema()` creates a bounded SQLite schema proposal and, optionally, a small repository adapter module.

## Example

```js
const proposal = generateDatabaseSchema({
  tableName: "tasks",
  fields: [
    { name: "id", type: "INTEGER", primaryKey: true },
    { name: "title", type: "TEXT" },
    { name: "completed", type: "INTEGER", nullable: true }
  ]
});
```

- Only TEXT, INTEGER, REAL, and BLOB column types are accepted.
- Exactly one non-null primary key is required; identifiers are validated before SQL is emitted.
- The repository uses parameterized values and an injected adapter exposing run/all/get. No SQLite driver is bundled.
- Files are create-only proposals. Existing schema files are never overwritten by this generator.
- The autonomous session validates the proposal, applies the static quality gate, and requests explicit workspace approval before writing.
- This does not run migrations or verify database compatibility. Back up data and review schema changes before applying.
- Network access remains disabled.
