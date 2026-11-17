// Explorer: systems → subsystems → components tree, with search. Edit mode adds structure editing.
import { esc } from '../util.js';
import { PROVENANCE } from '../data/schema.js';

export function createExplorer(el, store, ctx) {
  let query = '';

  function matches(c) {
    if (!query) return true;
    const q = query.toLowerCase();
    return [c.name, c.id, c.function, c.template, ...(c.specs || []).map((s) => `${s.k} ${s.v}`)].join(' ').toLowerCase().includes(q);
  }

  function render() {
    const p = store.p;
    const edit = ctx.mode() === 'edit';
    const sel = ctx.selected();
    const focusInSearch = document.activeElement?.id === 'exSearch';
    const caret = focusInSearch ? document.activeElement.selectionStart : null;
    const sysHtml = p.systems
      .map((s) => {
        const comps = p.components.filter((c) => c.system === s.id && matches(c));
        const subs = p.subsystems.filter((x) => x.system === s.id);
        const groups = subs.map((sub) => ({ sub, items: comps.filter((c) => c.subsystem === sub.id) }));
        const orphans = comps.filter((c) => !subs.some((x) => x.id === c.subsystem));
        if (orphans.length) groups.push({ sub: { id: '', name: 'Unassigned' }, items: orphans });
        const total = p.components.filter((c) => c.system === s.id).length;
        return `<div class="ex-sys">
          <button type="button" data-sys="${esc(s.id)}" title="Show this installation"><i class="sw" style="background:${esc(s.color)}"></i><span class="nm">${esc(s.name)}</span><span class="ct num">${total}</span></button>
          ${groups
            .filter((g) => g.items.length || (!query && g.sub.id))
            .map(
              (g) => `<div class="ex-sub">
                <div class="ex-sub-h"><span class="spacer" style="flex:1">${esc(g.sub.name)}</span>
                ${edit && g.sub.id ? `<button type="button" class="btn btn-ghost btn-sm" data-add="${esc(g.sub.id)}" title="Add component to ${esc(g.sub.name)}" aria-label="Add component">＋</button><button type="button" class="btn btn-ghost btn-sm" data-editsub="${esc(g.sub.id)}" aria-label="Edit subsystem">✎</button>` : ''}</div>
                ${g.items
                  .map(
                    (c) => `<button type="button" class="ex-item" data-id="${esc(c.id)}" aria-current="${c.id === sel}">
                      <i class="dot st-${esc(c.status)}" title="${esc(c.status)}"></i><span class="nm">${esc(c.name)}</span>${
                      c.provenance !== 'original' ? `<span class="pv" title="${esc(PROVENANCE[c.provenance]?.hint || '')}">${esc((PROVENANCE[c.provenance]?.label || '').split(' ')[0])}</span>` : ''
                    }</button>`,
                  )
                  .join('')}
              </div>`,
            )
            .join('')}
          ${edit ? `<div style="padding:4px 0 0 20px"><button type="button" class="btn btn-sm btn-ghost" data-newsub="${esc(s.id)}">＋ New subsystem</button></div>` : ''}
        </div>`;
      })
      .join('');
    el.innerHTML = `
      <div class="ex-head">
        <div class="row" style="justify-content:space-between"><h2>Explorer</h2>${edit ? '<button type="button" class="btn btn-sm btn-primary" data-add="">＋ Component</button>' : ''}</div>
        <input id="exSearch" class="input" type="search" placeholder="Search components, specs…" value="${esc(query)}" aria-label="Search components">
        <div class="badge-line"><span><i class="dot st-concept"></i> Concept</span><span><i class="dot st-design"></i> Design</span><span><i class="dot st-prototype"></i> Proto</span><span><i class="dot st-testing"></i> Test</span><span><i class="dot st-validated"></i> Valid.</span></div>
      </div>
      <div class="ex-tree">${sysHtml || '<p class="ex-empty">No component matches.</p>'}</div>`;
    if (focusInSearch) {
      const s = el.querySelector('#exSearch');
      s.focus();
      if (caret != null) s.setSelectionRange(caret, caret);
    }
  }

  el.addEventListener('input', (e) => {
    if (e.target.id === 'exSearch') {
      query = e.target.value.trim();
      render();
    }
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.id) ctx.select(b.dataset.id, { fly: true });
    else if (b.dataset.sys) ctx.focusSystem(b.dataset.sys);
    else if (b.dataset.add !== undefined) ctx.addComponent(b.dataset.add);
    else if (b.dataset.editsub) ctx.editSubsystem(b.dataset.editsub);
    else if (b.dataset.newsub) ctx.editSubsystem(null, b.dataset.newsub);
  });

  return { render };
}
