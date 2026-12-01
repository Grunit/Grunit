# API Integration
- Define request/response schema and expected error cases first.
- Validate user input and response data.
- Use timeouts, bounded retries and backoff; never retry non-idempotent writes blindly.
- Keep secrets outside source code and logs.
- Network access is denied unless task permission explicitly grants it.
- Add mock-based tests and document endpoint assumptions.
