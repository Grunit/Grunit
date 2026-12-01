const assert=require("assert");const policy=require("./command-policy");
assert.throws(()=>policy.validate("bash",["-c","rm -rf"]));
assert.throws(()=>policy.validate("node",["-e","code"]));
assert.throws(()=>policy.validate("npm",["install"]));
assert.throws(()=>policy.validate("npm",["test"],{network:true}));
const safe=policy.validate("npm",["test"]);assert.equal(safe.timeoutMs,30000);assert.equal(safe.networkAllowed,false);
const bounded=policy.validate("gradle",["assembleDebug"],{timeoutMs:500000,maxOutputBytes:5000000});assert.equal(bounded.timeoutMs,120000);assert.equal(bounded.maxOutputBytes,1048576);
console.log("command-policy tests passed");
