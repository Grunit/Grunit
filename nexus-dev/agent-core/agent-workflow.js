/**
 * NEXUS DEV workflow coordinator.
 * Host-injected planner/executor/reviewer; no filesystem, shell, network, or model calls.
 */
export async function runWorkflow({session, plan, execute, review, approve = async () => false, maxCycles = 3} = {}) {
  if (!session || typeof plan !== "function" || typeof execute !== "function" || typeof review !== "function") throw new TypeError("session, plan, execute, review handlers required");
  if (!Number.isInteger(maxCycles) || maxCycles < 1 || maxCycles > 3) throw new RangeError("maxCycles must be 1..3");
  const result = {status:"running", cycles:0, outputs:[], reviews:[]};
  try {
    if (session.snapshot().state === "idle") session.transition("planning", "workflow started");
    for (let cycle=1; cycle<=maxCycles; cycle++) {
      result.cycles = cycle;
      const proposal = await plan({session:session.snapshot(), cycle});
      if (!proposal || !Array.isArray(proposal.steps)) throw new TypeError("Planner must return steps array");
      const gated = proposal.steps.filter(s => s && s.approvalRequired === true);
      if (gated.length) {
        session.transition("awaiting_approval", "approval required");
        if (await approve({proposal, steps:gated, cycle}) !== true) {
          session.transition("planning", "approval denied");
          result.status = "approval_denied";
          return result;
        }
        session.transition("executing", "approved plan");
      } else session.transition("executing", "plan ready");
      const execution = await execute({proposal, session:session.snapshot(), cycle});
      result.outputs.push(execution);
      session.transition("reviewing", "execution complete");
      const verdict = await review({proposal, execution, session:session.snapshot(), cycle});
      result.reviews.push(verdict);
      if (verdict && verdict.accepted === true) {
        session.transition("completed", "review accepted");
        result.status = "completed";
        return result;
      }
      if (cycle === maxCycles) {
        session.transition("failed", "review rejected; cycle limit reached");
        result.status = "review_failed";
        return result;
      }
      session.retry();
      session.transition("planning", "review requested another cycle");
    }
    result.status = "review_failed";
    return result;
  } catch (error) {
    const state = session.snapshot().state;
    if (["planning","awaiting_approval","executing","reviewing"].includes(state)) {
      try { session.transition("failed", "workflow error"); } catch {}
    }
    result.status = "error";
    result.error = error instanceof Error ? error.message.slice(0,500) : "Unknown workflow error";
    return result;
  }
}
