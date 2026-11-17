// Procedural 3D models for every component template.
// Conventions:
//  - Floor / table-top items: origin at the centre of their base, +y up, front faces +z.
//  - Panel items (shared supply): origin 5 cm in front of the board; their back touches z = -0.05.
//  - Each builder returns { group, parts, ports } where `parts` exposes animated sub-objects
//    and `ports` named connection points (local coordinates).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, colorMat, textPlate, screen, beltTexture } from './materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const rbox = (w, h, d, r, mat, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat, x, y, z);
const cyl = (rt, rb, h, mat, x, y, z, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
const sph = (r, mat, x, y, z) => mesh(new THREE.SphereGeometry(r, 16, 12), mat, x, y, z);

/** Cylinder whose axis lies along x or z instead of y. */
function cylAxis(r, len, mat, axis, x, y, z, seg = 24) {
  const m = cyl(r, r, len, mat, x, y, z, seg);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
}

function plate(group, lines, x, y, z, width, opts = {}) {
  const p = textPlate(lines, { width, ...opts });
  p.position.set(x, y, z);
  if (opts.rotX) p.rotation.x = opts.rotX;
  if (opts.rotY) p.rotation.y = opts.rotY;
  group.add(p);
  return p;
}

function led(mat = M.ledOff, r = 0.005) {
  const m = sph(r, mat, 0, 0, 0);
  m.castShadow = false;
  return m;
}

const PANEL_BACK = -0.05;

// ============================================================================================
// SHARED SUPPLY
// ============================================================================================
function panel() {
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xb9c1c8, metalness: 0.55, roughness: 0.5 });
  g.add(box(2.02, 0.82, 0.02, plateMat, 0, 1.35, -0.012));
  g.add(box(2.08, 0.88, 0.012, M.aluDark, 0, 1.35, -0.026));
  for (const x of [-1.06, 1.06]) {
    g.add(box(0.05, 1.82, 0.05, M.aluDark, x, 0.91, -0.03));
    g.add(box(0.08, 0.03, 0.5, M.aluDark, x, 0.015, 0.05));
  }
  g.add(box(2.0, 0.035, 0.05, M.plasticGrey, 0, 0.975, 0.0)); // bottom cable duct
  g.add(box(2.0, 0.035, 0.05, M.plasticGrey, 0, 1.725, 0.0)); // top cable duct
  g.add(box(1.95, 0.012, 0.01, M.steel, 0, 1.415, 0.002)); // DIN rail
  plate(g, ['SHARED 12 V DC SUPPLY', 'v1 proposed sizing · to be validated'], 0, 1.86, -0.02, 0.62, { h: 160 });
  return { group: g };
}

function mains() {
  const g = new THREE.Group();
  const zc = PANEL_BACK + 0.02;
  g.add(rbox(0.08, 0.07, 0.04, 0.006, M.black, 0, 0, zc));
  g.add(box(0.03, 0.022, 0.005, M.darkMetal, 0, 0.0, zc + 0.021));
  // cable to the wall outlet
  const curve = new THREE.CatmullRomCurve3([V(0, -0.02, zc + 0.03), V(-0.06, -0.15, zc + 0.08), V(-0.12, -0.6, zc + 0.05), V(-0.16, -1.42, zc + 0.02)]);
  g.add(mesh(new THREE.TubeGeometry(curve, 24, 0.006, 8), M.black));
  plate(g, ['~ 220 V', '50 Hz · 311 V peak'], 0, 0.08, zc + 0.03, 0.11, { h: 200 });
  return { group: g, ports: { default: V(0, 0.04, 0) } };
}

function fuse() {
  const g = new THREE.Group();
  const zc = PANEL_BACK + 0.02;
  g.add(rbox(0.12, 0.08, 0.04, 0.005, M.plasticGrey, 0, 0, zc));
  g.add(cylAxis(0.012, 0.06, M.black, 'x', -0.025, 0.0, zc + 0.03));
  g.add(cylAxis(0.013, 0.012, M.darkMetal, 'x', -0.058, 0.0, zc + 0.03));
  g.add(box(0.03, 0.04, 0.012, M.black, 0.035, 0.0, zc + 0.025));
  const rocker = box(0.022, 0.03, 0.01, M.red, 0.035, 0.0, zc + 0.035);
  rocker.rotation.x = 0.25;
  g.add(rocker);
  plate(g, ['0.5 A T', 'fuse · switch'], 0, 0.065, zc + 0.02, 0.1, { h: 200 });
  return { group: g, ports: { default: V(0, 0.04, 0) } };
}

function transformer() {
  const g = new THREE.Group();
  const zc = PANEL_BACK + 0.05;
  for (let i = 0; i < 9; i++) g.add(box(0.15, 0.13, 0.009, M.laminate, 0, 0, PANEL_BACK + 0.006 + i * 0.0105));
  g.add(rbox(0.08, 0.11, 0.115, 0.01, M.copper, 0, 0, zc));
  g.add(box(0.084, 0.02, 0.118, M.black, 0, 0.0, zc));
  for (const x of [-0.085, 0.085]) g.add(box(0.012, 0.15, 0.1, M.steel, x, 0, zc));
  for (let i = 0; i < 4; i++) g.add(cyl(0.004, 0.004, 0.02, M.copper, -0.03 + i * 0.02, -0.075, zc + 0.03, 8));
  plate(g, ['220 : 15 V', '≥ 80 VA'], 0, 0.1, zc + 0.03, 0.12, { h: 200 });
  return { group: g, ports: { default: V(0, 0.07, 0) } };
}

function bridge() {
  const g = new THREE.Group();
  const zc = PANEL_BACK + 0.02;
  g.add(box(0.13, 0.12, 0.004, M.pcbGreen, 0, -0.01, PANEL_BACK + 0.002));
  g.add(rbox(0.05, 0.05, 0.03, 0.003, M.black, 0, 0.015, zc));
  g.add(cylAxis(0.006, 0.032, M.steel, 'z', 0, 0.015, zc + 0.002));
  const leds = [];
  const pos = [[-0.035, -0.04], [0.035, -0.04], [-0.035, -0.06], [0.035, -0.06]];
  pos.forEach(([x, y], i) => {
    const l = led(M.ledOff, 0.0055);
    l.position.set(x, y, PANEL_BACK + 0.008);
    g.add(l);
    leds.push(l);
    plate(g, [`D${i + 1}`], x + (x < 0 ? -0.018 : 0.018), y, PANEL_BACK + 0.0045, 0.022, { h: 128, w: 128, border: false, bg: '#0f4f43' });
  });
  plate(g, ['BRIDGE D1–D4'], 0, 0.06, PANEL_BACK + 0.0045, 0.11, { h: 96, border: false });
  return { group: g, parts: { leds }, ports: { default: V(0, 0.06, 0) } };
}

