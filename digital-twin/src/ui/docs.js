// Documentation view: embedded Markdown documents + a live component inventory generated from the data.
import { marked } from 'marked';
import { esc } from '../util.js';
import { DEV_STATUS, PROVENANCE, SPEC_TAGS } from '../data/schema.js';
import { offerFile } from './modal.js';
import guide from '../docs/HOW_TO_USE.md';
import report from '../docs/TECHNICAL_REPORT.md';
import assumptions from '../docs/ASSUMPTIONS_AND_MISSING_INFO.md';
import cells from '../docs/ENGINEERING_CELLS.md';
import roadmap from '../docs/ROADMAP_2027.md';

export const DOCS = [
  { id: 'guide', title: 'How to use', md: guide },
  { id: 'report', title: 'Technical report', md: report },
  { id: 'inventory', title: 'Component inventory (live)', live: true },
  { id: 'assumptions', title: 'Assumptions & missing info', md: assumptions },
  { id: 'org-cells', title: 'Engineering cells', md: cells },
  { id: 'roadmap', title: 'Roadmap to March 2027', md: roadmap },
];

export function inventoryCSV(store) {
  const p = store.p;
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const head = ['id', 'name', 'installation', 'subsystem', 'provenance', 'status', 'responsible_cell', 'function', 'open_specs', 'v1_evidence'];
  const rows = p.components.map((c) => [
    c.id, c.name, store.system(c.system)?.name, store.subsystem(c.subsystem)?.name || '', PROVENANCE[c.provenance]?.label, c.status, store.cell(c.cell)?.name || '',
    c.function, (c.specs || []).filter((s) => s.tag === 'TBD' || s.tag === 'TBV').map((s) => s.k).join('; '), c.evidence,
  ].map(q).join(','));
  return [head.join(','), ...rows].join('\n');
}

export function createDocs(el, store, ctx) {
  let current = 'guide';
  marked.setOptions({ gfm: true, breaks: false });

  function inventory() {
    const p = store.p;
    const bySys = p.systems.map((s) => ({ s, cs: p.components.filter((c) => c.system === s.id) }));
    const counts = Object.keys(PROVENANCE).map((k) => `${PROVENANCE[k].label}: <b>${p.components.filter((c) => c.provenance === k).length}</b>`).join(' · ');
    return `<h1>Component inventory</h1>
      <p>Generated live from the project data (${p.components.length} components). ${counts}.</p>
      <p><button type="button" class="btn btn-sm" data-csv>Export inventory (CSV)</button></p>
      ${bySys
        .map(
          ({ s, cs }) => `<h2>${esc(s.name)}</h2><table class="tbl-wide"><thead><tr><th>Component</th><th>Subsystem</th><th>Source</th><th>Status</th><th>Responsible cell</th><th>Open specs</th><th>Evidence in v1</th></tr></thead><tbody>
          ${cs
            .map(
              (c) => `<tr><td><a href="#twin" data-comp="${esc(c.id)}">${esc(c.name)}</a></td><td>${esc(store.subsystem(c.subsystem)?.name || '—')}</td><td>${esc(PROVENANCE[c.provenance]?.label || '')}</td><td>${esc(DEV_STATUS.find((d) => d.id === c.status)?.label || c.status)}</td><td>${esc(store.cell(c.cell)?.name || 'TO BE DEFINED')}</td><td>${(c.specs || []).filter((x) => x.tag === 'TBD' || x.tag === 'TBV').length}/${(c.specs || []).length}</td><td>${esc(c.evidence || '')}</td></tr>`,
            )
            .join('')}</tbody></table>`,
        )
        .join('')}
      <h2>Specification tags</h2><ul>${Object.values(SPEC_TAGS).map((t) => `<li><strong>${esc(t.label)}</strong>: ${esc(t.hint)}</li>`).join('')}</ul>`;
  }

  function render() {
    const toc = el.querySelector('#docsToc');
    const body = el.querySelector('#docsBody');
    toc.innerHTML = DOCS.map((d) => `<a href="#${d.id}" data-doc="${d.id}" aria-current="${d.id === current ? 'page' : 'false'}">${esc(d.title)}</a>`).join('');
    const d = DOCS.find((x) => x.id === current) || DOCS[0];
    body.innerHTML = d.live ? inventory() : marked.parse(d.md);
    body.querySelectorAll('a[href^="http"]').forEach((a) => {
      a.target = '_blank';
      a.rel = 'noopener';
    });
  }

  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-comp]');
    if (a) {
      e.preventDefault();
      ctx.showComponent(a.dataset.comp);
    }
    if (e.target.closest('[data-csv]')) offerFile('component-inventory.csv', inventoryCSV(store), 'text/csv');
  });

  return {
    render,
    show(id) {
      current = DOCS.some((d) => d.id === id) ? id : 'guide';
      render();
      el.querySelector('#view-docs')?.scrollTo?.(0, 0);
    },
    get current() {
      return current;
    },
  };
}
