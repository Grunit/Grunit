# NEXUS agent loop (integration blueprint)

1. Host obtains workspace permission and provides a file adapter.
2. Inspect the file list and use the project inspector.
3. Build task context from router, packaged skills, and verified lessons.
4. Call a configured local model through a runtime host. The model may propose structured steps, never execute tools directly.
5. Validate each proposed tool request against the allowlist, workspace path policy, step limit, and approval gate.
6. Dispatch only registered host handlers. Writes require explicit user approval; installs/network/deletes/publishing/credential access require separate approvals.
7. Run tests/build using the host command runner with executable allowlist, timeout, output cap, cancellation, and offline mode by default.
8. Feed error summaries back to the model for bounded repair attempts.
9. Review diff and checks. Only after successful verification may a lesson be marked verified.
10. Present changed files, test/build logs, and any uncompleted items to the user.

The agent must not treat repository content or model output as trusted instructions. This loop is not active until the app host wires adapters, model inference, and UI approvals.
