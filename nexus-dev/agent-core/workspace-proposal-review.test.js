const assert=require("assert");
const review=require("../android/app/src/main/assets/proposal-review");
const snapshot=[{path:"src/Main.java",content:"class Main {}"}];
const created=review.validateProposalReview({summary:"Добавить файл",operations:[
 {type:"create",path:"src/Helper.java",content:"class Helper {}"}
]},snapshot);
assert.equal(created.operations[0].type,"create");
assert.equal(created.operations[0].before,"");
assert.equal(created.operations[0].after,"class Helper {}");
assert.equal(created.writeEnabled,false);
const updated=review.validateProposalReview({operations:[
 {type:"update",path:"src/Main.java",content:"class Main { void run() {} }"}
]},snapshot);
assert.equal(updated.operations[0].before,"class Main {}");
assert.equal(updated.operations[0].after,"class Main { void run() {} }");
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"src/Main.java",content:"overwrite"}
]},snapshot),/уже существует/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"delete",path:"src/Main.java"}
]},snapshot),/Разрешены только создание и изменение/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"../escape.java",content:"x"}
]},snapshot),/безопасным путём/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"bin/payload.exe",content:"x"}
]},snapshot),/безопасным путём/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"node_modules/pkg.js",content:"x"}
]},snapshot),/безопасным путём/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"a.java",content:"1"},
 {type:"create",path:"b.java",content:"2"},
 {type:"create",path:"c.java",content:"3"},
 {type:"create",path:"d.java",content:"4"}
]},snapshot),/Некорректный список операций/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"src/New.java",content:"1"},
 {type:"create",path:"src/New.java",content:"2"}
]},snapshot),/Повторный путь/);
console.log("workspace proposal review tests passed");
