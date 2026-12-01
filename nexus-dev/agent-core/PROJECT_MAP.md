# Project map analyzer

`project-map.js` analyzes a file listing supplied by the host. It does not walk directories or access disk.

It returns a bounded file inventory, extension-based language counts, likely entry points, byte estimates, and simple missing-lockfile/wrapper warnings. Paths are normalized and unsafe absolute/traversal entries rejected. Dependency/build trees are ignored.

The output is heuristic, not a full dependency graph or build diagnosis. Test command: `node --test project-map.test.js` (not run here).
