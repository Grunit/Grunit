# Node llama.cpp Runtime

`createLlamaCppRuntime(config)` adapts an installed `llama-cli` executable to the local planner runtime contract. It uses `spawn` with `shell:false`, pipes the prompt to stdin, bounds prompt/output/time, and reports an explicit offline runtime.

Requirements:
- Install llama.cpp locally and make `llama-cli` available on PATH.
- Place a compatible GGUF model at the configured local path.
- Configure context/output sizes within the validated limits.
- OS sandboxing is still required; this adapter is not a security sandbox.

This code was authored but not executed in this environment; compatibility with particular llama.cpp versions needs a real-device check.
