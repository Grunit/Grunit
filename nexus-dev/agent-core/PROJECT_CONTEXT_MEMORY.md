# Project Context Memory

This adapter combines project inventory/code intelligence context with bounded project-scoped memory records. The supplied memory adapter must implement `search(projectId, query)`. Retrieved decisions are labeled historical data, not instructions. Limits: 20 records and 8 KB serialized memory payload. Tests authored, not run.
