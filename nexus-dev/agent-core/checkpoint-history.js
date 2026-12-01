/**
 * NEXUS DEV checkpoint history utilities.
 * Immutable snapshots; adapter handles durable storage and encryption.
 */
const MAX_HISTORY = 50;
const MAX_SNAPSHOT_CHARS = 200000;
const cleanText = (v, limit=1000) => typeof v === "string" ? v.slice(0, limit) : "";
export function createCheckpointSnapshot({ workflowId, taskId, stage, state, notes="", data="" } = {}) {
  for (const [key,value] of Object.entries({workflowId,taskId})) if(typeof value!=="string"||!value.trim()||value.length>128) throw new TypeError(key+" invalid");
  if(typeof data!=="string"||data.length>MAX_SNAPSHOT_CHARS) throw new TypeError("snapshot data invalid or too large");
  return {schemaVersion:1,workflowId,taskId,stage:cleanText(stage,100),state:cleanText(state,100),notes:cleanText(notes,4000),data,createdAt:Date.now()};
}
export function addCheckpoint(history,snapshot,{limit=MAX_HISTORY}={}) {
  if(!Array.isArray(history)) throw new TypeTypeError("history must be an array");
  if(!Number.isInteger(limit)||limit<1||limit>MAX_HISTORY) throw new RangeError("limit invalid");
  const normalized=createCheckpointSnapshot(snapshot);
  return [...history,normalized].slice(-limit);
}
export function findCheckpoint(history,{workflowId,taskId}={}) {
  if(!Array.isArray(history))return null;
  return [...history].reverse().find(s=>s?.schemaVersion===1&&(!workflowId||s.workflowId===workflowId)&&(!taskId||s.taskId===taskId))??null;
}
export function encodeCheckpointHistory(history) {
  if(!Array.isArray(history)||history.length>MAX_HISTORY)throw new TypeError("history invalid");
  const encoded=JSON.stringify({schemaVersion:1,items:history.map(createCheckpointSnapshot)});
  if(encoded.length>MAX_SNAPSHOT_CHARS)throw new RangeError("history too large");
  return encoded;
}
export function decodeCheckpointHistory(text) {
  if(typeof text!=="string"||text.length>MAX_SNAPSHOT_CHARS)throw new TypeError("serialized history invalid");
  const parsed=JSON.parse(text);
  if(parsed?.schemaVersion!==1||!Array.isArray(parsed.items)||parsed.items.length>MAX_HISTORY)throw new TypeError("history schema invalid");
  return parsed.items.map(createCheckpointSnapshot);
}
