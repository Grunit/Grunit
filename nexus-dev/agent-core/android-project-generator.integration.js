"use strict";

// End-to-end validation of the scaffold produced by the same generator used in the Android WebView.
// Runs only in CI: creates a temporary project, invokes Gradle, verifies the APK, then removes it.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { generateAndroidProject } = require("./android-project-generator");

const project = generateAndroidProject({
  appName: "NEXUS Generated Build Check",
  packageName: "dev.nexus.generatedcheck"
});
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-generated-android-"));

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: directory,
    encoding: "utf8",
    timeout: 240000,
    maxBuffer: 8 * 1024 * 1024,
    ...options
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      command + " " + args.join(" ") + " failed (exit " + result.status + ")\n" +
      (result.stdout || "") + "\n" + (result.stderr || "")
    );
  }
  return result.stdout || "";
}

try {
  for (const [relativePath, source] of Object.entries(project.files)) {
    const destination = path.resolve(directory, relativePath);
    if (!destination.startsWith(directory + path.sep)) {
      throw new Error("Generated path escaped temporary project: " + relativePath);
    }
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, source, "utf8");
  }

  run("gradle", ["--no-daemon", "assembleDebug"]);
  const apk = path.join(directory, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
  if (!fs.existsSync(apk) || fs.statSync(apk).size < 1024) {
    throw new Error("Generated project did not produce a non-empty debug APK");
  }
  run("unzip", ["-tq", apk]);
  const listing = run("unzip", ["-l", apk]);
  if (!listing.includes("classes.dex") || !listing.includes("AndroidManifest.xml")) {
    throw new Error("Generated APK is missing expected Android application entries");
  }
  process.stdout.write(
    "Generated Android scaffold build passed: " + project.fileCount +
    " files; APK " + fs.statSync(apk).size + " bytes; package " + project.packageName + "\\n"
  );
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
