const MAX_PROMPT_CHARS = 16000;
const MAX_HISTORY_ITEMS = 12;

export function buildLocalAiRequest(input = {}) {
  if (typeof input.task !== "string" || !input.task.trim()) throw new Error("Task is required");
  const context = typeof input.context === "string" ? input.context : "";
  const history = Array.isArray(input.history) ? input.history.slice(-MAX_HISTORY_ITEMS) : [];
  const prompt = [
    "You are a local coding assistant. Answer in the user's language. Do not claim to have executed code unless execution results are supplied.",
    "Task:",
    input.task.trim(),
    context ? "Project context:\\n" + context : "",
    history.map((item) => {
      if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") throw new Error("Invalid history entry");
      return item.role.toUpperCase() + ": " + item.content;
    }).join("\\n"),
  ].filter(Boolean).join("\\n\\n");
  if (prompt.length > MAX_PROMPT_CHARS) throw new Error("Prompt exceeds context budget");
  return Object.freeze({ prompt, maxPromptChars: MAX_PROMPT_CHARS, stop: Object.freeze(["</s>", "USER:"]) });
}

export function createGenerationController(adapter) {
  if (!adapter || typeof adapter.generate !== "function") throw new Error("Adapter.generate required");
  let active = false;
  let stopped = false;
  return Object.freeze({
    async generate(request, callbacks = {}) {
      if (active) throw new Error("Generation already active");
      if (!request || typeof request.prompt !== "string" || request.prompt.length > MAX_PROMPT_CHARS) throw new Error("Invalid request");
      active = true;
      stopped = false;
      try {
        const result = await adapter.generate(request, {
          onToken(token) {
            if (stopped) return;
            if (typeof token !== "string") return;
            callbacks.onToken?.(token);
          },
          isStopped: () => stopped,
        });
        if (stopped) return Object.freeze({ status: "stopped", text: "" });
        return Object.freeze({ status: "completed", text: typeof result === "string" ? result : "" });
      } catch (error) {
        return Object.freeze({ status: stopped ? "stopped" : "error", error: stopped ? undefined : String(error?.message || error) });
      } finally {
        active = false;
      }
    },
    stop() { stopped = true; },
    get isActive() { return active; },
  });
}
