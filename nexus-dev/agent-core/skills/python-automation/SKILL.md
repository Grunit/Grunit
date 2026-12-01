# Python automation skill
## Practices
- Inspect Python version, package manager, virtual environment and project structure first.
- Use type hints where helpful; keep functions small and deterministic.
- Use pathlib for paths, context managers for resources, and structured logging.
- Handle exceptions at boundaries; do not swallow errors broadly.
- Validate input and avoid shell=True for external commands.
## Tests
Use the project's existing test framework. Include boundary tests, filesystem tests with temporary directories and mocked external services.
## Packaging
Respect lockfiles and pinned requirements. Ask for approval before installing packages or accessing network. Never embed credentials or personal data in fixtures.