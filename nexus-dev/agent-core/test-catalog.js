/**
 * NEXUS DEV test-catalog.js
 * Pure discovery metadata for known project test commands.
 * Does not execute commands or trust project files as executable policy.
 */
const MAX_FILES = 5000;
const MAX_PATH = 500;
const KNOWN = [
  { id: "node-test", files: ["package.json"], command: "npm test", note: "Only if package.json defines a test script." },
  { id: "node-test-direct", files: ["*.test.js"], command: "node --test", note: "Node built-in test runner; confirm supported Node version." },
  { id: "gradle-test", files: ["gradlew", "build.gradle", "build.gradle.kts"], command: "./gradlew test", note: "Use wrapper only after checking it exists and is executable." },
  { id: "gradle-android", files: ["gradlew", "settings.gradle", "settings.gradle.kts"], command: "./gradlew test", note: "Android project; inspect modules and task names before execution." },
  { id: "python-pytest", files: ["pyproject.toml", "pytest.ini", "tests/"], command: "python -m pytest", note: "Only if pytest is configured or installed." },
  { id: "python-unittest", files: ["tests/"], command: "python -m unittest discover", note: "Standard-library fallback; may not match project layout." },
  { id: "web-lint", files: ["package.json"], command: "npm run lint", note: "Only if package.json defines lint." }
];
const normalize = p => String(p || "").replace(/\\/g, "/").replace(/^\.\//, "");
export function buildTestCatalog(fileList, options = {}) {
  if (!Array.isArray(fileList)) throw new TypeError("fileList must be an array");
  const cap = Math.min(MAX_FILES, Math.max(0, Number(options.maxFiles) || MAX_FILES));
  if (fileList.length > cap) throw new RangeError("File list exceeds configured limit");
  const paths = fileList.map(normalize).filter(p => p && p.length <= MAX_PATH && !p.startsWith("/") && !p.split("/").includes(".."));
  const set = new Set(paths);
  const root = paths.filter(p => !p.includes("/"));
  const has = pattern => pattern.endsWith("/") ? paths.some(p => p.startsWith(pattern)) : pattern.startsWith("*.") ? paths.some(p => p.endsWith(pattern.slice(1))) : set.has(pattern);
  const matches = [];
  for (const entry of KNOWN) {
    const detected = entry.files.filter(has);
    if (detected.length) {
      matches.push({ id: entry.id, command: entry.command, detectedFiles: detected, note: entry.note, status: "candidate", requiresReview: true });
    }
  }
  const packageScriptsUnknown = has("package.json");
  return {
    version: 1,
    fileCount: paths.length,
    rootFiles: root.slice(0, 100),
    candidates: matches,
    warnings: [
      "Catalog is advisory; commands are not executed.",
      "Review package scripts and build configuration before running any command.",
      ...(packageScriptsUnknown ? ["Package scripts may run arbitrary code; require approval."] : [])
    ]
  };
}
export function getTestCatalogLimits() { return { maxFiles: MAX_FILES, maxPathLength: MAX_PATH, maxCandidates: KNOWN.length }; }
