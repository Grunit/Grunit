import test from "node:test";
import assert from "node:assert/strict";
import {createNodeCommandHost} from "./node-command-host.js";
import path from "node:path";

test("command host requires trusted user approval before execution", async () => {
  const host = createNodeCommandHost(process.cwd(), {timeoutMs: 5000});
  await assert.rejects(
    host.run({executable: "node", args: ["-e", "process.exit(0)"]}),
    /Command not approved/
  );
});

test("command host passes an immutable command preview to the approval callback", async () => {
  let approvedRequest;
  const host = createNodeCommandHost(process.cwd(), {
    timeoutMs: 5000,
    outputBytes: 1000,
    authorizeCommand: async request => {
      approvedRequest = request;
      return true;
    }
  });
  const r = await host.run({
    executable: "node",
    args: ["-e", "process.stdout.write(process.cwd())"],
    timeoutMs: 5000
  }, {outputBytes: 1000});
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout, path.resolve(process.cwd()));
  assert.equal(approvedRequest.cwd, path.resolve(process.cwd()));
  assert.equal(Object.isFrozen(approvedRequest), true);
  assert.equal(Object.isFrozen(approvedRequest.args), true);
});

test("command host rejects a denied approval decision", async () => {
  const host = createNodeCommandHost(process.cwd(), {authorizeCommand: async () => false});
  await assert.rejects(
    host.run({executable: "git", args: ["status", "--short"]}),
    /Command not approved/
  );
});

test("command host denies non-allowlisted executables before asking for approval", async () => {
  let approvalRequested = false;
  const host = createNodeCommandHost(process.cwd(), {
    authorizeCommand: async () => { approvalRequested = true; return true; }
  });
  await assert.rejects(host.run({executable: "bash", args: ["-c", "echo unsafe"]}), /Executable denied/);
  assert.equal(approvalRequested, false);
});

test("command host rejects dangerous shell-like arguments before asking for approval", async () => {
  let approvalRequested = false;
  const host = createNodeCommandHost(process.cwd(), {
    authorizeCommand: async () => { approvalRequested = true; return true; }
  });
  await assert.rejects(host.run({executable: "npm", args: ["run", "test; rm -rf /"]}), /Dangerous command/);
  assert.equal(approvalRequested, false);
});

test("command host caps captured output by bytes for multibyte UTF-8", async () => {
  const host = createNodeCommandHost(process.cwd(), {
    timeoutMs: 5000,
    outputBytes: 5,
    authorizeCommand: async () => true
  });
  const r = await host.run({executable: "node", args: ["-e", "process.stdout.write('€€€')"]}, {outputBytes: 5});
  assert.equal(r.exitCode, 0);
  assert.ok(Buffer.byteLength(r.stdout) <= 5);
});
