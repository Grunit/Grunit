# Offline session store

`session-store.js` persists bounded session snapshots through a host-provided storage adapter. The adapter can be browser storage in an offline app, but this module itself makes no browser calls.

- Keeps up to 20 snapshots.
- Caps serialized data at 60 KB.
- Supports list/get/remove and JSON export/import.
- Import validates shape and merges by session ID.
- Corrupt storage is treated as empty.

Snapshots are data, not executable code. Tests are authored but not run here.
