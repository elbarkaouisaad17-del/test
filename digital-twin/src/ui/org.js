// Organisation views: dashboard, kanban, timeline (Gantt), cells, members. Editable in Edit mode.
import { esc, fmtDate, fmtShort, todayISO, parseISO, addDaysISO, daysBetween, monthLabel, uid } from '../util.js';
import { TASK_STATUS, PRIORITIES, DEV_STATUS, CELL_COLORS } from '../data/schema.js';
import { openModal, confirmBox, toast } from './modal.js';

// Ordinal ramp for task status (validated blue ramp steps; dark mode stays ≥ step 600).
const STATUS_RAMP = {
  light: ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'],
  dark: ['#184f95', '#256abf', '#3987e5', '#6da7ec', '#9ec5f4'],
};

export function createOrg(el, store, ctx) {
  let sub = 'dashboard';
  const filt = { cell: '', prio: '', q: '' };
  const edit = () => ctx.mode() === 'edit';
  const today = todayISO();
  const isLate = (t) => t.status !== 'done' && t.deadline && t.deadline < today;
  const cellOf = (id) => store.cell(id);
  const compName = (id) => store.component(id)?.name || '';
  const memberName = (id) => store.member(id)?.name || '';

  // ------------------------------------------------------------------ dashboard
  function dashboard() {
    const p = store.p;
    const ts = p.tasks;
    const done = ts.filter((t) => t.status === 'done').length;
    const doing = ts.filter((t) => t.status === 'doing' || t.status === 'review').length;
    const late = ts.filter(isLate);
    const next = [...p.milestones].filter((m) => m.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    const ramp = STATUS_RAMP[ctx.dark() ? 'dark' : 'light'];
    const counts = TASK_STATUS.map((s) => ts.filter((t) => t.status === s.id).length);
    const upcoming = ts.filter((t) => t.status !== 'done' && t.deadline >= today && daysBetween(today, t.deadline) <= 21).sort((a, b) => a.deadline.localeCompare(b.deadline));
    const unknowns = p.systems.map((s) => {
      const cs = p.components.filter((c) => c.system === s.id);
      const specs = cs.flatMap((c) => c.specs || []);
      return { s, tbd: specs.filter((x) => x.tag === 'TBD').length, tbv: specs.filter((x) => x.tag === 'TBV').length, total: specs.length, cs };
    });
    return `
      <div class="stat-row">
        <div class="stat"><span>Tasks</span><b>${ts.length}</b><small>${p.cells.length} proposed cells</small></div>
        <div class="stat"><span>Done</span><b>${done}</b><small>${ts.length ? Math.round((done / ts.length) * 100) : 0} % of tasks</small></div>
        <div class="stat"><span>In progress / review</span><b>${doing}</b><small>${ts.filter((t) => t.status === 'todo').length} ready to start</small></div>
        <div class="stat"><span>Overdue</span><b style="color:${late.length ? 'var(--crit)' : 'inherit'}">${late.length}</b><small>${late.length ? 'needs attention' : 'none'}</small></div>
        <div class="stat"><span>Next milestone</span><b>${next ? daysBetween(today, next.date) + ' d' : '—'}</b><small>${next ? esc(next.title) : 'none planned'}</small></div>
      </div>
      <div class="dash-grid">
        <div class="card span-7"><div class="card-head"><div><h2>Progress by cell</h2><p>Average task progress (Done = 100 %). Cells and scopes are proposals.</p></div></div>
          <div class="bars">${p.cells
            .map((c) => {
              const pr = store.cellProgress(c.id);
              const n = ts.filter((t) => t.cellId === c.id).length;
              return `<div class="bar-row"><button type="button" class="nm btn-ghost" data-opencell="${esc(c.id)}" style="border:0;background:none;cursor:pointer;padding:0;color:inherit;text-align:left"><i style="background:${esc(c.color)}"></i><span>${esc(c.name)}</span></button><div class="track" role="img" aria-label="${esc(c.name)} ${pr ?? 0} percent"><div class="fill" style="width:${pr ?? 0}%;background:${esc(c.color)}"></div></div><span class="pc">${pr == null ? '—' : pr + '%'}</span></div><div class="muted" style="font-size:11.5px;margin:-6px 0 0">${n} task${n === 1 ? '' : 's'}</div>`;
            })
            .join('')}</div></div>
        <div class="card span-5"><div class="card-head"><div><h2>Task status</h2><p>All cells</p></div></div>
          <div class="stack" role="img" aria-label="${TASK_STATUS.map((s, i) => `${s.label} ${counts[i]}`).join(', ')}">${TASK_STATUS.map((s, i) => (counts[i] ? `<div style="flex:${counts[i]};background:${ramp[i]}" title="${s.label}: ${counts[i]}"></div>` : '')).join('')}</div>
          <div class="stack-legend">${TASK_STATUS.map((s, i) => `<span><i style="background:${ramp[i]}"></i>${s.label} <b class="num">${counts[i]}</b></span>`).join('')}</div>
          <div style="margin-top:16px"><h3 style="font-size:14px;margin-bottom:6px">Next 3 weeks</h3>
          ${upcoming.length ? `<div class="list">${upcoming.slice(0, 8).map((t) => `<div class="list-row"><button type="button" data-task="${esc(t.id)}">${esc(t.title)}</button><span class="muted num" style="font-size:12px">${fmtShort(t.deadline)}</span></div>`).join('')}</div>` : '<p class="muted" style="margin:0">No deadline in the next 3 weeks.</p>'}
          ${late.length ? `<h3 style="font-size:14px;margin:12px 0 6px;color:var(--crit)">Overdue</h3><div class="list">${late.map((t) => `<div class="list-row"><button type="button" data-task="${esc(t.id)}">${esc(t.title)}</button><span class="num" style="font-size:12px;color:var(--crit)">${fmtShort(t.deadline)}</span></div>`).join('')}</div>` : ''}
          </div></div>
        <div class="card span-6"><div class="card-head"><div><h2>Component development status</h2><p>Per installation</p></div></div>
          ${p.systems
            .map((s) => {
              const cs = p.components.filter((c) => c.system === s.id);
              const cnt = DEV_STATUS.map((d) => cs.filter((c) => c.status === d.id).length);
              return `<div style="margin-bottom:12px"><div class="row" style="justify-content:space-between;font-size:13px;margin-bottom:4px"><b>${esc(s.short || s.name)}</b><span class="muted num">${cs.length}</span></div><div class="stack">${DEV_STATUS.map((d, i) => (cnt[i] ? `<div class="st-${d.id}" style="flex:${cnt[i]}" title="${d.label}: ${cnt[i]}"></div>` : '')).join('')}</div></div>`;
            })
            .join('')}
          <div class="stack-legend">${DEV_STATUS.map((d) => `<span><i class="st-${d.id}"></i>${d.label}</span>`).join('')}</div></div>
        <div class="card span-6"><div class="card-head"><div><h2>Open technical questions</h2><p>Specification values still TO BE DEFINED / TO BE VALIDATED</p></div></div>
          <div class="bars">${unknowns
            .map(
              (u) => `<div class="bar-row"><span class="nm"><i style="background:${esc(u.s.color)}"></i><span>${esc(u.s.short || u.s.name)}</span></span><div class="track"><div class="fill" style="width:${u.total ? ((u.tbd + u.tbv) / u.total) * 100 : 0}%;background:var(--warn)"></div></div><span class="pc">${u.tbd + u.tbv}/${u.total}</span></div>`,
            )
            .join('')}</div>
          <p class="muted" style="font-size:12.5px;margin:10px 0 0">Each open value becomes a decision for a cell. Open a component in the 3D twin to see which values are missing.</p></div>
      </div>`;
  }

  // ------------------------------------------------------------------ kanban
  function filteredTasks() {
    const q = filt.q.toLowerCase();
    return store.p.tasks.filter((t) => (!filt.cell || t.cellId === filt.cell) && (!filt.prio || t.priority === filt.prio) && (!q || `${t.title} ${t.description} ${t.id}`.toLowerCase().includes(q)));
  }
  function card(t) {
    const c = cellOf(t.cellId);
    const pr = store.taskProgress(t);
    const si = TASK_STATUS.findIndex((s) => s.id === t.status);
    return `<div class="kb-card" data-task="${esc(t.id)}" style="--c:${esc(c?.color || 'var(--line-2)')}" tabindex="0">
      <div class="row" style="flex-wrap:nowrap;align-items:flex-start">${edit() ? '<button type="button" class="handle" data-drag aria-label="Drag to another column">⠿</button>' : ''}<span class="ttl" style="flex:1">${esc(t.title)}</span></div>
      <div class="meta"><span class="prio prio-${esc(t.priority)}">${esc(t.priority)}</span><span class="${isLate(t) ? 'late' : ''}">${t.deadline ? fmtShort(t.deadline) : 'no deadline'}</span><span>${esc(c?.name || 'No cell')}</span></div>
      ${t.componentId ? `<div class="meta"><span>⚙ ${esc(compName(t.componentId))}</span></div>` : ''}
      <div class="meta"><span>${t.assigneeId ? esc(memberName(t.assigneeId)) : 'Unassigned'}</span><span class="spacer" style="flex:1"></span><span class="num">${pr}%</span></div>
      <div class="track" style="height:4px"><div class="fill" style="width:${pr}%"></div></div>
      ${edit() ? `<div class="mv"><button type="button" class="btn btn-ghost btn-sm" data-mv="-1" ${si <= 0 ? 'disabled' : ''} aria-label="Move left">◀</button><button type="button" class="btn btn-ghost btn-sm" data-mv="1" ${si >= TASK_STATUS.length - 1 ? 'disabled' : ''} aria-label="Move right">▶</button></div>` : ''}
    </div>`;
  }
  function kanban() {
    const p = store.p;
    const ts = filteredTasks();
    return `<div class="kb-tools">
        <select class="input" data-filt="cell" aria-label="Filter by cell"><option value="">All cells</option>${p.cells.map((c) => `<option value="${esc(c.id)}" ${filt.cell === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select class="input" data-filt="prio" aria-label="Filter by priority"><option value="">All priorities</option>${PRIORITIES.map((x) => `<option value="${x.id}" ${filt.prio === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
        <input class="input" data-filt="q" type="search" placeholder="Search tasks" value="${esc(filt.q)}" style="max-width:220px" aria-label="Search tasks">
        <span class="spacer" style="flex:1"></span>
        ${edit() ? '<button type="button" class="btn btn-primary" data-newtask>＋ New task</button>' : '<span class="muted" style="font-size:12.5px">Switch to Edit mode to move or create tasks.</span>'}
      </div>
      <div class="kanban">${TASK_STATUS.map((s) => {
        const col = ts.filter((t) => t.status === s.id);
        return `<div class="kb-col" data-col="${s.id}"><h3>${s.label}<span>${col.length}</span></h3><div class="kb-list">${col.map(card).join('') || '<p class="muted" style="font-size:12px;margin:4px">Empty</p>'}</div></div>`;
      }).join('')}</div>`;
  }

  // ------------------------------------------------------------------ timeline
  function timeline() {
    const p = store.p;
    const ts = p.tasks.map((t) => ({ ...t, s: t.start || addDaysISO(t.deadline || today, -14), e: t.deadline || addDaysISO(t.start || today, 14) }));
    const dates = ts.flatMap((t) => [t.s, t.e]).concat(p.milestones.map((m) => m.date), [today]).filter(Boolean).sort();
    const min = addDaysISO(dates[0], -7);
    const max = addDaysISO(dates[dates.length - 1], 10);
    const span = Math.max(1, daysBetween(min, max));
    const X = (d) => `${(daysBetween(min, d) / span) * 100}%`;
    const months = [];
    const d0 = parseISO(min);
    const m = new Date(d0.getFullYear(), d0.getMonth() + 1, 1);
    while (m <= parseISO(max)) {
      const iso = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-01`;
      months.push({ iso, label: monthLabel(m) });
      m.setMonth(m.getMonth() + 1);
    }
    const groups = p.cells.map((c) => ({ c, items: ts.filter((t) => t.cellId === c.id).sort((a, b) => a.s.localeCompare(b.s)) })).filter((g) => g.items.length);
    const orphan = ts.filter((t) => !p.cells.some((c) => c.id === t.cellId));
    if (orphan.length) groups.push({ c: { id: '', name: 'No cell', color: '#8b9bab' }, items: orphan });
    return `<div class="card-head" style="margin:0"><div><h2 style="font-size:16px">Project timeline</h2><p>Proposed dates leading to the March 2027 demonstration. Bars: start → deadline; lighter overlay = progress.</p></div>
        ${edit() ? '<div class="row"><button type="button" class="btn btn-sm" data-ms-edit>Edit milestones</button><button type="button" class="btn btn-sm btn-primary" data-newtask>＋ New task</button></div>' : ''}</div>
      <div class="tl-wrap"><div class="tl">
        <div class="tl-months"><div class="tl-name muted" style="font-size:11.5px">Task</div><div class="scale">${months.map((mo) => `<div class="m" style="left:${X(mo.iso)}">${mo.label}</div>`).join('')}</div></div>
        <div class="tl-months"><div class="tl-name muted" style="font-size:11.5px">Milestones</div><div class="tl-ms">${p.milestones.map((ms) => `<div class="d" style="left:${X(ms.date)}" title="${esc(ms.title)} — ${fmtDate(ms.date)}">${esc(ms.id || '')}</div>`).join('')}</div></div>
        <div style="position:relative">
          <div class="tl-grid">${months.map((mo) => `<div class="gl" style="left:${X(mo.iso)}"></div>`).join('')}${p.milestones.map((ms) => `<div class="ms" style="left:${X(ms.date)}"></div>`).join('')}<div class="today" style="left:${X(today)}"><span>Today</span></div></div>
          ${groups
            .map(
              (g) => `<div class="tl-row grp"><div class="tl-name"><i class="dot" style="background:${esc(g.c.color)}"></i> ${esc(g.c.name)}</div><div></div></div>
              ${g.items
                .map(
                  (t) => `<div class="tl-row"><div class="tl-name" data-task="${esc(t.id)}" title="${esc(t.title)}">${esc(t.title)}</div><div class="tl-lane"><div class="tl-bar ${t.status === 'done' ? 'done' : ''}" data-task="${esc(t.id)}" style="left:${X(t.s)};width:calc(${X(t.e)} - ${X(t.s)});--c:${esc(g.c.color)}" title="${esc(t.title)}: ${fmtDate(t.s)} → ${fmtDate(t.e)} (${store.taskProgress(t)} %)"><div class="pg" style="width:${store.taskProgress(t)}%"></div></div></div></div>`,
                )
                .join('')}`,
            )
            .join('')}
        </div>
      </div></div>
      <div class="card"><h2 style="font-size:15px;margin-bottom:8px">Milestones</h2><div class="list">${p.milestones.map((ms) => `<div class="list-row"><span><b>${esc(ms.id)}</b> · ${esc(ms.title)}</span><span class="num muted">${fmtDate(ms.date)}</span></div>`).join('')}</div></div>`;
  }

  // ------------------------------------------------------------------ cells
  function cells() {
    const p = store.p;
    return `<div class="row" style="justify-content:space-between"><p class="muted" style="margin:0;max-width:70ch">Proposed engineering cells. Their responsibilities are not finalised. Leaders and members are left empty on purpose: fill them in when the club decides.</p>
      ${edit() ? '<button type="button" class="btn btn-primary" data-newcell>＋ New cell</button>' : ''}</div>
      <div class="cells-grid">${p.cells
        .map((c) => {
          const ts = p.tasks.filter((t) => t.cellId === c.id);
          const pr = store.cellProgress(c.id);
          const mem = p.members.filter((m) => m.cellId === c.id);
          const comps = p.components.filter((x) => x.cell === c.id);
          return `<div class="card cell-card" style="--c:${esc(c.color)}">
            <div class="row" style="justify-content:space-between;align-items:flex-start"><h2>${esc(c.name)}</h2><span class="pill">${pr == null ? 'no task' : pr + ' %'}</span></div>
            <p style="margin:0;color:var(--fg-2);font-size:13px">${esc(c.responsibilities)}</p>
            <div class="lead">Leader: ${c.leader ? `<b style="color:var(--fg)">${esc(memberName(c.leader) || c.leader)}</b>` : '<b>TO BE ASSIGNED</b>'}</div>
            <div style="font-size:13px">Members: ${mem.length ? mem.map((m) => esc(m.name)).join(', ') : '<span class="muted">none yet</span>'}</div>
            <div class="chips">${(c.subsystems || []).map((sid) => `<span class="chip">${esc(store.subsystem(sid)?.name || sid)}</span>`).join('')}</div>
            <div class="track"><div class="fill" style="width:${pr || 0}%;background:${esc(c.color)}"></div></div>
            <div class="row muted" style="font-size:12px;gap:12px">${TASK_STATUS.map((s) => `<span>${s.label} <b class="num" style="color:var(--fg)">${ts.filter((t) => t.status === s.id).length}</b></span>`).join('')}</div>
            <div class="deliv"><p class="eyebrow">Deliverables</p>${(c.deliverables || []).map((d, i) => `<label class="check"><input type="checkbox" data-deliv="${esc(c.id)}:${i}" ${d.done ? 'checked' : ''} ${edit() ? '' : 'disabled'}> ${esc(d.text)}</label>`).join('') || '<span class="muted">None defined</span>'}</div>
            <div class="muted" style="font-size:12px">${comps.length} component${comps.length === 1 ? '' : 's'} owned · ${esc(c.notes || '')}</div>
            <div class="row"><button type="button" class="btn btn-sm" data-opencell="${esc(c.id)}">Cell dashboard</button>${edit() ? `<button type="button" class="btn btn-sm" data-editcell="${esc(c.id)}">Edit</button>` : ''}</div>
          </div>`;
        })
        .join('')}</div>`;
  }

  function cellDashboard(id) {
    const p = store.p;
    const c = store.cell(id);
    if (!c) return;
    const ts = p.tasks.filter((t) => t.cellId === id);
    const comps = p.components.filter((x) => x.cell === id);
    const mem = p.members.filter((m) => m.cellId === id);
    openModal({
      title: c.name,
      wide: true,
      body: `<p style="margin:0;color:var(--fg-2)">${esc(c.responsibilities)}</p>
        <div class="grid2">
          <div><p class="eyebrow">Leader</p><p style="margin:2px 0 0">${c.leader ? esc(memberName(c.leader) || c.leader) : '<b style="color:var(--warn)">TO BE ASSIGNED</b>'}</p></div>
          <div><p class="eyebrow">Members</p><p style="margin:2px 0 0">${mem.length ? mem.map((m) => esc(m.name)).join(', ') : '<span class="muted">None yet. Add them in Members (Edit mode).</span>'}</p></div>
        </div>
        <div><p class="eyebrow">Progress</p><div class="bar-row"><span class="nm">${ts.length} tasks</span><div class="track"><div class="fill" style="width:${store.cellProgress(id) || 0}%;background:${esc(c.color)}"></div></div><span class="pc">${store.cellProgress(id) ?? '—'}%</span></div></div>
        <div><p class="eyebrow">Tasks</p><div class="list">${ts.map((t) => `<div class="list-row"><button type="button" data-task="${esc(t.id)}">${esc(t.title)}</button><span class="muted" style="font-size:12px">${esc(TASK_STATUS.find((s) => s.id === t.status)?.label)} · ${fmtShort(t.deadline)}</span></div>`).join('') || '<p class="muted">No task.</p>'}</div></div>
        <div><p class="eyebrow">Components owned</p><div class="chips">${comps.map((x) => `<button type="button" class="chip" data-comp="${esc(x.id)}" style="border:0;cursor:pointer"><i class="dot st-${esc(x.status)}"></i> ${esc(x.name)}</button>`).join('') || '<span class="muted">None</span>'}</div></div>
        <div><p class="eyebrow">Deliverables</p><ul style="margin:4px 0 0;padding-left:18px">${(c.deliverables || []).map((d) => `<li>${d.done ? '✔ ' : ''}${esc(d.text)}</li>`).join('')}</ul></div>`,
      actions: [{ label: 'Close' }],
      onOpen: (root) =>
        root.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (b?.dataset.task) {
            root.querySelector('[data-x]').click();
            openTask(b.dataset.task);
          } else if (b?.dataset.comp) {
            root.querySelector('[data-x]').click();
            ctx.showComponent(b.dataset.comp);
          }
        }),
    });
  }

  function editCell(id) {
    const p = store.p;
    const c = id ? store.cell(id) : { id: uid('cell'), name: 'New cell', responsibilities: '', leader: '', subsystems: [], deliverables: [], notes: 'Proposed cell.', color: CELL_COLORS[p.cells.length % CELL_COLORS.length] };
    openModal({
      title: id ? `Edit ${c.name}` : 'New engineering cell',
      wide: true,
      body: `<div class="grid2">
          <label class="field"><span>Name</span><input class="input" id="ce-name" value="${esc(c.name)}"></label>
          <label class="field"><span>Leader</span><select class="input" id="ce-lead"><option value="">To be assigned</option>${p.members.map((m) => `<option value="${esc(m.id)}" ${c.leader === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>Responsibilities</span><textarea class="input" id="ce-resp" rows="3">${esc(c.responsibilities)}</textarea></label>
        <div class="field"><span>Related subsystems</span><div class="grid2">${p.subsystems.map((s) => `<label class="check"><input type="checkbox" value="${esc(s.id)}" data-ce-sub ${c.subsystems.includes(s.id) ? 'checked' : ''}> ${esc(store.system(s.system)?.short || '')} · ${esc(s.name)}</label>`).join('')}</div></div>
        <label class="field"><span>Deliverables (one per line)</span><textarea class="input" id="ce-del" rows="4">${esc((c.deliverables || []).map((d) => d.text).join('\n'))}</textarea></label>
        <div class="grid2"><label class="field"><span>Notes</span><input class="input" id="ce-notes" value="${esc(c.notes || '')}"></label>
        <label class="field"><span>Colour</span><select class="input" id="ce-col">${CELL_COLORS.map((col, i) => `<option value="${col}" ${col === c.color ? 'selected' : ''}>Colour ${i + 1}</option>`).join('')}</select></label></div>`,
      actions: [
        ...(id
          ? [{
              label: 'Delete cell',
              kind: 'danger',
              onClick: () => {
                confirmBox('Delete cell', `Delete <b>${esc(c.name)}</b>? Its tasks and components become unassigned.`, 'Delete').then((ok) => {
                  if (!ok) return;
                  store.update((pp) => {
                    pp.cells = pp.cells.filter((x) => x.id !== id);
                    pp.tasks.forEach((t) => t.cellId === id && (t.cellId = ''));
                    pp.components.forEach((x) => x.cell === id && (x.cell = ''));
                    pp.members.forEach((m) => m.cellId === id && (m.cellId = ''));
                  }, { kind: 'org' });
                });
              },
            }]
          : []),
        { label: 'Cancel' },
        {
          label: 'Save',
          kind: 'primary',
          onClick: (close, root) => {
            const v = (s) => root.querySelector(s).value;
            const subs = [...root.querySelectorAll('[data-ce-sub]:checked')].map((x) => x.value);
            const old = c.deliverables || [];
            const deliverables = v('#ce-del').split('\n').map((s) => s.trim()).filter(Boolean).map((text) => ({ text, done: !!old.find((d) => d.text === text)?.done }));
            store.update((pp) => {
              let cell = pp.cells.find((x) => x.id === c.id);
              if (!cell) {
                cell = { ...c };
                pp.cells.push(cell);
              }
              Object.assign(cell, { name: v('#ce-name') || 'Cell', leader: v('#ce-lead'), responsibilities: v('#ce-resp'), subsystems: subs, deliverables, notes: v('#ce-notes'), color: v('#ce-col') });
            }, { kind: 'org' });
            toast('Cell saved');
          },
        },
      ],
    });
  }

  // ------------------------------------------------------------------ members
  function members() {
    const p = store.p;
    return `<div class="row" style="justify-content:space-between"><p class="muted" style="margin:0;max-width:70ch">Club members and their cell. No names are pre-filled. Add people as the organisation is decided; a member can then be set as cell leader or task assignee.</p>
      ${edit() ? '<button type="button" class="btn btn-primary" data-newmember>＋ Add member</button>' : ''}</div>
      ${p.members.length
        ? `<div class="card table-scroll"><table class="members-table"><thead><tr><th>Name</th><th>Cell</th><th>Role</th><th>Open tasks</th>${edit() ? '<th></th>' : ''}</tr></thead><tbody>${p.members
            .map(
              (m) => `<tr><td>${esc(m.name)}</td><td>${esc(cellOf(m.cellId)?.name || '—')}</td><td>${esc(m.role || '')}</td><td class="num">${p.tasks.filter((t) => t.assigneeId === m.id && t.status !== 'done').length}</td>${edit() ? `<td><button type="button" class="btn btn-sm" data-editmember="${esc(m.id)}">Edit</button></td>` : ''}</tr>`,
            )
            .join('')}</tbody></table></div>`
        : `<div class="empty">No member registered yet.${edit() ? ' Use “Add member”.' : ' Switch to Edit mode to add members.'}</div>`}`;
  }

  function editMember(id) {
    const p = store.p;
    const m = id ? store.member(id) : { id: uid('m'), name: '', cellId: '', role: '' };
    openModal({
      title: id ? 'Edit member' : 'Add member',
      body: `<label class="field"><span>Name</span><input class="input" id="mb-name" value="${esc(m.name)}" placeholder="First and last name"></label>
        <div class="grid2"><label class="field"><span>Cell</span><select class="input" id="mb-cell"><option value="">None</option>${p.cells.map((c) => `<option value="${esc(c.id)}" ${m.cellId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Role</span><input class="input" id="mb-role" value="${esc(m.role)}" placeholder="e.g. firmware, CAD, test lead"></label></div>`,
      actions: [
        ...(id ? [{ label: 'Remove', kind: 'danger', onClick: () => store.update((pp) => {
          pp.members = pp.members.filter((x) => x.id !== id);
          pp.tasks.forEach((t) => t.assigneeId === id && (t.assigneeId = ''));
          pp.cells.forEach((c) => c.leader === id && (c.leader = ''));
        }, { kind: 'org' }) }] : []),
        { label: 'Cancel' },
        {
          label: 'Save',
          kind: 'primary',
          onClick: (close, root) => {
            const name = root.querySelector('#mb-name').value.trim();
            if (!name) {
              toast('Enter a name');
              return false;
            }
            store.update((pp) => {
              let mm = pp.members.find((x) => x.id === m.id);
              if (!mm) {
                mm = { id: m.id };
                pp.members.push(mm);
              }
              Object.assign(mm, { name, cellId: root.querySelector('#mb-cell').value, role: root.querySelector('#mb-role').value });
            }, { kind: 'org' });
          },
        },
      ],
    });
  }

  function editMilestones() {
    const p = store.p;
    openModal({
      title: 'Milestones',
      wide: true,
      body: `<div id="msRows" style="display:grid;gap:6px">${p.milestones.map((m, i) => msRow(m, i)).join('')}</div><button type="button" class="btn btn-sm" id="msAdd">＋ Milestone</button>`,
      onOpen: (root) => {
        root.querySelector('#msAdd').addEventListener('click', () => {
          const box = root.querySelector('#msRows');
          box.insertAdjacentHTML('beforeend', msRow({ id: `M${box.children.length + 1}`, title: '', date: today }, box.children.length));
        });
        root.addEventListener('click', (e) => {
          if (e.target.dataset.msdel !== undefined) e.target.closest('.spec-edit').remove();
        });
      },
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save',
          kind: 'primary',
          onClick: (close, root) => {
            const rows = [...root.querySelectorAll('#msRows .spec-edit')].map((r) => ({ id: r.querySelector('[data-k="id"]').value, title: r.querySelector('[data-k="title"]').value, date: r.querySelector('[data-k="date"]').value })).filter((m) => m.date);
            store.update((pp) => (pp.milestones = rows), { kind: 'org' });
          },
        },
      ],
    });
  }
  const msRow = (m) => `<div class="spec-edit" style="grid-template-columns:70px minmax(0,1fr) 150px 28px"><input class="input" data-k="id" value="${esc(m.id)}"><input class="input" data-k="title" value="${esc(m.title)}" placeholder="Milestone"><input class="input" type="date" data-k="date" value="${esc(m.date)}"><button type="button" class="btn btn-ghost btn-sm" data-msdel aria-label="Delete">✕</button></div>`;

  // ------------------------------------------------------------------ task modal
  function openTask(id, preset = {}) {
    const p = store.p;
    const t = id ? store.task(id) : { id: '', title: '', description: '', cellId: '', assigneeId: '', priority: 'medium', status: 'backlog', start: today, deadline: addDaysISO(today, 21), expected: '', dependencies: [], componentId: '', progress: 0, ...preset };
    if (!t) return;
    const ro = !edit();
    if (ro) {
      const c = cellOf(t.cellId);
      openModal({
        title: t.title,
        wide: true,
        body: `<div class="in-badges"><span class="pill">${esc(TASK_STATUS.find((s) => s.id === t.status)?.label)}</span><span class="prio prio-${esc(t.priority)}">${esc(t.priority)} priority</span><span class="pill">${store.taskProgress(t)} %</span><span class="muted mono" style="font-size:12px">${esc(t.id)}</span></div>
          ${t.description ? `<p style="margin:0;color:var(--fg-2)">${esc(t.description)}</p>` : ''}
          <dl class="kv"><dt>Responsible cell</dt><dd>${c ? `<i class="dot" style="background:${esc(c.color)}"></i> ${esc(c.name)}` : 'TO BE DEFINED'}</dd>
          <dt>Responsible member</dt><dd>${t.assigneeId ? esc(memberName(t.assigneeId)) : 'Unassigned'}</dd>
          <dt>Start → deadline</dt><dd>${fmtDate(t.start)} → <b style="color:${isLate(t) ? 'var(--crit)' : 'inherit'}">${fmtDate(t.deadline)}</b> <span class="muted">(proposed)</span></dd>
          <dt>Expected result</dt><dd>${esc(t.expected || 'TO BE DEFINED')}</dd>
          <dt>Depends on</dt><dd>${(t.dependencies || []).map((d) => `<button type="button" class="btn btn-sm" data-dep="${esc(d)}">${esc(store.task(d)?.title || d)}</button>`).join(' ') || 'None'}</dd>
          <dt>Related component</dt><dd>${t.componentId ? `<button type="button" class="btn btn-sm" data-comp="${esc(t.componentId)}">⚙ ${esc(compName(t.componentId))}</button>` : 'None'}</dd></dl>`,
        actions: [{ label: 'Close' }],
        onOpen: (root) =>
          root.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (b?.dataset.dep) {
              root.querySelector('[data-x]').click();
              openTask(b.dataset.dep);
            } else if (b?.dataset.comp) {
              root.querySelector('[data-x]').click();
              ctx.showComponent(b.dataset.comp);
            }
          }),
      });
      return;
    }
    const others = p.tasks.filter((x) => x.id !== t.id);
    openModal({
      title: id ? `Edit task ${t.id}` : 'New task',
      wide: true,
      body: `<label class="field"><span>Title</span><input class="input" id="tk-title" value="${esc(t.title)}" placeholder="What has to be done"></label>
        <label class="field"><span>Description</span><textarea class="input" id="tk-desc" rows="3">${esc(t.description)}</textarea></label>
        <div class="grid3">
          <label class="field"><span>Responsible cell</span><select class="input" id="tk-cell"><option value="">To be defined</option>${p.cells.map((c) => `<option value="${esc(c.id)}" ${t.cellId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <label class="field"><span>Responsible member</span><select class="input" id="tk-mem"><option value="">Unassigned</option>${p.members.map((m) => `<option value="${esc(m.id)}" ${t.assigneeId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
          <label class="field"><span>Related component</span><select class="input" id="tk-comp"><option value="">None</option>${p.systems.map((s) => `<optgroup label="${esc(s.short || s.name)}">${p.components.filter((c) => c.system === s.id).map((c) => `<option value="${esc(c.id)}" ${t.componentId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label class="field"><span>Priority</span><select class="input" id="tk-prio">${PRIORITIES.map((x) => `<option value="${x.id}" ${t.priority === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
          <label class="field"><span>Status</span><select class="input" id="tk-status">${TASK_STATUS.map((x) => `<option value="${x.id}" ${t.status === x.id ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
          <label class="field"><span>Progress <b id="tk-pv">${t.progress} %</b></span><input type="range" id="tk-prog" min="0" max="100" step="5" value="${t.progress}"></label>
          <label class="field"><span>Start</span><input class="input" type="date" id="tk-start" value="${esc(t.start)}"></label>
          <label class="field"><span>Deadline</span><input class="input" type="date" id="tk-dead" value="${esc(t.deadline)}"></label>
        </div>
        <label class="field"><span>Expected result</span><textarea class="input" id="tk-exp" rows="2">${esc(t.expected)}</textarea></label>
        <div class="field"><span>Dependencies (must be finished first)</span><div style="max-height:160px;overflow:auto;border:1px solid var(--line);border-radius:var(--r-sm);padding:6px;display:grid;gap:2px">${others.map((o) => `<label class="check"><input type="checkbox" value="${esc(o.id)}" data-dep ${(t.dependencies || []).includes(o.id) ? 'checked' : ''}> <span class="mono muted" style="font-size:11px">${esc(o.id)}</span> ${esc(o.title)}</label>`).join('')}</div></div>`,
      onOpen: (root) => root.querySelector('#tk-prog').addEventListener('input', (e) => (root.querySelector('#tk-pv').textContent = `${e.target.value} %`)),
      actions: [
        ...(id
          ? [{
              label: 'Delete',
              kind: 'danger',
              onClick: () => {
                confirmBox('Delete task', `Delete <b>${esc(t.title)}</b>?`, 'Delete').then((ok) => {
                  if (ok) store.update((pp) => {
                    pp.tasks = pp.tasks.filter((x) => x.id !== id);
                    pp.tasks.forEach((x) => (x.dependencies = (x.dependencies || []).filter((d) => d !== id)));
                  }, { kind: 'org' });
                });
              },
            }]
          : []),
        { label: 'Cancel' },
        {
          label: 'Save task',
          kind: 'primary',
          onClick: (close, root) => {
            const v = (s) => root.querySelector(s).value;
            const title = v('#tk-title').trim();
            if (!title) {
              toast('Give the task a title');
              return false;
            }
            const data = {
              title, description: v('#tk-desc'), cellId: v('#tk-cell'), assigneeId: v('#tk-mem'), componentId: v('#tk-comp'), priority: v('#tk-prio'), status: v('#tk-status'),
              progress: Number(v('#tk-prog')), start: v('#tk-start'), deadline: v('#tk-dead'), expected: v('#tk-exp'),
              dependencies: [...root.querySelectorAll('[data-dep]:checked')].map((x) => x.value),
            };
            store.update((pp) => {
              if (id) Object.assign(pp.tasks.find((x) => x.id === id), data);
              else {
                const cell = pp.cells.find((c) => c.id === data.cellId);
                const prefix = cell ? `T-${cell.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase()}` : 'T-NEW';
                let n = 1;
                while (pp.tasks.some((x) => x.id === `${prefix}-${String(n).padStart(2, '0')}`)) n++;
                pp.tasks.push({ id: `${prefix}-${String(n).padStart(2, '0')}`, ...data });
              }
            }, { kind: 'org' });
            toast(id ? 'Task saved' : 'Task created');
          },
        },
      ],
    });
  }

  // ------------------------------------------------------------------ render & events
  function render() {
    const body = el.querySelector('#orgBody');
    el.querySelectorAll('[data-sub]').forEach((a) => a.setAttribute('aria-current', a.dataset.sub === sub ? 'page' : 'false'));
    body.innerHTML = { dashboard, kanban, timeline, cells, members }[sub]();
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button, [data-task]');
    if (!b) return;
    if (b.dataset.mv) {
      const cardEl = b.closest('[data-task]');
      const t = store.task(cardEl.dataset.task);
      const i = TASK_STATUS.findIndex((s) => s.id === t.status) + Number(b.dataset.mv);
      if (TASK_STATUS[i]) store.update((p) => (p.tasks.find((x) => x.id === t.id).status = TASK_STATUS[i].id), { kind: 'org' });
      return;
    }
    if (b.hasAttribute('data-drag')) return;
    if (b.dataset.task) openTask(b.dataset.task);
    else if (b.hasAttribute('data-newtask')) openTask(null, filt.cell ? { cellId: filt.cell } : {});
    else if (b.dataset.opencell) cellDashboard(b.dataset.opencell);
    else if (b.dataset.editcell) editCell(b.dataset.editcell);
    else if (b.hasAttribute('data-newcell')) editCell(null);
    else if (b.hasAttribute('data-newmember')) editMember(null);
    else if (b.dataset.editmember) editMember(b.dataset.editmember);
    else if (b.hasAttribute('data-ms-edit')) editMilestones();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList?.contains('kb-card')) openTask(e.target.dataset.task);
  });
  el.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.filt) {
      filt[t.dataset.filt] = t.value;
      render();
    } else if (t.dataset.deliv) {
      const [cid, i] = t.dataset.deliv.split(':');
      store.update((p) => (p.cells.find((c) => c.id === cid).deliverables[+i].done = t.checked), { kind: 'org' });
    }
  });
  el.addEventListener('input', (e) => {
    if (e.target.dataset.filt === 'q') {
      filt.q = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const s = el.querySelector('[data-filt="q"]');
      s.focus();
      s.setSelectionRange(pos, pos);
    }
  });

  // pointer-based drag & drop (mouse and touch) for kanban cards in Edit mode
  let drag = null;
  el.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-drag]');
    if (!h || !edit()) return;
    e.preventDefault();
    const cardEl = h.closest('.kb-card');
    const ghost = cardEl.cloneNode(true);
    ghost.classList.add('drag-ghost');
    document.body.appendChild(ghost);
    cardEl.classList.add('dragging');
    drag = { id: cardEl.dataset.task, cardEl, ghost, col: null };
    move(e);
    h.setPointerCapture(e.pointerId);
  });
  const move = (e) => {
    if (!drag) return;
    drag.ghost.style.left = `${e.clientX - 20}px`;
    drag.ghost.style.top = `${e.clientY - 16}px`;
    drag.ghost.style.display = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    drag.ghost.style.display = '';
    const col = under?.closest('[data-col]');
    el.querySelectorAll('.kb-col.drop').forEach((c) => c !== col && c.classList.remove('drop'));
    col?.classList.add('drop');
    drag.col = col?.dataset.col || null;
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', () => {
    if (!drag) return;
    const { id, col, ghost, cardEl } = drag;
    ghost.remove();
    cardEl.classList.remove('dragging');
    drag = null;
    if (col && store.task(id)?.status !== col) {
      store.update((p) => (p.tasks.find((x) => x.id === id).status = col), { kind: 'org' });
      toast(`Moved to ${TASK_STATUS.find((s) => s.id === col)?.label}`);
    } else render();
  });

  return {
    render,
    setSub(s) {
      sub = s;
      render();
    },
    get sub() {
      return sub;
    },
    openTask,
    cellDashboard,
  };
}
