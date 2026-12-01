# Unified Project Context

`project-context.js` composes the inventory analyzer and static code intelligence into a bounded project snapshot. It accepts host-supplied file listings/source text, works offline, caps context to 30,000 characters, omits source payload if necessary, and explicitly marks project content as untrusted. It does not read files or invoke AI.