function capacitorBig() {
  const g = new THREE.Group();
  const zc = PANEL_BACK + 0.042;
  g.add(cyl(0.04, 0.04, 0.12, M.capBlue, 0, 0, zc, 32));
  g.add(cyl(0.038, 0.038, 0.004, M.steel, 0, 0.062, zc, 32));
  g.add(box(0.012, 0.118, 0.004, M.plasticLight, 0.0, 0, zc + 0.04));
  g.add(box(0.09, 0.012, 0.03, M.darkMetal, 0, -0.03, PANEL_BACK + 0.015));
  for (const x of [-0.012, 0.012]) g.add(cyl(0.004, 0.004, 0.015, M.steel, x, 0.07, zc, 8));
  plate(g, ['C1', '10 000 µF · 35 V'], 0, -0.085, PANEL_BACK + 0.01, 0.1, { h: 200 });
  return { group: g, ports: { default: V(0, 0.08, 0) } };
}

function capacitorSmall() {
  const g = new THREE.Group();
  const zc = PANEL_BACK + 0.02;
  g.add(box(0.06, 0.06, 0.004, M.pcbGreen, 0, 0, PANEL_BACK + 0.002));
  g.add(cyl(0.012, 0.012, 0.032, M.capBlack, 0, 0.0, zc, 20));
  g.add(cyl(0.011, 0.011, 0.002, M.steel, 0, 0.017, zc, 20));
  plate(g, ['C2 100 µF'], 0, -0.045, PANEL_BACK + 0.005, 0.07, { h: 96, border: false });
  return { group: g, ports: { default: V(0, 0.035, 0) } };
}

function regulator() {
  const g = new THREE.Group();
  const heatMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, metalness: 0.6, roughness: 0.45, emissive: 0x000000 });
  g.add(box(0.13, 0.11, 0.008, heatMat, 0, 0, PANEL_BACK + 0.004));
  for (let i = 0; i < 9; i++) g.add(box(0.004, 0.11, 0.05, heatMat, -0.06 + i * 0.015, 0, PANEL_BACK + 0.033));
  const pkg = cyl(0.022, 0.022, 0.012, M.steel, 0, 0.0, PANEL_BACK + 0.066, 28);
  pkg.rotation.x = Math.PI / 2;
  pkg.scale.set(1.5, 1, 1);
  g.add(pkg);
  for (const x of [-0.008, 0.008]) g.add(cyl(0.0025, 0.0025, 0.03, M.copper, x, -0.03, PANEL_BACK + 0.066, 8));
  plate(g, ['LM338 · 12 V', 'linear · 5 A'], 0, 0.09, PANEL_BACK + 0.01, 0.12, { h: 200 });
  return { group: g, parts: { heatMat }, ports: { default: V(0, 0.08, 0) } };
}

function busbar() {
  const g = new THREE.Group();
  g.add(box(0.16, 0.1, 0.006, M.board, 0, 0, PANEL_BACK + 0.003));
  g.add(box(0.15, 0.014, 0.01, M.copper, 0, 0.02, PANEL_BACK + 0.012));
  g.add(box(0.15, 0.014, 0.01, M.darkMetal, 0, -0.02, PANEL_BACK + 0.012));
  for (let i = 0; i < 5; i++) {
    for (const y of [0.02, -0.02]) g.add(cylAxis(0.005, 0.012, M.steel, 'z', -0.06 + i * 0.03, y, PANEL_BACK + 0.022, 10));
  }
  plate(g, ['12 V DC BUS', '+  /  −'], 0, 0.075, PANEL_BACK + 0.006, 0.12, { h: 200 });
  return { group: g, ports: { default: V(0, 0.06, 0) } };
}

function espPower() {
  const g = new THREE.Group();
  g.add(rbox(0.14, 0.1, 0.035, 0.006, M.black, 0, 0, PANEL_BACK + 0.018));
  g.add(box(0.05, 0.026, 0.004, M.pcbBlack, -0.035, -0.02, PANEL_BACK + 0.037));
  g.add(box(0.016, 0.012, 0.004, M.steel, -0.035, -0.02, PANEL_BACK + 0.039));
  const scr = screen(0.07, 0.045, 256);
  scr.mesh.position.set(0.025, 0.012, PANEL_BACK + 0.0365);
  g.add(scr.mesh);
  const l = led(M.ledGreen, 0.004);
  l.position.set(-0.055, 0.035, PANEL_BACK + 0.037);
  g.add(l);
  plate(g, ['ESP POWER'], -0.03, 0.03, PANEL_BACK + 0.0365, 0.06, { h: 96, border: false });
  return { group: g, parts: { screen: scr, led: l }, ports: { default: V(0, 0.05, 0) } };
}

function feeder(comp) {
  const g = new THREE.Group();
  const isA = comp.role === 'feeder-a' || /A\b/.test(comp.name);
  g.add(rbox(0.035, 0.085, 0.06, 0.004, M.plasticLight, 0, 0.0, PANEL_BACK + 0.03));
  g.add(box(0.012, 0.02, 0.01, M.darkMetal, 0, 0.005, PANEL_BACK + 0.062));
  g.add(cyl(0.012, 0.012, 0.03, M.black, 0, -0.06, PANEL_BACK + 0.03, 16));
  plate(g, [isA ? 'A → FACTORY' : 'B → MHD'], 0, 0.06, PANEL_BACK + 0.06, 0.08, { h: 80, border: false, bg: isA ? '#173a63' : '#0f4a3a' });
  return { group: g, ports: { default: V(0, 0.045, 0.02), floor: V(0, -0.08, 0.0) } };
}

