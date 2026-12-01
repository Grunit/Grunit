const MUTATING = new Set(["create", "update", "delete"]);

function assertSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    throw new TypeError("Project snapshot object required");
  }
  if (!snapshot.files || typeof snapshot.files !== "object" || Array.isArray(snapshot.files)) {
    throw new TypeError("Snapshot files map required");
  }
}

function preflight(step, files) {
  if (!MUTATING.has(step.action)) return null;
  const state = files[step.file];
  if (step.action === "create") {
    if (state?.exists === true) throw new Error("Create target already exists: " + step.file);
    return Object.freeze({ file: step.file, expectedExists: false });
  }
  if (!state || state.exists !== true) {
    throw new Error(step.action + " target missing from snapshot: " + step.file);
  }
  if (typeof state.revision !== "string" || !state.revision.trim()) {
    throw new Error("Revision required for " + step.action + " target: " + step.file);
  }
  return Object.freeze({ file: step.file, expectedExists: true, revision: state.revision });
}

/**
 * Produces a deterministic, preflighted execution queue. This does not execute tools,
 * mutate files, or approve the plan; it only prepares immutable steps for a later executor.
 */
export function prepareExecutionOrder(plan, options = {}) {
  if (!plan || plan.validated !== true || !Array.isArray(plan.steps) || plan.steps.length < 1) {
    throw new Error("Validated change plan required");
  }
  const approved = options.approved === true;
  if (plan.requiresApproval === true && !approved) {
    throw new Error("Explicit approval required before preparing mutating plan");
  }
  assertSnapshot(options.snapshot);
  const byId = new Map(plan.steps.map(step => [step.id, step]));
  const indegree = new Map(plan.steps.map(step => [step.id, step.dependsOn.length]));
  const dependents = new Map(plan.steps.map(step => [step.id, []]));
  for (const step of plan.steps) {
    for (const dep of step.dependsOn) {
      if (!byId.has(dep)) throw new Error("Unknown dependency: " + dep);
      dependents.get(dep).push(step.id);
    }
  }
  const ready = plan.steps.filter(step => indegree.get(step.id) === 0).map(step => step.id);
  const ordered = [];
  while (ready.length) {
    const id = ready.shift();
    ordered.push(byId.get(id));
    for (const next of dependents.get(id)) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
  }
  if (ordered.length !== plan.steps.length) throw new Error("Plan dependencies are cyclic");
  const files = options.snapshot.files;
  const steps = ordered.map((step, index) => Object.freeze({
    order: index + 1,
    id: step.id,
    title: step.title,
    action: step.action,
    ...(step.file ? { file: step.file } : {}),
    dependsOn: Object.freeze([...step.dependsOn]),
    precondition: preflight(step, files),
    status: "ready"
  }));
  return Object.freeze({
    planSummary: plan.summary,
    approvalConfirmed: approved,
    preparedAt: options.preparedAt ?? null,
    steps: Object.freeze(steps),
    prepared: true,
    executionStarted: false
  });
}
