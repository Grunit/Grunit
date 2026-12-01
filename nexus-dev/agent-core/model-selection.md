# NEXUS local model selection

## Decision
Start with a small, device-compatible Qwen coder model in GGUF quantization and use llama.cpp as a local inference engine. The model file is imported/downloaded once, then inference runs offline. The exact model variant must be selected after checking device memory, storage, and supported runtime.

## Why GGUF + llama.cpp
- Local execution, no cloud endpoint.
- Supports CPU and hardware acceleration options depending on platform build.
- Can be integrated as a local executable/library; NEXUS does not need a hosted service.
- Quantized GGUF variants allow selecting quality vs memory use.

## Model sizing policy
- Low-memory devices: choose a small coder model and conservative context size; test before recommending.
- Mid/high memory devices: evaluate larger model/quantization if speed and memory permit.
- Do not assume the phone can load a 7B model or build Android projects. Inspect device specs first.

## Privacy and network policy
- No remote inference.
- No automatic downloads. User-approved model import only.
- Runtime logs must not include prompts containing secrets.
- Model integrity and license are checked before import where metadata is available.

## Selection status
Proposed runtime: llama.cpp local CLI/library. Proposed family: Qwen coder GGUF. No model is installed or running yet; this is an integration plan, not a completed model installation.