// ============================================================================================
// MINI-FACTORY
// ============================================================================================
function platform() {
  const g = new THREE.Group();
  g.add(box(2.6, 0.04, 1.4, M.benchTop, 0, 0.76, 0));
  g.add(box(2.62, 0.02, 1.42, M.aluDark, 0, 0.735, 0));
  for (const x of [-1.25, 1.25]) for (const z of [-0.65, 0.65]) g.add(box(0.05, 0.73, 0.05, M.alu, x, 0.365, z));
  g.add(box(2.5, 0.03, 0.04, M.alu, 0, 0.12, -0.65));
  g.add(box(2.5, 0.03, 0.04, M.alu, 0, 0.12, 0.65));
  g.add(box(2.45, 0.02, 1.25, M.board, 0, 0.13, 0));
  return { group: g, ports: { default: V(0, 0.78, 0) } };
}

function pc() {
  const g = new THREE.Group();
  g.add(box(1.0, 0.035, 0.6, M.benchTopLight, 0, 0.735, 0));
  for (const x of [-0.46, 0.46]) for (const z of [-0.26, 0.26]) g.add(box(0.04, 0.72, 0.04, M.darkMetal, x, 0.36, z));
  // monitor
  g.add(box(0.2, 0.012, 0.14, M.darkMetal, -0.05, 0.758, -0.17));
  g.add(box(0.035, 0.2, 0.03, M.darkMetal, -0.05, 0.86, -0.19));
  g.add(rbox(0.6, 0.36, 0.03, 0.008, M.black, -0.05, 1.08, -0.17));
  const scr = screen(0.57, 0.33, 768);
  scr.mesh.position.set(-0.05, 1.08, -0.1545);
  g.add(scr.mesh);
  // tower + keyboard
  g.add(rbox(0.2, 0.42, 0.42, 0.01, M.black, 0.32, 0.21, -0.02));
  g.add(box(0.012, 0.012, 0.004, M.ledBlue, 0.3, 0.38, 0.19));
  g.add(rbox(0.36, 0.015, 0.12, 0.004, M.plasticGrey, -0.05, 0.76, 0.08));
  g.add(rbox(0.05, 0.015, 0.08, 0.01, M.plasticGrey, 0.22, 0.76, 0.09));
  return { group: g, parts: { screen: scr }, ports: { default: V(-0.05, 1.28, -0.17) } };
}

function router() {
  const g = new THREE.Group();
  g.add(rbox(0.18, 0.035, 0.12, 0.008, M.plasticLight, 0, 0.018, 0));
  for (const x of [-0.06, 0.06]) {
    const a = cyl(0.005, 0.006, 0.12, M.black, x, 0.09, -0.055, 10);
    g.add(a);
  }
  for (let i = 0; i < 4; i++) {
    const l = led(i === 0 ? M.ledGreen : M.ledBlue, 0.003);
    l.position.set(-0.04 + i * 0.025, 0.03, 0.061);
    g.add(l);
  }
  return { group: g, ports: { default: V(0, 0.15, 0) } };
}

function opta() {
  const g = new THREE.Group();
  // open enclosure
  g.add(box(0.34, 0.28, 0.012, M.plasticGrey, 0, 0.14, -0.07));
  g.add(box(0.012, 0.28, 0.14, M.plasticGrey, -0.17, 0.14, 0));
  g.add(box(0.012, 0.28, 0.14, M.plasticGrey, 0.17, 0.14, 0));
  g.add(box(0.34, 0.012, 0.14, M.plasticGrey, 0, 0.006, 0));
  g.add(box(0.34, 0.012, 0.14, M.plasticGrey, 0, 0.274, 0));
  const door = new THREE.Group();
  door.position.set(0.17, 0.14, 0.07);
  door.add(box(0.34, 0.28, 0.01, M.plasticGrey, -0.17, 0, 0));
  door.rotation.y = -1.9;
  g.add(door);
  g.add(box(0.3, 0.012, 0.01, M.steel, 0, 0.16, -0.058)); // DIN rail
  g.add(box(0.3, 0.03, 0.035, M.plasticGrey, 0, 0.245, -0.045)); // duct
  // Opta module
  g.add(rbox(0.07, 0.09, 0.06, 0.004, M.optaBody, -0.05, 0.16, -0.028));
  g.add(box(0.045, 0.03, 0.002, M.pcbGreen, -0.05, 0.165, 0.003));
  const leds = [];
  for (let i = 0; i < 4; i++) {
    const l = led(M.ledOff, 0.0035);
    l.position.set(-0.068 + i * 0.012, 0.135, 0.004);
    g.add(l);
    leds.push(l);
  }
  // terminals
  for (let i = 0; i < 5; i++) g.add(box(0.012, 0.06, 0.045, i % 2 ? M.blue : M.plasticLight, 0.04 + i * 0.016, 0.16, -0.035));
  plate(g, ['ARDUINO OPTA', 'ladder: Conv · Scan · Vérin · Bras'], 0, 0.06, 0.003, 0.2, { h: 200 });
  return { group: g, parts: { leds }, ports: { default: V(0, 0.3, 0) } };
}

function terminal() {
  const g = new THREE.Group();
  g.add(box(0.24, 0.02, 0.08, M.board, 0, 0.01, 0));
  g.add(box(0.22, 0.01, 0.012, M.steel, 0, 0.025, 0));
  const cols = [M.red, M.red, M.plasticLight, M.plasticLight, M.blue, M.blue, M.black, M.black];
  cols.forEach((m, i) => g.add(box(0.022, 0.045, 0.05, m, -0.09 + i * 0.026, 0.05, 0)));
  plate(g, ['12 V DISTRIBUTION'], 0, 0.002, 0.07, 0.16, { h: 80, border: false, rotX: -Math.PI / 2 });
  return { group: g, ports: { default: V(0, 0.08, 0) } };
}

