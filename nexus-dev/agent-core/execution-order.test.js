import test from "node:test";
import assert from "node:assert/strict";
import { prepareExecutionOrder } from "./execution-order.js";
const plan = { summary: "Update safely", validated: true, requiresApproval: true, steps: [
 { id: "test", title: "Tests", action: "test", dependsOn: ["write"] },
 { id: "write", title: "Update", action: "update", file: "src/module.js", dependsOn: ["inspect"] },
 { id: "inspect", title: "Inspect", action: "inspect", dependsOn: [] }
] };
const snapshot = { files: { "src/module.js": { exists: true, revision: "sha256:old" } } };
test("orders steps and leaves execution untouched", () => { const r = prepareExecutionOrder(plan, { approved: true, snapshot, preparedAt: 10 }); assert.deepEqual(r.steps.map(s => s.id), ["inspect", "write", "test"]); assert.equal(r.steps[1].precondition.revision, "sha256:old"); assert.equal(r.executionStarted, false); assert.ok(Object.isFrozen(r.steps)); });
test("requires explicit approval", () => { assert.throws(() => prepareExecutionOrder(plan, { snapshot }), /Explicit approval/); });
test("requires validation and snapshot", () => { assert.throws(() => prepareExecutionOrder({ ...plan, validated: false }, { approved: true, snapshot }), /Validated/); assert.throws(() => prepareExecutionOrder(plan, { approved: true }), /snapshot/); });
test("create fails when target exists", () => { const p = { validated: true, requiresApproval: true, summary: "create", steps: [{ id: "new", title: "Create", action: "create", file: "src/new.js", dependsOn: [] }] }; const opts = { approved: true, snapshot: { files: { "src/new.js": { exists: true } } } }; assert.throws(() => prepareExecutionOrder(p, opts), /already exists/); });
test("update and delete require file revision", () => { for (const action of ["update", "delete"]) { const p = { validated: true, requiresApproval: true, summary: action, steps: [{ id: "edit", title: action, action, file: "src/missing.js", dependsOn: [] }] }; const missing = { approved: true, snapshot: { files: {} } }; assert.throws(() => prepareExecutionOrder(p, missing), /target missing/); const noRevision = { approved: true, snapshot: { files: { "src/missing.js": { exists: true } } } }; assert.throws(() => prepareExecutionOrder(p, noRevision), /Revision required/); } });
test("read-only plans need no approval", () => { const p = { validated: true, requiresApproval: false, summary: "read only", steps: [{ id: "scan", title: "Inspect", action: "inspect", dependsOn: [] }] }; assert.equal(prepareExecutionOrder(p, { snapshot: { files: {} } }).steps[0].status, "ready"); });
