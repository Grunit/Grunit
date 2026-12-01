import test from "node:test";
import assert from "node:assert/strict";
import {createLlamaCppRuntime} from "./node-llama-runtime.js";
test("runtime configuration requires local model path and bounded context",()=>{
 assert.throws(()=>createLlamaCppRuntime({modelPath:"",contextSize:4096,outputTokens:512}),/model path/i);
 assert.throws(()=>createLlamaCppRuntime({modelPath:"../model.gguf",contextSize:4096,outputTokens:512}),/Invalid model path/);
});
test("runtime enforces prompt size before process launch",async()=>{
 const r=createLlamaCppRuntime({modelPath:"./model.gguf",contextSize:4096,outputTokens:512});
 await assert.rejects(r.generate("x".repeat(48001)),/Prompt length/);
});
