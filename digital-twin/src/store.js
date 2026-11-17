// Project store: single source of truth for everything editable.
// - Every mutation goes through store.update(), which snapshots for undo and autosaves.
// - Persistence adapter: browser localStorage (per device). Export / import JSON to share.
//   A shared backend (MQTT bridge, database…) can replace LocalAdapter later without touching the UI.

import { Emitter, deepClone, debounce, safeStorage, uid } from './util.js';
import { createDefaultProject } from './data/defaultProject.js';
import { SCHEMA_VERSION } from './data/schema.js';

const KEY = 'clubTwin.project.v1';
const UNDO_LIMIT = 40;

class LocalAdapter {
  load() {
    const raw = safeStorage.get(KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  save(project) {
    return safeStorage.set(KEY, JSON.stringify(project));
  }
  clear() {
    safeStorage.remove(KEY);
  }
  get label() {
    return 'this browser';
  }
}

/** Validate and upgrade a project object coming from storage or an imported file. */
export function normalizeProject(p) {
  if (!p || typeof p !== 'object') throw new Error('The file does not contain a project object.');
  const required = ['systems', 'components', 'connections', 'cells', 'tasks'];
  for (const k of required) {
    if (!Array.isArray(p[k])) throw new Error(`The file is missing the "${k}" list. Is it a project exported from this platform?`);
  }
  const base = createDefaultProject();
  const out = { ...base, ...p };
  out.schema = SCHEMA_VERSION;
  out.meta = { ...base.meta, ...(p.meta || {}) };
  out.subsystems = Array.isArray(p.subsystems) ? p.subsystems : [];
  out.members = Array.isArray(p.members) ? p.members : [];
  out.milestones = Array.isArray(p.milestones) ? p.milestones : base.milestones;
  out.measurements = Array.isArray(p.measurements) ? p.measurements : [];
  out.components = p.components
    .filter((c) => c && c.id)
    .map((c) => ({
      notes: '',
      docs: [],
      specs: [],
      color: '',
      scale: 1,
      rotY: 0,
      status: 'concept',
      provenance: 'user',
      ...c,
      pos: Array.isArray(c.pos) && c.pos.length === 3 ? c.pos.map(Number) : [0, 0, 0],
    }));
  out.cells = p.cells.map((c) => ({ responsibilities: '', leader: '', subsystems: [], deliverables: [], notes: '', ...c }));
  out.tasks = p.tasks.map((t) => ({ dependencies: [], progress: 0, assigneeId: '', ...t }));
  return out;
}

export class Store extends Emitter {
  constructor() {
    super();
    this.adapter = new LocalAdapter();
    this.undoStack = [];
    this.redoStack = [];
    this.lastSaved = null;
    this.saveOk = true;
    let loaded = null;
    try {
      const raw = this.adapter.load();
      loaded = raw ? normalizeProject(raw) : null;
    } catch (e) {
      console.warn('[store] stored project unreadable, starting from defaults', e);
    }
    this.project = loaded || createDefaultProject();
    this.restored = !!loaded;
    this._save = debounce(() => this._persist(), 400);
  }

  get p() {
    return this.project;
  }

  _persist() {
    this.project.meta.updated = new Date().toISOString();
    this.saveOk = this.adapter.save(this.project);
    this.lastSaved = new Date();
    this.emit('saved', this.saveOk);
  }

  /**
   * Apply a mutation. `fn(project)` mutates in place.
   * opts.source lets a view ignore the change it made itself (keeps input focus).
   * opts.kind is a hint for listeners: 'component' | 'transform' | 'org' | 'meta' | 'all'.
   */
  update(fn, opts = {}) {
    const snapshot = JSON.stringify(this.project);
    const result = fn(this.project);
    if (opts.undo !== false) {
      this.undoStack.push(snapshot);
      if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    this.emit('change', { kind: opts.kind || 'all', id: opts.id, source: opts.source });
    this._save();
    return result;
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.undoStack.pop());
    this.emit('change', { kind: 'all' });
    this._save();
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.redoStack.pop());
    this.emit('change', { kind: 'all' });
    this._save();
    return true;
  }

  replace(project) {
    this.undoStack.push(JSON.stringify(this.project));
    this.redoStack.length = 0;
    this.project = normalizeProject(project);
    this.emit('change', { kind: 'all' });
    this._save.flush();
  }

  resetToDefault() {
    this.replace(createDefaultProject());
  }

  exportJSON() {
    return JSON.stringify(this.project, null, 2);
  }

  // ---------------- lookups ----------------
  component(id) {
    return this.project.components.find((c) => c.id === id);
  }
  system(id) {
    return this.project.systems.find((s) => s.id === id);
  }
  subsystem(id) {
    return this.project.subsystems.find((s) => s.id === id);
  }
  cell(id) {
    return this.project.cells.find((c) => c.id === id);
  }
  member(id) {
    return this.project.members.find((m) => m.id === id);
  }
  task(id) {
    return this.project.tasks.find((t) => t.id === id);
  }
  linksOf(id) {
    return this.project.connections.filter((l) => l.from === id || l.to === id);
  }
  tasksOf(componentId) {
    return this.project.tasks.filter((t) => t.componentId === componentId);
  }
  byRole(role) {
    return this.project.components.find((c) => c.role === role);
  }

  // ---------------- derived metrics ----------------
  taskProgress(t) {
    if (t.status === 'done') return 100;
    return Math.max(0, Math.min(100, Number(t.progress) || 0));
  }
  cellProgress(cellId) {
    const ts = this.project.tasks.filter((t) => t.cellId === cellId);
    if (!ts.length) return null;
    return Math.round(ts.reduce((a, t) => a + this.taskProgress(t), 0) / ts.length);
  }

  // ---------------- mutations used by several views ----------------
  newComponent(partial) {
    const c = {
      id: uid('c'),
      role: '',
      name: 'New component',
      system: 'factory',
      subsystem: '',
      template: 'generic-box',
      pos: [0, 0.8, 0],
      rotY: 0,
      scale: 1,
      color: '#8b9bab',
      provenance: 'user',
      cell: '',
      status: 'concept',
      evidence: 'Created in Edit mode.',
      function: 'To be defined.',
      principle: 'To be defined.',
      specs: [{ k: 'Specification', v: 'To be defined', tag: 'TBD' }],
      notes: '',
      docs: [],
      ...partial,
    };
    this.update((p) => p.components.push(c), { kind: 'component', id: c.id });
    return c;
  }

  deleteComponent(id) {
    this.update(
      (p) => {
        p.components = p.components.filter((c) => c.id !== id);
        p.connections = p.connections.filter((l) => l.from !== id && l.to !== id);
        p.tasks.forEach((t) => {
          if (t.componentId === id) t.componentId = '';
        });
      },
      { kind: 'component', id },
    );
  }

  duplicateComponent(id) {
    const src = this.component(id);
    if (!src) return null;
    const copy = deepClone(src);
    copy.id = uid('c');
    copy.role = ''; // the simulation only drives the original
    copy.name = `${src.name} (copy)`;
    copy.provenance = 'user';
    copy.pos = [src.pos[0] + 0.15, src.pos[1], src.pos[2] + 0.15];
    this.update((p) => p.components.push(copy), { kind: 'component', id: copy.id });
    return copy;
  }
}