export const BELT_TOP = 0.12;
function conveyor() {
  const g = new THREE.Group();
  const L = 1.3;
  const W = 0.16;
  const tex = beltTexture();
  tex.repeat.set(L / 0.12, 1);
  const beltMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 });
  const belt = box(L, 0.012, W, beltMat, 0, BELT_TOP - 0.006, 0);
  g.add(belt);
  for (const z of [-1, 1]) {
    g.add(box(L + 0.06, 0.04, 0.018, M.alu, 0, BELT_TOP - 0.015, z * (W / 2 + 0.012)));
    g.add(box(L, 0.012, 0.006, M.amber, 0, BELT_TOP + 0.016, z * (W / 2 + 0.018)));
  }
  for (const x of [-L / 2, L / 2]) g.add(cylAxis(0.022, W + 0.01, M.steel, 'z', x, BELT_TOP - 0.022, 0));
  for (const x of [-L / 2 + 0.06, L / 2 - 0.06, 0]) for (const z of [-1, 1]) g.add(box(0.03, BELT_TOP - 0.03, 0.03, M.aluDark, x, (BELT_TOP - 0.03) / 2, z * (W / 2 + 0.012)));
  // motor at the start end, front side
  g.add(cylAxis(0.03, 0.09, M.darkMetal, 'z', -L / 2, BELT_TOP - 0.025, W / 2 + 0.075));
  g.add(box(0.06, 0.06, 0.04, M.black, -L / 2, BELT_TOP - 0.025, W / 2 + 0.03));
  // end stop
  g.add(box(0.008, 0.06, W, M.steel, L / 2 + 0.03, BELT_TOP + 0.02, 0));
  g.userData.length = L;
  g.userData.width = W;
  return { group: g, parts: { beltTex: tex, length: L, width: W }, ports: { default: V(0, BELT_TOP + 0.02, 0) } };
}

function esp32(comp) {
  const g = new THREE.Group();
  g.add(rbox(0.08, 0.02, 0.05, 0.004, M.plasticGrey, 0, 0.01, 0));
  g.add(box(0.055, 0.004, 0.028, M.pcbBlack, 0, 0.024, 0));
  g.add(box(0.018, 0.004, 0.016, M.steel, 0.008, 0.028, 0));
  g.add(box(0.012, 0.001, 0.02, M.copper, -0.022, 0.0265, 0));
  const l = led(M.ledGreen, 0.0025);
  l.position.set(0.024, 0.028, 0.01);
  g.add(l);
  const txt = { 'esp-conv': 'ESP CONV' }[comp.role] || 'ESP32';
  plate(g, [txt], 0, 0.011, 0.0255, 0.06, { h: 80, border: false });
  return { group: g, parts: { led: l }, ports: { default: V(0, 0.035, 0) } };
}

function infeed() {
  const g = new THREE.Group();
  const chute = new THREE.Group();
  chute.position.set(-0.11, BELT_TOP + 0.13, 0);
  chute.rotation.z = -0.55;
  chute.add(box(0.2, 0.006, 0.12, M.steel, 0, 0, 0));
  for (const z of [-0.063, 0.063]) chute.add(box(0.2, 0.05, 0.006, M.steel, 0, 0.025, z));
  g.add(chute);
  g.add(box(0.02, BELT_TOP + 0.13, 0.02, M.aluDark, -0.2, (BELT_TOP + 0.13) / 2, -0.12));
  plate(g, ['IN'], -0.2, BELT_TOP + 0.2, -0.12, 0.06, { h: 128, w: 128 });
  return { group: g, ports: { default: V(-0.11, 0.3, 0) } };
}

function cameraGantry() {
  const g = new THREE.Group();
  const H = 0.44;
  for (const z of [-0.14, 0.14]) {
    g.add(box(0.025, H, 0.025, M.alu, 0, H / 2, z));
    g.add(box(0.07, 0.01, 0.07, M.aluDark, 0, 0.005, z));
  }
  g.add(box(0.035, 0.03, 0.31, M.alu, 0, H, 0));
  // ESP32-CAM
  g.add(box(0.03, 0.012, 0.042, M.pcbBlack, 0, H - 0.022, 0));
  const lens = cyl(0.008, 0.009, 0.014, M.black, 0, H - 0.034, 0.006, 16);
  g.add(lens);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x334, emissive: 0x4dabf7, emissiveIntensity: 0 });
  const ring = mesh(new THREE.TorusGeometry(0.016, 0.003, 8, 24), ringMat, 0, H - 0.04, 0.006);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const coneH = H - 0.04 - (BELT_TOP + 0.08);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, coneH, 32, 1, true), M.scanCone);
  cone.position.set(0, H - 0.04 - coneH / 2, 0.006);
  cone.visible = false;
  g.add(cone);
  // result display on the crossbar
  const scr = screen(0.12, 0.04, 256);
  scr.mesh.position.set(0, H + 0.04, 0.0);
  g.add(scr.mesh);
  g.add(box(0.13, 0.05, 0.01, M.black, 0, H + 0.04, -0.006));
  plate(g, ['ESP32-CAM'], 0, H + 0.08, 0, 0.09, { h: 80, border: false });
  return { group: g, parts: { cone, ringMat, screen: scr }, ports: { default: V(0, H + 0.02, 0) } };
}

function sensor(comp) {
  const g = new THREE.Group();
  const y = BELT_TOP + 0.04;
  g.add(box(0.012, y, 0.012, M.aluDark, 0, y / 2, -0.01));
  g.add(rbox(0.03, 0.03, 0.02, 0.003, M.plasticGrey, 0, y, 0.0));
  const l = led(M.ledAmber, 0.003);
  l.position.set(0.008, y + 0.016, 0);
  g.add(l);
  let beam = null;
  if (comp.role === 'presence') {
    beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.26, 6), M.beam.clone());
    beam.rotation.x = Math.PI / 2;
    beam.position.set(0, y, 0.14);
    g.add(beam);
  }
  return { group: g, parts: { beam, led: l }, ports: { default: V(0, y + 0.02, 0) } };
}

function actuator() {
  const g = new THREE.Group();
  const y = BELT_TOP + 0.04;
  g.add(box(0.05, y - 0.02, 0.1, M.aluDark, 0, (y - 0.02) / 2, 0.06));
  g.add(rbox(0.04, 0.04, 0.13, 0.006, M.alu, 0, y, 0.05));
  g.add(box(0.045, 0.045, 0.02, M.darkMetal, 0, y, 0.12));
  const rod = cylAxis(0.006, 1, M.steel, 'z', 0, y, 0);
  rod.geometry.translate(0, -0.5, 0); // grow towards -z
  rod.position.z = -0.012;
  rod.scale.y = 0.02;
  g.add(rod);
  const push = box(0.07, 0.05, 0.006, M.amber, 0, y, -0.035);
  g.add(push);
  return { group: g, parts: { rod, push, y }, ports: { default: V(0, y + 0.03, 0.05) } };
}

