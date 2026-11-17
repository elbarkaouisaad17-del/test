// MHD electrolysis cell — what is computed and how it is labelled:
//  ANALYTICAL: theoretical H₂/O₂ production (Faraday's law, 100 % faradaic efficiency, 25 °C, 1 atm),
//              current density J = I / A (A = assumed electrode area), force density |f| = J·B
//              (uniform field assumption) and the DIRECTION of f = J × B from the magnet positions.
//  VISUAL:     bubbles, charge-flow dots, collector level animation.
//  HYPOTHESIS: (off by default) MHD-induced circulation and faster bubble detachment. Not validated.
//  NOT MODELLED: cell voltage, efficiency, temperature. They must come from measurements.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { TANK } from '../scene/builders.js';

/** Solid arrow (shaft + head) readable at any zoom, unlike 1-px line arrows. */
function arrow(dir, origin, len, color, r = 0.0024) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: true });
  const head = Math.min(0.016, len * 0.35);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len - head, 8), mat);
  shaft.position.y = (len - head) / 2;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 2.6, head, 12), mat);
  cone.position.y = len - head / 2;
  g.add(shaft, cone);
  g.position.copy(origin);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return g;
}

function vecLabel(text, cls) {
  const el = document.createElement('div');
  el.className = `vec-label ${cls}`;
  el.textContent = text;
  return new CSS2DObject(el);
}

export const FARADAY = 96485.33; // C/mol
export const VM_25C = 24.465; // L/mol at 25 °C, 1 atm (ideal gas)
export const H2_ML_MIN_PER_A = (60 / (2 * FARADAY)) * VM_25C * 1000; // ≈ 7.61 mL/min per A
export const E_REV = 1.23; // V, reversible voltage at 25 °C
export const E_TN = 1.48; // V, thermoneutral voltage (HHV basis)

const MAX_B = 420;

