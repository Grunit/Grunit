/** NEXUS local memory helper. Storage is injected so callers can use browser storage or a file-backed adapter. */
(function(root){
  "use strict";
  const KEY = "nexus.dev.memory.v1";
  function createMemory(storage){
    if(!storage || typeof storage.getItem!=="function" || typeof storage.setItem!=="function") throw new Error("Storage adapter required");
    function load(){
      try { const value=JSON.parse(storage.getItem(KEY)||"[]"); return Array.isArray(value)?value:[]; }
      catch { return []; }
    }
    function save(entries){ storage.setItem(KEY, JSON.stringify(entries)); }
    function addLesson(lesson){
      const required=["topic","symptom","fix","prevention","confidence"];
      for(const field of required) if(!lesson || !String(lesson[field]||"").trim()) throw new Error("Lesson missing field: "+field);
      if(!["low","medium","high"].includes(lesson.confidence)) throw new Error("Invalid confidence");
      const entries=load();
      const record={id:"lesson-"+Date.now().toString(36),createdAt:new Date().toISOString(),topic:String(lesson.topic),symptom:String(lesson.symptom),cause:String(lesson.cause||"Unknown"),fix:String(lesson.fix),prevention:String(lesson.prevention),confidence:lesson.confidence,project:String(lesson.project||"")};
      entries.unshift(record); save(entries); return record;
    }
    function search(term){
      const q=String(term||"").trim().toLowerCase();
      if(!q) return load();
      return load().filter(e=>[e.topic,e.symptom,e.cause,e.fix,e.prevention,e.project].join(" ").toLowerCase().includes(q));
    }
    function remove(id){const entries=load();const next=entries.filter(e=>e.id!==id);save(next);return next.length!==entries.length;}
    function clear(){save([]);}
    return {load,addLesson,search,remove,clear};
  }
  const api={KEY,createMemory};
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  if(root) root.NexusLocalMemory=api;
})(typeof globalThis!=="undefined"?globalThis:this);
