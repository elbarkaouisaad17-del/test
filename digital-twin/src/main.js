// Application controller: wires the store, the 3D world, the simulation engine and the views.
import { Store } from './store.js';
import { World } from './scene/world.js';
import { SimEngine } from './sim/engine.js';
import { createPowerModel } from './sim/power.js';
import { createFactoryModel } from './sim/factory.js';
import { createMhdModel } from './sim/mhd.js';
import { createExplorer } from './ui/explorer.js';
import { createInspector } from './ui/inspector.js';
import { createDock } from './ui/dock.js';
import { createOrg } from './ui/org.js';
import { createDocs, DOCS, inventoryCSV } from './ui/docs.js';
import { openModal, confirmBox, toast, offerFile } from './ui/modal.js';
import { LINK_KINDS, ADDABLE_TEMPLATES } from './data/schema.js';
import { esc, safeStorage, isNarrow, Emitter } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const PREF = 'clubTwin.prefs.v1';

/** Stand-in when WebGL is unavailable: the rest of the platform keeps working. */
function nullWorld() {
  const w = new Emitter();
  Object.assign(w, {
    layers: { labels: true, power: true, data: true, signal: true, gas: true, mech: false, fields: true, zones: true },
    actor: () => null, get: () => null, syncAll() {}, select() {}, setMode() {}, frame() {}, focus() {}, applyTheme() {}, setLayer() {},
    setGizmoMode() {}, setSnap() {}, pulse() {}, onFrame(fn) { this._fn = fn; }, start() { setInterval(() => this._fn?.(1 / 30), 33); }, visible: true,
    controls: { target: { x: 0, y: 0, z: 0 } }, gizmo: { mode: 'translate' },
  });
  return w;
}

