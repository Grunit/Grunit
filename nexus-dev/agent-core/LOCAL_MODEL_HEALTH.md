# Local Model Health

`local-model-health.js` checks the host-provided model runtime contract and model metadata. Readiness requires explicit offline mode, a generate function, model name/path and a confirmed context capacity of at least 512 tokens. It does not probe the filesystem or load the model itself. Tests authored, not run.
