import test from "node:test";
import assert from "node:assert/strict";
import {validatePatchText} from "./patch-validator.js";
test("accepts bounded patch metadata",()=>{const p=validatePatchText("*** Begin Patch\n*** Add File: src/a.js\n+hello\n*** End Patch");assert.equal(p.fileCount,1);assert.equal(p.operations[0].kind,"Add File");});
test("rejects traversal, duplicate and malformed update",()=>{assert.throws(()=>validatePatchText("*** Begin Patch\n*** Add File: ../bad\n*** End Patch"),/Unsafe/);assert.throws(()=>validatePatchText("*** Begin Patch\n*** Add File: a\n*** Add File: a\n*** End Patch"),/Duplicate/);assert.throws(()=>validatePatchText("*** Begin Patch\n*** Update File: a\n*** End Patch"),/hunk/);});
test("caps patch input",()=>{assert.throws(()=>validatePatchText("x".repeat(50001)),/large/);});
