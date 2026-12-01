# API layer generator

`generateApiLayer(options)` deterministically proposes a JSON resource contract and a JavaScript service adapter.

## Example

```js
const api = generateApiLayer({
  resourceName: "tasks",
  basePath: "/v1/tasks",
  fields: [
    { name: "title", type: "string", required: true },
    { name: "completed", type: "boolean" }
  ]
});
```

The generated service exposes `list`, `getById`, `create`, `update`, and `remove`. It validates record keys and required fields, encodes path identifiers, and delegates every operation to an explicitly injected `transport.request` function. It does not implement HTTP, call `fetch`, or enable network access.

Generated files are create-only proposals. The autonomous session validates the proposal, applies the static change-quality gate, asks for explicit approval, and only then writes through the workspace. A generated contract is not a server implementation and must be paired with a separately reviewed transport/backend.