function bin() {
  const g = new THREE.Group();
  const W = 0.22, H = 0.12, D = 0.2;
  g.add(box(W, 0.006, D, M.darkMetal, 0, 0.003, 0));
  g.add(box(W, H, 0.006, M.darkMetal, 0, H / 2, D / 2));
  g.add(box(W, H, 0.006, M.darkMetal, 0, H / 2, -D / 2));
  g.add(box(0.006, H, D, M.darkMetal, W / 2, H / 2, 0));
  g.add(box(0.006, H, D, M.darkMetal, -W / 2, H / 2, 0));
  g.add(box(W + 0.01, 0.01, 0.01, M.red, 0, H, D / 2));
  g.add(box(W + 0.01, 0.01, 0.01, M.red, 0, H, -D / 2));
  plate(g, ['REJECTS'], 0, H * 0.55, D / 2 + 0.004, 0.12, { h: 80, border: false, bg: '#4a1717' });
  const inside = new THREE.Group();
  g.add(inside);
  return { group: g, parts: { inside, H }, ports: { default: V(0, H + 0.02, 0) } };
}

// ---- robotic arm ----
export const ARM = { L1: 0.27, L2: 0.27, H0: 0.15, GRIP: 0.075 };
function arm() {
  const g = new THREE.Group();
  g.add(cyl(0.08, 0.09, 0.03, M.darkMetal, 0, 0.015, 0, 32));
  const yaw = new THREE.Group();
  yaw.position.y = 0.03;
  g.add(yaw);
  yaw.add(cyl(0.055, 0.06, ARM.H0 - 0.03, M.armOrange, 0, (ARM.H0 - 0.03) / 2, 0, 32));
  const shoulder = new THREE.Group();
  shoulder.position.y = ARM.H0 - 0.03;
  yaw.add(shoulder);
  shoulder.add(cylAxis(0.035, 0.09, M.black, 'z', 0, 0, 0));
  const up = rbox(ARM.L1, 0.045, 0.055, 0.012, M.armOrange, ARM.L1 / 2, 0, 0);
  shoulder.add(up);
  const elbow = new THREE.Group();
  elbow.position.x = ARM.L1;
  shoulder.add(elbow);
  elbow.add(cylAxis(0.03, 0.075, M.black, 'z', 0, 0, 0));
  elbow.add(rbox(ARM.L2, 0.038, 0.045, 0.01, M.armOrange, ARM.L2 / 2, 0, 0));
  const wrist = new THREE.Group();
  wrist.position.x = ARM.L2;
  elbow.add(wrist);
  wrist.add(cylAxis(0.022, 0.06, M.black, 'z', 0, 0, 0));
  wrist.add(box(0.03, 0.03, 0.06, M.darkMetal, 0.02, 0, 0));
  const fingers = [];
  for (const s of [-1, 1]) {
    const f = box(0.05, 0.01, 0.01, M.steel, 0.055, 0, s * 0.035);
    wrist.add(f);
    fingers.push(f);
  }
  return {
    group: g,
    parts: { yaw, shoulder, elbow, wrist, fingers },
    ports: { default: V(0, ARM.H0 + 0.05, 0) },
  };
}

/** 2-link IK with base yaw; target is in the arm group's local frame (tip of fingers). */
export function solveArm(parts, t, open = 1) {
  const yaw = Math.atan2(-t.z, t.x);
  parts.yaw.rotation.y = yaw;
  const r = Math.hypot(t.x, t.z);
  // wrist point = tip + gripper length upwards (gripper points down)
  const h = t.y + ARM.GRIP - ARM.H0;
  const { L1, L2 } = ARM;
  const d = Math.min(Math.max(Math.hypot(r, h), Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-3);
  const a = Math.atan2(h, r);
  const k = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const th1 = a + k; // elbow up
  const ex = L1 * Math.cos(th1);
  const ey = L1 * Math.sin(th1);
  const th2 = Math.atan2(h - ey, r - ex);
  parts.shoulder.rotation.z = th1;
  parts.elbow.rotation.z = th2 - th1;
  parts.wrist.rotation.z = -Math.PI / 2 - th2;
  const sep = 0.018 + 0.02 * open;
  parts.fingers[0].position.z = -sep;
  parts.fingers[1].position.z = sep;
}

function robot(comp) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(rbox(0.16, 0.055, 0.12, 0.015, M.robotGreen, 0, 0.05, 0));
  for (const z of [-0.068, 0.068]) {
    const w = cylAxis(0.026, 0.014, M.rubber, 'z', -0.02, 0.026, z);
    body.add(w);
  }
  body.add(sph(0.012, M.darkMetal, 0.06, 0.012, 0));
  body.add(box(0.13, 0.006, 0.105, M.darkMetal, 0, 0.081, 0));
  for (const z of [-0.052, 0.052]) body.add(box(0.13, 0.012, 0.004, M.darkMetal, 0, 0.088, z));
  body.add(cyl(0.003, 0.003, 0.08, M.darkMetal, -0.06, 0.12, 0.045, 8));
  const mast = led(M.ledAmber, 0.007);
  mast.position.set(-0.06, 0.163, 0.045);
  body.add(mast);
  const status = led(M.ledGreen, 0.006);
  status.position.set(0.081, 0.055, 0);
  body.add(status);
  const txt = { robot1: 'R1', robot2: 'R2' }[comp.role] || 'R';
  const p = textPlate([txt], { w: 128, h: 96, width: 0.05, bg: '#0e3b26', fg: '#e8fff3', border: false });
  p.position.set(0, 0.05, 0.0605);
  body.add(p);
  const p2 = p.clone();
  p2.position.z = -0.0605;
  p2.rotation.y = Math.PI;
  body.add(p2);
  return { group: g, parts: { body, mast, status, topY: 0.084 }, ports: { default: V(0, 0.2, 0) } };
}

function dock() {
  const g = new THREE.Group();
  g.add(rbox(0.07, 0.09, 0.22, 0.008, M.darkMetal, 0, 0.045, 0));
  g.add(box(0.072, 0.012, 0.222, M.amber, 0, 0.07, 0));
  for (const z of [-0.12, 0.12]) {
    g.add(box(0.22, 0.003, 0.15, M.black, 0.16, 0.0015, z));
    g.add(box(0.012, 0.012, 0.05, M.copper, 0.045, 0.006, z));
  }
  plate(g, ['HOME · CHARGE'], 0.036, 0.04, 0, 0.12, { h: 80, border: false, rotY: Math.PI / 2 });
  return { group: g, ports: { default: V(0, 0.1, 0) } };
}

