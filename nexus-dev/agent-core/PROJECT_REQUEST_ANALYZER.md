# Project request analyzer

`analyzeProjectRequest(task, options)` converts a bounded natural-language request into a conservative, reviewable project blueprint configuration. It recognizes Android/APK versus web intent, common shopping/task domains, and mentions of persistence or APIs. Ambiguous requests select the offline web starter and are marked low confidence.

This first version is deterministic keyword analysis, not an LLM inference claim. It does not execute code, access the network, or write files. All generated options still pass through the unified project factory, static quality gate, and one explicit approval.


## Relationship to the model planner
The deterministic keyword analyzer remains available as a lightweight diagnostic/fallback utility. The autonomous session's `createProjectFromTask()` entry point now uses `local-project-planner.js` and the configured offline model for semantic project planning; malformed or unsafe model output is rejected rather than silently trusted.
