# Local model runtime skill

## Objective
Use a local model only through a host-provided runtime. Do not silently add cloud APIs.

## Workflow
1. Confirm model file and runtime exist on the host; never claim they are installed from this skill alone.
2. Check available memory, CPU/GPU and storage before suggesting a model size.
3. Default network access off. Model download, package install and Git sync require explicit user permission.
4. Bound prompt, output tokens, execution time and context; reject oversized inputs.
5. Use the prompt builder: task, project summary, selected skills, verified lessons, and project files in a clearly untrusted section.
6. Parse model output through planner validation; never let the model approve its own actions.
7. Run tests and inspect diffs before marking a lesson verified.
8. Store only reusable technical lessons, never credentials, personal data or raw secrets.

## Learning
A lesson is candidate knowledge until a reproducible test/build or independent review confirms it. Learning updates skill text and retrieval records; it does not modify neural-network weights.