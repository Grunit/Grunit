/**
 * Lightweight agent session state. Pure state manager, no tool execution.
 * Session context and history are bounded; host persists the snapshot if desired.
 */
const STATES = ["idle","planning","awaiting_approval","executing","reviewing","completed","failed","cancelled"];
const MAX_HISTORY = 80;
const MAX_TASK = 4000;
const MAX_CONTEXT = 24000;
const MAX_ACTIONS = 40;
const MAX_RETRIES = 3;

function cleanText(value, max) {
  return typeof value === "string" ? value.slice(0,max) : "";
}
export function createAgentSession({id, task, context = ""} = {}) {
  if (typeof id !== "string" || !/^[a-z0-9._-]{1,80}$/i.test(id)) throw new TypeError("Invalid session id");
  if (typeof task !== "string" || !task.trim() || task.length > MAX_TASK) throw new TypeError("Invalid task");
  let state = "idle";
  let actions = 0;
  let retries = 0;
  let history = [];
  let taskText = task.trim();
  let contextText = cleanText(context, MAX_CONTEXT);
  function record(type, message) {
    history.push({type:cleanText(type,40), message:cleanText(message,1000), at:new Date().toISOString()});
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
  }
  function snapshot() { return {id,task:taskText,context:contextText,state,actions,retries,history:history.slice()}; }
  function transition(next, detail = "") {
    if (!STATES.includes(next)) throw new TypeError("Unknown session state");
    const allowed = {
      idle:["planning","cancelled"],
      planning:["awaiting_approval","executing","failed","cancelled"],
      awaiting_approval:["executing","planning","cancelled","failed"],
      executing:["reviewing","planning","failed","cancelled"],
      reviewing:["completed","planning","failed","cancelled"],
      completed:[], failed:["planning","cancelled"], cancelled:[]
    };
    if (!allowed[state].includes(next)) throw new Error("Invalid transition: "+state+" -> "+next);
    record("state",state+" -> "+next+(detail?": "+detail:""));
    state=next;
    return snapshot();
  }
  return {
    id,
    transition,
    addAction() { if (actions>=MAX_ACTIONS) throw new Error("Action limit reached"); actions++; return actions; },
    retry() { if (retries>=MAX_RETRIES) throw new Error("Retry limit reached"); retries++; return retries; },
    setContext(value) { contextText=cleanText(value,MAX_CONTEXT); },
    record,
    snapshot
  };
}
export { STATES, MAX_ACTIONS, MAX_RETRIES, MAX_HISTORY };
