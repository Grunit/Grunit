# Command Executor Facade

Commands are passed as an executable plus argument array, not a shell command string. Actual spawning is delegated to a host adapter.

- Allowlist: node, npm, python/python3, pytest, gradle, ./gradlew, git.
- Requires explicit approval before delegation.
- Argument count/length and timeout are bounded.
- Output is capped at 16,000 characters per stream.
- Host is responsible for enforcing timeout, sandbox, cwd restrictions, environment minimization, and cancellation. This facade is not itself a sandbox.
- Some allowlisted programs (npm, python, git) can still execute arbitrary project code or scripts; approvals and isolated host execution are mandatory.
