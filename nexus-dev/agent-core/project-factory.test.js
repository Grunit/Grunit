import test from "node:test";
import assert from "node:assert/strict";
import { generateProjectBlueprint } from "./project-factory.js";

test("combines web starter, screen, SQLite schema and API into one blueprint", () => {
  const blueprint = generateProjectBlueprint({ projectName: "Unified Demo" });
  assert.equal(blueprint.platform, "web");
  assert.deepEqual(blueprint.components, { starter: true, screen: true, database: true, api: true });
  assert.equal(blueprint.operations.length, 11);
  assert.equal(new Set(blueprint.operations.map(op => op.path)).size, blueprint.operations.length);
  assert.ok(blueprint.operations.some(op => op.path === "index.html"));
  assert.ok(blueprint.operations.some(op => op.path === "screens/dashboard.html"));
  assert.ok(blueprint.operations.some(op => op.path === "database/schema.sql"));
  assert.ok(blueprint.operations.some(op => op.path === "api/tasks-service.js"));
  assert.equal(blueprint.networkAllowed, false);
  assert.ok(blueprint.operations.every(op => op.type === "create" && op.expectedContent === null));
});

test("combines Android starter with Android layout and data layers", () => {
  const blueprint = generateProjectBlueprint({
    templateId: "android-kotlin-basic", projectName: "Android Demo",
    packageId: "com.example.demo", screenId: "home-screen"
  });
  assert.equal(blueprint.platform, "android");
  assert.ok(blueprint.operations.some(op => op.path.endsWith("MainActivity.kt")));
  assert.ok(blueprint.operations.some(op => op.path === "app/src/main/res/layout/home_screen_screen.xml"));
  assert.ok(blueprint.operations.some(op => op.path === "database/schema.sql"));
});

test("supports omitting optional layers", () => {
  const blueprint = generateProjectBlueprint({
    projectName: "Minimal", includeDatabase: false, includeApi: false
  });
  assert.deepEqual(blueprint.components, { starter: true, screen: true, database: false, api: false });
  assert.equal(blueprint.operations.length, 7);
});

test("rejects duplicate database fields and invalid component definitions", () => {
  assert.throws(() => generateProjectBlueprint({
    projectName: "Invalid", databaseFields: [
      { name: "id", type: "INTEGER", primaryKey: true },
      { name: "id", type: "TEXT" }
    ]
  }), /duplicate database field/i);
  assert.throws(() => generateProjectBlueprint({
    projectName: "Invalid", apiFields: [{ name: "bad-field", type: "string" }]
  }), /invalid field name/i);
});