function boot() {
  const app = $('#app');
  const prefs = (() => {
    try {
      return JSON.parse(safeStorage.get(PREF) || '{}');
    } catch {
      return {};
    }
  })();
  const savePrefs = () => safeStorage.set(PREF, JSON.stringify(prefs));

  // ---------------------------------------------------------------- theme
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => {
    const t = document.documentElement.getAttribute('data-theme');
    return t ? t === 'dark' : mq.matches;
  };
  if (prefs.theme === 'light' || prefs.theme === 'dark') document.documentElement.setAttribute('data-theme', prefs.theme);

  // ---------------------------------------------------------------- core
  const store = new Store();
  const engine = new SimEngine();
  let world;
  try {
    world = new World($('#canvasHost'), store);
  } catch (e) {
    console.error(e);
    world = nullWorld();
    $('#canvasHost').innerHTML = `<div class="empty" style="margin:80px 16px">The 3D view needs WebGL, which this browser or device did not provide. Organisation, documentation and simulation panels still work.</div>`;
  }
  world.applyTheme(isDark());
  const models = {
    factory: createFactoryModel(world, engine),
    mhd: createMhdModel(world, engine),
    power: createPowerModel(world),
  };
  engine.register(models.factory);
  engine.register(models.mhd);
  engine.register(models.power);
  engine.speed = 1;

  // ---------------------------------------------------------------- state
  const state = { route: 'twin', mode: 'present', sel: null, sheet: '' };
  const ctx = {
    mode: () => state.mode,
    dark: isDark,
    selected: () => state.sel,
    select: (id, opts = {}) => select(id, opts),
    focus: (id) => world.focus(id),
    focusSystem: (sid) => selectSystem(sid),
    view: (v) => world.frame(v),
    openTask: (id) => org.openTask(id),
    newTask: (preset) => org.openTask(null, preset),
    openCell: (id) => {
      location.hash = '#cells';
      setTimeout(() => org.cellDashboard(id), 50);
    },
    addComponent: (subId) => addComponent(subId),
    editSubsystem: (id, sysId) => editSubsystem(id, sysId),
    showComponent: (id) => {
      location.hash = '#twin';
      setTimeout(() => select(id, { fly: true }), 60);
    },
    resized: () => setTimeout(() => world.resize?.(), 30),
  };

  const explorer = createExplorer($('#explorer'), store, ctx);
  const inspector = createInspector($('#inspector'), store, ctx);
  const dock = createDock($('#dock'), { engine, store, models, ctx });
  const org = createOrg($('#view-org'), store, ctx);
  const docs = createDocs($('#view-docs'), store, ctx);

  // ---------------------------------------------------------------- selection
  function setSheet(name) {
    state.sheet = name;
    $('#view-twin').dataset.sheet = name;
    document.querySelectorAll('[data-sheet-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sheetBtn === name)));
  }

  function select(id, opts = {}) {
    if (id && !store.component(id)) id = null;
    state.sel = id ? { type: 'component', id } : null;
    world.select(id);
    explorer.render();
    inspector.render();
    if (id && opts.fly) world.focus(id);
    if (id && isNarrow()) setSheet('inspector');
    else if (!id && isNarrow() && state.sheet === 'inspector') setSheet('');
    else if (id && matchMedia('(max-width: 959px)').matches && state.sheet === 'explorer') setSheet('');
  }

  function selectSystem(sid) {
    state.sel = { type: 'system', id: sid };
    world.select(null);
    world.frame(sid);
    explorer.render();
    inspector.render();
    if (isNarrow()) setSheet('inspector');
  }

  world.on('pick', (id, info) => {
    if (!id && state.sel?.type === 'system') return;
    select(id, { fly: info?.fromLabel });
  });
  world.on('zone', (sid) => selectSystem(sid));
  const tip = $('#hoverTip');
  let mouse = { x: 0, y: 0 };
  $('#stage').addEventListener('pointermove', (e) => {
    const r = $('#stage').getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!tip.hidden) {
      tip.style.left = `${mouse.x + 14}px`;
      tip.style.top = `${mouse.y + 12}px`;
    }
  });
  world.on('hover', (id) => {
    const c = id && store.component(id);
    tip.hidden = !c;
    if (c) {
      tip.textContent = c.name;
      tip.style.left = `${mouse.x + 14}px`;
      tip.style.top = `${mouse.y + 12}px`;
    }
  });

  // ---------------------------------------------------------------- store changes
  const FACTORY_ROLES = ['conveyor', 'camera', 'arm', 'robot1', 'robot2', 'parking', 'bin'];
  world.on('rebuilt', (ids) => {
    const touched = ids.some((id) => FACTORY_ROLES.includes(store.component(id)?.role) || !store.component(id));
    if (touched && models.factory.S) models.factory.reset(engine);
  });
  store.on('change', (ev) => {
    if (ev.kind !== 'org') world.syncAll();
    if (state.sel?.type === 'component' && !store.component(state.sel.id)) state.sel = null;
    explorer.render();
    if (ev.source !== 'inspector' || ev.kind === 'transform') inspector.render();
    if (state.route === 'org') org.render();
    if (state.route === 'docs' && docs.current === 'inventory') docs.render();
    header();
    editBar();
  });
  store.on('saved', (ok) => {
    const s = $('#saveState');
    s.textContent = ok ? `Saved in this browser · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not saved: storage blocked. Use Export.';
    s.classList.toggle('err', !ok);
  });

  function header() {
    $('#projName').textContent = store.p.meta.name;
    $('#projSub').textContent = store.p.meta.subtitle;
  }

  // ---------------------------------------------------------------- mode
  function setMode(m) {
    state.mode = m;
    app.dataset.mode = m;
    document.querySelectorAll('[data-mode-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modeBtn === m)));
    world.setMode(m);
    explorer.render();
    inspector.render();
    if (state.route === 'org') org.render();
    editBar();
    toast(m === 'edit' ? 'Edit mode: select an object to move it or change its data. Changes save automatically.' : 'Presentation mode');
  }
  document.querySelectorAll('[data-mode-btn]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.modeBtn)));

  function editBar() {
    const bar = $('#editBar');
    bar.hidden = state.mode !== 'edit' || state.route !== 'twin';
    if (bar.hidden) return;
    const gm = world.gizmo?.mode || 'translate';
    bar.innerHTML = `<span class="lbl">Edit</span>
      <button type="button" class="btn btn-sm ${gm === 'translate' ? 'btn-primary' : ''}" data-eb="translate" title="Move (W)">Move</button>
      <button type="button" class="btn btn-sm ${gm === 'rotate' ? 'btn-primary' : ''}" data-eb="rotate" title="Rotate (E)">Rotate</button>
      <label class="check" style="font-size:12px"><input type="checkbox" data-eb="snap" ${prefs.snap !== false ? 'checked' : ''}> Snap</label>
      <button type="button" class="btn btn-sm" data-eb="add">＋ Component</button>
      <button type="button" class="btn btn-sm" data-eb="undo" ${store.undoStack.length ? '' : 'disabled'} title="Undo (Ctrl+Z)">Undo</button>
      <button type="button" class="btn btn-sm" data-eb="redo" ${store.redoStack.length ? '' : 'disabled'} title="Redo (Ctrl+Y)">Redo</button>`;
  }
  $('#editBar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-eb]');
    if (!b || b.tagName === 'INPUT') return;
    const k = b.dataset.eb;
    if (k === 'translate' || k === 'rotate') {
      world.setGizmoMode(k);
      world.select(state.sel?.type === 'component' ? state.sel.id : null);
      editBar();
    } else if (k === 'add') addComponent('');
    else if (k === 'undo') store.undo() && toast('Undone');
    else if (k === 'redo') store.redo() && toast('Redone');
  });
  $('#editBar').addEventListener('change', (e) => {
    if (e.target.dataset.eb === 'snap') {
      prefs.snap = e.target.checked;
      savePrefs();
      world.setSnap(prefs.snap);
    }
  });
  world.setSnap(prefs.snap !== false);

  function addComponent(subId) {
    const p = store.p;
    const sub = store.subsystem(subId);
    const sysDefault = sub?.system || (state.sel?.type === 'system' ? state.sel.id : store.component(state.sel?.id)?.system) || 'factory';
    openModal({
      title: 'Add a component',
      body: `<label class="field"><span>Name</span><input class="input" id="ac-name" placeholder="e.g. Proximity sensor at parking"></label>
        <div class="grid2">
          <label class="field"><span>Installation</span><select class="input" id="ac-sys">${p.systems.map((s) => `<option value="${esc(s.id)}" ${s.id === sysDefault ? 'selected' : ''}>${esc(s.short || s.name)}</option>`).join('')}</select></label>
          <label class="field"><span>Subsystem</span><select class="input" id="ac-sub"></select></label>
          <label class="field"><span>3D model</span><select class="input" id="ac-tpl">${ADDABLE_TEMPLATES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select></label>
          <label class="field"><span>Colour</span><input class="input" type="color" id="ac-col" value="#8b9bab"></label>
        </div>
        <p class="muted" style="margin:0;font-size:12.5px">It appears where the camera is looking. Move it with the gizmo, then fill in its data in the information panel.</p>`,
      onOpen: (root) => {
        const fill = () => {
          const sid = root.querySelector('#ac-sys').value;
          root.querySelector('#ac-sub').innerHTML = `<option value="">Unassigned</option>${p.subsystems.filter((s) => s.system === sid).map((s) => `<option value="${esc(s.id)}" ${s.id === subId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}`;
        };
        root.querySelector('#ac-sys').addEventListener('change', fill);
        fill();
      },
      actions: [
        { label: 'Cancel' },
        {
          label: 'Add',
          kind: 'primary',
          onClick: (close, root) => {
            const v = (s) => root.querySelector(s).value;
            const sysId = v('#ac-sys');
            const sys = store.system(sysId);
            const t = world.controls.target;
            const o = sys.origin;
            const surface = { factory: 0.78, mhd: 0.9, power: 0 }[sysId] ?? 0;
            let pos = [+(t.x - o[0]).toFixed(2), surface, +(t.z - o[2]).toFixed(2)];
            // camera looking elsewhere: drop it at a free spot of the chosen installation
            if (Math.abs(pos[0]) > 1.3 || Math.abs(pos[2]) > 1.0) pos = { factory: [-0.2, 0.78, 0.55], mhd: [0.55, 0.9, -0.15], power: [-0.4, 0, 0.7] }[sysId] || [0, 0, 0.6];
            if (sysId === 'power') pos[2] = Math.max(pos[2], 0.6);
            const c = store.newComponent({ name: v('#ac-name').trim() || 'New component', system: sysId, subsystem: v('#ac-sub'), template: v('#ac-tpl'), color: v('#ac-col'), pos });
            select(c.id, { fly: true });
            toast('Component added — drag the gizmo to place it');
          },
        },
      ],
    });
  }

  function editSubsystem(id, sysId) {
    const s = id ? store.subsystem(id) : { id: `sub-${Date.now().toString(36)}`, system: sysId, name: '', description: '' };
    const n = store.p.components.filter((c) => c.subsystem === s.id).length;
    openModal({
      title: id ? 'Edit subsystem' : 'New subsystem',
      body: `<label class="field"><span>Name</span><input class="input" id="ss-name" value="${esc(s.name)}"></label>
        <label class="field"><span>Description</span><textarea class="input" id="ss-desc" rows="3">${esc(s.description)}</textarea></label>
        <p class="muted" style="margin:0;font-size:12.5px">Installation: ${esc(store.system(s.system)?.name)}${id ? ` · ${n} component(s)` : ''}</p>`,
      actions: [
        ...(id ? [{
          label: 'Delete', kind: 'danger', onClick: () => {
            confirmBox('Delete subsystem', `Delete <b>${esc(s.name)}</b>? Its ${n} component(s) become unassigned.`, 'Delete').then((ok) => {
              if (ok) store.update((p) => {
                p.subsystems = p.subsystems.filter((x) => x.id !== id);
                p.components.forEach((c) => c.subsystem === id && (c.subsystem = ''));
                p.cells.forEach((c) => (c.subsystems = c.subsystems.filter((x) => x !== id)));
              }, { kind: 'component' });
            });
          },
        }] : []),
        { label: 'Cancel' },
        {
          label: 'Save', kind: 'primary', onClick: (close, root) => {
            const name = root.querySelector('#ss-name').value.trim();
            if (!name) {
              toast('Give the subsystem a name');
              return false;
            }
            store.update((p) => {
              let x = p.subsystems.find((y) => y.id === s.id);
              if (!x) {
                x = { ...s };
                p.subsystems.push(x);
              }
              x.name = name;
              x.description = root.querySelector('#ss-desc').value;
            }, { kind: 'component' });
          },
        },
      ],
    });
  }

  // ---------------------------------------------------------------- routing
  const ORG_SUBS = ['dashboard', 'kanban', 'timeline', 'cells', 'members'];
  function route() {
    const h = (location.hash || '#twin').slice(1);
    let r = 'twin';
    if (ORG_SUBS.includes(h)) r = 'org';
    else if (h === 'docs' || DOCS.some((d) => d.id === h)) r = 'docs';
    state.route = r;
    app.dataset.route = r;
    $('#view-twin').hidden = r !== 'twin';
    $('#view-org').hidden = r !== 'org';
    $('#view-docs').hidden = r !== 'docs';
    world.visible = r === 'twin';
    document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-current', t.dataset.route === r ? 'page' : 'false'));
    if (r === 'org') org.setSub(ORG_SUBS.includes(h) ? h : 'dashboard');
    if (r === 'docs') docs.show(h === 'docs' ? docs.current : h);
    if (r === 'twin') setTimeout(() => world.resize?.(), 0);
    editBar();
  }
  window.addEventListener('hashchange', route);

  // ---------------------------------------------------------------- HUD
  document.querySelectorAll('[data-view]').forEach((b) =>
    b.addEventListener('click', () => {
      world.frame(b.dataset.view);
      if (b.dataset.view !== 'global') selectSystem(b.dataset.view);
      else {
        state.sel = null;
        world.select(null);
        explorer.render();
        inspector.render();
      }
    }),
  );
  $('.views').insertAdjacentHTML('afterbegin', '<button type="button" class="chip-btn ex-toggle" data-sheet-btn="explorer">Explorer</button>');
  const st = document.createElement('style');
  st.textContent = '.ex-toggle{display:none}@media (min-width:760px) and (max-width:959px){.ex-toggle{display:inline-flex}}';
  document.head.appendChild(st);
  document.querySelectorAll('[data-sheet-btn]').forEach((b) =>
    b.addEventListener('click', () => {
      const n = b.dataset.sheetBtn;
      setSheet(state.sheet === n ? '' : n);
      if (n === 'dock') setTimeout(() => dock.refresh(), 30);
    }),
  );

  function layersPop() {
    const pop = $('#layersPop');
    const L = world.layers;
    const row = (k, label, color, dashed) => `<label class="layer-row check"><input type="checkbox" data-layer="${k}" ${L[k] ? 'checked' : ''}>${color ? `<i style="background:${dashed ? `repeating-linear-gradient(90deg,${color} 0 4px,transparent 4px 7px)` : color}"></i>` : ''}${label}</label>`;
    pop.innerHTML = `<p class="eyebrow">Show in 3D</p>${row('labels', 'Labels')}${row('zones', 'Zone markings')}${row('fields', 'MHD field vectors (B, J, f)')}
      <p class="eyebrow" style="margin-top:6px">Connections</p>${Object.entries(LINK_KINDS).map(([k, v]) => row(k, v.label, v.color)).join('')}
      <p class="muted" style="font-size:11.5px;margin:4px 0 0">Solid = present in v1. Dashed = assumed.</p>`;
  }
  $('#layersBtn').addEventListener('click', (e) => {
    const pop = $('#layersPop');
    pop.hidden = !pop.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!pop.hidden));
    if (!pop.hidden) layersPop();
  });
  $('#layersPop').addEventListener('change', (e) => {
    if (e.target.dataset.layer) world.setLayer(e.target.dataset.layer, e.target.checked);
  });
  $('#legendMini').innerHTML = `${Object.entries(LINK_KINDS)
    .filter(([k]) => k !== 'mech')
    .map(([, v]) => `<span><i style="background:${v.color}"></i>${v.label}</span>`)
    .join('')}<span><i class="dash" style="color:var(--muted)"></i>Assumed</span>`;

  // alert pill
  const pill = $('#alertPill');
  setInterval(() => {
    const V = engine.get('bus.V', 12);
    let cls = 'ok';
    let txt = 'All systems nominal (simulated)';
    if (V < 11.5) {
      cls = 'crit';
      txt = `Shared 12 V bus undervoltage: ${V.toFixed(2)} V (analytical)`;
    } else if (models.factory.S?.full) {
      cls = 'warn';
      txt = 'Parking full: evacuation';
    } else if (models.factory.missing?.length) {
      cls = 'warn';
      txt = 'Factory sequence paused: component missing';
    } else if (models.mhd.p.hypothesis) {
      cls = 'warn';
      txt = 'MHD hypothesis view on (not validated)';
    }
    pill.hidden = state.route !== 'twin';
    pill.className = `alert-pill ${cls}`;
    if (pill.textContent !== txt) pill.textContent = txt;
  }, 300);

  // ---------------------------------------------------------------- guided tour
  const TOUR = [
    { view: 'global', title: 'Two installations, one shared supply', text: 'The Smart Mini-Factory (left) and the MHD Electrolysis Cell (right) are independent installations. They exchange no product, data or control. The only common element is the 12 V DC supply at the back.' },
    { view: 'power', sel: 'pwr-transformer', title: 'Shared 12 V DC supply', text: 'The v1 chain: mains 220 V → fuse → transformer 220:15 V → bridge D1–D4 → 10 000 µF filter → LM338-type regulator → 12 V bus. Its values are analytical design estimates from v1, to be validated.' },
    { view: 'factory', title: 'System A: Smart Mini-Factory', text: 'Boxes enter the conveyor, stop under the ESP32-CAM, rejects are pushed into the bin, the arm loads accepted boxes on robot R1 or R2, which deliver them to the 6-place parking. The supervisor PC coordinates over MQTT; the Arduino Opta runs the ladder rungs.' },
    { focus: 'f-cam', title: 'Inspection', text: 'In v1 the accept/reject decision is random (15 % rejects). Defining the real inspection criteria is an open task for the Robotics & Vision cell.' },
    { focus: 'f-arm', title: 'Handling & logistics', text: 'The arm places each accepted box on the ready robot with fewer deliveries. Robots drive their mapped lane, drop the box at the farthest free place and return to charge.' },
    { view: 'mhd', title: 'System B: MHD Electrolysis Cell', text: 'Alkaline electrolysis (KOH/NaOH 20–30 %) fed by a 0.5–6 A current regulator from its own feeder. H₂ goes to collection, O₂ to the vent, under ventilation.' },
    { view: 'mhd-cell', sel: 'm-magS', title: 'f = J × B', text: 'With S in front and N behind, B points forward; the ionic current J runs from anode to cathode; the Lorentz force density points up. Whether this stirring changes efficiency is the hypothesis to test, at constant current with magnets ON and OFF.' },
    { view: 'global', title: 'Make it yours', text: 'Switch to Edit mode to move objects, add components and correct specifications. Use Organization for cells, tasks and the timeline to March 2027. Everything saves in this browser; export the project file to share it.' },
  ];
  let tourI = -1;
  function tourStep(i) {
    tourI = i;
    const card = $('#tourCard');
    if (i < 0 || i >= TOUR.length) {
      card.hidden = true;
      tourI = -1;
      return;
    }
    const s = TOUR[i];
    if (s.focus) select(s.focus, { fly: true });
    else {
      world.frame(s.view);
      if (s.sel) {
        state.sel = { type: 'component', id: s.sel };
        world.select(s.sel);
        explorer.render();
        inspector.render();
      }
    }
    if (isNarrow()) setSheet('');
    card.hidden = false;
    card.innerHTML = `<p class="eyebrow">Guided tour · ${i + 1} / ${TOUR.length}</p><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>
      <div class="row"><button type="button" class="btn btn-sm btn-ghost" data-tour="x">Close</button><span class="spacer" style="flex:1"></span>
      <button type="button" class="btn btn-sm" data-tour="-1" ${i === 0 ? 'disabled' : ''}>Back</button><button type="button" class="btn btn-sm btn-primary" data-tour="1">${i === TOUR.length - 1 ? 'Finish' : 'Next'}</button></div>`;
  }
  $('#tourBtn').addEventListener('click', () => tourStep(0));
  $('#tourCard').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tour]');
    if (!b) return;
    if (b.dataset.tour === 'x') tourStep(-1);
    else tourStep(tourI + Number(b.dataset.tour));
  });

  // ---------------------------------------------------------------- project menu
  const menu = $('#menuPop');
  const fileInput = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true });
  document.body.appendChild(fileInput);
  function openMenu() {
    menu.innerHTML = `
      <button type="button" data-m="export"><b>Export project file</b><small>JSON with every component, task and cell</small></button>
      <button type="button" data-m="import"><b>Import project file</b><small>Replaces the current project (undo possible)</small></button>
      <button type="button" data-m="paste"><b>Paste project JSON</b><small>When file pickers are unavailable</small></button>
      <button type="button" data-m="csv"><b>Export component inventory</b><small>CSV for spreadsheets</small></button>
      <hr>
      <button type="button" data-m="rename"><b>Rename project</b><small>${esc(store.p.meta.name)}</small></button>
      <button type="button" data-m="theme"><b>Theme: ${esc(prefs.theme || 'system')}</b><small>Cycle system → light → dark</small></button>
      <hr>
      <button type="button" data-m="reset"><b>Reset to v1 data</b><small>Discards local changes (undo possible)</small></button>`;
    menu.hidden = false;
  }
  $('#menuBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    menu.hidden ? openMenu() : (menu.hidden = true);
  });
  document.addEventListener('click', (e) => {
    if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true;
    const lp = $('#layersPop');
    if (!lp.hidden && !lp.contains(e.target) && e.target.id !== 'layersBtn') lp.hidden = true;
  });
  function importText(text) {
    let data;
    try {
      data = JSON.parse(text);
      store.replace(data);
      select(null);
      toast('Project imported');
    } catch (err) {
      openModal({ title: 'Import failed', body: `<p style="margin:0">${esc(err.message || 'The file is not valid JSON.')}</p>`, actions: [{ label: 'Close' }] });
    }
  }
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => importText(String(rd.result));
    rd.readAsText(f);
    fileInput.value = '';
  });
  menu.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    menu.hidden = true;
    const m = b.dataset.m;
    if (m === 'export') offerFile(`${store.p.meta.name.replace(/[^\w-]+/g, '-').toLowerCase()}-twin.json`, store.exportJSON());
    else if (m === 'import') fileInput.click();
    else if (m === 'paste') {
      openModal({
        title: 'Paste project JSON',
        wide: true,
        body: '<textarea class="input mono" id="pasteArea" rows="12" placeholder="Paste the exported project JSON here"></textarea>',
        actions: [{ label: 'Cancel' }, { label: 'Import', kind: 'primary', onClick: (c, root) => importText(root.querySelector('#pasteArea').value) }],
      });
    } else if (m === 'csv') offerFile('component-inventory.csv', inventoryCSV(store), 'text/csv');
    else if (m === 'rename') {
      openModal({
        title: 'Project name',
        body: `<label class="field"><span>Name</span><input class="input" id="pn" value="${esc(store.p.meta.name)}"></label><label class="field"><span>Subtitle</span><input class="input" id="ps" value="${esc(store.p.meta.subtitle)}"></label>`,
        actions: [{ label: 'Cancel' }, { label: 'Save', kind: 'primary', onClick: (c, root) => store.update((p) => {
          p.meta.name = root.querySelector('#pn').value.trim() || p.meta.name;
          p.meta.subtitle = root.querySelector('#ps').value.trim();
        }, { kind: 'org' }) }],
      });
    } else if (m === 'theme') {
      const order = ['system', 'light', 'dark'];
      prefs.theme = order[(order.indexOf(prefs.theme || 'system') + 1) % 3];
      savePrefs();
      if (prefs.theme === 'system') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', prefs.theme);
      toast(`Theme: ${prefs.theme}`);
    } else if (m === 'reset') {
      if (await confirmBox('Reset to v1 data', 'Replace the current project with the original data extracted from the v1 simulation? Your local changes are discarded (Undo can bring them back during this session).', 'Reset')) {
        store.resetToDefault();
        select(null);
        toast('Project reset to v1 data');
      }
    }
  });

  // theme reactions
  const onTheme = () => {
    world.applyTheme(isDark());
    if (state.route === 'org') org.render();
    dock.refresh();
  };
  mq.addEventListener?.('change', onTheme);
  new MutationObserver(onTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // ---------------------------------------------------------------- keyboard
  document.addEventListener('keydown', async (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('.modal-back');
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      store.undo() && toast('Undone');
    } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
      e.preventDefault();
      store.redo() && toast('Redone');
    } else if (e.key === 'Escape') {
      if (!$('#tourCard').hidden) tourStep(-1);
      else select(null);
    } else if (state.route === 'twin' && state.mode === 'edit' && state.sel?.type === 'component') {
      if (e.key === 'w') {
        world.setGizmoMode('translate');
        editBar();
      } else if (e.key === 'e') {
        world.setGizmoMode('rotate');
        editBar();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const c = store.component(state.sel.id);
        if (c && (await confirmBox('Delete component', `Delete <b>${esc(c.name)}</b>?`, 'Delete'))) {
          store.deleteComponent(c.id);
          select(null);
        }
      }
    }
    if (state.route === 'twin' && e.key === 'f' && state.sel?.type === 'component') world.focus(state.sel.id);
  });

  // ---------------------------------------------------------------- loop
  world.onFrame((dt) => {
    engine.step(dt);
    dock.update();
  });
  world.start();

  header();
  explorer.render();
  inspector.render();
  route();
  if (store.restored) toast('Restored your saved project from this browser');

  // debug / test handle
  window.__twin = { store, world, engine, models, select, setMode, state, route };
}

try {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
} catch (e) {
  console.error(e);
  const el = document.getElementById('bootError');
  if (el) {
    el.hidden = false;
    el.textContent = `The platform failed to start: ${e.message}`;
  }
}
