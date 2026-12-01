# NEXUS capability policy

## Boundary
This registry is an authorization decision helper, not an executor or sandbox. The host must independently enforce every granted capability, workspace boundary, and approval. Never expose unrestricted filesystem, process, or network APIs to model code.

## Capability baseline
- read / searchFiles: low-risk; still scoped to approved workspace paths.
- write / edit: medium-risk; exact target scope and user approval required.
- delete / terminal / network / installDependency: high-risk; exact scope and explicit approval required.

## Authorization
A request must have a known capability, a non-empty scope string within limits, an exact matching grant, and (for approval-gated capabilities) an explicit approval signal. Planner text cannot approve itself. Missing, malformed, or unknown requests are denied.

## Integration requirements
- Canonicalize paths and enforce workspace containment in the host; string equality in this module is not sufficient for filesystem safety.
- Approvals must be per operation and should expire; do not treat a past approval as a blanket permission.
- Terminal commands must be parsed and checked against a separate command policy; this capability gate is not command validation.
- Network access should default to disabled and require domain/operation scope.
- Log the decision without secrets; record capability, scope, reason, result, and approval reference.

## Testing
Tests cover malformed requests, missing grants, exact-scope grants, and approval requirements. The tests are authored but have not been executed in this environment.
