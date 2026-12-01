import test from "node:test";
import assert from "node:assert/strict";
import {createLocalCodeProposer} from "./local-code-proposer.js";
function workspace(files){
 return {list:async()=>Object.keys(files),read:async p=>Object.hasOwn(files,p)?files[p]:null};
}
test("creates new file proposals and marks them offline",async()=>{
 const runtime={networkEnabled:false,generate:async()=>JSON.stringify({summary:"Add module",operations:[{type:"create",path:"src/new.js",content:"export const x=1;"}]})};
 const propose=createLocalCodeProposer({runtime,workspace:workspace({})});
 const result=await propose({task:"add module",step:{id:"s1",title:"Create module"}});
 assert.equal(result.operations[0].type,"create");
 assert.equal(result.networkAllowed,false);
});
test("supplies current host content as expectedContent for updates",async()=>{
 const runtime={networkEnabled:false,generate:async()=>JSON.stringify({operations:[{type:"update",path:"src/a.js",content:"new"}]})};
 const propose=createLocalCodeProposer({runtime,workspace:workspace({"src/a.js":"old"})});
 const result=await propose({task:"update",step:{id:"s1",title:"Update"}});
 assert.equal(result.operations[0].expectedContent,"old");
});
test("rejects creating an existing path and updating a missing path",async()=>{
 const create=createLocalCodeProposer({runtime:{networkEnabled:false,generate:async()=>JSON.stringify({operations:[{type:"create",path:"a.js",content:"x"}]})},workspace:workspace({"a.js":"old"})});
 await assert.rejects(create({task:"x",step:{title:"create"}}),/already exists/);
 const update=createLocalCodeProposer({runtime:{networkEnabled:false,generate:async()=>JSON.stringify({operations:[{type:"update",path:"missing.js",content:"x"}]})},workspace:workspace({})});
 await assert.rejects(update({task:"x",step:{title:"update"}}),/not found/);
});
test("rejects model output containing malformed operations",async()=>{
 const propose=createLocalCodeProposer({runtime:{networkEnabled:false,generate:async()=>"not json"},workspace:workspace({})});
 await assert.rejects(propose({task:"x",step:{title:"x"}}),/not valid JSON/);
});
