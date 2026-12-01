import test from "node:test";
import assert from "node:assert/strict";
import { prepareExecutionOrder } from "./execution-order.js";

const plan = {
  summary: "Update a module safely",
  validated: true,
  requiresApproval: true,
  steps: [
    { id: "test", title: "Run tests", action: "test", dependsOn: ["write"] },
    { id: "write", title: "Update module", action: "update", file: "src/module.js", dependsOn: ["inspect"] },
    { id: "inspect", title: "Inspect module", action: "inspect", dependsOn: [] }
  ]
};
const snapshot = { files: { "src/module.js": { exists: true, revision: "sha256:old" } } };

test("orders steps by dependencies deterministically and does not execute", () => {
  const result = prepareExecutionOrder(plan, { approved: true, snapshot, preparedAt: 10 });
  assert.deepEqual(result.steps.map(s => s.id), ["inspect", "write", "test"]);
  assert.equal(result.steps[1].precondition.revision, "sha256:old");
  assert.equal(result.prepared, true);
  assert.equal(result.executionStarted, false);
  assert.ok(Object.isFrozen(result.steps));
});

test("requires explicit approval for mutating plan", () => {
  assert.throws(() => prepareExecutionOrder(plan, { snapshot }), /Explicit approval/);
});

test("rejects unvalidated plans and missing snapshot", () => {
  assert.throws(() => prepareExecutionOrder({ ...plan, validated: false }, { approved: true, snapshot }), /Validated/);
  assert.throws(() => prepareExecutionOrder(plan, { approved: true }), /snapshot/);
});

test("create preflight rejects existing targets", () => {
  const create = { validated: true, requiresApproval: true, summary: "create",
    steps: [{ id: "new", title: "Create", action: "create", file: "src/new.js", dependsOn: [] }] };
  assert.throws(() => prepareExecutionOrder(create, { approved: true, snapshot: { files: { "src/new.js": { exists: true } } } }), /already exists/);
});

test("update and delete require present file with revision", () => {
  for (const action of ["update", "delete"]) {
    const p = { validated: true, requiresApproval: true, summary: action,
      steps: [{ id: "edit", title: action, action, file: "src/missing.js", dependsOn: [] }] };
    assert.throws(() => prepareExecutionOrder(p, { approved: true, snapshot: { files: {} } }), /target missing/);
    assert.throws(() => prepareExecutionOrder(p, { approved: true, snapshot: { files: { "src/missing.js": { exists: true } } } }), /Revision required/);
  }
});

test("inspection-only plan needs no approval", () => {
  const p = { validated: true, requiresApproval: false, summary: "read only",
    steps: [{ id: "scan", title: "Inspect", action: "inspect", dependsOn: [] }] };
  assert.equal(prepareExecutionOrder(p, { snapshot: { files: {} } }).steps[0].status, "ready");
});
