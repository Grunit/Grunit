// Deterministic orchestration state machine. Adapters (LLM, filesystem, tests) are injected elsewhere.
const MAX_STEPS=40,MAX_ATTEMPTS=3,MAX_TEXT=4000;
const text=(v,n=MAX_TEXT)=>String(v??"").slice(0,n);
const allowed=new Set(["created","plan","scan","select","generate","review","apply","test","diagnose","repair","checkpoint","complete","paused","failed"]);
const transitions={
 created:["plan","paused"],plan:["scan","paused","failed"],scan:["select","paused","failed"],
 select:["generate","paused","failed"],generate:["review","paused","failed"],
 review:["apply","generate","paused","failed"],apply:["test","paused","failed"],
 test:["checkpoint","diagnose","complete","paused","failed"],
 diagnose:["repair","failed","paused"],repair:["review","test","failed","paused"],
 checkpoint:["plan","scan","select","generate","complete","paused","failed"],
 paused:["plan","scan","select","generate","review","apply","test","diagnose","repair","checkpoint","failed"],
 complete:[],failed:[]
};
export function createCodingSession(input={}){
 const task=text(input.task,2000).trim();
 if(!task)throw new Error("Task is required");
 return {id:text(input.id||"session",100),task,status:"created",stepCount:0,attempts:0,history:[],artifacts:[],pendingChange:null,lastError:null,checkpoint:null,createdAt:input.createdAt??null};
}
export function transitionCodingSession(session,event={}){
 if(!session||!allowed.has(session.status))throw new Error("Invalid session");
 const next=text(event.to,40),current=session.status;
 if(next==="repair"&&session.attempts>=MAX_ATTEMPTS)throw new Error("Repair attempt limit reached");
 if(!allowed.has(next)||!transitions[current]?.includes(next))throw new Error(`Invalid transition: ${current} -> ${next}`);
 const stepCount=session.stepCount+1;
 if(stepCount>MAX_STEPS)throw new Error("Workflow step limit reached");
 if(next==="apply"&&!event.approved)throw new Error("Change approval is required before apply");
 if(next==="test"&&!event.applied)throw new Error("Changes must be applied before testing");
 const attempts=session.attempts+(next==="repair"?1:0);
 const record={from:current,to:next,note:text(event.note,500),at:event.at??null,step:stepCount};
 const history=[...session.history,record].slice(-MAX_STEPS);
 const updated={...session,status:next,stepCount,attempts,history,
  pendingChange:next==="apply"?null:session.pendingChange,
  lastError:event.error?text(event.error,2000):session.lastError};
 if(event.change&&["generate","review"].includes(next))updated.pendingChange={summary:text(event.change.summary,500),files:(Array.isArray(event.change.files)?event.change.files.map(x=>text(x,300)).slice(0,20):[])};
 if(next==="checkpoint")updated.checkpoint={status:session.status,stepCount,attempts,history:history.slice(-10),savedAt:event.at??null};
 return updated;
}
export function pauseCodingSession(session,reason="Paused",at=null){
 if(!session||["complete","failed"].includes(session.status))throw new Error("Terminal session cannot be paused");
 return transitionCodingSession(session,{to:"paused",note:reason,at});
}
export function resumeCodingSession(session,nextStage="plan",at=null){
 if(session?.status!=="paused")throw new Error("Only paused sessions can resume");
 return transitionCodingSession(session,{to:nextStage,note:"Resumed from saved state",at});
}
export function getCodingLoopLimits(){return{maxSteps:MAX_STEPS,maxRepairAttempts:MAX_ATTEMPTS,maxHistoryEntries:MAX_STEPS,maxTaskChars:2000};}