function lanes() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x5c8fbf, transparent: true, opacity: 0.85 });
  for (const z of [-0.12, 0.12]) {
    for (let x = -0.36; x < 0.0; x += 0.06) {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.006), mat);
      d.rotation.x = -Math.PI / 2;
      d.position.set(x + 0.0175, 0.0015, z);
      g.add(d);
    }
    for (const e of [-0.065, 0.065]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.003), mat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(-0.18, 0.0012, z + e);
      g.add(edge);
    }
  }
  plate(g, ['LANE 1'], -0.3, 0.002, -0.2, 0.08, { h: 64, border: false, bg: '#1b2733', rotX: -Math.PI / 2 });
  plate(g, ['LANE 2'], -0.3, 0.002, 0.2, 0.08, { h: 64, border: false, bg: '#1b2733', rotX: -Math.PI / 2 });
  return { group: g, ports: { default: V(0, 0.02, 0) } };
}

function parking() {
  const g = new THREE.Group();
  g.add(box(0.46, 0.004, 0.4, M.board, 0, 0.002, 0));
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf2b705 });
  const slots = [[], []];
  [-0.12, 0.12].forEach((z, lane) => {
    [0.14, 0.0, -0.14].forEach((x) => {
      slots[lane].push(V(x, 0.004, z));
      const frame = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.06, 4, 1), lineMat);
      frame.rotation.x = -Math.PI / 2;
      frame.rotation.z = Math.PI / 4;
      frame.position.set(x, 0.0045, z);
      g.add(frame);
    });
  });
  g.add(box(0.012, 0.28, 0.012, M.steel, 0.27, 0.14, -0.2));
  const sign = textPlate(['P'], { w: 128, h: 128, width: 0.07, bg: '#1c63b0', fg: '#ffffff', border: false });
  sign.position.set(0.27, 0.3, -0.193);
  g.add(sign);
  const scr = screen(0.1, 0.035, 256);
  scr.mesh.position.set(0.27, 0.235, -0.193);
  g.add(scr.mesh);
  return { group: g, parts: { slots, screen: scr }, ports: { default: V(0.27, 0.36, -0.2) } };
}

// ============================================================================================
// MHD CELL
// ============================================================================================
function bench() {
  const g = new THREE.Group();
  g.add(box(1.8, 0.04, 0.9, M.benchTopLight, 0, 0.88, 0));
  for (const x of [-0.6, 0.6]) g.add(rbox(0.56, 0.82, 0.82, 0.01, M.plasticGrey, x, 0.43, 0));
  for (const x of [-0.6, 0.6]) for (const y of [0.25, 0.55, 0.78]) g.add(box(0.2, 0.012, 0.01, M.steel, x, y, 0.415));
  g.add(box(0.64, 0.04, 0.82, M.plasticGrey, 0, 0.84, 0));
  g.add(box(1.8, 0.45, 0.03, M.plasticLight, 0, 1.125, -0.435));
  for (const x of [-0.7, -0.55, 0.6, 0.75]) g.add(rbox(0.08, 0.06, 0.02, 0.006, M.plasticLight, x, 1.05, -0.415));
  return { group: g, ports: { default: V(0, 0.9, 0) } };
}

function hood() {
  const g = new THREE.Group();
  const y0 = 0.9;
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.62, 0.3, 4, 1, true), M.steel);
  canopy.rotation.y = Math.PI / 4;
  canopy.scale.set(1.6, 1, 0.75);
  canopy.position.set(0, y0 + 0.15, 0.12);
  canopy.castShadow = true;
  canopy.material = M.steel.clone();
  canopy.material.side = THREE.DoubleSide;
  g.add(canopy);
  g.add(cyl(0.12, 0.12, 0.9, M.steel, 0, y0 + 0.75, 0.12, 24));
  g.add(box(0.03, y0 + 0.3, 0.03, M.aluDark, -0.82, (y0 + 0.3) / 2 + 0.0, -0.2));
  g.add(box(0.03, y0 + 0.3, 0.03, M.aluDark, 0.82, (y0 + 0.3) / 2 + 0.0, -0.2));
  plate(g, ['H₂ — FLAMMABLE 4–75 % IN AIR', 'Ventilate · no sparks · gloves & goggles'], 0, y0 - 0.06, 0.42, 0.62, { h: 160, bg: '#3a2a05', accent: '#f2b705' });
  return { group: g, ports: { default: V(0, y0 + 0.02, 0.12), vent: V(0.24, y0, 0.0) } };
}

function fuseSmall() {
  const g = new THREE.Group();
  g.add(rbox(0.07, 0.03, 0.05, 0.004, M.black, 0, 0.015, 0));
  g.add(cylAxis(0.009, 0.05, M.plasticLight, 'x', 0, 0.035, 0));
  plate(g, ['FUSE'], 0, 0.002, 0.04, 0.05, { h: 64, border: false, rotX: -Math.PI / 2 });
  return { group: g, ports: { default: V(0, 0.05, 0) } };
}

