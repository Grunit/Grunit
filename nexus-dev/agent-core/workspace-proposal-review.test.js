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

assert.throws(()=>review.validateProposalReview({operations:[
 {type:"update",path:"src/Missing.java",content:"class Missing {}"}
]},snapshot),/Файл отсутствует в проверенном снимке/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"src/TooLarge.java",content:"x".repeat(20001)}
]},snapshot),/Некорректное содержимое нового файла/);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"src/A.java",content:"a".repeat(20000)},
 {type:"create",path:"src/B.java",content:"b".repeat(20000)},
 {type:"create",path:"src/C.java",content:"c".repeat(20001)}
]},snapshot),/Некорректное содержимое нового файла/);
const maxBatch=review.validateProposalReview({operations:[
 {type:"create",path:"src/A.java",content:"a".repeat(20000)},
 {type:"create",path:"src/B.java",content:"b".repeat(20000)},
 {type:"create",path:"src/C.java",content:"c".repeat(20000)}
]},snapshot);
assert.equal(maxBatch.totalCharacters,60000);
assert.throws(()=>review.validateProposalReview({operations:[
 {type:"create",path:"src/.private.java",content:"x"}
]},snapshot),/безопасным путём/);

console.log("workspace proposal review tests passed");
