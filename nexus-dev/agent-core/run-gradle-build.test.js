import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url));
const cli=path.join(here,"run-gradle-build.mjs");

test("CLI refuses to run without explicit approval",()=>{
 const r=spawnSync(process.execPath,[cli,"--workspace",here,"--session-id","approval-test"],{encoding:"utf8"});
 assert.equal(r.status,2);assert.match(r.stderr,/Explicit approval required/);
});

test("CLI rejects unknown options before invoking Gradle",()=>{
 const r=spawnSync(process.execPath,[cli,"--workspace",here,"--session-id","bad-arg","--approve","--shell"],{encoding:"utf8"});
 assert.equal(r.status,2);assert.match(r.stderr,/Unknown argument/);
});
