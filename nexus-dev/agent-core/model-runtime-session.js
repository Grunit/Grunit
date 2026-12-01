const MAX_PROMPT_CHARS = 24000;
const MAX_OUTPUT_TOKENS = 4096;
const MAX_CHUNK_CHARS = 12000;
const MAX_OUTPUT_CHARS = 48000;
const MAX_CONTEXT_ITEMS = 40;
const MAX_CONTEXT_ITEM_CHARS = 2000;

const clip = (value, limit) => String(value ?? "").slice(0, limit);

export function createModelRuntimeSession(input = {}) {
  const modelId = clip(input.modelId, 300).trim();
  const task = clip(input.task, 4000).trim();
  if (!modelId) throw new Error("Model ID is required");
  if (!task) throw new Error("Task is required");
  return {
    id: clip(input.id || "runtime-session", 100), modelId, task,
    status: "created", prompt: "", output: "", chunks: 0,
    error: null, startedAt: null, finishedAt: null,
  };
}

export function buildCodingPrompt(input = {}) {
  const task = clip(input.task, 4000).trim();
  if (!task) throw new Error("Task is required");
  const files = Array.isArray(input.files) ? input.files.slice(0, MAX_CONTEXT_ITEMS) : [];
  const context = files.map((file) => {
    const path = clip(file?.path, 300);
    const content = clip(file?.content, MAX_CONTEXT_ITEM_CHARS);
    return `FILE: ${path}\n${content}`;
  }).join("\n\n");
  const prompt = [
    "You are NEXUS DEV, an offline coding assistant.",
    "Understand the user's request, inspect supplied context, and propose a focused change.",
    "Do not claim to have edited files, run commands, or tested code.",
    "Return a concise explanation followed by proposed code or a unified diff when appropriate.",
    `USER TASK:\n${task}`,
    context ? `PROJECT CONTEXT:\n${context}` : "PROJECT CONTEXT: none supplied",
  ].join("\n\n");
  return prompt.slice(0, MAX_PROMPT_CHARS);
}

function requireAdapter(adapter) {
  if (!adapter || typeof adapter.loadModel !== "function" || typeof adapter.generateStream !== "function") {
    throw new Error("Runtime adapter must implement loadModel and generateStream");
  }
}

export async function loadRuntimeModel(adapter, modelId, options = {}) {
  requireAdapter(adapter);
  const id = clip(modelId, 300).trim();
  if (!id) throw new Error("Model ID is required");
  return adapter.loadModel(id, { signal: options.signal });
}

export async function runModelGeneration(session, adapter, options = {}) {
  requireAdapter(adapter);
  if (!session || session.status !== "created") throw new Error("Session must be in created state");
  const prompt = buildCodingPrompt({ task: session.task, files: options.files });
  const maxTokens = Math.max(1, Math.min(Number(options.maxTokens) || 2048, MAX_OUTPUT_TOKENS));
  const next = { ...session, status: "loading", prompt, startedAt: options.now ?? null };
  let output = "";
  let chunks = 0;
  try {
    if (options.signal?.aborted) throw new Error("Generation cancelled");
    await adapter.loadModel(session.modelId, { signal: options.signal });
    if (options.signal?.aborted) throw new Error("Generation cancelled");
    next.status = "generating";
    const stream = await adapter.generateStream({
      sessionId: session.id, modelId: session.modelId, prompt, maxTokens, signal: options.signal,
    });
    if (!stream || typeof stream[Symbol.asyncIterator] !== "function") {
      throw new Error("Runtime generateStream must return an async iterable");
    }
    for await (const part of stream) {
      if (options.signal?.aborted) throw new Error("Generation cancelled");
      const chunk = clip(part, MAX_CHUNK_CHARS);
      const remaining = MAX_OUTPUT_CHARS - output.length;
      if (remaining <= 0) throw new Error("Generation output limit reached");
      output += chunk.slice(0, remaining);
      chunks += 1;
      if (output.length >= MAX_OUTPUT_CHARS) throw new Error("Generation output limit reached");
      if (typeof options.onChunk === "function") options.onChunk(chunk.slice(0, remaining), { chunks, outputLength: output.length });
    }
    return { ...next, status: "completed", output, chunks, finishedAt: options.finishedAt ?? null };
  } catch (error) {
    const cancelled = options.signal?.aborted || error?.message === "Generation cancelled";
    return {
      ...next, status: cancelled ? "cancelled" : "failed", output, chunks,
      error: clip(error?.message || error, 1000), finishedAt: options.finishedAt ?? null,
    };
  }
}

export async function cancelModelGeneration(adapter, sessionId) {
  if (!adapter || typeof adapter.cancel !== "function") return { cancelled: false, reason: "cancel-not-supported" };
  await adapter.cancel(clip(sessionId, 100));
  return { cancelled: true };
}

export async function unloadRuntimeModel(adapter, modelId) {
  if (!adapter || typeof adapter.unloadModel !== "function") return { unloaded: false, reason: "unload-not-supported" };
  await adapter.unloadModel(clip(modelId, 300));
  return { unloaded: true };
}

export function getRuntimeLimits() {
  return { maxPromptChars: MAX_PROMPT_CHARS, maxOutputTokens: MAX_OUTPUT_TOKENS, maxOutputChars: MAX_OUTPUT_CHARS, maxContextItems: MAX_CONTEXT_ITEMS, maxContextItemChars: MAX_CONTEXT_ITEM_CHARS };
}
