import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter(name => name.endsWith(".test.js")).sort();
let failures = 0;
let passedGroups = 0;

for (const name of files) {
  const file = join(dir, name);
  const source = readFileSync(file, "utf8");
  const esm = /^\\s*(?:import\\s|export\\s)/m.test(source) || /\\bimport\\s*\\(/.test(source);
  const flag = esm ? "--experimental-default-type=module" : "--experimental-default-type=commonjs";
  const result = spawnSync(process.execPath, [flag, "--test", file], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: { ...process.env, NODE_OPTIONS: [process.env.NODE_OPTIONS, flag].filter(Boolean).join(" ") },
    maxBuffer: 8 * 1024 * 1024
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    failures++;
    process.stderr.write("\\n[agent-core] FAILED: " + name + " (" + (esm ? "ESM" : "CommonJS") + ")\\n");
  } else {
    passedGroups++;
  }
}
process.stdout.write("\\n[agent-core] " + passedGroups + "/" + files.length + " test files passed; " + failures + " failed.\\n");
if (failures) process.exitCode = 1;
