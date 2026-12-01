import { createProjectTemplate } from "./project-template-engine.js";
import { generateUiScreen } from "./ui-screen-generator.js";
import { generateDatabaseSchema } from "./database-schema-generator.js";
import { generateApiLayer } from "./api-layer-generator.js";

const DEFAULT_DB_FIELDS = Object.freeze([
  { name: "id", type: "INTEGER", primaryKey: true },
  { name: "title", type: "TEXT" },
  { name: "completed", type: "INTEGER", nullable: false }
]);
const DEFAULT_API_FIELDS = Object.freeze([
  { name: "id", type: "integer" },
  { name: "title", type: "string", required: true },
  { name: "completed", type: "boolean" }
]);

function mergeCreateOperations(groups) {
  const operations = groups.flat();
  const paths = new Set();
  for (const operation of operations) {
    if (operation.type !== "create" || operation.expectedContent !== null) {
      throw new Error("Project factory accepts create-only operations");
    }
    if (paths.has(operation.path)) throw new Error("Generated file path collision: " + operation.path);
    paths.add(operation.path);
  }
  return operations;
}

/**
 * Builds one deterministic, offline project proposal from the starter, UI,
 * database, and API generators. It never writes files or requests approval.
 */
export function generateProjectBlueprint({
  templateId = "web-vanilla",
  projectName,
  packageId,
  screenId = "dashboard",
  screenTitle = "Dashboard",
  screenDescription = "Your project is ready.",
  includeDatabase = true,
  tableName = "tasks",
  databaseFields = DEFAULT_DB_FIELDS,
  includeApi = true,
  resourceName = tableName,
  basePath,
  apiFields = DEFAULT_API_FIELDS
} = {}) {
  const template = createProjectTemplate({ templateId, projectName, packageId });
  const platform = templateId === "android-kotlin-basic" ? "android" : "web";
  const screen = generateUiScreen({
    platform, screenId, title: screenTitle, description: screenDescription,
    actionLabel: "Continue"
  });
  const groups = [template.files, screen.files];
  let database = null;
  let api = null;
  if (includeDatabase) {
    database = generateDatabaseSchema({ tableName, fields: databaseFields });
    groups.push(database.files);
  }
  if (includeApi) {
    api = generateApiLayer({
      resourceName, basePath, fields: apiFields
    });
    groups.push(api.files);
  }
  const operations = mergeCreateOperations(groups);
  return Object.freeze({
    projectName: template.projectName,
    templateId,
    platform,
    operations,
    manifest: Object.freeze(operations.map(op => Object.freeze({
      path: op.path, type: op.type, characters: op.content.length
    }))),
    components: Object.freeze({
      starter: true, screen: true, database: Boolean(database), api: Boolean(api)
    }),
    notes: Object.freeze([
      ...template.notes,
      ...(screen.notes || []),
      ...(database?.notes || []),
      ...(api?.notes || []),
      "All generated files are create-only proposals. The blueprint does not write files.",
      "The API layer requires an explicitly injected transport; no server or network client is generated."
    ]),
    requiresApproval: true,
    networkAllowed: false
  });
}
