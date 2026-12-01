# Scheduled plan executor

`scheduled-executor.js` combines the dependency-aware scheduler with a host-injected step executor. It executes ready steps serially in stable plan order, marks results, and stops on the first executor failure. It does not access the filesystem, invoke a model, run a shell, or execute steps in parallel.

## Use

```js
const result = await executeScheduledPlan(plan, async step => {
  // Host-provided implementation, with explicit permissions.
  return await executeApprovedStep(step);
});
```

The returned object includes overall status, scheduler summary, completed step results, and errors. A failed dependency is not executed downstream. Tests are authored but not run in this environment.
