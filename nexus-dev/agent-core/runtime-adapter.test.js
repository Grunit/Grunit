// Run: node --test runtime-adapter.test.js
const test=require('node:test'),assert=require('node:assert/strict');const adapter=require('./runtime-adapter.js');
test('builds bounded local CLI args',()=>{const r=adapter.buildArgs({modelPath:'/models/coder.gguf',context:100000,maxTokens:90000,temperature:5,threads:8});assert.equal(r.executable,'llama-cli');assert.ok(r.args.includes('32768'));assert.ok(r.args.includes('8192'));assert.ok(r.args.includes('2'));assert.ok(r.args.includes('8'));});
test('rejects empty or suspicious model path',()=>{assert.throws(()=>adapter.buildArgs({modelPath:''}));assert.throws(()=>adapter.buildArgs({modelPath:'/models/a;rm'}));});
