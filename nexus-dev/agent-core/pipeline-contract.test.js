import test from "node:test";import assert from "node:assert/strict";import {validatePlan,validateProposal} from "./pipeline-contract.js";
test("normalizes plan steps",()=>assert.equal(validatePlan({steps:[{id:"a",title:"Test"}]}).steps[0].id,"a"));
test("rejects empty plan",()=>assert.throws(()=>validatePlan({steps:[]})));
test("rejects dependency cycles",()=>assert.throws(()=>validatePlan({steps:[{id:"a",title:"A",dependsOn:["b"]},{id:"b",title:"B",dependsOn:["a"]}]})));
test("rejects unknown dependency",()=>assert.throws(()=>validatePlan({steps:[{id:"a",title:"A",dependsOn:["x"]}]})));
test("accepts create proposal",()=>assert.equal(validateProposal({operations:[{type:"create",path:"a.js",content:"x"}]}).operations.length,1));
test("requires expected content for update",()=>assert.throws(()=>validateProposal({operations:[{type:"update",path:"a.js",content:"x"}]})));
test("rejects unsupported operation",()=>assert.throws(()=>validateProposal({operations:[{type:"exec",path:""}]})));
