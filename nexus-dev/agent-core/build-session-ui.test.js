const test = require("node:test");
const assert = require("node:assert/strict");
const { buildSessionView } = require("../android/app/src/main/assets/build-session-ui.js");

test("idle view clearly states that the real Gradle executor is not connected", () => {
  const view = buildSessionView({ state:"idle", progress:0, phase:"queued" });
  assert.equal(view.stateLabel, "Ожидание");
  assert.match(view.title, /не подключён/);
  assert.match(view.note, /не подключён/);
  assert.equal(view.progress, 0);
  assert.equal(view.artifact, null);
});

test("running progress is clamped below verification", () => {
  assert.equal(buildSessionView({ state:"running", progress:95, phase:"compile" }).progress, 89);
  assert.equal(buildSessionView({ state:"running", progress:-4 }).progress, 0);
});

test("only a successful session with a non-empty artifact exposes the artifact", () => {
  const failed = buildSessionView({ state:"failed", progress:40, artifact:"some.apk", failure:"compile error" });
  assert.equal(failed.artifact, null);
  assert.equal(failed.title, "Сборка завершилась ошибкой");
  const success = buildSessionView({ state:"succeeded", progress:100, artifact:"verified://app.apk" });
  assert.equal(success.artifact, "verified://app.apk");
  assert.equal(success.progress, 100);
});

test("rejects unknown session states", () => {
  assert.throws(() => buildSessionView({ state:"building" }), /Unknown build session state/);
});
