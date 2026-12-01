# Project Task Queue

A bounded, storage-injected queue for task records with queued/running/blocked/done/failed/cancelled statuses. This is metadata storage only; it does not schedule or execute tasks. The host must supply persistent storage and define transition/authorization policy.