function estop() {
  const g = new THREE.Group();
  g.add(rbox(0.09, 0.08, 0.09, 0.008, M.yellow, 0, 0.04, 0));
  g.add(cyl(0.018, 0.018, 0.02, M.red, 0, 0.09, 0, 20));
  const dome = mesh(new THREE.SphereGeometry(0.028, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.red, 0, 0.1, 0);
  dome.scale.y = 0.6;
  g.add(dome);
  plate(g, ['EMERGENCY', 'STOP'], 0, 0.04, 0.0455, 0.075, { h: 160, bg: '#f2c200', fg: '#15181b', accent: '#15181b', border: false });
  return { group: g, ports: { default: V(0, 0.12, 0) } };
}

function ccRegulator() {
  const g = new THREE.Group();
  g.add(rbox(0.2, 0.1, 0.15, 0.008, M.darkMetal, 0, 0.05, 0));
  g.add(box(0.19, 0.09, 0.004, M.black, 0, 0.05, 0.076));
  const scr = screen(0.08, 0.035, 256);
  scr.mesh.position.set(-0.045, 0.065, 0.079);
  g.add(scr.mesh);
  g.add(cylAxis(0.014, 0.016, M.plasticGrey, 'z', 0.04, 0.065, 0.084));
  g.add(cylAxis(0.007, 0.012, M.red, 'z', 0.06, 0.025, 0.082));
  g.add(cylAxis(0.007, 0.012, M.black, 'z', 0.08, 0.025, 0.082));
  plate(g, ['CC 0.5–6 A'], -0.045, 0.028, 0.0785, 0.07, { h: 80, border: false });
  return { group: g, parts: { screen: scr }, ports: { default: V(0, 0.11, 0) } };
}

function sensorModule() {
  const g = new THREE.Group();
  g.add(rbox(0.08, 0.02, 0.05, 0.004, M.plasticGrey, 0, 0.01, 0));
  g.add(box(0.06, 0.004, 0.035, M.pcbBlue, 0, 0.022, 0));
  g.add(box(0.03, 0.01, 0.008, M.plasticLight, -0.005, 0.029, 0));
  for (let i = 0; i < 4; i++) g.add(box(0.008, 0.01, 0.01, M.blue, -0.024 + i * 0.016, 0.03, 0.013));
  plate(g, ['U / I'], 0, 0.011, 0.0255, 0.05, { h: 80, border: false });
  return { group: g, ports: { default: V(0, 0.04, 0) } };
}

export const TANK = { W: 0.26, H: 0.2, D: 0.14, T: 0.004, LIQ: 0.155 };
function tank() {
  const g = new THREE.Group();
  const { W, H, D, T } = TANK;
  const glass = [];
  const add = (m) => {
    m.castShadow = false;
    m.userData.pickThrough = true;
    glass.push(m);
    g.add(m);
  };
  add(box(W, T, D, M.glass, 0, T / 2, 0));
  add(box(W, H, T, M.glass, 0, H / 2, D / 2));
  add(box(W, H, T, M.glass, 0, H / 2, -D / 2));
  add(box(T, H, D, M.glass, W / 2, H / 2, 0));
  add(box(T, H, D, M.glass, -W / 2, H / 2, 0));
  // edges
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), new THREE.LineBasicMaterial({ color: 0xbfd4e6, transparent: true, opacity: 0.6 }));
  edges.position.y = H / 2;
  g.add(edges);
  // lid + outlets
  const lid = rbox(W + 0.012, 0.01, D + 0.012, 0.003, M.lid, 0, H + 0.005, 0);
  lid.castShadow = false;
  g.add(lid);
  g.add(cyl(0.009, 0.009, 0.03, M.tubeH2, -0.06, H + 0.027, -0.03, 16));
  g.add(cyl(0.009, 0.009, 0.03, M.tubeO2, 0.06, H + 0.027, -0.03, 16));
  plate(g, ['H₂'], -0.06, H + 0.0125, 0.03, 0.03, { w: 128, h: 96, border: false, bg: '#123a4a', rotX: -Math.PI / 2 });
  plate(g, ['O₂'], 0.06, H + 0.0125, 0.03, 0.03, { w: 128, h: 96, border: false, bg: '#4a1a1a', rotX: -Math.PI / 2 });
  // MHD visual overlays are attached here by the MHD simulation
  const fx = new THREE.Group();
  g.add(fx);
  return { group: g, parts: { fx, glass }, ports: { default: V(0, H + 0.05, 0), h2: V(-0.06, H + 0.042, -0.03), o2: V(0.06, H + 0.042, -0.03) } };
}

function electrolyte() {
  const g = new THREE.Group();
  const { W, D, T, LIQ } = TANK;
  const m = mesh(new THREE.BoxGeometry(W - 2 * T - 0.001, LIQ, D - 2 * T - 0.001), M.electrolyte, 0, T + LIQ / 2, 0);
  m.castShadow = false;
  m.userData.pickThrough = true;
  g.add(m);
  return { group: g, ports: { default: V(0, LIQ, 0) } };
}

function electrode(comp) {
  const g = new THREE.Group();
  const neg = comp.role === 'cathode' || /cathode|−/i.test(comp.name);
  g.add(box(0.004, 0.13, 0.1, M.steel, 0, 0.025 + 0.065, 0));
  g.add(cyl(0.003, 0.003, 0.1, M.steel, 0, 0.19, 0.035, 8));
  g.add(cyl(0.007, 0.007, 0.014, neg ? M.black : M.red, 0, 0.245, 0.035, 12));
  plate(g, [neg ? '−' : '+'], 0, 0.27, 0.035, 0.025, { w: 96, h: 96, border: false, bg: neg ? '#15181b' : '#a51d1d' });
  return { group: g, parts: { neg }, ports: { default: V(0, 0.25, 0.035) } };
}

function diaphragm() {
  const g = new THREE.Group();
  const m = mesh(new THREE.PlaneGeometry(0.128, 0.14), M.diaphragm, 0, 0.085, 0);
  m.rotation.y = Math.PI / 2;
  m.castShadow = false;
  g.add(m);
  for (const z of [-0.064, 0.064]) g.add(box(0.006, 0.15, 0.004, M.plasticGrey, 0, 0.085, z));
  return { group: g, ports: { default: V(0, 0.16, 0) } };
}

function magnet(comp) {
  const g = new THREE.Group();
  const N = (comp.pole || (comp.role === 'magnet-n' ? 'N' : 'S')) === 'N';
  g.add(box(0.17, 0.09, 0.022, N ? M.magnetN : M.magnetS, 0, 0.095, 0));
  for (const x of [-0.07, 0.07]) g.add(box(0.03, 0.05, 0.04, M.plasticGrey, x, 0.025, 0));
  const out = N ? -1 : 1;
  plate(g, [N ? 'N' : 'S'], 0, 0.095, out * 0.0122, 0.05, { w: 128, h: 128, border: false, bg: N ? '#9b1c1c' : '#14508f', rotY: N ? Math.PI : 0 });
  return { group: g, parts: { pole: N ? 'N' : 'S' }, ports: { default: V(0, 0.17, 0) } };
}

