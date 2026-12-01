import test from "node:test";
import assert from "node:assert/strict";
import { generateApiLayer } from "./api-layer-generator.js";

test("generates an API contract and an injected-transport service", () => {
  const result = generateApiLayer({
    resourceName: "tasks",
    fields: [{ name: "title", type: "string", required: true }, { name: "done", type: "boolean" }]
  });
  assert.equal(result.networkAllowed, false);
  assert.equal(result.files.length, 2);
  const contract = JSON.parse(result.files[0].content);
  assert.equal(contract.basePath, "/tasks");
  const service = result.files[1].content;
  assert.match(service, /transport\.request/);
  assert.doesNotMatch(service, /\bfetch\s*\(/);
  assert.match(service, /encodeURIComponent/);
  assert.match(service, /Missing required field/);
});

test("normalizes a custom route and supports contract omission", () => {
  const result = generateApiLayer({
    resourceName: "user_profile", basePath: "/v1/users/profile/",
    fields: [{ name: "id", type: "integer" }], includeContract: false
  });
  assert.equal(result.basePath, "/v1/users/profile");
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].path, "api/user_profile-service.js");
});

test("rejects unsafe names, paths, duplicate fields and unsupported types", () => {
  assert.throws(() => generateApiLayer({ resourceName: "../tasks", fields: [{ name: "id" }] }));
  assert.throws(() => generateApiLayer({ resourceName: "tasks", basePath: "/../admin", fields: [{ name: "id" }] }));
  assert.throws(() => generateApiLayer({ resourceName: "tasks", fields: [{ name: "id" }, { name: "id" }] }));
  assert.throws(() => generateApiLayer({ resourceName: "tasks", fields: [{ name: "payload", type: "object" }] }));
});

test("requires a bounded non-empty field list", () => {
  assert.throws(() => generateApiLayer({ resourceName: "tasks", fields: [] }));
  assert.throws(() => generateApiLayer({ resourceName: "tasks", fields: Array.from({ length: 25 }, (_, i) => ({ name: "f" + i })) }));
});
