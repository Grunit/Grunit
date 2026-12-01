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

import {validateProjectRelativePath} from "./local-code-proposer.js";
test("accepts normal nested project-relative paths",()=>{
 assert.equal(validateProjectRelativePath("src/features/task-engine.js"),"src/features/task-engine.js");
 assert.equal(validateProjectRelativePath(".github/workflows/build.yml"),".github/workflows/build.yml");
});
test("rejects traversal, absolute, Windows and malformed paths before workspace access",async()=>{
 for(const path of ["../outside.js","src/../../outside.js","/etc/passwd","C:/Windows/file.js","src\\..\\outside.js","src//file.js","src/./file.js","src/../file.js","x".repeat(241),"src/\u0000bad.js"]){
  assert.throws(()=>validateProjectRelativePath(path),/Invalid project path|Unsafe project path/);
 }
 let reads=0;
 const propose=createLocalCodeProposer({runtime:{networkEnabled:false,generate:async()=>JSON.stringify({operations:[{type:"update",path:"../outside.js",content:"owned"}]})},workspace:{list:async()=>["src/a.js"],read:async()=>{reads++;return "old";}}});
 await assert.rejects(propose({task:"update",step:{title:"Update"}}),/Unsafe project path/);
 assert.equal(reads,1,"only the initial project snapshot may be read; unsafe model path must be rejected");
});

test("does not read unsafe or secret-bearing files into the model context",async()=>{
 const files={"src/app.js":"safe","../outside.js":"outside","/etc/passwd":"root","src/.env":"SECRET=not-for-model","src/credentials.json":"token","src/id_rsa":"PRIVATE KEY","src/.aws/config":"secret"};
 const reads=[];
 const runtime={networkEnabled:false,generate:async req=>{
  const prompt=typeof req==="string"?req:req.prompt;
  assert.match(prompt,/src\/app\.js/);
  for(const forbidden of ["outside.js","SECRET=not-for-model","credentials.json","PRIVATE KEY",".aws/config"])assert.equal(prompt.includes(forbidden),false,forbidden+" must not enter model prompt");
  return JSON.stringify({operations:[]});
 }};
 const propose=createLocalCodeProposer({runtime,workspace:{list:async()=>Object.keys(files),read:async p=>{reads.push(p);return files[p]??null;}}});
 await propose({task:"inspect",step:{title:"Inspect"}});
 assert.deepEqual(reads,["src/app.js"]);
});
