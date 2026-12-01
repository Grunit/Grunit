import test from "node:test";import assert from "node:assert/strict";import {validatePlan,validateProposal} from "./pipeline-contract.js";
test("normalizes plan steps",()=>assert.equal(validatePlan({steps:[{title:"Test"}]}).steps[0].id,"step-1"));
test("rejects malformed plans",()=>assert.throws(()=>validatePlan({steps:[]})));
test("accepts create proposal",()=>assert.equal(validateProposal({operations:[{type:"create",path:"a.js",content:"x"}]}).operations.length,1));
test("rejects unsupported operation",()=>assert.throws(()=>validateProposal({operations:[{type:"exec",path:""}]})));