function gasCollector() {
  const g = new THREE.Group();
  const H = 0.32;
  g.add(cyl(0.06, 0.07, 0.015, M.darkMetal, 0, 0.0075, 0, 24));
  const water = mesh(new THREE.CylinderGeometry(0.032, 0.032, H - 0.02, 24), M.electrolyte, 0, 0.015 + (H - 0.02) / 2, 0);
  water.castShadow = false;
  g.add(water);
  const gas = mesh(new THREE.CylinderGeometry(0.0325, 0.0325, 1, 24), new THREE.MeshStandardMaterial({ color: 0xd9f6ff, emissive: 0x5fb6d0, emissiveIntensity: 0.4, transparent: true, opacity: 0.75 }), 0, 0, 0);
  gas.geometry.translate(0, -0.5, 0);
  gas.position.y = 0.015 + H - 0.01;
  gas.scale.y = 0.001;
  gas.castShadow = false;
  g.add(gas);
  const shell = mesh(new THREE.CylinderGeometry(0.035, 0.035, H, 24, 1, true), M.glass, 0, 0.015 + H / 2, 0);
  shell.userData.pickThrough = true;
  shell.castShadow = false;
  g.add(shell);
  for (let i = 1; i < 10; i++) g.add(box(0.012, 0.0015, 0.002, M.plasticLight, 0.03, 0.015 + (i * H) / 10, 0.022));
  g.add(cyl(0.036, 0.036, 0.012, M.plasticGrey, 0, 0.015 + H + 0.006, 0, 24));
  plate(g, ['H₂ (theoretical level)'], 0, 0.03, 0.075, 0.12, { h: 80, border: false, bg: '#123a4a' });
  return { group: g, parts: { gas, H }, ports: { default: V(0, 0.015 + H + 0.015, 0) } };
}

function vent() {
  const g = new THREE.Group();
  g.add(cyl(0.01, 0.01, 0.68, M.tubeO2, 0, 0.6, 0, 12));
  g.add(cyl(0.018, 0.018, 0.05, M.plasticGrey, 0, 0.26, 0, 16));
  plate(g, ['O₂ VENT'], 0.0, 0.31, 0.02, 0.06, { h: 80, border: false, bg: '#4a1a1a' });
  return { group: g, ports: { default: V(0, 0.24, 0) } };
}

function probe() {
  const g = new THREE.Group();
  g.add(cyl(0.003, 0.003, 0.22, M.steel, 0, 0.15, 0, 8));
  g.add(cyl(0.008, 0.008, 0.04, M.black, 0, 0.27, 0, 12));
  return { group: g, ports: { default: V(0, 0.29, 0) } };
}

function espNode() {
  const g = new THREE.Group();
  g.add(rbox(0.13, 0.08, 0.06, 0.008, M.black, 0, 0.04, 0));
  const scr = screen(0.08, 0.04, 256);
  scr.mesh.position.set(0, 0.048, 0.0305);
  g.add(scr.mesh);
  g.add(cyl(0.004, 0.005, 0.08, M.black, 0.055, 0.12, -0.02, 8));
  const l = led(M.ledGreen, 0.004);
  l.position.set(-0.052, 0.07, 0.031);
  g.add(l);
  plate(g, ['ESP32 · MHD'], 0, 0.016, 0.0305, 0.07, { h: 80, border: false });
  return { group: g, parts: { screen: scr, led: l }, ports: { default: V(0, 0.09, 0) } };
}

// ============================================================================================
// GENERIC (user-added)
// ============================================================================================
function genericBox(comp) {
  const g = new THREE.Group();
  g.add(rbox(0.15, 0.15, 0.15, 0.01, colorMat(comp.color), 0, 0.075, 0));
  return { group: g, ports: { default: V(0, 0.17, 0) } };
}
function genericCyl(comp) {
  const g = new THREE.Group();
  g.add(cyl(0.07, 0.07, 0.15, colorMat(comp.color), 0, 0.075, 0, 28));
  return { group: g, ports: { default: V(0, 0.17, 0) } };
}
function enclosure(comp) {
  const g = new THREE.Group();
  g.add(rbox(0.3, 0.35, 0.15, 0.01, colorMat(comp.color || '#5b6670'), 0, 0.175, 0));
  g.add(box(0.26, 0.31, 0.004, M.plasticLight, 0, 0.175, 0.077));
  g.add(box(0.01, 0.06, 0.012, M.black, 0.11, 0.175, 0.082));
  return { group: g, ports: { default: V(0, 0.37, 0) } };
}
function motor(comp) {
  const g = new THREE.Group();
  g.add(cylAxis(0.04, 0.12, colorMat(comp.color || '#2b3238'), 'x', 0, 0.05, 0));
  g.add(box(0.06, 0.08, 0.08, M.black, 0.08, 0.05, 0));
  g.add(cylAxis(0.006, 0.04, M.steel, 'x', 0.13, 0.05, 0));
  g.add(box(0.1, 0.012, 0.08, M.aluDark, 0, 0.006, 0));
  return { group: g, ports: { default: V(0, 0.1, 0) } };
}
function capacitorGeneric(comp) {
  const g = new THREE.Group();
  g.add(cyl(0.03, 0.03, 0.09, colorMat(comp.color || '#24508c'), 0, 0.045, 0, 24));
  g.add(cyl(0.029, 0.029, 0.003, M.steel, 0, 0.0915, 0, 24));
  return { group: g, ports: { default: V(0, 0.1, 0) } };
}
function sign(comp) {
  const g = new THREE.Group();
  g.add(box(0.012, 0.3, 0.012, M.steel, 0, 0.15, 0));
  const p = textPlate([comp.name.slice(0, 28)], { width: 0.3, h: 128, w: 512 });
  p.position.set(0, 0.34, 0.008);
  g.add(p);
  return { group: g, ports: { default: V(0, 0.42, 0) } };
}

export const BUILDERS = {
  panel, mains, fuse, transformer, bridge, 'capacitor-big': capacitorBig, 'capacitor-small': capacitorSmall, regulator, busbar, 'esp-power': espPower, feeder,
  platform, pc, router, opta, terminal, conveyor, esp32, infeed, 'camera-gantry': cameraGantry, sensor, actuator, bin, arm, robot, dock, lanes, parking,
  bench, hood, 'fuse-small': fuseSmall, estop, 'cc-regulator': ccRegulator, 'sensor-module': sensorModule, tank, electrolyte, electrode, diaphragm, magnet,
  'gas-collector': gasCollector, vent, probe, 'esp-node': espNode,
  'generic-box': genericBox, 'generic-cyl': genericCyl, enclosure, motor, capacitor: capacitorGeneric, sign,
};

export function buildComponent(comp) {
  const fn = BUILDERS[comp.template] || genericBox;
  const out = fn(comp);
  out.parts = out.parts || {};
  out.ports = out.ports || { default: new THREE.Vector3(0, 0.2, 0) };
  out.group.traverse((o) => {
    if (o.isMesh) {
      o.userData.componentId = comp.id;
    }
  });
  return out;
}
