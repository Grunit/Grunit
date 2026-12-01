# Local Planner Bridge

`local-planner.js` connects a host-supplied local inference runtime to bounded plan generation. It requires `networkEnabled: false`, caps prompt and output size, parses JSON, and validates the plan against the pipeline contract. It does not execute plans, edit files, or provide the runtime/model itself. Source and project context are treated as untrusted data. Tests are authored but not run here.
