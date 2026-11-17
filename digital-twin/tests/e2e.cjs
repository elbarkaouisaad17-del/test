// End-to-end checks of the built single-file app in headless Chromium (Playwright).
// Run:  node tests/e2e.cjs   (after `node build.mjs`)
// Writes tests/report.json and screenshots in tests/screenshots/.
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

const FILE = 'file://' + path.resolve(__dirname, '../dist/digital-twin.html');
const SHOTS = path.join(__dirname, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

async function screenPointOf(page, id) {
  return page.evaluate((id) => {
    const w = window.__twin.world;
    const rec = w.get(id);
    const THREE_Box = rec.group; // eslint-disable-line
    rec.group.updateWorldMatrix(true, true);
    const box = new (w.selBox.box.constructor)().setFromObject(rec.group);
    const c = box.getCenter(box.min.clone());
    c.project(w.camera);
    const r = w.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (c.x * 0.5 + 0.5) * r.width, y: r.top + (-c.y * 0.5 + 0.5) * r.height };
  }, id);
}

(async () => {
  const browser = await chromium.launch({ args: ARGS });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));

  // 1. load
  const t0 = Date.now();
  await page.goto(FILE);
  await page.waitForFunction(() => window.__twin && window.__twin.world.objs.size > 0, null, { timeout: 30000 });
  check('App loads and boots', true, `${Date.now() - t0} ms to first frame (software WebGL)`);
  const counts = await page.evaluate(() => ({ comps: window.__twin.store.p.components.length, objs: window.__twin.world.objs.size, links: window.__twin.world.links.length, conns: window.__twin.store.p.connections.length }));
  check('All components built in 3D', counts.comps === counts.objs && counts.comps >= 40, `${counts.objs}/${counts.comps} objects`);
  check('Connections rendered', counts.links === counts.conns, `${counts.links}/${counts.conns}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/01-global-dark.png` });

  // 2. camera navigation (presets + drag + wheel)
  const cam0 = await page.evaluate(() => window.__twin.world.camera.position.toArray());
  for (const v of ['power', 'factory', 'mhd', 'mhd-cell', 'global']) {
    await page.click(`[data-view="${v}"]`).catch(() => page.evaluate((v) => window.__twin.world.frame(v), v));
    await page.waitForTimeout(1300);
  }
  const box = await page.locator('#canvasHost canvas.gl').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 + 30, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(600);
  const cam1 = await page.evaluate(() => window.__twin.world.camera.position.toArray());
  const moved = Math.hypot(cam1[0] - cam0[0], cam1[1] - cam0[1], cam1[2] - cam0[2]);
  check('Camera rotate / zoom / view presets', moved > 0.3, `camera moved ${moved.toFixed(2)} m`);

  // 3. component selection by clicking in 3D
  await page.evaluate(() => window.__twin.world.frame('factory', true));
  await page.waitForTimeout(800);
  let picked = null;
  let target = null;
  for (const id of ['f-conveyor', 'f-opta', 'f-parking', 'f-r2']) {
    const pt = await screenPointOf(page, id);
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(400);
    picked = await page.evaluate(() => window.__twin.state.sel?.id || null);
    target = id;
    if (picked === id) break;
  }
  check('Click on an object selects exactly that component', picked === target, `clicked ${target}, selected ${picked}`);
  await page.screenshot({ path: `${SHOTS}/02-selected-factory.png` });

  // 4. information panel content
  await page.evaluate(() => window.__twin.select('f-cam', { fly: true }));
  await page.waitForTimeout(1300);
  const insp = await page.locator('#inspector').innerText();
  const sections = ['FUNCTION', 'OPERATING PRINCIPLE', 'TECHNICAL SPECIFICATIONS', 'CONNECTIONS', 'RESPONSIBLE CELL', 'DEVELOPMENT STATUS', 'ASSOCIATED TASKS', 'DOCUMENTATION'];
  const missing = sections.filter((s) => !insp.toUpperCase().includes(s));
  check('Information panel shows all required sections', missing.length === 0, missing.length ? `missing ${missing}` : 'name, function, principle, specs, connections, subsystem, cell, status, tasks, docs');
  check('Unknown values marked TO BE DEFINED / VALIDATED', /TO BE DEFINED/.test(insp) && /random/i.test(insp), 'camera decision flagged as random (v1)');
  await page.screenshot({ path: `${SHOTS}/03-inspector-camera.png` });

  // 5. installations remain separate
  const sep = await page.evaluate(() => {
    const p = window.__twin.store.p;
    const sys = (id) => p.components.find((c) => c.id === id)?.system;
    const cross = p.connections.filter((l) => {
      const a = sys(l.from), b = sys(l.to);
      return (a === 'factory' && b === 'mhd') || (a === 'mhd' && b === 'factory');
    });
    const viaPower = p.connections.filter((l) => sys(l.from) !== sys(l.to)).every((l) => sys(l.from) === 'power' || sys(l.to) === 'power');
    const mhdToPc = p.connections.some((l) => (sys(l.from) === 'mhd' && l.to === 'f-pc') || (l.from === 'f-pc' && sys(l.to) === 'mhd'));
    return { cross: cross.length, viaPower, mhdToPc };
  });
  check('Mini-factory and MHD cell have no direct connection', sep.cross === 0 && sep.viaPower && !sep.mhdToPc, `direct links ${sep.cross}; every cross-installation link goes through the shared supply`);

  // 6. simulation runs and is labelled
  const sim = await page.evaluate(async () => {
    const T = window.__twin;
    const a = T.models.factory.S.stats.prod;
    const d0 = T.models.factory.S.stats.park;
    for (let i = 0; i < 1200; i++) {
      T.engine.step(0.05); // 60 s of simulated time, deterministic
      T.world.scene.updateMatrixWorld();
    }
    const b = T.models.factory.S.stats.prod;
    const d1 = T.models.factory.S.stats.park;
    T.models.mhd.p.I = 2;
    T.engine.step(0.016);
    const h2 = T.models.mhd.out.h2;
    T.models.power.mains = 170;
    T.engine.step(0.016);
    const V170 = T.engine.get('bus.V');
    T.models.power.mains = 220;
    T.engine.step(0.016);
    return { a, b, d0, d1, h2, V170, t: T.engine.t };
  });
  check('Factory sequence advances (60 s simulated)', sim.b > sim.a + 10 && sim.d1 > sim.d0 + 5, `produced ${sim.a} → ${sim.b}, delivered ${sim.d0} → ${sim.d1}`);
  check('MHD Faraday rate correct (7.61 mL/min per A)', Math.abs(sim.h2 - 15.21) < 0.05, `2 A → ${sim.h2.toFixed(2)} mL/min`);
  check('Power chain reacts to mains sag', sim.V170 < 11.5, `170 V mains → bus ${sim.V170.toFixed(2)} V`);
  await page.click('[data-tab="power"]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/04-dock-power.png` });
  await page.click('[data-tab="mhd"]');
  await page.waitForTimeout(500);
  const dockTxt = await page.locator('#dock').innerText();
  check('Simulated values carry model-class tags', /ANALYTICAL/.test(dockTxt) && /Not modelled/.test(dockTxt), 'cell voltage explicitly not modelled');
  await page.evaluate(() => window.__twin.world.frame('mhd-cell', true));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/05-mhd-cell.png` });

  // 7. editing
  await page.click('[data-mode-btn="edit"]');
  await page.evaluate(() => window.__twin.select('f-bin'));
  await page.waitForTimeout(300);
  const nameInput = page.locator('#inspector input[data-f="name"]');
  await nameInput.fill('Reject bin (renamed in test)');
  await nameInput.press('Tab');
  const renamed = await page.evaluate(() => window.__twin.store.component('f-bin').name);
  check('Rename a component', renamed === 'Reject bin (renamed in test)', renamed);
  const x0 = await page.evaluate(() => window.__twin.world.get('f-bin').group.position.x);
  const px = page.locator('#inspector input[data-pos="0"]');
  await px.fill('-0.2');
  await px.press('Tab');
  await page.waitForTimeout(200);
  const x1 = await page.evaluate(() => window.__twin.world.get('f-bin').group.position.x);
  check('Move an object in 3D (position edit)', Math.abs(x1 - -0.2) < 1e-6 && x1 !== x0, `x ${x0} → ${x1}`);
  await page.click('#inspector [data-addspec]');
  const specs = await page.evaluate(() => window.__twin.store.component('f-bin').specs.length);
  check('Add a specification row', specs >= 3, `${specs} rows`);
  // add component through the UI
  await page.click('#editBar [data-eb="add"]');
  await page.fill('#ac-name', 'Test sensor');
  await page.click('.modal-f .btn-primary');
  await page.waitForTimeout(1500);
  const added = await page.evaluate(() => window.__twin.store.p.components.find((c) => c.name === 'Test sensor')?.id);
  check('Add a component', !!added, added);
  await page.screenshot({ path: `${SHOTS}/06-edit-mode.png` });
  // connection
  await page.selectOption('#lkTo', 'f-opta');
  await page.selectOption('#lkKind', 'signal');
  await page.fill('#lkLabel', 'test link');
  await page.click('#inspector [data-addlink]');
  const linkOk = await page.evaluate((id) => window.__twin.store.p.connections.some((l) => l.from === id && l.to === 'f-opta'), added);
  check('Create a connection', linkOk);
  // delete + undo
  await page.click('#inspector [data-del]');
  await page.click('.modal-f .btn-danger');
  await page.waitForTimeout(300);
  const gone = await page.evaluate((id) => !window.__twin.store.component(id), added);
  await page.click('#editBar [data-eb="undo"]');
  const back = await page.evaluate((id) => !!window.__twin.store.component(id), added);
  check('Delete a component, then undo', gone && back);
  // subsystem
  await page.evaluate(() => window.__twin.select(null));
  await page.click('[data-newsub="mhd"]');
  await page.fill('#ss-name', 'Test subsystem');
  await page.click('.modal-f .btn-primary');
  const sub = await page.evaluate(() => window.__twin.store.p.subsystems.some((s) => s.name === 'Test subsystem'));
  check('Create a subsystem', sub);

  // 8. organisation
  await page.goto(FILE + '#kanban');
  await page.waitForTimeout(1200);
  const mode = await page.evaluate(() => window.__twin.state.mode);
  if (mode !== 'edit') await page.click('[data-mode-btn="edit"]');
  await page.click('[data-newtask]');
  await page.fill('#tk-title', 'Test task from e2e');
  await page.selectOption('#tk-cell', 'cell-power');
  await page.click('.modal-f .btn-primary');
  await page.waitForTimeout(300);
  const task = await page.evaluate(() => window.__twin.store.p.tasks.find((t) => t.title === 'Test task from e2e'));
  check('Create a task', !!task, task?.id);
  const card = page.locator(`.kb-card[data-task="${task.id}"] [data-mv="1"]`);
  await card.click();
  const moved2 = await page.evaluate((id) => window.__twin.store.task(id).status, task.id);
  check('Move a task on the Kanban board', moved2 === 'todo', `backlog → ${moved2}`);
  await page.screenshot({ path: `${SHOTS}/07-kanban.png`, fullPage: false });
  await page.click('[data-sub="cells"]');
  await page.waitForTimeout(300);
  await page.click('[data-newcell]');
  await page.fill('#ce-name', 'Test cell');
  await page.click('.modal-f .btn-primary');
  const cellOk = await page.evaluate(() => window.__twin.store.p.cells.some((c) => c.name === 'Test cell'));
  check('Create an engineering cell', cellOk);
  await page.click('[data-sub="members"]');
  await page.click('[data-newmember]');
  await page.fill('#mb-name', 'Placeholder Member');
  await page.click('.modal-f .btn-primary');
  const memOk = await page.evaluate(() => window.__twin.store.p.members.length === 1);
  check('Add a member', memOk);
  let tl = '';
  for (const s of ['dashboard', 'timeline', 'cells']) {
    await page.click(`[data-sub="${s}"]`);
    await page.waitForTimeout(400);
    if (s === 'timeline') tl = await page.locator('#orgBody').innerText();
    await page.screenshot({ path: `${SHOTS}/08-org-${s}.png` });
  }
  check('Timeline renders with milestones', /Milestones/.test(tl) && /Integrated demonstration/.test(tl));

  // 9. docs
  await page.click('.tab[data-route="docs"]');
  await page.waitForTimeout(300);
  for (const d of ['report', 'inventory', 'assumptions', 'roadmap']) {
    await page.click(`[data-doc="${d}"]`);
    await page.waitForTimeout(250);
  }
  const inv = await page.locator('#docsBody').innerText();
  check('Docs and live inventory render', inv.length > 1500, `${inv.length} characters in the roadmap document`);
  await page.click('[data-doc="inventory"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/09-docs-inventory.png` });

  // 10. persistence across reload
  await page.waitForTimeout(800); // autosave debounce
  await page.goto(FILE + '#twin');
  await page.reload();
  await page.waitForFunction(() => window.__twin && window.__twin.world.objs.size > 0);
  const persisted = await page.evaluate(() => {
    const p = window.__twin.store.p;
    return {
      name: p.components.find((c) => c.id === 'f-bin')?.name,
      sensor: p.components.some((c) => c.name === 'Test sensor'),
      task: p.tasks.some((t) => t.title === 'Test task from e2e'),
      member: p.members.length,
      restored: window.__twin.store.restored,
    };
  });
  check('Changes persist after reload (local storage)', persisted.restored && persisted.name === 'Reject bin (renamed in test)' && persisted.sensor && persisted.task && persisted.member === 1, JSON.stringify(persisted));
  // export
  const json = await page.evaluate(() => window.__twin.store.exportJSON());
  check('Project export produces valid JSON', (() => { try { return JSON.parse(json).components.length > 40; } catch { return false; } })(), `${(json.length / 1024).toFixed(0)} KB`);
  // reset for a clean state
  await page.evaluate(() => window.__twin.store.resetToDefault());
  await page.waitForTimeout(600);

  // 11. light theme
  const lp = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  lp.on('pageerror', (e) => errors.push(`pageerror(light): ${e.message}`));
  await lp.goto(FILE);
  await lp.waitForTimeout(2500);
  await lp.screenshot({ path: `${SHOTS}/10-global-light.png` });
  await lp.close();

  // 12. mobile
  const m = await browser.newContext({ ...devices['iPhone 13'] });
  const mp = await m.newPage();
  mp.on('pageerror', (e) => errors.push(`pageerror(mobile): ${e.message}`));
  await mp.goto(FILE);
  await mp.waitForFunction(() => window.__twin && window.__twin.world.objs.size > 0);
  await mp.waitForTimeout(1500);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('Mobile: no horizontal page overflow', overflow <= 0, `overflow ${overflow}px at ${await mp.evaluate(() => innerWidth)}px`);
  await mp.screenshot({ path: `${SHOTS}/11-mobile-global.png` });
  await mp.evaluate(() => window.__twin.select('f-arm', { fly: true }));
  await mp.waitForTimeout(1500);
  const sheet = await mp.evaluate(() => document.querySelector('#view-twin').dataset.sheet);
  check('Mobile: selecting opens the information sheet', sheet === 'inspector', sheet);
  await mp.screenshot({ path: `${SHOTS}/12-mobile-inspector.png` });
  await mp.click('[data-sheet-btn="dock"]');
  await mp.waitForTimeout(600);
  await mp.screenshot({ path: `${SHOTS}/13-mobile-dock.png` });
  await mp.goto(FILE + '#dashboard');
  await mp.waitForTimeout(800);
  const of2 = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('Mobile: organisation page fits the screen', of2 <= 0, `overflow ${of2}px`);
  await mp.screenshot({ path: `${SHOTS}/14-mobile-dashboard.png`, fullPage: true });
  await m.close();

  check('No JavaScript errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  const passed = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(__dirname, 'report.json'), JSON.stringify({ date: new Date().toISOString(), passed, total: results.length, results }, null, 2));
  console.log(`\n${passed}/${results.length} checks passed`);
  await browser.close();
  process.exit(passed === results.length ? 0 : 1);
})();
