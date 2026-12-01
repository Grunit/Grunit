import test from "node:test"; import assert from "node:assert/strict"; import {validateLocalRuntimeConfig} from "./local-runtime-setup.js";
test("accepts valid local config",()=>assert.equal(validateLocalRuntimeConfig({runtime:"llama.cpp",modelPath:"models/local.gguf"}).offline,true));
test("rejects traversal path",()=>assert.throws(()=>validateLocalRuntimeConfig({runtime:"llama.cpp",modelPath:"../secret.gguf"})));
test("rejects excessive context",()=>assert.throws(()=>validateLocalRuntimeConfig({runtime:"llama.cpp",modelPath:"model.gguf",contextSize:999999})));
