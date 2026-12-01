import test from "node:test";
import assert from "node:assert/strict";
import { createAgentSession, MAX_ACTIONS, MAX_RETRIES } from "./agent-session.js";

test("session state transitions through planning and review", () => {
  const s=createAgentSession({id:"session-01",task:"Build a small feature"});
  assert.equal(s.snapshot().state,"idle");
  s.transition("planning");
  s.transition("executing");
  s.transition("reviewing");
  s.transition("completed");
  assert.equal(s.snapshot().state,"completed");
  assert.throws(()=>s.transition("planning"),/Invalid transition/);
});

test("approval state is explicit and can return to planning", () => {
  const s=createAgentSession({id:"s2",task:"Need write files"});
  s.transition("planning");
  s.transition("awaiting_approval");
  s.transition("planning","approval rejected");
  assert.equal(s.snapshot().state,"planning");
});

test("actions, retries, and history are bounded", () => {
  const s=createAgentSession({id:"s3",task:"Bounded task"});
  for(let i=0;i<MAX_ACTIONS;i++) s.addAction();
  assert.throws(()=>s.addAction(),/limit/);
  for(let i=0;i<MAX_RETRIES;i++) s.retry();
  assert.throws(()=>s.retry(),/limit/);
  for(let i=0;i<120;i++) s.record("note","x");
  assert.equal(s.snapshot().history.length,80);
});

test("rejects empty or invalid task/session identifiers", () => {
  assert.throws(()=>createAgentSession({id:"../bad",task:"test"}),TypeError);
  assert.throws(()=>createAgentSession({id:"ok",task:""}),TypeError);
});
