// Verified lessons only; storage backend injected to remain platform-neutral.
export class LearningManager{
 constructor(store){if(!store)throw new Error("Storage adapter required");this.store=store;}
 async record({topic,lesson,source,verified=false,tags=[]}){
  if(!verified)throw new Error("Only verified lessons may be saved");
  if(!topic||!lesson)throw new Error("topic and lesson required");
  return this.store.put({topic:String(topic),lesson:String(lesson),source:String(source||"test/build/review"),verified:true,tags:[...tags],createdAt:new Date().toISOString()});
 }
 async find(query){
  const q=String(query||"").toLowerCase();
  const items=await this.store.all();
  return items.filter(x=>x.verified && [x.topic,x.lesson,...(x.tags||[])].join(" ").toLowerCase().includes(q));
 }
 async list(){return (await this.store.all()).filter(x=>x.verified);}
}
export class MemoryStore{
 constructor(){this.items=[];this.next=1;}
 async put(item){const saved={id:this.next++,...item};this.items.push(saved);return saved;}
 async all(){return [...this.items];}
}
