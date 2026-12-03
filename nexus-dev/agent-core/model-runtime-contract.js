/** Host-injected local model runtime contract. No inference, network, or command execution here. */
const LIMITS = Object.freeze({ task: 12000, context: 48000, output: 12000 });

function cleanText(value, max, label) {
  const text = String(value == null ? "" : value);
  if (text.length > max) throw new Error(label + " exceeds size limit");
  return text;
}

function validateRuntime(runtime) {
  if (!runtime || typeof runtime.generate !== "function") {
    throw new Error("Runtime must provide generate(request)");
  }
  if (runtime.networkEnabled !== false) {
    throw new Error("Runtime must explicitly disable network");
  }
  return runtime;
}

function makeRequest(prompt, opts = {}) {
  return {
    prompt: cleanText(prompt, LIMITS.context, "Prompt"),
    maxTokens: Math.max(1, Math.min(4096, Number(opts.maxTokens) || 1024)),
    temperature: Math.max(0, Math.min(1, Number(opts.temperature) || 0.2)),
    networkAllowed: false,
    format: opts.format || "text"
  };
}

async function generate(runtime, prompt, opts) {
  validateRuntime(runtime);
  const request = makeRequest(prompt, opts);
  const result = await runtime.generate(request);
  const output = typeof result === "string" ? result : result && result.text;
  if (typeof output !== "string") throw new Error("Runtime returned no text");
  cleanText(output, LIMITS.output, "Model output");
  return output;
}

const api = Object.freeze({ LIMITS, cleanText, validateRuntime, makeRequest, generate });

// ESM is the canonical format used by the agent core and its test runner.
export { LIMITS, cleanText, validateRuntime, makeRequest, generate };
export default api;

// Preserve the browser global for the standalone WebView build.
if (typeof globalThis !== "undefined") {
  globalThis.NexusModelRuntimeContract = api;
}
