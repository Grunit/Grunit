/**
 * Coordinates independent project tasks and verification in bounded parallel batches.
 * Execution is adapter-driven: this module never runs shell commands or writes files itself.
 */
const MAX_TASKS = 100;
const MAX_PARALLEL = 4;
const MAX_REPAIRS = 3;

function normalizeTasks(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0 || tasks.length > MAX_TASKS) {
    throw new RangeError("Task list must contain 1-100 tasks");
  }
  const ids = new Set();
  const normalized = tasks.map((task, index) => {
    const id = String(task?.id || "task-" + (index + 1)).trim();
    const title = String(task?.title || "").trim();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id) || ids.has(id) || !title || title.length > 300) {
      throw new TypeError("Each task needs a unique safe id and title");
    }
    ids.add(id);
    const dependsOn = Array.isArray(task.dependsOn) ? [...new Set(task.dependsOn.map(String))] : [];
    if (dependsOn.includes(id)) throw new Error("Task cannot depend on itself: " + id);
    return { id, title, description: String(task.description || "").slice(0, 4000), dependsOn };
  });
  for (const task of normalized) for (const dep of task.dependsOn) {
    if (!normalized.some(candidate => candidate.id === dep)) throw new Error("Unknown dependency " + dep + " for " + task.id);
  }
  // A topological pass rejects cycles before any adapter is invoked.
  const remaining = new Map(normalized.map(task => [task.id, new Set(task.dependsOn)]));
  let visited = 0;
  while (remaining.size) {
    const ready = [...remaining].filter(([, deps]) => [...deps].every(dep => !remaining.has(dep)));
    if (!ready.length) throw new Error("Task dependency cycle detected");
    for (const [id] of ready) { remaining.delete(id); visited++; }
  }
  return normalized;
}

export function createTaskTestCoordinator({ execute, verify, repair } = {}) {
  if (typeof execute !== "function" || typeof verify !== "function") {
    throw new TypeError("Approved execute and verify adapters are required");
  }

  async function run(tasks, options = {}) {
    const plan = normalizeTasks(tasks);
    const parallel = Math.max(1, Math.min(MAX_PARALLEL, Math.floor(Number(options.parallel) || 1)));
    const maxRepairs = Math.max(0, Math.min(MAX_REPAIRS, Math.floor(Number(options.maxRepairs) || 0)));
    const results = new Map(plan.map(task => [task.id, {
      id: task.id, title: task.title, status: "queued", attempts: 0, repairs: 0, verification: null
    }]));
    const pending = new Set(plan.map(task => task.id));
    const events = [];
    const emit = (phase, taskId, detail = "") => events.push({ phase, taskId, detail: String(detail).slice(0, 500), at: Date.now() });

    while (pending.size) {
      // Propagate blocked status through the entire dependency chain before
      // deciding whether any runnable tasks remain.
      let propagated;
      do {
        propagated = false;
        for (const task of plan) {
          if (!pending.has(task.id)) continue;
          if (task.dependsOn.some(dep => ["failed", "blocked"].includes(results.get(dep).status))) {
            pending.delete(task.id);
            results.get(task.id).status = "blocked";
            emit("blocked", task.id, "A dependency did not complete successfully");
            propagated = true;
          }
        }
      } while (propagated);
      const ready = plan.filter(task => pending.has(task.id) &&
        task.dependsOn.every(dep => results.get(dep).status === "done"));
      if (!ready.length) {
        if (pending.size) throw new Error("No runnable tasks remain; dependency graph is blocked");
        break;
      }
      for (let i = 0; i < ready.length; i += parallel) {
        const batch = ready.slice(i, i + parallel);
        await Promise.all(batch.map(async task => {
          const result = results.get(task.id);
          try {
            result.status = "running";
            result.attempts++;
            emit("executing", task.id);
            let output = await execute({ ...task }, { attempt: result.attempts });
            let check = await verify({ ...task }, output);
            while (!check?.passed && result.repairs < maxRepairs && typeof repair === "function") {
              result.repairs++;
              result.status = "repairing";
              emit("repairing", task.id, check?.summary || "Verification failed");
              output = await repair({ ...task }, output, check, { repair: result.repairs });
              check = await verify({ ...task }, output);
            }
            result.verification = check || { passed: false, summary: "Verifier returned no result" };
            result.status = result.verification.passed === true ? "done" : "failed";
            emit(result.status, task.id, result.verification.summary || "");
          } catch (error) {
            result.status = "failed";
            result.error = String(error?.message || error).slice(0, 1000);
            emit("failed", task.id, result.error);
          } finally {
            pending.delete(task.id);
          }
        }));
      }
    }
    const summary = [...results.values()];
    return {
      status: summary.every(item => item.status === "done") ? "completed" :
        summary.some(item => item.status === "done") ? "partial" : "failed",
      totals: {
        total: summary.length,
        done: summary.filter(x => x.status === "done").length,
        failed: summary.filter(x => x.status === "failed").length,
        blocked: summary.filter(x => x.status === "blocked").length,
        repairs: summary.reduce((n, x) => n + x.repairs, 0)
      },
      tasks: summary,
      events
    };
  }

  return Object.freeze({ run });
}

export { normalizeTasks, MAX_TASKS, MAX_PARALLEL, MAX_REPAIRS };
