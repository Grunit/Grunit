import test from "node:test";
import assert from "node:assert/strict";
import { createLearningProgressStore, DEFAULT_KEY } from "./learning-progress.js";

function mockStorage() {
  const map = new Map();
  return { get: async k => map.get(k), set: async (k,v) => map.set(k,v) };
}

test("upsert, get and filter progress", async () => {
  const store = createLearningProgressStore(mockStorage());
  const record = { skillId: "kotlin-android", status: "started", completedExercises: ["one", "one"] };
  await store.upsert(record);
  assert.equal((await store.get(record.skillId)).status, "started");
  assert.deepEqual((await store.list({status:"started"})).map(r=>r.skillId), ["kotlin-android"]);
  assert.equal((await store.list({status:"verified"})).length, 0);
});

test("invalid record is rejected", async () => {
  const store = createLearningProgressStore(mockStorage());
  await assert.rejects(store.upsert({skillId:"bad id", status:"verified"}), TypeError);
});

test("export and validated import merge", async () => {
  const storage = mockStorage();
  const store = createLearningProgressStore(storage);
  await store.upsert({skillId:"testing",status:"practiced",completedExercises:["unit-1"]});
  const exported = await store.exportJSON();
  const other = createLearningProgressStore(mockStorage());
  const imported = await other.importJSON(exported);
  assert.equal(imported[0].skillId,"testing");
  assert.equal((await other.get("testing")).status,"practiced");
  assert.equal(DEFAULT_KEY,"nexus.learning.progress.v1");
});

test("import rejects invalid schema and oversized payload", async () => {
  const store = createLearningProgressStore(mockStorage());
  await assert.rejects(store.importJSON('{"schema":2,"records":[]}'), TypeError);
  await assert.rejects(store.importJSON("x".repeat(100001)), TypeError);
});
