// Information panel for the selected component or installation. Edit mode turns it into a form.
import { esc, fmtShort } from '../util.js';
import { DEV_STATUS, PROVENANCE, SPEC_TAGS, LINK_KINDS, TASK_STATUS, MODEL_KINDS, ADDABLE_TEMPLATES } from '../data/schema.js';
import { confirmBox, toast } from './modal.js';

const ANY_TEMPLATE_NOTE = 'Built-in models keep their shape; generic templates can be changed.';

function modelBadgesFor(c) {
  if (c.system === 'power') return ['analytical'];
  if (c.system === 'factory') {
    const logic = ['conveyor', 'camera', 'reject', 'arm', 'robot1', 'robot2', 'parking', 'opta', 'presence', 'bin', 'pc', 'esp-conv', 'infeed', 'dock'];
    return logic.includes(c.role) ? ['logic'] : [];
  }
  if (c.system === 'mhd') {
    if (['tank', 'electrolyte', 'cathode', 'anode', 'h2-store'].includes(c.role)) return ['analytical', 'visual'];
    if (['magnet-n', 'magnet-s', 'cc-regulator', 'mhd-esp'].includes(c.role)) return ['analytical'];
    if (['ui-sense', 'temp-probe'].includes(c.role)) return ['measured'];
  }
  return [];
}

