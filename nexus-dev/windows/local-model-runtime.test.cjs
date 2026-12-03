const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { inspectGgufModel, createWindowsLlamaRuntime } = require("./local-model-runtime.cjs");

async function fixture(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-gguf-"));
  const modelPath = path.join(directory, "test-model.gguf");
  const header = Buffer.alloc(8);
  header.write("GGUF", 0, "ascii");
  header.writeUInt32LE(3, 4);
  await fs.writeFile(modelPath, Buffer.concat([header, Buffer.alloc(64)]));
  try { return await run({ directory, modelPath }); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

test("inspects GGUF signature, version and file metadata", async () => {
  await fixture(async ({ modelPath }) => {
    const model = await inspectGgufModel(modelPath);
    assert.equal(model.version, 3);
    assert.equal(model.name, "test-model.gguf");
    assert.equal(model.sizeBytes, 72);
  });
});

test("rejects malformed, unsupported and symbolic-link model files", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const bad = path.join(directory, "bad.gguf");
    await fs.writeFile(bad, "not-gguf!");
    await assert.rejects(inspectGgufModel(bad), /GGUF/);
    const unsupported = path.join(directory, "future.gguf");
    const header = Buffer.alloc(8);
    header.write("GGUF", 0, "ascii");
    header.writeUInt32LE(9, 4);
    await fs.writeFile(unsupported, header);
    await assert.rejects(inspectGgufModel(unsupported), /GGUF/);
    const link = path.join(directory, "linked.gguf");
    try {
      await fs.symlink(modelPath, link);
      await assert.rejects(inspectGgufModel(link), /ordinary file|обычным файлом/);
    } catch (error) {
      if (error.code !== "EPERM" && error.code !== "EACCES") throw error;
    }
  });
});

test("requires a loaded model and bounds prompt and configuration", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const runtime = createWindowsLlamaRuntime({ modelPath });
    await assert.rejects(runtime.generate("hello"), /проверь/i);
    await assert.rejects(runtime.loadModel(), /Не удалось запустить llama\\.cpp/);
    const script = path.join(directory, "preflight-llama.cjs");
    await fs.writeFile(script, 'if (process.argv.includes("--version")) process.stdout.write("llama.cpp test"); else process.stdout.write("ok");');
    const workingRuntime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script]
    });
    await workingRuntime.loadModel();
    await assert.rejects(workingRuntime.generate("x".repeat(12001)), /12 000/);
    assert.throws(() => createWindowsLlamaRuntime({ modelPath, timeoutMs: 999999 }), /Тайм-аут/);
    assert.throws(() => createWindowsLlamaRuntime({ modelPath, contextSize: 999999 }), /контекста/);
  });
});

test("launches llama.cpp without a shell and returns bounded offline output", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const script = path.join(directory, "fake-llama.cjs");
    await fs.writeFile(script, [
      'const args = process.argv.slice(2);',
      'const promptIndex = args.indexOf("-p");',
      'if (promptIndex < 0 || args[promptIndex + 1] !== "проверь локальный runtime" || !args.includes("-st") || !args.includes("--offline")) process.exit(9);',
      'process.stdout.write("offline-result");'
    ].join("\n"));
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script], maxOutputBytes: 256
    });
    const loaded = await runtime.loadModel();
    assert.equal(loaded.ready, true);
    const chunks = [];
    const result = await runtime.generate("проверь локальный runtime", { onChunk: part => chunks.push(part) });
    assert.equal(result.text, "offline-result");
    assert.equal(result.offline, true);
    assert.equal(result.networkAllowed, false);
    assert.deepEqual(chunks, ["offline-result"]);
    assert.equal(runtime.getStatus().ready, true);
    await runtime.unloadModel();
    assert.equal(runtime.getStatus().ready, false);
  });
});

test("streams split UTF-8 characters without corrupting generation chunks", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const script = path.join(directory, "split-utf8.cjs");
    await fs.writeFile(script, [
      'process.stdout.write(Buffer.from([0xd0]));',
      'setTimeout(() => process.stdout.write(Buffer.from([0x9f, 0xd1, 0x80, 0xd0, 0xb8, 0xd0, 0xb2, 0xd0, 0xb5, 0xd1, 0x82])), 40);'
    ].join("\n"));
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script], maxOutputBytes: 256
    });
    await runtime.loadModel();
    const chunks = [];
    const result = await runtime.generate("utf8", { onChunk: part => chunks.push(part) });
    assert.equal(result.text, "Привет");
    assert.equal(chunks.join(""), "Привет");
  });
});

test("enforces one active generation and supports cancellation", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const script = path.join(directory, "slow-llama.cjs");
    await fs.writeFile(script, 'setTimeout(() => process.stdout.write("late"), 5000);');
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script], timeoutMs: 10000
    });
    await runtime.loadModel();
    const controller = new AbortController();
    const first = runtime.generate("wait", { signal: controller.signal });
    await new Promise(resolve => setTimeout(resolve, 80));
    await assert.rejects(runtime.generate("second"), /уже выполняет/);
    controller.abort();
    await assert.rejects(first, /отменена/);
  });
});

test("reports missing runtime executable rather than claiming success", async () => {
  await fixture(async ({ modelPath }) => {
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: "nexus-llama-binary-that-does-not-exist.exe"
    });
    await assert.rejects(runtime.loadModel(), /Не удалось запустить llama\.cpp/);
    assert.equal(runtime.getStatus().ready, false);
  });
});

test("rejects generation when the model runtime exceeds the output byte limit", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const script = path.join(directory, "large-output.cjs");
    await fs.writeFile(script, 'process.stdout.write("x".repeat(1024));');
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script],
      maxOutputBytes: 256, timeoutMs: 10000
    });
    await runtime.loadModel();
    await assert.rejects(runtime.generate("large output"), /Лимит вывода/);
    assert.equal(runtime.getStatus().generating, false);
  });
});

test("enforces generation timeout and releases the active process slot", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const script = path.join(directory, "timeout.cjs");
    await fs.writeFile(script, 'setTimeout(() => process.stdout.write("too late"), 5000);');
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script], timeoutMs: 1000
    });
    await runtime.loadModel();
    await assert.rejects(runtime.generate("timeout"), /превысила лимит времени/);
    assert.equal(runtime.getStatus().generating, false);
  });
});

test("surfaces llama.cpp stderr and nonzero exit code without poisoning runtime state", async () => {
  await fixture(async ({ directory, modelPath }) => {
    const script = path.join(directory, "failure.cjs");
    await fs.writeFile(script, 'process.stderr.write("model failed"); process.exit(7);');
    const runtime = createWindowsLlamaRuntime({
      modelPath, executable: process.execPath, argsPrefix: [script], timeoutMs: 10000
    });
    await runtime.loadModel();
    await assert.rejects(runtime.generate("failure"), /кодом 7: model failed/);
    assert.equal(runtime.getStatus().generating, false);
  });
});
