import test from "node:test";import assert from "node:assert/strict";
import {runCodingPipeline,getCodingPipelineLimits} from "./coding-pipeline.js";
const makeHandlers=()=>({
 analyze:async t=>({files:2}),plan:async()=>({steps:[{id:1}]}),propose:async()=>({operations:[{type:"create",path:"x"}]}),
 apply:async ops=>({applied:ops.length}),test:async()=>({status:"passed"}),review:async()=>({accepted:true})
});
test("returns approval request without applying changes",async()=>{let applied=false;const h=makeHandlers();h.apply=async()=>{applied=true;return {}};const out=await runCodingPipeline(h,"build app");assert.equal(out.state,"awaiting_approval");assert.equal(applied,false);});
test("approved pipeline completes when review accepts",async()=>{const out=await runCodingPipeline(makeHandlers(),"make app",{approved:true});assert.equal(out.state,"completed");assert.equal(out.review.accepted,true);});
test("validates task length and plan shape",async()=>{await assert.rejects(runCodingPipeline(makeHandlers(),"x".repeat(getCodingPipelineLimits().maxTaskLength+1)),RangeError);const h=makeHandlers();h.plan=async()=>({steps:new Array(31).fill(0)});await assert.rejects(runCodingPipeline(h,"task"),/invalid plan/);});
test("repair cycles are bounded",async()=>{let calls=0;const h=makeHandlers();h.review=async()=>({accepted:false});h.proposeRepair=async()=>{calls++;return {operations:[]};};h.apply=async()=>({});h.test=async()=>({status:"failed"});const out=await runCodingPipeline(h,"task",{approved:true});assert.equal(out.state,"needs_review");assert.equal(calls,getCodingPipelineLimits().maxRepairCycles);});

test("rejected review without repair handler returns needs_review",async()=>{const h=makeHandlers();h.review=async()=>({accepted:false});const out=await runCodingPipeline(h,"task",{approved:true});assert.equal(out.state,"needs_review");});

test("explicit approval callback can approve and apply proposal",async()=>{
 let applied=false,approvalPayload=null;
 const h=makeHandlers();h.apply=async ops=>{applied=true;return {applied:ops.length}};
 const out=await runCodingPipeline(h,"task",{approveProposal:async payload=>{approvalPayload=payload;return true;}});
 assert.equal(out.state,"completed");assert.equal(applied,true);assert.equal(approvalPayload.task,"task");
});
test("approval callback denial blocks apply",async()=>{
 let applied=false;const h=makeHandlers();h.apply=async()=>{applied=true;return {}};
 const out=await runCodingPipeline(h,"task",{approveProposal:async()=>false});
 assert.equal(out.state,"approval_denied");assert.equal(applied,false);
});