export function createInspector(el, store, ctx) {
  const tagHtml = (tag) => `<span class="tag tag-${esc(tag)}" title="${esc(SPEC_TAGS[tag]?.hint || '')}">${esc(SPEC_TAGS[tag]?.label || tag)}</span>`;
  const provHtml = (p) => `<span class="tag tag-kind" title="${esc(PROVENANCE[p]?.hint || '')}">${esc(PROVENANCE[p]?.label || p)}</span>`;
  const statusPill = (s) => `<span class="pill"><i class="d st-${esc(s)}"></i>${esc(DEV_STATUS.find((x) => x.id === s)?.label || s)}</span>`;
  const cellChip = (cellId) => {
    const cell = store.cell(cellId);
    if (!cell) return '<span class="muted">TO BE DEFINED</span>';
    return `<button type="button" class="cell-chip" data-cell="${esc(cell.id)}"><i style="background:${esc(cell.color)}"></i>${esc(cell.name)}</button> <span class="muted" style="font-size:12px">proposed</span>`;
  };

  function linkRows(c, edit) {
    const links = store.linksOf(c.id);
    if (!links.length) return '<p class="muted">No connection recorded.</p>';
    return `<div class="links">${links
      .map((l) => {
        const other = store.component(l.from === c.id ? l.to : l.from);
        const k = LINK_KINDS[l.kind] || LINK_KINDS.mech;
        const dir = l.from === c.id ? '→' : '←';
        return `<div class="link-row" title="${esc(k.label)}${l.status === 'assumed' ? ' (assumed)' : ''}">
          <i class="k ${l.status === 'assumed' ? 'dash' : ''}" style="--c:${k.color};background:${k.color}"></i>
          <span class="muted">${dir}</span><button type="button" class="lk" data-goto="${esc(other?.id || '')}">${esc(other?.name || '?')}</button>
          <span class="lb">${esc(l.label || k.label)}${l.status === 'assumed' ? ' · assumed' : ''}</span>
          ${edit ? `<button type="button" class="btn btn-ghost btn-sm" data-dellink="${esc(l.id)}" aria-label="Remove connection">✕</button>` : ''}
        </div>`;
      })
      .join('')}</div>`;
  }

  function taskRows(c, edit) {
    const ts = store.tasksOf(c.id);
    const rows = ts
      .map(
        (t) => `<button type="button" class="task-mini" data-task="${esc(t.id)}"><span class="prio prio-${esc(t.priority)}">${esc(t.priority)}</span><span class="t">${esc(t.title)}</span><span class="muted" style="font-size:12px">${esc(TASK_STATUS.find((s) => s.id === t.status)?.label)} · ${fmtShort(t.deadline)}</span></button>`,
      )
      .join('');
    return `${rows || '<p class="muted">No task linked yet.</p>'}${edit ? '<button type="button" class="btn btn-sm" data-newtask>＋ Task for this component</button>' : ''}`;
  }

  function stepper(s) {
    const idx = DEV_STATUS.findIndex((x) => x.id === s);
    return `<div class="stepper" aria-hidden="true">${DEV_STATUS.map((_, i) => `<div class="${i <= idx ? 'on' : ''}"></div>`).join('')}</div>
      <div class="stepper-l">${DEV_STATUS.map((x, i) => `<span class="${i === idx ? 'on' : ''}">${x.label}</span>`).join('')}</div>`;
  }

  // ------------------------------------------------------------------ present: component
  function presentComponent(c) {
    const sys = store.system(c.system);
    const sub = store.subsystem(c.subsystem);
    const badges = modelBadgesFor(c);
    const isEq = /[→=]/.test(c.principle) && c.principle.length < 60;
    return `<div class="in-wrap">
      <div class="in-head">
        <div class="in-crumbs"><button type="button" class="btn btn-ghost btn-sm" data-sysgo="${esc(c.system)}" style="padding:0">${esc(sys?.short || sys?.name || c.system)}</button><span>›</span><span>${esc(sub?.name || 'Unassigned')}</span></div>
        <h2 class="in-title">${esc(c.name)}</h2>
        <div class="in-badges">${statusPill(c.status)}${provHtml(c.provenance)}</div>
        <div class="row"><button type="button" class="btn btn-sm" data-focus>Zoom to</button>${c.system === 'mhd' && ['tank', 'cathode', 'anode', 'magnet-n', 'magnet-s', 'electrolyte', 'diaphragm'].includes(c.role) ? '<button type="button" class="btn btn-sm" data-cellview>Close-up of cell</button>' : ''}</div>
      </div>
      <section class="sec"><h3>Function</h3><p>${esc(c.function)}</p></section>
      <section class="sec"><h3>Operating principle</h3>${isEq ? `<div class="formula">${esc(c.principle)}</div>` : `<p>${esc(c.principle)}</p>`}</section>
      <section class="sec"><h3>Technical specifications</h3>
        ${(c.specs || []).length ? `<table class="specs"><tbody>${c.specs.map((s) => `<tr><td>${esc(s.k)}</td><td>${esc(s.v)}</td><td>${tagHtml(s.tag)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">TO BE DEFINED</p>'}
      </section>
      <section class="sec"><h3>Connections</h3>${linkRows(c, false)}</section>
      <section class="sec"><h3>Organisation</h3>
        <dl class="kv"><dt>Installation</dt><dd>${esc(sys?.name || '')}</dd><dt>Subsystem</dt><dd>${esc(sub?.name || 'Unassigned')}</dd><dt>Responsible cell</dt><dd>${cellChip(c.cell)}</dd></dl>
      </section>
      <section class="sec"><h3>Development status</h3>${stepper(c.status)}</section>
      <section class="sec"><h3>Associated tasks</h3>${taskRows(c, false)}</section>
      <section class="sec"><h3>Documentation</h3>
        <div class="note-box"><b>Evidence in v1:</b> ${esc(c.evidence || '—')}</div>
        ${(c.docs || []).length ? `<div class="list">${c.docs.map((d) => `<div class="list-row"><a href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener">${esc(d.title || d.url)}</a></div>`).join('')}</div>` : '<p class="muted">No document linked yet (datasheets, drawings, test reports).</p>'}
        ${c.notes ? `<div class="note-box">${esc(c.notes).replace(/\n/g, '<br>')}</div>` : ''}
      </section>
      ${badges.length ? `<section class="sec"><h3>Simulation in this twin</h3><div class="in-badges">${badges.map((k) => `<span class="tag tag-${k}" title="${esc(MODEL_KINDS[k].hint)}">${MODEL_KINDS[k].label}</span>`).join('')}</div><p style="font-size:12.5px">${badges.map((k) => esc(MODEL_KINDS[k].hint)).join(' ')}</p></section>` : ''}
      <section class="sec"><h3>Placement (approximate)</h3><p class="mono" style="font-size:12px">x ${c.pos[0].toFixed(2)} · y ${c.pos[1].toFixed(2)} · z ${c.pos[2].toFixed(2)} m · rot ${Number(c.rotY || 0).toFixed(0)}°</p><p style="font-size:12px">Positions and sizes in the 3D model are provisional proportions, not measured dimensions.</p></section>
    </div>`;
  }

  // ------------------------------------------------------------------ edit: component
  function editComponent(c) {
    const p = store.p;
    const subs = p.subsystems.filter((s) => s.system === c.system);
    const opts = (arr, cur, val = (x) => x.id, lab = (x) => x.label || x.name) => arr.map((x) => `<option value="${esc(val(x))}" ${val(x) === cur ? 'selected' : ''}>${esc(lab(x))}</option>`).join('');
    const generic = ADDABLE_TEMPLATES.some((t) => t.id === c.template);
    const allComps = p.components.filter((x) => x.id !== c.id);
    return `<div class="in-wrap">
      <div class="in-head">
        <p class="eyebrow">Editing component</p>
        <label class="field"><span>Name</span><input class="input" data-f="name" value="${esc(c.name)}"></label>
        <div class="row"><button type="button" class="btn btn-sm" data-focus>Zoom to</button><button type="button" class="btn btn-sm" data-dup>Duplicate</button><button type="button" class="btn btn-sm btn-danger" data-del>Delete</button></div>
      </div>
      <div class="grid2">
        <label class="field"><span>Installation</span><select class="input" data-f="system">${opts(p.systems, c.system, (x) => x.id, (x) => x.short || x.name)}</select></label>
        <label class="field"><span>Subsystem</span><select class="input" data-f="subsystem"><option value="">Unassigned</option>${opts(subs, c.subsystem, (x) => x.id, (x) => x.name)}</select></label>
        <label class="field"><span>Responsible cell</span><select class="input" data-f="cell"><option value="">To be defined</option>${opts(p.cells, c.cell, (x) => x.id, (x) => x.name)}</select></label>
        <label class="field"><span>Development status</span><select class="input" data-f="status">${opts(DEV_STATUS, c.status)}</select></label>
      </div>
      <label class="field"><span>Function</span><textarea class="input" data-f="function" rows="3">${esc(c.function)}</textarea></label>
      <label class="field"><span>Operating principle</span><textarea class="input" data-f="principle" rows="3">${esc(c.principle)}</textarea></label>
      <section class="sec"><h3>Technical specifications<span class="spacer"></span><button type="button" class="btn btn-sm" data-addspec>＋ Row</button></h3>
        ${(c.specs || [])
          .map(
            (s, i) => `<div class="spec-edit"><input class="input" data-spec="${i}" data-sf="k" value="${esc(s.k)}" aria-label="Parameter"><input class="input" data-spec="${i}" data-sf="v" value="${esc(s.v)}" aria-label="Value"><select class="input" data-spec="${i}" data-sf="tag" aria-label="Status">${Object.entries(SPEC_TAGS)
              .map(([k, t]) => `<option value="${k}" ${k === s.tag ? 'selected' : ''}>${t.label}</option>`)
              .join('')}</select><button type="button" class="btn btn-ghost btn-sm" data-delspec="${i}" aria-label="Delete row">✕</button></div>`,
          )
          .join('')}
      </section>
      <section class="sec"><h3>Connections</h3>${linkRows(c, true)}
        <div class="grid2">
          <label class="field"><span>Connect to</span><select class="input" id="lkTo">${p.systems
            .map((s) => `<optgroup label="${esc(s.short || s.name)}">${allComps.filter((x) => x.system === s.id).map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</optgroup>`)
            .join('')}</select></label>
          <label class="field"><span>Type</span><select class="input" id="lkKind">${Object.entries(LINK_KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></label>
          <label class="field"><span>Label</span><input class="input" id="lkLabel" placeholder="e.g. 12 V, I²C, topic…"></label>
          <label class="field"><span>Status</span><select class="input" id="lkStatus"><option value="assumed">Assumed</option><option value="v1">From v1</option></select></label>
        </div>
        <button type="button" class="btn btn-sm" data-addlink>＋ Add connection</button>
      </section>
      <section class="sec"><h3>Associated tasks</h3>${taskRows(c, true)}</section>
      <section class="sec"><h3>Documentation<span class="spacer"></span><button type="button" class="btn btn-sm" data-adddoc>＋ Link</button></h3>
        ${(c.docs || []).map((d, i) => `<div class="spec-edit" style="grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) 28px"><input class="input" data-doc="${i}" data-df="title" value="${esc(d.title)}" placeholder="Title"><input class="input" data-doc="${i}" data-df="url" value="${esc(d.url)}" placeholder="https://…"><button type="button" class="btn btn-ghost btn-sm" data-deldoc="${i}" aria-label="Delete link">✕</button></div>`).join('')}
        <label class="field"><span>Notes</span><textarea class="input" data-f="notes" rows="3" placeholder="Decisions, measurements, open questions…">${esc(c.notes || '')}</textarea></label>
        <label class="field"><span>Evidence / source</span><textarea class="input" data-f="evidence" rows="2">${esc(c.evidence || '')}</textarea></label>
      </section>
      <section class="sec"><h3>Placement</h3>
        <div class="grid3">
          <label class="field"><span>x (m)</span><input class="input num" type="number" step="0.01" data-pos="0" value="${c.pos[0]}"></label>
          <label class="field"><span>y (m)</span><input class="input num" type="number" step="0.01" data-pos="1" value="${c.pos[1]}"></label>
          <label class="field"><span>z (m)</span><input class="input num" type="number" step="0.01" data-pos="2" value="${c.pos[2]}"></label>
          <label class="field"><span>Rotation (°)</span><input class="input num" type="number" step="5" data-f="rotY" value="${Number(c.rotY || 0)}"></label>
          <label class="field"><span>Scale</span><input class="input num" type="number" step="0.1" min="0.1" max="10" data-f="scale" value="${Number(c.scale || 1)}"></label>
        </div>
        <p style="font-size:12px" class="muted">Or drag the gizmo in the 3D view. Positions are relative to the installation origin.</p>
        <div class="grid2">
          <label class="field"><span>3D model</span><select class="input" data-f="template" ${generic ? '' : 'disabled'}>${generic ? ADDABLE_TEMPLATES.map((t) => `<option value="${t.id}" ${t.id === c.template ? 'selected' : ''}>${t.label}</option>`).join('') : `<option>${esc(c.template)} (built-in)</option>`}</select></label>
          <label class="field"><span>Colour</span><input class="input" type="color" data-f="color" value="${esc(c.color || '#8b9bab')}" ${generic ? '' : 'disabled'}></label>
        </div>
        <p style="font-size:12px" class="muted">${ANY_TEMPLATE_NOTE}</p>
      </section>
    </div>`;
  }

  // ------------------------------------------------------------------ system
  function systemPanel(s, edit) {
    const p = store.p;
    const comps = p.components.filter((c) => c.system === s.id);
    const subs = p.subsystems.filter((x) => x.system === s.id);
    const indep =
      s.id === 'power'
        ? 'This supply is the only element currently established as common to both installations. It feeds them through two separate feeders. It carries no data or process dependency between them.'
        : `Independent installation. It has no process, material or data dependency on the ${s.id === 'factory' ? 'MHD cell' : 'mini-factory'}. Its only link to the rest of the platform is its feeder from the shared 12 V supply.`;
    const counts = Object.fromEntries(DEV_STATUS.map((d) => [d.id, comps.filter((c) => c.status === d.id).length]));
    return `<div class="in-wrap">
      <div class="in-head">
        <p class="eyebrow">Installation</p>
        ${edit ? `<label class="field"><span>Name</span><input class="input" data-sf2="name" value="${esc(s.name)}"></label>` : `<h2 class="in-title">${esc(s.name)}</h2>`}
        <div class="in-badges"><span class="pill"><i class="d" style="background:${esc(s.color)}"></i>${comps.length} components</span><span class="pill">${subs.length} subsystems</span></div>
      </div>
      ${edit ? `<label class="field"><span>Description</span><textarea class="input" rows="5" data-sf2="description">${esc(s.description)}</textarea></label>` : `<p style="margin:0;color:var(--fg-2)">${esc(s.description)}</p>`}
      <div class="note-box ${s.id === 'power' ? '' : 'warn'}"><b>Architecture:</b> ${esc(indep)}</div>
      <section class="sec"><h3>Subsystems</h3>
        <div class="list">${subs
          .map((x) => `<div class="list-row"><span><b>${esc(x.name)}</b><br><span class="muted" style="font-size:12.5px">${esc(x.description || '')}</span></span><span class="muted num">${comps.filter((c) => c.subsystem === x.id).length}</span></div>`)
          .join('')}</div>
      </section>
      <section class="sec"><h3>Development status of components</h3>
        <div class="stack" role="img" aria-label="${DEV_STATUS.map((d) => `${d.label} ${counts[d.id]}`).join(', ')}">${DEV_STATUS.filter((d) => counts[d.id])
          .map((d) => `<div class="st-${d.id}" style="flex:${counts[d.id]}" title="${d.label}: ${counts[d.id]}"></div>`)
          .join('')}</div>
        <div class="stack-legend">${DEV_STATUS.map((d) => `<span><i class="st-${d.id}"></i>${d.label} ${counts[d.id]}</span>`).join('')}</div>
      </section>
      ${edit ? `<section class="sec"><h3>Installation origin (moves everything)</h3><div class="grid3">${[0, 1, 2].map((i) => `<label class="field"><span>${'xyz'[i]} (m)</span><input class="input num" type="number" step="0.05" data-origin="${i}" value="${s.origin[i]}"></label>`).join('')}</div></section>` : ''}
      <div class="row"><button type="button" class="btn btn-sm" data-sysview="${esc(s.id)}">Show in 3D</button></div>
    </div>`;
  }

  function overview() {
    const p = store.p;
    const n = p.components.length;
    const tbd = p.components.reduce((a, c) => a + (c.specs || []).filter((s) => s.tag === 'TBD' || s.tag === 'TBV').length, 0);
    return `<div class="in-wrap">
      <div class="in-head"><p class="eyebrow">Information panel</p><h2 class="in-title">Select a component</h2>
      <p style="margin:0;color:var(--fg-2)">Tap any object in the 3D view, a label, or an item in the explorer. Its function, principle, specifications, connections, cell and tasks appear here.</p></div>
      <section class="sec"><h3>What this twin shows</h3>
        <div class="list">${p.systems
          .map((s) => `<div class="list-row"><button type="button" data-sysgo="${esc(s.id)}"><i class="dot" style="background:${esc(s.color)}"></i> ${esc(s.name)}</button><span class="muted num">${p.components.filter((c) => c.system === s.id).length}</span></div>`)
          .join('')}</div>
        <div class="note-box">The mini-factory and the MHD cell are <b>two independent installations</b>. They do not exchange products, data or control. The only established common element is the 12 V DC supply.</div>
      </section>
      <section class="sec"><h3>Reading the values</h3>
        <div class="in-badges">${Object.entries(SPEC_TAGS).map(([k]) => tagHtml(k)).join('')}</div>
        <p style="font-size:12.5px">${n} components · ${tbd} specification values still marked TO BE DEFINED or TO BE VALIDATED.</p>
        <div class="in-badges">${Object.entries(MODEL_KINDS).map(([k, m]) => `<span class="tag tag-${k}" title="${esc(m.hint)}">${m.label}</span>`).join('')}</div>
        <p style="font-size:12.5px">Every simulated number carries its model class. No value in this twin is a measurement unless it is tagged MEASURED.</p>
      </section>
    </div>`;
  }

  function safeUrl(u) {
    return /^https?:\/\//i.test(u || '') ? u : '#';
  }

  // ------------------------------------------------------------------ render
  function render() {
    const sel = ctx.selected();
    const edit = ctx.mode() === 'edit';
    if (sel?.type === 'system') {
      const s = store.system(sel.id);
      el.innerHTML = s ? systemPanel(s, edit) : overview();
    } else if (sel?.id) {
      const c = store.component(sel.id);
      el.innerHTML = c ? (edit ? editComponent(c) : presentComponent(c)) : overview();
    } else el.innerHTML = overview();
  }

  const commit = (fn, kind = 'component') => {
    const sel = ctx.selected();
    store.update(fn, { kind, id: sel?.id, source: 'inspector' });
  };

  el.addEventListener('change', (e) => {
    const t = e.target;
    const sel = ctx.selected();
    if (!sel) return;
    if (t.dataset.sf2) {
      commit((p) => {
        const s = p.systems.find((x) => x.id === sel.id);
        if (s) s[t.dataset.sf2] = t.value;
      }, 'meta');
      return;
    }
    if (t.dataset.origin) {
      commit((p) => {
        const s = p.systems.find((x) => x.id === sel.id);
        if (s) s.origin[+t.dataset.origin] = Number(t.value) || 0;
      }, 'transform');
      return;
    }
    const cid = sel.id;
    commit((p) => {
      const c = p.components.find((x) => x.id === cid);
      if (!c) return;
      if (t.dataset.f) {
        const f = t.dataset.f;
        let v = t.value;
        if (f === 'rotY' || f === 'scale') v = Number(v) || (f === 'scale' ? 1 : 0);
        c[f] = v;
        if (f === 'system') c.subsystem = '';
      } else if (t.dataset.spec) c.specs[+t.dataset.spec][t.dataset.sf] = t.value;
      else if (t.dataset.doc) c.docs[+t.dataset.doc][t.dataset.df] = t.value;
      else if (t.dataset.pos) c.pos[+t.dataset.pos] = Number(t.value) || 0;
    }, t.dataset.pos || t.dataset.f === 'rotY' || t.dataset.f === 'scale' ? 'transform' : 'component');
    if (t.dataset.f === 'system' || t.dataset.f === 'template') render();
  });

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const sel = ctx.selected();
    const cid = sel?.id;
    if (b.dataset.goto) ctx.select(b.dataset.goto, { fly: true });
    else if (b.dataset.cell) ctx.openCell(b.dataset.cell);
    else if (b.dataset.task) ctx.openTask(b.dataset.task);
    else if (b.dataset.sysgo) ctx.focusSystem(b.dataset.sysgo);
    else if (b.dataset.sysview) ctx.view(b.dataset.sysview);
    else if (b.hasAttribute('data-focus')) ctx.focus(cid);
    else if (b.hasAttribute('data-cellview')) ctx.view('mhd-cell');
    else if (b.hasAttribute('data-newtask')) ctx.newTask({ componentId: cid, cellId: store.component(cid)?.cell || '' });
    else if (b.hasAttribute('data-dup')) {
      const copy = store.duplicateComponent(cid);
      if (copy) ctx.select(copy.id);
    } else if (b.hasAttribute('data-del')) {
      const c = store.component(cid);
      if (await confirmBox('Delete component', `Delete <b>${esc(c?.name)}</b> and its ${store.linksOf(cid).length} connection(s)? Linked tasks are kept and unlinked. You can undo.`, 'Delete')) {
        store.deleteComponent(cid);
        ctx.select(null);
        toast('Component deleted — Undo is in the edit toolbar');
      }
    } else if (b.hasAttribute('data-addspec')) {
      commit((p) => p.components.find((x) => x.id === cid)?.specs.push({ k: 'Parameter', v: 'To be defined', tag: 'TBD' }));
      render();
    } else if (b.dataset.delspec) {
      commit((p) => p.components.find((x) => x.id === cid)?.specs.splice(+b.dataset.delspec, 1));
      render();
    } else if (b.hasAttribute('data-adddoc')) {
      commit((p) => {
        const c = p.components.find((x) => x.id === cid);
        (c.docs ||= []).push({ title: 'Datasheet', url: 'https://' });
      });
      render();
    } else if (b.dataset.deldoc) {
      commit((p) => p.components.find((x) => x.id === cid)?.docs.splice(+b.dataset.deldoc, 1));
      render();
    } else if (b.dataset.dellink) {
      commit((p) => {
        p.connections = p.connections.filter((l) => l.id !== b.dataset.dellink);
      });
      render();
    } else if (b.hasAttribute('data-addlink')) {
      const to = el.querySelector('#lkTo').value;
      const kind = el.querySelector('#lkKind').value;
      const label = el.querySelector('#lkLabel').value.trim();
      const status = el.querySelector('#lkStatus').value;
      if (!to) return;
      commit((p) => p.connections.push({ id: `L${Date.now().toString(36)}`, from: cid, to, kind, label, status }));
      render();
      toast('Connection added');
    }
  });

  return { render };
}
