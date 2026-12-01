const TYPES = new Set(["string", "number", "integer", "boolean"]);
const MAX_FIELDS = 24;
const MAX_RESOURCE = 48;

function identifier(value, label) {
  const name = String(value || "").trim();
  if (!/^[a-z][a-z0-9_]{0,47}$/i.test(name)) throw new TypeError("Invalid " + label);
  return name;
}
function normalizeFields(fields) {
  if (!Array.isArray(fields) || fields.length === 0 || fields.length > MAX_FIELDS) {
    throw new TypeError("API fields must contain 1 to " + MAX_FIELDS + " entries");
  }
  const seen = new Set();
  return fields.map(field => {
    const name = identifier(field?.name, "field name");
    const type = String(field?.type || "string").toLowerCase();
    if (!TYPES.has(type)) throw new TypeError("Unsupported API field type: " + type);
    if (seen.has(name)) throw new Error("Duplicate API field: " + name);
    seen.add(name);
    return Object.freeze({ name, type, required: field?.required === true });
  });
}
function routePath(value) {
  const route = String(value || "").trim();
  if (!route.startsWith("/") || route.length > 120 || /[?#\\\\\u0000-\u001f]/.test(route) ||
      route.split("/").some(part => part === "." || part === "..")) {
    throw new TypeError("Invalid API base path");
  }
  return route.replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
}
function pascal(value) {
  return value.split("_").map(part => part[0].toUpperCase() + part.slice(1)).join("");
}
function generateApiLayer({ resourceName, basePath, fields, includeContract = true } = {}) {
  const resource = identifier(resourceName, "resource name");
  if (resource.length > MAX_RESOURCE) throw new TypeError("Resource name is too long");
  const route = routePath(basePath || "/" + resource.replace(/_/g, "-"));
  const normalized = normalizeFields(fields);
  const schema = {
    resource,
    basePath: route,
    fields: normalized,
    operations: ["list", "getById", "create", "update", "remove"],
    transport: "injected",
    networkEnabledByDefault: false
  };
  const files = [];
  if (includeContract) {
    files.push({
      type: "create", path: "api/" + resource + "-contract.json",
      content: JSON.stringify(schema, null, 2) + "\n", expectedContent: null
    });
  }
  const source = [
    '"use strict";',
    'const BASE_PATH = ' + JSON.stringify(route) + ';',
    'const FIELDS = Object.freeze(' + JSON.stringify(normalized.map(field => field.name)) + ');',
    'const REQUIRED = Object.freeze(' + JSON.stringify(normalized.filter(field => field.required).map(field => field.name)) + ');',
    'function validateRecord(record, partial = false) {',
    '  if (!record || typeof record !== "object" || Array.isArray(record)) throw new TypeError("Record object required");',
    '  for (const key of Object.keys(record)) if (!FIELDS.includes(key)) throw new TypeError("Unknown field: " + key);',
    '  if (!partial) for (const key of REQUIRED) if (!Object.prototype.hasOwnProperty.call(record, key) || record[key] == null) throw new TypeError("Missing required field: " + key);',
    '  return Object.fromEntries(Object.entries(record));',
    '}',
    'function create' + pascal(resource) + 'Service(transport) {',
    '  if (!transport || typeof transport.request !== "function") throw new TypeError("An explicit transport.request adapter is required");',
    '  const request = (method, path, body) => transport.request({ method, path, ...(body === undefined ? {} : { body }) });',
    '  return Object.freeze({',
    '    list() { return request("GET", BASE_PATH); },',
    '    getById(id) { if (id == null || String(id) === "") throw new TypeError("Resource id required"); return request("GET", BASE_PATH + "/" + encodeURIComponent(String(id))); },',
    '    create(record) { return request("POST", BASE_PATH, validateRecord(record)); },',
    '    update(id, changes) { if (id == null || String(id) === "") throw new TypeError("Resource id required"); return request("PATCH", BASE_PATH + "/" + encodeURIComponent(String(id)), validateRecord(changes, true)); },',
    '    remove(id) { if (id == null || String(id) === "") throw new TypeError("Resource id required"); return request("DELETE", BASE_PATH + "/" + encodeURIComponent(String(id))); }',
    '  });',
    '}',
    'export { create' + pascal(resource) + 'Service };',
    ''
  ].join("\n");
  files.push({ type: "create", path: "api/" + resource + "-service.js", content: source, expectedContent: null });
  return Object.freeze({
    resourceName: resource, basePath: route, fields: normalized, files,
    requiresApproval: true, networkAllowed: false,
    notes: [
      "The generated service has no fetch, socket, or network implementation.",
      "A transport adapter must be explicitly injected by the application.",
      "The JSON contract is a project-local interface description, not a deployed server."
    ]
  });
}
export { generateApiLayer };
