'use strict';
const path = require('node:path');

const ACTIONS = new Set(['create', 'update', 'delete']);
function normalizePath(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('path is required');
  if (input.includes('\\0')) throw new Error('invalid path');
  const p = input.replace(/\\/g, '/');
  if (p.startsWith('/') || /^[a-zA-Z]:/.test(p)) throw new Error('absolute paths are forbidden');
  const normalized = path.posix.normalize(p);
  if (normalized === '..' || normalized.startsWith('../') || normalized === '.') throw new Error('path escapes workspace');
  if (normalized.split('/').some(part => part === '..')) throw new Error('path escapes workspace');
  return normalized;
}
async function prepareFileChange({ action, filePath, content = '', adapter }) {
  if (!ACTIONS.has(action)) throw new Error('unsupported file action');
  if (!adapter || typeof adapter.read !== 'function' || typeof adapter.exists !== 'function') throw new Error('workspace adapter requires exists and read');
  const safePath = normalizePath(filePath);
  if (typeof adapter.isSafePath === 'function' && !(await adapter.isSafePath(safePath))) throw new Error('workspace path safety check failed');
  const exists = await adapter.exists(safePath);
  if (action === 'create' && exists) throw new Error('target already exists');
  if ((action === 'update' || action === 'delete') && !exists) throw new Error('target does not exist');
  const before = exists ? await adapter.read(safePath) : '';
  const after = action === 'delete' ? '' : String(content);
  return Object.freeze({
    action, path: safePath, exists, before, after,
    requiresApproval: true,
    preview: Object.freeze({ before, after, changed: before !== after }),
  });
}
async function applyFileChange(prepared, { approved = false, adapter } = {}) {
  if (!prepared || !ACTIONS.has(prepared.action)) throw new Error('invalid prepared change');
  if (!approved) return Object.freeze({ status: 'awaiting_approval', path: prepared.path, action: prepared.action });
  if (!adapter) throw new Error('workspace adapter required');
  if (typeof adapter.isSafePath === 'function' && !(await adapter.isSafePath(prepared.path))) throw new Error('workspace path safety check failed');
  const exists = await adapter.exists(prepared.path);
  if (prepared.action === 'create' && exists) throw new Error('target already exists');
  if ((prepared.action === 'update' || prepared.action === 'delete') && !exists) throw new Error('target does not exist');
  if (prepared.action === 'delete') {
    if (typeof adapter.delete !== 'function') throw new Error('delete adapter unavailable');
    await adapter.delete(prepared.path);
  } else {
    if (typeof adapter.write !== 'function') throw new Error('write adapter unavailable');
    await adapter.write(prepared.path, prepared.after);
  }
  return Object.freeze({ status: 'applied', action: prepared.action, path: prepared.path });
}
module.exports = { normalizePath, prepareFileChange, applyFileChange };
