const MAX_FILES = 200;
const MAX_FILE_BYTES = 64 * 1024;

function normalizePath(path) {
  if (typeof path !== "string" || !path || path.startsWith("/") || path.includes("\\") || path.split("/").some((part) => part === ".." || part === "." || !part)) {
    throw new Error("Unsafe or invalid project path");
  }
  return path;
}

function collectSymbols(content) {
  const patterns = [
    /\\bclass\\s+([A-Za-z_$][\\w$]*)/g,
    /\\binterface\\s+([A-Za-z_$][\\w$]*)/g,
    /\\b(?:function|fun)\\s+([A-Za-z_$][\\w$]*)/g,
    /\\b(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*(?:async\\s*)?(?:function|\\([^)]*\\)\\s*=>)/g,
  ];
  const symbols = new Set();
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) symbols.add(match[1]);
  }
  return [...symbols].sort();
}

function collectImports(path, content) {
  const imports = new Set();
  const patterns = [
    /\\bfrom\\s+["']([^"']+)["']/g,
    /\\bimport\\s+["']([^"']+)["']/g,
    /\\bimport\\s*\\([^)]*?["']([^"']+)["']\\s*\\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      const spec = match[1];
      if (!spec.startsWith(".")) continue;
      const base = path.split("/").slice(0, -1);
      for (const part of spec.split("/")) {
        if (part === "." || !part) continue;
        if (part === "..") base.pop();
        else base.push(part);
      }
      imports.add(base.join("/"));
    }
  }
  return [...imports].sort();
}

export function buildCodeIndex(files, options = {}) {
  const maxFiles = Math.min(MAX_FILES, Math.max(1, options.maxFiles ?? MAX_FILES));
  if (!Array.isArray(files)) throw new Error("files must be an array");
  if (files.length > maxFiles) throw new Error("Project file limit exceeded");
  const nodes = [];
  const seen = new Set();
  for (const item of files) {
    const path = normalizePath(item?.path);
    if (seen.has(path)) throw new Error("Duplicate project path");
    seen.add(path);
    if (typeof item.content !== "string") throw new Error("File content must be text");
    if (new TextEncoder().encode(item.content).length > MAX_FILE_BYTES) continue;
    nodes.push({ path, symbols: collectSymbols(item.content), imports: collectImports(path, item.content) });
  }
  const paths = new Set(nodes.map((node) => node.path));
  const edges = [];
  for (const node of nodes) {
    for (const imported of node.imports) {
      const candidates = [imported, imported + ".js", imported + ".ts", imported + ".jsx", imported + ".tsx", imported + ".kt", imported + ".py", imported + "/index.js"];
      const target = candidates.find((candidate) => paths.has(candidate));
      if (target) edges.push({ from: node.path, to: target });
    }
  }
  return Object.freeze({
    files: nodes.length,
    symbols: nodes.reduce((sum, node) => sum + node.symbols.length, 0),
    nodes: Object.freeze(nodes.map((node) => Object.freeze({ ...node, symbols: Object.freeze(node.symbols), imports: Object.freeze(node.imports) }))),
    edges: Object.freeze(edges.map((edge) => Object.freeze(edge))),
  });
}
