# Local model adapter contract

NEXUS must use a model that runs on the user's own device. The adapter is intentionally separate from task logic and must not hardcode a cloud provider.

## Required interface (planned)
- `checkAvailability()` → runtime present, model installed, device resource estimate, status.
- `listLocalModels()` → models detected on local disk.
- `loadModel(modelId)` → load locally; report resource constraints and cancellation.
- `generate(prompt, options)` → streamed or complete output; supports cancellation and bounded context.
- `unloadModel()` → release memory.

## Offline constraints
- No remote inference endpoint.
- No silent model downloads. Downloads/imports require explicit user action.
- Runtime/model files are stored locally; paths and sizes are visible.
- If the model is unavailable, the agent must say so and still allow non-AI task/file features to operate.

## Next implementation decision
Detect platform and available memory/storage first. Only then recommend a model quantization and runtime; avoid selecting a model size blindly.
