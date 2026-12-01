import assert from "node:assert/strict";
import { buildCodeIndex } from "./code-intelligence-index.js";

const index = buildCodeIndex([
  { path: "src/main.js", content: 'import { helper } from "./util"; class Main { } function start() {}' },
  { path: "src/util.js", content: "export function helper() {}" },
]);
assert.equal(index.files, 2);
assert.equal(index.symbols, 4);
assert.deepEqual(index.edges, [{ from: "src/main.js", to: "src/util.js" }]);
assert.throws(() => buildCodeIndex([{ path: "../escape.js", content: "" }]), /Unsafe/);
assert.throws(() => buildCodeIndex([{ path: "a.js", content: "" }, { path: "a.js", content: "" }]), /Duplicate/);
assert.throws(() => buildCodeIndex(Array.from({ length: 201 }, (_, i) => ({ path: `f${i}.js`, content: "" }))), /limit/);
console.log("code intelligence index tests passed");
