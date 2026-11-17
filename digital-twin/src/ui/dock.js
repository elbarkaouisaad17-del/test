// Simulation dock: controls and readouts for each model. Every number shows its model class.
import { esc, fmtNum, todayISO, uid } from '../util.js';
import { MODEL_KINDS } from '../data/schema.js';
import { supply, waveforms } from '../sim/power.js';
import { E_REV, E_TN, H2_ML_MIN_PER_A, FARADAY, VM_25C } from '../sim/mhd.js';
import { ROBOT_STATES } from '../sim/factory.js';
import { drawScope, drawSpark, SERIES } from './charts.js';
import { openModal, offerFile, confirmBox, toast } from './modal.js';

const kindTag = (k) => `<span class="tag tag-${k}" title="${esc(MODEL_KINDS[k].hint)}">${MODEL_KINDS[k].label}</span>`;

export function createDock(el, { engine, store, models, ctx }) {
  let tab = 'factory';
  let collapsed = false;
  let logFilter = 'all';
  const hist = { V: [], I: [] };
  let histT = 0;
  let hoverX = null;
  let lastLog = null;

  const TABS = [
    ['factory', 'Mini-factory'],
    ['mhd', 'MHD cell'],
    ['power', 'Shared supply'],
    ['mqtt', 'MQTT log'],
    ['models', 'Models'],
  ];

  function shell() {
    el.innerHTML = `<div class="dock-tabs" role="tablist">${TABS.map(([id, l]) => `<button type="button" role="tab" class="dock-tab" data-tab="${id}" aria-selected="${id === tab}">${l}</button>`).join('')}
      <span class="spacer" style="flex:1"></span>
      <button type="button" class="btn btn-sm btn-ghost" data-run>${engine.running ? 'Pause' : 'Run'}</button>
      <select class="input" data-speed aria-label="Simulation speed" style="width:auto;padding:3px 6px">${[1, 2, 4].map((s) => `<option value="${s}" ${engine.speed === s ? 'selected' : ''}>×${s}</option>`).join('')}</select>
      <button type="button" class="btn btn-sm btn-ghost dock-collapse" data-collapse aria-label="${collapsed ? 'Expand' : 'Collapse'} simulation panel">${collapsed ? '▴' : '▾'}</button></div>
      <div class="dock-body" id="dockBody"></div>`;
    el.classList.toggle('collapsed', collapsed);
    renderTab();
  }

  // ------------------------------------------------------------------ factory
  function factoryTab() {
    const f = models.factory;
    return `<div class="sim-grid">
      <div style="display:grid;gap:12px;min-width:0">
        <div class="badge-line">${kindTag('logic')}<span>v1 sequence replayed in 3D. Inspection decisions are random (15 % rejects): no vision model exists yet.</span></div>
        <div class="sim-controls">
          <button type="button" class="btn btn-sm" data-act="reject">Force a reject</button>
          <button type="button" class="btn btn-sm" data-act="sag">Mains sag to 170 V (5 s)</button>
          <button type="button" class="btn btn-sm" data-act="reset">Reset sequence</button>
          <button type="button" class="btn btn-sm" data-act="view-factory">Show in 3D</button>
        </div>
        <div id="fMissing"></div>
        <div class="kpis">
          ${[['prod', 'Boxes produced'], ['ok', 'Accepted'], ['ko', 'Rejected'], ['park', 'Delivered'], ['q', 'Quality rate']].map(([k, l]) => `<div class="kpi"><span>${l}</span><b data-k="f.${k}">0</b></div>`).join('')}
        </div>
        <div><p class="eyebrow" style="margin-bottom:6px">Ladder program (Arduino Opta) — active rungs</p>
          <div class="rungs">${[['conv', 'Convoyeur'], ['scan', 'Scan caméra'], ['rej', 'Vérin rejet'], ['arm', 'Bras']].map(([k, l]) => `<span class="rung" data-rung="${k}">${l}</span>`).join('')}</div></div>
      </div>
      <div style="display:grid;gap:10px;min-width:0">
        <div><p class="eyebrow" style="margin-bottom:4px">Modules (simulated states)</p>
        <div class="mods">${[['power', 'ESP Power'], ['conv', 'ESP Conv'], ['cam', 'ESP32-CAM'], ['opta', 'Arduino Opta'], ['r1', 'ESP Robot 1'], ['r2', 'ESP Robot 2']]
          .map(([k, l]) => `<div class="mod"><i class="dot" data-mdot="${k}"></i><span>${l}</span><span class="v" data-mod="${k}">—</span></div>`)
          .join('')}</div></div>
        <div class="grid2" style="gap:8px">
          <div class="ro"><div class="k"><span>12 V bus voltage</span>${kindTag('analytical')}</div><div class="v" data-k="bus.V">—</div><canvas class="spark" data-spark="V" aria-label="Bus voltage history"></canvas></div>
          <div class="ro"><div class="k"><span>Bus current</span>${kindTag('logic')}</div><div class="v" data-k="bus.I">—</div><canvas class="spark" data-spark="I" aria-label="Bus current history"></canvas></div>
        </div>
      </div>
    </div>`;
  }

  function updateFactory() {
    const f = models.factory;
    const S = f.S;
    if (!S) return;
    const q = S.stats.ok + S.stats.ko ? `${Math.round((S.stats.ok / (S.stats.ok + S.stats.ko)) * 100)} %` : '—';
    set('f.prod', S.stats.prod);
    set('f.ok', S.stats.ok);
    set('f.ko', S.stats.ko);
    set('f.park', S.stats.park);
    set('f.q', q);
    const miss = el.querySelector('#fMissing');
    if (miss) miss.innerHTML = f.missing.length ? `<div class="note-box warn">Sequence paused: missing component role(s) <b>${f.missing.map(esc).join(', ')}</b>. Undo the deletion or reset the project to restore them.</div>` : '';
    const rung = { conv: S.belt, scan: S.scan, rej: S.ver > 0, arm: S.arm.st !== 'idle' };
    el.querySelectorAll('[data-rung]').forEach((r) => r.classList.toggle('on', !!rung[r.dataset.rung]));
    const V = engine.get('bus.V', 12);
    const I = engine.get('bus.I', 0);
    const mods = {
      power: [V < 11.5 ? 'warn' : 'ok', `${V.toFixed(2)} V · ${I.toFixed(2)} A`],
      conv: [S.belt ? 'ok' : '', S.belt ? 'Running' : 'Stopped'],
      cam: [S.scan ? 'warn' : 'ok', S.scan ? 'Analysing' : 'Standby'],
      opta: ['ok', S.arm.st === 'idle' ? 'Arm idle' : 'Arm active'],
      r1: [S.R[0].st === 'ready' ? 'ok' : 'info', `${ROBOT_STATES[S.R[0].st]} · ${Math.round(S.R[0].bat)} %`],
      r2: [S.R[1].st === 'ready' ? 'ok' : 'info', `${ROBOT_STATES[S.R[1].st]} · ${Math.round(S.R[1].bat)} %`],
    };
    for (const [k, [st, txt]] of Object.entries(mods)) {
      const d = el.querySelector(`[data-mdot="${k}"]`);
      if (d) d.style.background = st === 'ok' ? 'var(--ok)' : st === 'warn' ? 'var(--warn)' : st === 'info' ? 'var(--info)' : 'var(--muted)';
      const v = el.querySelector(`[data-mod="${k}"]`);
      if (v) v.textContent = txt;
    }
    setCls('bus.V', `${V.toFixed(2)} V`, V < 11.5 ? 'bad' : '');
    set('bus.I', `${I.toFixed(2)} A`);
    const dark = ctx.dark();
    const cV = el.querySelector('[data-spark="V"]');
    if (cV) drawSpark(cV, hist.V, { lo: 9, hi: 13, color: SERIES[dark ? 'dark' : 'light'][0], ref: 11.5 });
    const cI = el.querySelector('[data-spark="I"]');
    if (cI) drawSpark(cI, hist.I, { lo: 0, hi: 10, color: SERIES[dark ? 'dark' : 'light'][1], ref: 5 });
  }

  // ------------------------------------------------------------------ MHD
  function mhdTab() {
    const m = models.mhd;
    const p = m.p;
    return `<div class="sim-grid">
      <div style="display:grid;gap:12px;min-width:0">
        <div class="ctls">
          <label class="check"><input type="checkbox" data-mhd="running" ${p.running ? 'checked' : ''}> Electrolysis ON</label>
          <label class="check"><input type="checkbox" data-mhd="magnets" ${p.magnets ? 'checked' : ''}> Magnets in place</label>
          <div class="ctl"><label for="mhdI">Current setpoint <b data-k="m.Iset">${p.I.toFixed(1)} A</b></label><input id="mhdI" type="range" min="0.5" max="6" step="0.1" value="${p.I}" data-mhd="I"></div>
          <div class="ctl"><label for="mhdB">Assumed field B <b data-k="m.Bset">${p.B.toFixed(2)} T</b></label><input id="mhdB" type="range" min="0" max="0.5" step="0.01" value="${p.B}" data-mhd="B"></div>
          <div class="ctl"><label for="mhdA">Electrode area (assumed)</label><div class="row" style="flex-wrap:nowrap"><input id="mhdA" class="input num" type="number" min="1" max="500" step="1" value="${p.area}" data-mhd="area" style="width:90px"><span class="muted">cm²</span></div></div>
          <div class="ctl"><label>&nbsp;</label><button type="button" class="btn btn-sm" data-act="h2reset">Reset H₂ volume</button></div>
        </div>
        <div class="readouts">
          <div class="ro"><div class="k"><span>Theoretical H₂</span>${kindTag('analytical')}</div><div class="v" data-k="m.h2">—</div></div>
          <div class="ro"><div class="k"><span>Theoretical O₂</span>${kindTag('analytical')}</div><div class="v" data-k="m.o2">—</div></div>
          <div class="ro"><div class="k"><span>H₂ since reset</span>${kindTag('analytical')}</div><div class="v" data-k="m.vol">—</div></div>
          <div class="ro"><div class="k"><span>Current density J</span>${kindTag('analytical')}</div><div class="v" data-k="m.J">—</div></div>
          <div class="ro"><div class="k"><span>|f| = J·B</span>${kindTag('analytical')}</div><div class="v" data-k="m.f">—</div></div>
          <div class="ro"><div class="k"><span>Cell voltage U</span>${kindTag('measured')}</div><div class="v na">Not modelled · measure it</div></div>
        </div>
        <p style="margin:0;font-size:12.5px" class="muted">H₂ = I·t / 2F → ${H2_ML_MIN_PER_A.toFixed(2)} mL/min per ampere (ideal gas, 25 °C, 1 atm, 100 % faradaic efficiency). It is an upper bound. Reference voltages: reversible ${E_REV} V, thermoneutral ${E_TN} V.</p>
        <label class="check"><input type="checkbox" data-mhd="hypothesis" ${p.hypothesis ? 'checked' : ''}> Show the MHD hypothesis (stirring, faster bubble release)</label>
        <div class="note-box hyp" ${p.hypothesis ? '' : 'hidden'} data-hypnote><b>Hypothesis, not a result.</b> The arrows and faster bubble release illustrate what the club wants to test. The size of the effect, and whether it changes efficiency at all, are unknown until the ON/OFF test protocol is run.</div>
        <div id="mhdBusNote"></div>
      </div>
      <div style="display:grid;gap:10px;min-width:0;align-content:start">
        <div class="card-head" style="margin:0"><div><p class="eyebrow">Test log</p><h3 style="font-size:15px">Measured runs ${kindTag('measured')}</h3></div>
          <div class="row"><button type="button" class="btn btn-sm btn-primary" data-act="addmeas">＋ Add run</button><button type="button" class="btn btn-sm" data-act="csv">Export CSV</button></div></div>
        <div id="measBody"></div>
      </div>
    </div>`;
  }

  function measurementsHtml() {
    const rows = store.p.measurements;
    if (!rows.length) {
      return `<div class="empty">No measurements yet.<br>After each test run (constant current, magnets ON or OFF), add the measured voltage, temperature and gas volume. The comparison below is computed only from these entries.</div>`;
    }
    const derived = rows.map((r) => {
      const U = Number(r.U);
      const I = Number(r.I);
      const t = Number(r.duration);
      const V = Number(r.volume);
      const theo = t > 0 ? ((I * t) / (2 * FARADAY)) * VM_25C * 1000 : NaN;
      return {
        ...r,
        effV: U > 0 ? (E_TN / U) * 100 : NaN,
        eFar: V > 0 && theo > 0 ? (V / theo) * 100 : NaN,
        ePerMl: V > 0 && t > 0 && U > 0 ? (U * I * t) / V : NaN,
      };
    });
    // comparison per current (rounded 0.1 A)
    const groups = {};
    for (const r of derived) {
      const k = Number(r.I).toFixed(1);
      groups[k] ||= { on: [], off: [] };
      if (Number(r.U) > 0) groups[k][r.magnets === 'on' ? 'on' : 'off'].push(Number(r.U));
    }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const sd = (a) => (a.length > 1 ? Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / (a.length - 1)) : NaN);
    const comp = Object.entries(groups)
      .filter(([, g]) => g.on.length && g.off.length)
      .map(([I, g]) => {
        const d = mean(g.on) - mean(g.off);
        const enough = g.on.length >= 3 && g.off.length >= 3;
        return `<tr><td>${I} A</td><td>${mean(g.off).toFixed(3)} (n=${g.off.length}${g.off.length > 1 ? `, sd ${sd(g.off).toFixed(3)}` : ''})</td><td>${mean(g.on).toFixed(3)} (n=${g.on.length}${g.on.length > 1 ? `, sd ${sd(g.on).toFixed(3)}` : ''})</td><td>${d >= 0 ? '+' : ''}${d.toFixed(3)} V (${((d / mean(g.off)) * 100).toFixed(1)} %)</td><td>${enough ? 'Compare with uncertainty' : '<span style="color:var(--warn)">Too few runs (need ≥ 3 each)</span>'}</td></tr>`;
      })
      .join('');
    return `<div class="table-scroll"><table class="meas-table"><thead><tr><th>Date</th><th>I (A)</th><th>Magnets</th><th>U (V)</th><th>T (°C)</th><th>H₂ (mL)</th><th>t (s)</th><th>U-eff.</th><th>Faradaic</th><th>J/mL</th><th></th></tr></thead><tbody>
      ${derived
        .map(
          (r) => `<tr><td>${esc(r.date)}</td><td>${fmtNum(+r.I, 2)}</td><td>${r.magnets === 'on' ? 'ON' : 'OFF'}</td><td>${fmtNum(+r.U, 3)}</td><td>${fmtNum(+r.T, 1)}</td><td>${fmtNum(+r.volume, 1)}</td><td>${fmtNum(+r.duration, 0)}</td><td>${Number.isFinite(r.effV) ? r.effV.toFixed(0) + ' %' : '—'}</td><td>${Number.isFinite(r.eFar) ? r.eFar.toFixed(0) + ' %' : '—'}</td><td>${Number.isFinite(r.ePerMl) ? r.ePerMl.toFixed(1) : '—'}</td><td><button type="button" class="btn btn-ghost btn-sm" data-delmeas="${esc(r.id)}" aria-label="Delete run">✕</button></td></tr>`,
        )
        .join('')}</tbody></table></div>
      <p class="muted" style="font-size:12px;margin:0">U-eff. = 1.48 V / U (HHV basis). Faradaic = measured H₂ / Faraday volume. J/mL = U·I·t / volume.</p>
      ${comp ? `<p class="eyebrow">Magnets OFF vs ON at equal current (mean cell voltage)</p><div class="table-scroll"><table class="meas-table"><thead><tr><th>I</th><th>OFF</th><th>ON</th><th>ON − OFF</th><th>Status</th></tr></thead><tbody>${comp}</tbody></table></div><p class="muted" style="font-size:12px;margin:0">A lower U at the same current would mean less energy per mL of H₂. Conclude only if the difference exceeds the measurement uncertainty and temperature is comparable.</p>` : '<p class="muted" style="font-size:12px;margin:0">Add runs with magnets ON and OFF at the same current to see a comparison.</p>'}`;
  }

  function addMeasurement() {
    const m = models.mhd.p;
    openModal({
      title: 'Add a measured run',
      body: `<p class="muted" style="margin:0">Enter values read on real instruments. Leave a field empty if it was not measured.</p>
        <div class="grid2">
          <label class="field"><span>Date</span><input class="input" type="date" id="ms-date" value="${todayISO()}"></label>
          <label class="field"><span>Magnets</span><select class="input" id="ms-mag"><option value="off">OFF (removed)</option><option value="on" ${m.magnets ? 'selected' : ''}>ON (in place)</option></select></label>
          <label class="field"><span>Current I (A)</span><input class="input" type="number" step="0.01" id="ms-I" value="${m.I}"></label>
          <label class="field"><span>Measured cell voltage U (V)</span><input class="input" type="number" step="0.001" id="ms-U" placeholder="e.g. 2.150"></label>
          <label class="field"><span>Electrolyte temperature (°C)</span><input class="input" type="number" step="0.1" id="ms-T"></label>
          <label class="field"><span>Measured field B (T, optional)</span><input class="input" type="number" step="0.001" id="ms-B"></label>
          <label class="field"><span>H₂ volume collected (mL)</span><input class="input" type="number" step="0.1" id="ms-V"></label>
          <label class="field"><span>Duration (s)</span><input class="input" type="number" step="1" id="ms-t"></label>
        </div>
        <label class="field"><span>Notes (electrolyte, electrodes, conditions)</span><textarea class="input" id="ms-n" rows="2"></textarea></label>`,
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save run',
          kind: 'primary',
          onClick: (close, root) => {
            const v = (id) => root.querySelector(id).value;
            if (!(Number(v('#ms-I')) > 0)) {
              toast('Enter the current in amperes');
              return false;
            }
            store.update((p) => p.measurements.push({ id: uid('run'), date: v('#ms-date'), magnets: v('#ms-mag'), I: v('#ms-I'), U: v('#ms-U'), T: v('#ms-T'), B: v('#ms-B'), volume: v('#ms-V'), duration: v('#ms-t'), notes: v('#ms-n') }), { kind: 'org' });
            toast('Run saved');
          },
        },
      ],
    });
  }

  function updateMhd() {
    const m = models.mhd;
    const o = m.out;
    if (!o) return;
    set('m.h2', `${fmtNum(o.h2, 1)} mL/min`);
    set('m.o2', `${fmtNum(o.o2, 1)} mL/min`);
    set('m.vol', `${fmtNum(o.vol, 1)} mL`);
    set('m.J', `${fmtNum(o.J, 0)} A/m²`);
    set('m.f', m.p.magnets ? `${fmtNum(o.f, 0)} N/m³` : '0 (magnets off)');
    const note = el.querySelector('#mhdBusNote');
    if (note) {
      const bad = engine.get('bus.V', 12) < 11.5;
      const html = bad ? '<div class="note-box warn">Shared 12 V bus is below 11.5 V (analytical model). Check the load budget: the factory and the MHD cell draw from the same supply.</div>' : '';
      if (note.innerHTML !== html) note.innerHTML = html;
    }
  }

  // ------------------------------------------------------------------ power
  function powerTab() {
    const pm = models.power;
    return `<div class="sim-grid">
      <div style="display:grid;gap:12px;min-width:0">
        <div class="badge-line">${kindTag('analytical')}<span>Ideal chain from v1: 220:15 V transformer, 2 × 0.7 V bridge, 10 000 µF, regulator dropout 2.5 V. Design estimate, not measured.</span></div>
        <div class="ctls">
          <div class="ctl"><label for="mainsV">Mains voltage <b data-k="p.Mset">${pm.mains} V</b></label><input id="mainsV" type="range" min="160" max="250" step="1" value="${pm.mains}" data-pwr="mains"></div>
          <label class="check"><input type="checkbox" data-pwr="countMhd" ${pm.countMhd ? 'checked' : ''}> Include MHD cell current in the bus load</label>
          <div class="ctl"><label>&nbsp;</label><button type="button" class="btn btn-sm" data-act="sag">Mains sag to 170 V (5 s)</button></div>
        </div>
        <div class="readouts">
          ${[['vs', 'Secondary (RMS)'], ['vm', 'Rectified peak'], ['dv', 'Ripple ΔV'], ['vmin', 'Minimum before regulator'], ['vo', '12 V bus output'], ['pd', 'Regulator dissipation'], ['I', 'Total load'], ['iMax', 'Load before dropout']]
            .map(([k, l]) => `<div class="ro"><div class="k"><span>${l}</span></div><div class="v" data-k="p.${k}">—</div></div>`)
            .join('')}
        </div>
        <div><p class="eyebrow" style="margin-bottom:6px">Shared bus budget</p><div id="budget"></div></div>
      </div>
      <div style="display:grid;gap:10px;min-width:0;align-content:start">
        <div class="scope-wrap"><p class="eyebrow">Mains, 2 periods (slowed down)</p><canvas class="scope" data-scope="mains" style="height:96px" aria-label="Mains voltage waveform"></canvas></div>
        <div class="scope-wrap"><p class="eyebrow">Conversion stages</p><canvas class="scope" data-scope="dc" aria-label="Secondary, rectified, filtered and regulated voltage waveforms"></canvas>
        <div class="scope-legend" id="scopeLegend"></div></div>
      </div>
    </div>`;
  }

  function updatePower() {
    const pm = models.power;
    const P = pm.P;
    if (!P) return;
    set('p.vs', `${P.vs.toFixed(1)} V`);
    set('p.vm', `${P.vm.toFixed(1)} V`);
    set('p.dv', `${P.dv.toFixed(2)} V`);
    setCls('p.vmin', `${P.vmin.toFixed(1)} V`, P.vmin < 14.5 ? 'warn' : '');
    setCls('p.vo', `${P.vo.toFixed(2)} V`, P.vo < 11.5 ? 'bad' : '');
    setCls('p.pd', `${P.pd.toFixed(1)} W`, P.pd > 20 ? 'warn' : '');
    setCls('p.I', `${P.I.toFixed(2)} A`, P.I > P.ratedA ? 'bad' : '');
    set('p.iMax', `${P.iMax.toFixed(2)} A`);
    const b = el.querySelector('#budget');
    if (b) {
      const iF = engine.get('factory.load', 0);
      const iM = pm.countMhd ? engine.get('mhd.busLoad', 0) : 0;
      const scale = Math.max(8, P.iMax + 1, iF + iM + 0.5);
      const pct = (v) => `${Math.min(100, (v / scale) * 100).toFixed(1)}%`;
      const dark = ctx.dark();
      const c = SERIES[dark ? 'dark' : 'light'];
      b.innerHTML = `<div style="position:relative;height:22px;background:var(--surface-3);border-radius:4px;overflow:visible">
          <div style="position:absolute;left:0;top:0;bottom:0;width:${pct(iF)};background:${c[0]};border-radius:4px 0 0 4px"></div>
          <div style="position:absolute;left:calc(${pct(iF)} + 2px);top:0;bottom:0;width:${pct(iM)};background:${c[1]};border-radius:0 4px 4px 0"></div>
          <div title="Dropout limit" style="position:absolute;left:${pct(P.iMax)};top:-4px;bottom:-4px;border-left:2px dashed var(--crit)"></div>
          <div title="LM338 rating" style="position:absolute;left:${pct(P.ratedA)};top:-4px;bottom:-4px;border-left:2px solid var(--fg-2)"></div>
        </div>
        <div class="stack-legend"><span><i style="background:${c[0]}"></i>Factory ${iF.toFixed(2)} A (v1 load profile)</span><span><i style="background:${c[1]}"></i>MHD ${iM.toFixed(2)} A</span><span><i style="border-left:2px dashed var(--crit);width:0;height:12px;border-radius:0"></i>Dropout ${P.iMax.toFixed(1)} A</span><span><i style="border-left:2px solid var(--fg-2);width:0;height:12px;border-radius:0"></i>Regulator rating ${P.ratedA} A</span></div>`;
    }
    drawScopes();
  }

  function drawScopes() {
    const P = models.power.P;
    const ph = ((engine.t * 0.35) % 1) * 0.02;
    const W = waveforms(P, 220, ph);
    const dark = ctx.dark();
    const c = SERIES[dark ? 'dark' : 'light'];
    const cm = el.querySelector('[data-scope="mains"]');
    if (cm) drawScope(cm, { series: [{ name: 'Mains', values: W.mains, color: c[0] }], lo: -360, hi: 360, unit: 'V', hoverX });
    const cd = el.querySelector('[data-scope="dc"]');
    if (cd) {
      drawScope(cd, {
        series: [
          { name: 'Secondary', values: W.secondary, color: c[0] },
          { name: 'Rectified', values: W.rectified, color: c[1] },
          { name: 'Filtered', values: W.filtered, color: c[2] },
          { name: 'Regulated', values: W.regulated, color: c[3] },
        ],
        lo: -30,
        hi: 30,
        unit: 'V',
        hoverX,
      });
    }
    const lg = el.querySelector('#scopeLegend');
    if (lg && !lg.dataset.done) {
      lg.dataset.done = '1';
      lg.innerHTML = ['Secondary (15 V AC)', 'Rectified (bridge)', 'Filtered (C1)', 'Regulated (12 V)'].map((n, i) => `<span><i style="background:${c[i]}"></i>${n}</span>`).join('');
    }
  }

  // ------------------------------------------------------------------ MQTT & models
  function mqttTab() {
    return `<div style="display:grid;gap:8px">
      <div class="row"><div class="badge-line">${kindTag('logic')}<span>Simulated messages using the v1 topic names (usine/…). No broker is connected yet.</span></div><span class="spacer"></span>
      <div class="seg" role="group" aria-label="Filter messages">${[['all', 'All'], ['factory', 'Mini-factory'], ['mhd', 'MHD cell']].map(([k, l]) => `<button type="button" class="seg-btn" data-logf="${k}" aria-pressed="${logFilter === k}">${l}</button>`).join('')}</div></div>
      <ul class="log" id="mqttLog"></ul></div>`;
  }
  function updateMqtt() {
    const ul = el.querySelector('#mqttLog');
    if (!ul || engine.log[0] === lastLog) return;
    lastLog = engine.log[0];
    const rows = engine.log.filter((m) => logFilter === 'all' || m.system === logFilter).slice(0, 50);
    ul.innerHTML = rows
      .map((m) => {
        const mm = Math.floor(m.t / 60);
        const ss = String(Math.floor(m.t % 60)).padStart(2, '0');
        return `<li class="${esc(m.system || '')}"><span class="t">${mm}:${ss}</span><b>${esc(m.topic)}</b><code>${esc(m.payload)}</code></li>`;
      })
      .join('');
  }

  function modelsTab() {
    return `<div style="display:grid;gap:12px">
      <p style="margin:0;color:var(--fg-2)">Registered simulation models. Each one declares its class, so every value in the interface can be traced to how it was produced. Physical models can replace any of them later (see the technical report, section "Simulation architecture").</p>
      <div class="grid2">${[...engine.models.values()]
        .map(
          (m) => `<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(m.name)}</b>${kindTag(m.kind)}</div><p class="muted" style="margin:6px 0;font-size:12.5px">${esc(m.description)}</p><ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--fg-2)">${(m.assumptions || []).map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div>`,
        )
        .join('')}
        <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>Measurement log (MHD)</b>${kindTag('measured')}</div><p class="muted" style="margin:6px 0;font-size:12.5px">Values typed in from real tests. Derived figures (voltage efficiency, faradaic efficiency, energy per mL) are computed only from these entries.</p></div>
        <div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b>Validated models</b>${kindTag('validated')}</div><p class="muted" style="margin:6px 0;font-size:12.5px">None yet. A model becomes validated after it has been compared with measurements and its error is documented.</p></div>
      </div></div>`;
  }

  // ------------------------------------------------------------------ helpers
  function set(k, v) {
    const n = el.querySelector(`[data-k="${k}"]`);
    if (n && n.textContent !== String(v)) n.textContent = v;
  }
  function setCls(k, v, cls) {
    const n = el.querySelector(`[data-k="${k}"]`);
    if (!n) return;
    if (n.textContent !== String(v)) n.textContent = v;
    n.className = `v ${cls}`;
  }

  function renderTab() {
    const body = el.querySelector('#dockBody');
    if (!body) return;
    el.querySelectorAll('.dock-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    body.innerHTML = { factory: factoryTab, mhd: mhdTab, power: powerTab, mqtt: mqttTab, models: modelsTab }[tab]();
    lastLog = null;
    if (tab === 'mhd') {
      const mb = el.querySelector('#measBody');
      if (mb) mb.innerHTML = measurementsHtml();
    }
    update(true);
  }

  let upT = 0;
  function update(force = false) {
    histT += 1 / 60;
    if (histT > 0.25) {
      histT = 0;
      hist.V.push(engine.get('bus.V', 12));
      hist.I.push(engine.get('bus.I', 0));
      if (hist.V.length > 120) hist.V.shift();
      if (hist.I.length > 120) hist.I.shift();
    }
    const now = performance.now();
    if (!force && now - upT < 180) return;
    upT = now;
    if (collapsed && !force) return;
    if (tab === 'factory') updateFactory();
    else if (tab === 'mhd') updateMhd();
    else if (tab === 'power') updatePower();
    else if (tab === 'mqtt') updateMqtt();
  }

  // ------------------------------------------------------------------ events
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) {
      tab = b.dataset.tab;
      if (collapsed) {
        collapsed = false;
        shell();
      } else renderTab();
      ctx.onTab?.(tab);
      return;
    }
    if (b.hasAttribute('data-collapse')) {
      collapsed = !collapsed;
      shell();
      ctx.resized();
      return;
    }
    if (b.hasAttribute('data-run')) {
      engine.running = !engine.running;
      b.textContent = engine.running ? 'Pause' : 'Run';
      return;
    }
    if (b.dataset.logf) {
      logFilter = b.dataset.logf;
      renderTab();
      return;
    }
    if (b.dataset.delmeas) {
      if (await confirmBox('Delete run', 'Delete this measured run?', 'Delete')) store.update((p) => (p.measurements = p.measurements.filter((r) => r.id !== b.dataset.delmeas)), { kind: 'org' });
      return;
    }
    const act = b.dataset.act;
    if (act === 'reject') models.factory.forceReject();
    else if (act === 'sag') {
      models.power.fault(5);
      engine.mqtt('usine/power', { secteur: 170, etat: 'chute' }, { system: 'factory', to: 'esp-power' });
      toast('Mains sag: 170 V for 5 s');
    } else if (act === 'reset') {
      models.factory.reset(engine);
      toast('Factory sequence reset');
    } else if (act === 'view-factory') ctx.view('factory');
    else if (act === 'h2reset') models.mhd.vol = 0;
    else if (act === 'addmeas') addMeasurement();
    else if (act === 'csv') {
      const rows = store.p.measurements;
      const head = 'date,magnets,current_A,voltage_V,temperature_C,field_T,h2_volume_mL,duration_s,notes';
      const csv = [head, ...rows.map((r) => [r.date, r.magnets, r.I, r.U, r.T, r.B, r.volume, r.duration, `"${String(r.notes || '').replace(/"/g, '""')}"`].join(','))].join('\n');
      offerFile('mhd-measurements.csv', csv, 'text/csv');
    }
  });
  el.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.mhd) {
      const p = models.mhd.p;
      const k = t.dataset.mhd;
      if (t.type === 'checkbox') p[k] = t.checked;
      else p[k] = Math.max(k === 'area' ? 1 : 0, Number(t.value) || 0);
      if (k === 'I') set('m.Iset', `${p.I.toFixed(1)} A`);
      if (k === 'B') set('m.Bset', `${p.B.toFixed(2)} T`);
      if (k === 'hypothesis') el.querySelector('[data-hypnote]').hidden = !p.hypothesis;
    }
    if (t.dataset.pwr) {
      const pm = models.power;
      if (t.type === 'checkbox') pm[t.dataset.pwr] = t.checked;
      else {
        pm.mains = Number(t.value);
        set('p.Mset', `${pm.mains} V`);
      }
    }
  });
  el.addEventListener('change', (e) => {
    if (e.target.dataset.speed) engine.speed = Number(e.target.value);
  });
  el.addEventListener('pointermove', (e) => {
    const c = e.target.closest('canvas.scope');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const x = (e.clientX - r.left - 40) / (r.width - 40 - 92);
    hoverX = x >= 0 && x <= 1 ? x : null;
  });
  el.addEventListener('pointerleave', () => (hoverX = null), true);

  store.on('change', (ev) => {
    if (tab === 'mhd' && (ev.kind === 'org' || ev.kind === 'all')) {
      const mb = el.querySelector('#measBody');
      if (mb) mb.innerHTML = measurementsHtml();
    }
  });

  shell();
  return {
    update,
    setTab(t) {
      tab = t;
      collapsed = false;
      shell();
    },
    get tab() {
      return tab;
    },
    refresh: renderTab,
  };
}
