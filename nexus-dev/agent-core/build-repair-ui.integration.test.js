import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Script } from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const agentCore = dirname(fileURLToPath(import.meta.url));
const assets = join(agentCore, "../android/app/src/main/assets");
const html = readFileSync(join(assets, "index.html"), "utf8");

test("repair UI imports the bundled browser modules", () => {
  for (const name of ["task-test-coordinator.js", "project-proposal-verifier.js", "build-repair-advisor.js"]) {
    assert.equal(existsSync(join(assets, name)), true, name + " must be copied into UI assets");
    assert.ok(html.includes("from './" + name + "'"), name + " import must exist");
  }
});
test("final Task/Test/AI repair module has valid JavaScript syntax", () => {
  const opening = '<script type="module">';
  const start = html.lastIndexOf(opening);
  assert.ok(start >= 0, "module script exists");
  const bodyStart = start + opening.length;
  const end = html.indexOf("</script>", bodyStart);
  assert.ok(end > bodyStart, "module script is closed");
  const source = html.slice(bodyStart, end).replace(/^import\s+.*?;\s*$/gm, "");
  assert.doesNotThrow(() => new Script(source, { filename: "NEXUS DEV Task/Test/repair UI" }));
});
test("build failure exposes a review-first repair flow and explicit rebuild gate", () => {
  assert.match(html, /nexusShowBuildRepair/);
  assert.match(html, /nexusRunBuildWorkflow/);
  assert.match(html, /gradle-build/);
  assert.match(html, /apk-receipt/);
  assert.match(html, /Применить исправления только к предпросмотру/);
  assert.match(html, /nexusReplaceScaffoldProposal/);
  assert.match(html, /nexusProposalChecksPassed!==true/);
  assert.match(html, /Собрать APK для проекта/);
  assert.doesNotMatch(html, /<\/script><\/script>/);
});

test("AI project creation uses the same local inference entry point as the local programmer", () => {
  assert.match(html, /nexusAiScaffoldPending=true;[\s\S]*?NexusAndroid\.generate\(prompt\)/);
  assert.match(html, /NexusDesktop\.generateLocalModel\(prompt\)/);
  assert.match(html, /if\(window\.nexusAiScaffoldPending\)/);
});

test("AI project button is enabled and wired when the shared Android generate bridge exists", () => {
  assert.match(html, /if\(generateAiScaffold&&!\(window\.NexusAndroid&&typeof NexusAndroid\.generate==='function'\)/);
  assert.match(html, /if\(generateAiScaffold&&\(\(window\.NexusAndroid&&typeof NexusAndroid\.generate==='function'\)/);
  assert.match(html, /window\.nexusAiScaffoldPending=true;[\s\S]*?NexusAndroid\.generate\(prompt\)/);
});

test("Local Programmer is placed inside the unified project-creation workspace", () => {
  assert.match(html, /id='creationLocalProgrammer'/);
  assert.match(html, /#creationGenerate \.creation-stage-body/);
  assert.match(html, /id='usePromptForProject'/);
  assert.match(html, /id='askAboutProjectDescription'/);
  assert.match(html, /createButton\.click\(\)/);
  assert.match(html, /generateAnswer\.click\(\)/);
  assert.match(html, /localAiPanel\.append\(actions,inferenceProgress,inferenceOutput\)/);
});

test("Unified creation flow offers AI planning beside the project description", () => {
  assert.match(html, /id='createTaskPlan'/);
  assert.match(html, /taskPlanPendingId='draft-'/);
  assert.match(html, /primaryProjectCard\.append\(planOutput\)/);
  assert.match(html, /Составить план AI/);
});

test("Unified creation workspace script has valid JavaScript syntax", () => {
  const marker = "/* Keep every project-creation operation";
  const markerIndex = html.indexOf(marker);
  assert.ok(markerIndex >= 0, "unified workspace script exists");
  const start = html.lastIndexOf("<script>", markerIndex);
  const end = html.indexOf("</script>", markerIndex);
  assert.ok(start >= 0 && end > markerIndex, "unified workspace script is closed");
  assert.doesNotThrow(() => new Script(html.slice(start + 8, end), { filename: "NEXUS DEV unified creation workspace" }));
});