export function createMhdModel(world, engine) {
  const sphere = new THREE.SphereGeometry(1, 10, 8);
  const matH = new THREE.MeshStandardMaterial({ color: 0xc8f2ff, emissive: 0x2a7790, emissiveIntensity: 0.35, roughness: 0.1, transparent: true, opacity: 0.85 });
  const matO = new THREE.MeshStandardMaterial({ color: 0xffc9c9, emissive: 0x8a3b3b, emissiveIntensity: 0.35, roughness: 0.1, transparent: true, opacity: 0.85 });
  const dummy = new THREE.Object3D();
  const tmp = new THREE.Vector3();

  const model = {
    id: 'mhd-cell',
    name: 'MHD electrolysis cell',
    system: 'mhd',
    kind: 'analytical',
    description: 'Faraday production, current density and Lorentz force density from the setpoints. Bubbles are a visual animation. Cell voltage is not modelled: it must be measured.',
    assumptions: [
      '100 % faradaic efficiency, ideal gas at 25 °C and 1 atm (Faraday upper bound)',
      'Electrode area = value entered below (v1 illustrative model used 20 cm²)',
      'Uniform magnetic field B equal to the value entered (real field must be measured)',
      'Bus current = cell current (worst case, linear current regulator)',
    ],
    p: { running: true, I: 1.5, magnets: true, B: 0.3, area: 20, hypothesis: false, capacity: 250 },
    out: {},
    vol: 0,
    bubbles: [],
    acc: { h: 0, o: 0 },
    visuals: null,

    reset() {
      this.vol = 0;
      this.bubbles = [];
      this.acc = { h: 0, o: 0 };
    },

    _ensureVisuals() {
      const tank = world.actor('tank');
      if (!tank) {
        this.visuals = null;
        return null;
      }
      if (this.visuals && this.visuals.tankGroup === tank.group) return this.visuals;
      const fx = tank.parts.fx;
      fx.clear();
      const ih = new THREE.InstancedMesh(sphere, matH, MAX_B);
      const io = new THREE.InstancedMesh(sphere, matO, MAX_B);
      ih.count = 0;
      io.count = 0;
      ih.frustumCulled = io.frustumCulled = false;
      fx.add(ih, io);
      const fields = new THREE.Group();
      fx.add(fields);
      const flow = new THREE.Group();
      fx.add(flow);
      this.visuals = { tankGroup: tank.group, ih, io, fields, flow, built: '' };
      return this.visuals;
    },

    /** Directions in tank-local space from the actual component positions. */
    _geometry(tank) {
      const loc = (role) => {
        const a = world.actor(role);
        if (!a) return null;
        a.group.getWorldPosition(tmp);
        return tank.group.worldToLocal(tmp.clone());
      };
      const cat = loc('cathode');
      const an = loc('anode');
      const n = loc('magnet-n');
      const s = loc('magnet-s');
      const J = cat && an ? cat.clone().sub(an).setY(0).normalize() : null; // ionic current: anode → cathode
      const B = n && s ? s.clone().sub(n).setY(0).normalize() : null; // field: N face → S face
      const F = J && B ? new THREE.Vector3().crossVectors(J, B) : null;
      return { cat, an, J, B, F };
    },

    step(dt, eng) {
      const p = this.p;
      const I = p.running ? p.I : 0;
      const A = Math.max(1e-6, p.area / 1e4);
      const J = I / A;
      const B = p.magnets ? p.B : 0;
      const f = J * B;
      const h2 = I * H2_ML_MIN_PER_A;
      this.vol += (h2 * dt) / 60;
      if (this.vol > p.capacity) this.vol = 0;
      this.out = { I, J, B, f, h2, o2: h2 / 2, vol: this.vol };
      eng.set('mhd.I', I, { unit: 'A', kind: 'logic' });
      eng.set('mhd.h2Rate', h2, { unit: 'mL/min', kind: 'analytical' });
      eng.set('mhd.f', f, { unit: 'N/m³', kind: 'analytical' });
      eng.set('mhd.busLoad', I, { unit: 'A', kind: 'analytical' });
      this._pubT = (this._pubT || 0) - dt;
      if (this._pubT <= 0) {
        this._pubT = 3;
        eng.mqtt('usine/h2/cellule', { i: +I.toFixed(2), debit_theorique_ml_min: +h2.toFixed(1), aimants: p.magnets, u: null }, { system: 'mhd', to: 'mhd-esp' });
        this._ledT = 0.25;
      }
      // bubbles (visual)
      const tank = world.actor('tank');
      if (!tank) return;
      const g = this._geometry(tank);
      if (!g.cat || !g.an) return;
      const hyp = p.hypothesis && p.magnets && g.F;
      this.acc.h += 14 * I * dt;
      this.acc.o += 7 * I * dt;
      const spawn = (kind, el, toward) => {
        if (this.bubbles.length >= MAX_B * 2) return;
        this.bubbles.push({
          k: kind,
          x: el.x + toward * 0.004,
          y: 0.03 + Math.random() * 0.12,
          z: (Math.random() - 0.5) * 0.09,
          r: 0.0008 + Math.random() * 0.0006,
          t: 0,
          td: (0.5 + Math.random() * 0.8) / (hyp ? 1 + f / 800 : 1),
          s: 0,
          side: toward,
        });
      };
      const tw = (el, other) => Math.sign(other.x - el.x) || 1;
      while (this.acc.h >= 1) {
        this.acc.h--;
        spawn('h', g.cat, tw(g.cat, g.an));
      }
      while (this.acc.o >= 1) {
        this.acc.o--;
        spawn('o', g.an, tw(g.an, g.cat));
      }
      const top = TANK.T + TANK.LIQ - 0.003;
      const upward = hyp ? Math.sign(g.F.y || 1) : 0;
      for (const b of this.bubbles) {
        if (!b.s) {
          b.t += dt;
          b.r = Math.min(b.r + dt * 0.0011, 0.0026);
          if (b.t > b.td) b.s = 1;
        } else {
          b.y += (0.045 + b.r * 9 + (hyp ? Math.min(0.03, f * 0.00012) * upward : 0)) * dt;
          b.x += b.side * 0.004 * dt + Math.sin(engine.t * 6 + b.y * 40) * 0.00012;
        }
      }
      this.bubbles = this.bubbles.filter((b) => b.y < top);
    },

    render(dt) {
      const v = this._ensureVisuals();
      const tank = world.actor('tank');
      const p = this.p;
      const o = this.out;
      if (v && tank) {
        let nh = 0;
        let no = 0;
        for (const b of this.bubbles) {
          const im = b.k === 'h' ? v.ih : v.io;
          const idx = b.k === 'h' ? nh++ : no++;
          if (idx >= MAX_B) continue;
          dummy.position.set(b.x, b.y, b.z);
          dummy.scale.setScalar(b.r);
          dummy.updateMatrix();
          im.setMatrixAt(idx, dummy.matrix);
        }
        v.ih.count = Math.min(nh, MAX_B);
        v.io.count = Math.min(no, MAX_B);
        v.ih.instanceMatrix.needsUpdate = true;
        v.io.instanceMatrix.needsUpdate = true;
        this._fields(v, tank, dt);
        tank.group.getWorldPosition(tmp);
        const near = world.camera ? world.camera.position.distanceTo(tmp) < 1.6 && world.visible !== false : false;
        v.fields.children.forEach((c) => c.isCSS2DObject && (c.visible = near));
      }
      const col = world.actor('h2-store');
      if (col?.parts.gas) {
        const k = Math.min(1, this.vol / p.capacity);
        col.parts.gas.scale.y = Math.max(0.001, k * (col.parts.H - 0.03));
      }
      const cc = world.actor('cc-regulator');
      if (cc?.parts.screen && (this._ccT = (this._ccT || 0) + dt) > 0.3) {
        this._ccT = 0;
        cc.parts.screen.draw((g, w, h) => {
          g.fillStyle = '#04120b';
          g.fillRect(0, 0, w, h);
          g.fillStyle = p.running ? '#3ddc84' : '#556';
          g.font = '700 58px JetBrains Mono, monospace';
          g.textBaseline = 'middle';
          g.fillText(p.running ? `${o.I?.toFixed(2) ?? '0.00'} A` : 'OFF', 12, h / 2 + 2);
        });
      }
      const esp = world.actor('mhd-esp');
      if (esp?.parts.screen && (this._espT = (this._espT || 0) + dt) > 0.4) {
        this._espT = 0;
        esp.parts.screen.draw((g, w, h) => {
          g.fillStyle = '#05080b';
          g.fillRect(0, 0, w, h);
          g.font = '600 22px JetBrains Mono, monospace';
          g.fillStyle = '#e8eef4';
          g.fillText(`I  ${(o.I ?? 0).toFixed(2)} A`, 10, 28);
          g.fillStyle = '#9be7ff';
          g.fillText(`H2 ${(o.h2 ?? 0).toFixed(1)} mL/min*`, 10, 58);
          g.fillStyle = '#ffa94d';
          g.fillText('U, T: measure', 10, 88);
          g.font = '500 15px Inter, sans-serif';
          g.fillStyle = '#8da2b5';
          g.fillText('* Faraday, theoretical', 10, h - 8);
        });
      }
      if (esp?.parts.led) {
        this._ledT = Math.max(0, (this._ledT || 0) - dt);
        esp.parts.led.visible = this._ledT > 0 || Math.sin(engine.t * 2) > -0.6;
      }
    },

    _fields(v, tank, dt) {
      const show = world.layers.fields;
      const p = this.p;
      const g = this._geometry(tank);
      const key = [show, p.magnets, p.hypothesis, p.running, g.J?.toArray().map((x) => x.toFixed(2)), g.B?.toArray().map((x) => x.toFixed(2)), p.B.toFixed(2), p.I.toFixed(1)].join();
      if (key !== v.built) {
        v.built = key;
        v.fields.clear();
        v.flow.clear();
        v.dots = [];
        v.circ = [];
        if (show && g.J && p.running) {
          const jc = 0xf2b705;
          for (const y of [0.06, 0.12]) {
            const start = g.an.clone().setY(y).addScaledVector(g.J, 0.012);
            const len = g.an.distanceTo(g.cat) - 0.03;
            v.fields.add(arrow(g.J, start, Math.max(0.03, len), jc, 0.0016));
            for (let i = 0; i < 4; i++) {
              const d = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), new THREE.MeshBasicMaterial({ color: jc }));
              v.flow.add(d);
              v.dots.push({ m: d, start, len, ph: i / 4 });
            }
          }
        }
        if (show && g.B && p.magnets) {
          const op = Math.min(1, 0.35 + p.B * 1.3);
          for (const x of [-0.09, -0.03, 0.03, 0.09]) {
            for (const y of [0.05, 0.11]) {
              const start = new THREE.Vector3(x, y, 0).addScaledVector(g.B, -0.065);
              const a = arrow(g.B, start, 0.13, 0x22b8cf, 0.0014);
              a.children.forEach((m) => (m.material.opacity = op));
              v.fields.add(a);
            }
          }
          if (g.F && g.J && p.running) {
            const len = 0.035 + Math.min(0.05, Math.log10(1 + this.out.f / 20 || 1) * 0.02);
            for (const x of [-0.04, 0.04]) {
              v.fields.add(arrow(g.F, new THREE.Vector3(x, 0.07, 0.0), len, 0xff5252, 0.0026));
            }
          }
          if (g.J && p.running) {
            const lj = vecLabel('J (ionic current)', 'vl-j');
            lj.position.copy(g.an.clone().setY(0.03).lerp(g.cat.clone().setY(0.03), 0.5));
            v.fields.add(lj);
          }
          const lb = vecLabel('B', 'vl-b');
          lb.position.set(0.11, 0.05, 0.075);
          v.fields.add(lb);
          if (g.F && g.J && p.running) {
            const lf = vecLabel('f = J × B', 'vl-f');
            lf.position.set(0.04, 0.165, 0.0);
            v.fields.add(lf);
          }
          if (p.hypothesis && g.F && p.running) {
            const up = Math.sign(g.F.y || 1);
            for (const [x, dir] of [[-0.035, up], [0.035, up], [-0.115, -up], [0.115, -up]]) {
              for (let i = 0; i < 4; i++) {
                const c = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.01, 8), new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: 0.75 }));
                if (dir < 0) c.rotation.z = Math.PI;
                v.flow.add(c);
                v.circ.push({ m: c, x, dir, ph: i / 4 });
              }
            }
          }
        }
      }
      // animate dots & circulation (visual only)
      const t = engine.t;
      const jdir = g.J || new THREE.Vector3(-1, 0, 0);
      for (const d of v.dots || []) {
        const k = (d.ph + t * 0.35 * Math.max(0.3, p.I / 3)) % 1;
        d.m.position.copy(d.start).addScaledVector(jdir, k * d.len);
      }
      for (const c of v.circ || []) {
        const k = (c.ph + t * 0.3) % 1;
        c.m.position.set(c.x, c.dir > 0 ? 0.025 + k * 0.12 : 0.145 - k * 0.12, 0.0);
      }
    },
  };
  return model;
}
