/**
 * NEXUS DEV Autonomous Workflow Engine.
 * Deterministic, bounded task scheduler; execution is delegated through an injected adapter.
 */
const MAX_STEPS = 40;
const MAX_ATTEMPTS = 3;
const validId = (v) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(v);

export function createWorkflow(plan, { maxSteps = MAX_STEPS, maxAttempts = MAX_ATTEMPTS } = {}) {
  if (!plan || !Array.isArray(plan.steps)) throw new TypeError("plan.steps must be an array");
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > MAX_STEPS) throw new RangeError("maxSteps out of range");
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > MAX_ATTEMPTS) throw new RangeError("maxAttempts out of range");
  if (plan.steps.length > maxSteps) throw new RangeError("plan exceeds step limit");
  const ids = new Set();
  const steps = plan.steps.map((step) => {
    if (!step || !validId(step.id) || ids.has(step.id)) throw new TypeError("step IDs must be unique and valid");
    ids.add(step.id);
    if (!Array.isArray(step.dependsOn ?? [])) throw new TypeTypeError("dependsOn must be an array");
    return { id: step.id, description: String(step.description ?? "").slice(0, 500), dependsOn: [...(step.dependsOn ?? [])], state: "pending", attempts: 0, output: null, error: null };
  });
  for (const step of steps) {
    for (const dep of step.dependsOn) if (!ids.has(dep) || dep === step.id) throw new TypeError("invalid dependency");
  }
  const map = new Map(steps.map((s) => [s.id, s]));
  const visit = (id, visiting, visited) => {
    if (visiting.has(id)) throw new TypeError("dependency cycle");
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dep of map.get(id).dependsOn) visit(dep, visiting, visited);
    visiting.delete(id); visited.add(id);
  };
  const visited = new Set();
  for (const id of ids) visit(id, new Set(), visited);
  return { steps, maxAttempts, state: "ready", createdAt: Date.now(), revision: 0 };
}

export function getReadySteps(workflow) {
  if (!workflow || !Array.isArray(workflow.steps)) return [];
  return workflow.steps.filter((step) => step.state === "pending" && step.dependsOn.every((id) => workflow.steps.find((s) => s.id === id)?.state === "completed")).map((s) => s.id);
}

export function recordStepResult(workflow, stepId, { ok, output = null, error = null } = {}) {
  const step = workflow?.steps?.find((s) => s.id === stepId);
  if (!step || step.state !== "running") throw new Error("step must be running to record a result");
  if (ok === true) {
    step.state = "completed";
    step.output = output == null ? null : String(output).slice(0, 12000);
    step.error = null;
  } else {
    step.attempts += 1;
    step.error = String(error ?? "step failed").slice(0, 2000);
    step.state = step.attempts >= workflow.maxAttempts ? "failed" : "pending";
  }
  workflow.revision += 1;
  workflow.state = workflow.steps.every((s) => s.state === "completed") ? "completed" : workflow.steps.some((s) => s.state === "failed") ? "failed" : "ready";
  return workflow.state;
}

export function startStep(workflow, stepId) {
  if (!getReadySteps(workflow).includes(stepId)) throw new Error("step is not ready");
  const step = workflow.steps.find((s) => s.id === stepId);
  step.state = "running";
  workflow.revision += 1;
  return { id: step.id, description: step.description, attempt: step.attempts + 1 };
}
