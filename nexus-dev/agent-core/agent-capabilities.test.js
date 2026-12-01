import test from "node:test";
import assert from "node:assert/strict";
import { evaluateCapability, listCapabilities } from "./agent-capabilities.js";

test("unknown and malformed capabilities are denied", () => {
  assert.equal(evaluateCapability({capability:"shell",scope:"workspace"}).allowed,false);
  assert.equal(evaluateCapability(null).code,"INVALID_REQUEST");
});

test("read requires an exact capability scope grant", () => {
  const grants=[{capability:"read",scope:"workspace/src"}];
  assert.equal(evaluateCapability({capability:"read",scope:"workspace/src"},grants).allowed,true);
  assert.equal(evaluateCapability({capability:"read",scope:"workspace"},grants).code,"NO_GRANT");
});

test("write grant alone is not enough without explicit approval", () => {
  const request={capability:"write",scope:"workspace/app.js"};
  const grants=[{capability:"write",scope:"workspace/app.js"}];
  assert.equal(evaluateCapability(request,grants).code,"APPROVAL_REQUIRED");
  assert.equal(evaluateCapability(request,grants,{approved:true}).allowed,true);
});

test("destructive and network tools are approval-gated", () => {
  for (const capability of ["delete","terminal","network","installDependency"]) {
    const request={capability,scope:"project"};
    const grants=[request];
    assert.equal(evaluateCapability(request,grants).allowed,false);
    assert.equal(evaluateCapability(request,grants,{approved:true}).allowed,true);
  }
});

test("capability listing is metadata only", () => {
  assert.ok(listCapabilities().some(x=>x.id==="terminal"&&x.approval));
});
