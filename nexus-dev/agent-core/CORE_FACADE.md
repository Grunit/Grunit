# NEXUS Core Facade

`core-facade.js` is the composition root for injected adapters. It exposes task queue, session, workspace, patch applier, approved command delegation and coding pipeline. All I/O and model inference must be provided by host adapters.

This is a wiring prototype, not a ready runtime. Adapter signatures must be reconciled with the individual modules before execution; this code has not been executed or tested. The facade intentionally does not provide filesystem, shell, model, sandbox, or Android access.
