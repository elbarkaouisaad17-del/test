// Build: bundles the app (Three.js included) into ONE self-contained HTML file that works offline.
//   dist/digital-twin.html  — standalone document (download & open in a browser)
//   dist/artifact.html      — same page as a body fragment for the claude.ai artifact host
//   docs/COMPONENT_INVENTORY.md — generated from the project data
//   release/club-digital-twin-v1.zip — deliverable package
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const r = (...p) => path.join(root, ...p);

async function bundleApp() {
  const res = await build({
    entryPoints: [r('src/main.js')],
    bundle: true,
    format: 'iife',
    minify: true,
    target: ['es2020'],
    loader: { '.md': 'text' },
    write: false,
    legalComments: 'none',
    logLevel: 'warning',
  });
  return res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
}

async function loadDefaultProject() {
  const res = await build({ entryPoints: [r('src/data/defaultProject.js')], bundle: true, format: 'esm', write: false, platform: 'node' });
  const tmp = r('dist/.default-project.mjs');
  await fs.writeFile(tmp, res.outputFiles[0].text);
  const mod = await import(pathToFileURL(tmp).href + `?t=${Date.now()}`);
  await fs.rm(tmp);
  return mod.createDefaultProject();
}

function inventoryMarkdown(p) {
  const prov = { original: 'v1', inferred: 'Inferred', assumption: 'Assumption', user: 'User' };
  const lines = [
    '# Component inventory (extracted from the v1 simulation)',
    '',
    `Source: \`${p.meta.source}\`. Generated from the platform data at build time; the live version is in the app under **Docs → Component inventory**.`,
    '',
    '**Source column:** `v1` = drawn or named in the original file · `Inferred` = implied by v1 behaviour · `Assumption` = added to complete the physical model (to be validated).',
    '',
    '**Open specs:** number of specification values still TO BE DEFINED or TO BE VALIDATED, out of the total.',
    '',
  ];
  for (const s of p.systems) {
    lines.push(`## ${s.name}`, '', s.description, '');
    lines.push('| # | Component | Subsystem | Source | Proposed cell | Open specs | Key v1 data | Evidence in v1 |', '|---|---|---|---|---|---|---|---|');
    p.components
      .filter((c) => c.system === s.id)
      .forEach((c, i) => {
        const sub = p.subsystems.find((x) => x.id === c.subsystem)?.name || '—';
        const cell = p.cells.find((x) => x.id === c.cell)?.name || 'TBD';
        const open = (c.specs || []).filter((x) => x.tag === 'TBD' || x.tag === 'TBV').length;
        const v1 = (c.specs || []).filter((x) => x.tag === 'v1').map((x) => `${x.k}: ${x.v}`).join('; ') || '—';
        const esc = (t) => String(t).replace(/\|/g, '\\|');
        lines.push(`| ${i + 1} | ${esc(c.name)} | ${esc(sub)} | ${prov[c.provenance]} | ${esc(cell)} | ${open}/${(c.specs || []).length} | ${esc(v1)} | ${esc(c.evidence)} |`);
      });
    lines.push('');
  }
  lines.push('## Connections', '', '| From | To | Type | Label | Source |', '|---|---|---|---|---|');
  for (const l of p.connections) {
    const n = (id) => p.components.find((c) => c.id === id)?.name || id;
    lines.push(`| ${n(l.from)} | ${n(l.to)} | ${l.kind} | ${String(l.label).replace(/\|/g, '\\|')} | ${l.status === 'v1' ? 'v1' : 'Assumed'} |`);
  }
  lines.push('', '## MQTT topics found in v1', '', '| Topic | Direction / purpose in v1 |', '|---|---|');
  const topics = [
    ['usine/controleur', 'Controller commands: {"cmd":"demarrage"}, {"cmd":"forcer_rejet"}'],
    ['usine/conv/entree', 'New box on the conveyor: {"carton": id}'],
    ['usine/ai/capture', 'Camera capture of a box: {"carton": id}'],
    ['usine/ai/qualite', 'Inspection decision: {"carton": id, "decision": "accepte" | "rejete"}'],
    ['usine/conv/verin1', 'Reject cylinder command: {"cmd":"pousser"}'],
    ['usine/coord', 'Coordinator decision: which robot takes which box'],
    ['usine/robot1/cmd, usine/robot2/cmd', 'Robot mission: {"va_a":"place n","carton": id}'],
    ['usine/robot1/etat, usine/robot2/etat', 'Robot state: {"depose":"place n"} / {"etat":"pret"}'],
    ['usine/parking', 'Parking evacuated: {"etat":"evacue"}'],
    ['usine/power', 'Bus voltage and current {"v","i"}; mains sag events'],
    ['usine/h2/cellule', 'MHD cell measurements {"u","i","debit_ml_min","aimants"} (v1). The twin publishes only I and the theoretical flow.'],
  ];
  for (const [t, d] of topics) lines.push(`| \`${t}\` | ${d} |`);
  lines.push('');
  return lines.join('\n');
}

async function main() {
  await fs.mkdir(r('dist'), { recursive: true });
  await fs.mkdir(r('release'), { recursive: true });
  const project = await loadDefaultProject();
  await fs.writeFile(r('src/docs/COMPONENT_INVENTORY.md'), inventoryMarkdown(project));

  const [tpl, css, js] = await Promise.all([fs.readFile(r('src/index.html'), 'utf8'), fs.readFile(r('src/styles.css'), 'utf8'), bundleApp()]);
  const filled = tpl.replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
  const [, rest] = filled.split('<!--HEAD-->');
  const [head, body] = rest.split('<!--BODY-->');
  const standalone = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${head}</head>\n<body>${body}</body>\n</html>\n`;
  const artifact = `${head.trim()}\n${body.trim()}\n`;
  await fs.writeFile(r('dist/digital-twin.html'), standalone);
  await fs.writeFile(r('dist/artifact.html'), artifact);
  await fs.writeFile(r('dist/project-v1-default.json'), JSON.stringify(project, null, 2));

  // release package
  const pkg = r('release/club-digital-twin');
  await fs.rm(pkg, { recursive: true, force: true });
  await fs.mkdir(path.join(pkg, 'docs'), { recursive: true });
  await fs.mkdir(path.join(pkg, 'data'), { recursive: true });
  await fs.copyFile(r('dist/digital-twin.html'), path.join(pkg, 'digital-twin.html'));
  await fs.copyFile(r('dist/project-v1-default.json'), path.join(pkg, 'data/project-v1-default.json'));
  for (const f of await fs.readdir(r('src/docs'))) await fs.copyFile(r('src/docs', f), path.join(pkg, 'docs', f));
  await fs.copyFile(r('README.md'), path.join(pkg, 'README.md'));
  const srcDir = path.join(pkg, 'source');
  await fs.mkdir(srcDir, { recursive: true });
  execSync(`cp -r src tests build.mjs package.json package-lock.json "${srcDir}/"`, { cwd: root });
  if (await fs.stat(r('tests/screenshots')).catch(() => null)) {
    await fs.rm(path.join(srcDir, 'tests/screenshots'), { recursive: true, force: true });
  }
  const zip = r('release/club-digital-twin-v1.zip');
  await fs.rm(zip, { force: true });
  execSync(`zip -qr "${zip}" club-digital-twin`, { cwd: r('release') });
  await fs.rm(pkg, { recursive: true, force: true });

  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  console.log(`dist/digital-twin.html  ${kb(standalone.length)}`);
  console.log(`dist/artifact.html      ${kb(artifact.length)}`);
  console.log(`release/club-digital-twin-v1.zip  ${kb((await fs.stat(zip)).size)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
