// Mini-factory — SEQUENCE LOGIC model, ported from the v1 2D simulation.
// What is reproduced from v1: box spawning (3.2 s), stop & scan under the camera (1.3 s),
// random 15 % reject decision, reject cylinder, arm pick → place on the ready robot with fewer
// deliveries, robot delivery to the farthest free parking place, evacuation when 6/6,
// battery drain/recharge, slow-down when the 12 V bus is below 11.5 V, MQTT messages and topics.
// What it is NOT: a physical model. Speeds, timings and the load profile are illustrative.

import * as THREE from 'three';
import { BELT_TOP, solveArm } from '../scene/builders.js';
import { M } from '../scene/materials.js';
import { easeInOut } from '../util.js';

const BOX = 0.075;
const BOXH = 0.06;
export const ROBOT_STATES = { ready: 'Ready', load: 'Loading', go: 'En route', drop: 'Dropping', back: 'Returning' };
const REQUIRED = ['conveyor', 'camera', 'arm', 'robot1', 'robot2', 'parking'];

export function createFactoryModel(world, engine) {
  const boxGeo = new THREE.BoxGeometry(BOX, BOXH, BOX);
  const tapeGeo = new THREE.BoxGeometry(BOX + 0.001, 0.012, 0.02);
  const edgeGeo = new THREE.EdgesGeometry(boxGeo);
  const edgeMat = {
    none: new THREE.LineBasicMaterial({ color: 0x7a5a2a }),
    ok: new THREE.LineBasicMaterial({ color: 0x3ddc84 }),
    ko: new THREE.LineBasicMaterial({ color: 0xff6b6b }),
  };
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xb58443, roughness: 0.7 });
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  function makeBox(id) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(boxGeo, M.cardboard);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    const tape = new THREE.Mesh(tapeGeo, tapeMat);
    tape.position.y = BOXH / 2 - 0.004;
    g.add(tape);
    const edges = new THREE.LineSegments(edgeGeo, edgeMat.none);
    g.add(edges);
    g.userData.boxId = id;
    return { g, edges };
  }

  const model = {
    id: 'factory-sequence',
    name: 'Mini-factory sequence (v1 logic)',
    system: 'factory',
    kind: 'logic',
    description: 'Behavioural replay of the v1 production sequence in 3D. Decisions, timings and currents are illustrative, not measured.',
    assumptions: [
      'New box every 3.2 s when the entry is free (v1)',
      'Camera scan 1.3 s; decision is RANDOM with 15 % rejects (v1 — no vision model yet)',
      'Arm cycle ≈ 3.3 s; robot and belt speeds scaled from v1 pixels',
      'Robots recharge while waiting at the home position (v1)',
      'Load current profile from v1: 0.45 A base + belt, camera, arm and robot terms',
    ],
    missing: [],
    S: null,

    reset() {
      const S = this.S;
      if (S) for (const b of S.boxes.concat(S.park.flat(), S.binBoxes)) b.g.removeFromParent();
      this.S = {
        id: 0,
        spawn: 0.5,
        boxes: [],
        binBoxes: [],
        cam: { t: 0, box: null, show: 0, res: null },
        ver: 0,
        ext: 0,
        arm: { st: 'idle', t: 0, d: 1, box: null, robot: null, tip: new THREE.Vector3(0.12, 0.32, 0.12), from: new THREE.Vector3(), to: new THREE.Vector3(), open: 1, lift: 0 },
        R: [0, 1].map((i) => ({ i, st: 'ready', t: 0, box: null, n: 0, bat: 100, pos: new THREE.Vector3(), yaw: 0, stop: null, drop: null })),
        park: [[], []],
        stats: { prod: 0, ok: 0, ko: 0, park: 0 },
        force: false,
        evac: 0,
        rr: 0,
        belt: false,
        scan: false,
        load: 0.6,
      };
      for (const role of ['robot1', 'robot2']) {
        const r = world.actor(role);
        if (r?.parts.body) {
          r.parts.body.position.set(0, 0, 0);
          r.parts.body.rotation.y = 0;
        }
      }
      engine.mqtt('usine/controleur', { cmd: 'demarrage' }, { system: 'factory', to: 'opta' });
    },

    forceReject() {
      this.S.force = true;
      engine.mqtt('usine/controleur', { cmd: 'forcer_rejet' }, { system: 'factory', to: 'camera' });
    },

    _send(topic, payload, to) {
      engine.mqtt(topic, payload, { system: 'factory', to });
      const pc = world.actor('pc');
      const target = world.actor(to);
      if (pc && target) world.pulse(pc.comp.id, target.comp.id);
    },

    step(dt, eng) {
      this.missing = REQUIRED.filter((r) => !world.actor(r));
      if (this.missing.length) {
        eng.set('factory.load', 0.45, { unit: 'A', kind: 'logic' });
        return;
      }
      const S = this.S;
      const conv = world.actor('conveyor');
      const cam = world.actor('camera');
      const arm = world.actor('arm');
      const park = world.actor('parking');
      const robots = [world.actor('robot1'), world.actor('robot2')];
      const L = conv.parts.length;
      const k = L / 440; // v1 pixels -> metres
      const XS = -L / 2 + 0.06;
      const XE = L / 2 - 0.06;
      const vs = eng.get('bus.V', 12) < 11.5 ? 0.4 : 1;
      cam.group.getWorldPosition(tmp);
      conv.group.worldToLocal(tmp);
      const XC = Math.min(XE - 0.15, Math.max(XS + 0.1, tmp.x));
      const gap = 42 * k;
      const full = S.park[0].length + S.park[1].length >= 6;

      // ---- infeed
      S.spawn -= dt;
      if (S.spawn <= 0 && !full && !S.boxes.some((b) => b.st === 'belt' && b.x < XS + gap)) {
        const id = ++S.id;
        const { g, edges } = makeBox(id);
        conv.group.add(g);
        const b = { id, g, edges, x: XS, st: 'belt', ok: null, seen: false, t: 0 };
        g.position.set(XS, BELT_TOP + BOXH / 2, 0);
        S.boxes.push(b);
        S.spawn = 3.2;
        S.stats.prod++;
        this._send('usine/conv/entree', { carton: id }, 'opta');
      }

      // ---- conveyor + camera
      const scanning = S.cam.t > 0;
      if (S.cam.show > 0) S.cam.show -= dt;
      if (scanning) {
        S.cam.t -= dt;
        if (S.cam.t <= 0) {
          const b = S.cam.box;
          const ok = !(S.force || Math.random() < 0.15);
          S.force = false;
          b.ok = ok;
          b.edges.material = ok ? edgeMat.ok : edgeMat.ko;
          S.cam.res = ok;
          S.cam.show = 1.4;
          this._send('usine/ai/qualite', { carton: b.id, decision: ok ? 'accepte' : 'rejete' }, 'camera');
          if (ok) S.stats.ok++;
          else {
            S.stats.ko++;
            S.ver = 0.9;
            b.st = 'push';
            b.t = 0;
            world.scene.attach(b.g);
            b.from = b.g.position.clone();
            const bin = world.actor('bin');
            if (bin) {
              bin.group.updateWorldMatrix(true, false);
              b.to = new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.035 + Math.random() * 0.02, (Math.random() - 0.5) * 0.08).applyMatrix4(bin.group.matrixWorld);
            } else {
              b.to = b.from.clone().add(new THREE.Vector3(0, -0.2, -0.3));
            }
            this._send('usine/conv/verin1', { cmd: 'pousser' }, 'opta');
          }
        }
      } else {
        const bs = S.boxes.filter((b) => b.st === 'belt').sort((a, b) => b.x - a.x);
        const blocker = S.arm.st === 'pick' && S.arm.box ? S.arm.box.x - gap : XE;
        bs.forEach((b, i) => {
          const lim = i ? bs[i - 1].x - gap : blocker;
          b.x = Math.min(b.x + 60 * k * vs * dt, lim);
          if (!b.seen && b.x >= XC) {
            b.seen = true;
            b.x = XC;
            S.cam.t = 1.3;
            S.cam.box = b;
            S.cam.res = null;
            this._send('usine/ai/capture', { carton: b.id }, 'camera');
          }
          b.g.position.x = b.x;
        });
      }
      if (S.ver > 0) S.ver -= dt;

      // ---- rejected boxes fly into the bin
      for (const b of S.boxes) {
        if (b.st !== 'push') continue;
        b.t += dt;
        const kk = Math.min(1, b.t / 1.0);
        const e = easeInOut(kk);
        b.g.position.lerpVectors(b.from, b.to, e);
        b.g.position.y += Math.sin(Math.PI * kk) * 0.06;
        b.g.rotation.x = kk * 0.6;
        if (kk >= 1) {
          b.st = 'bin';
          const bin = world.actor('bin');
          if (bin) {
            bin.parts.inside.attach(b.g);
            S.binBoxes.push(b);
            if (S.binBoxes.length > 5) S.binBoxes.shift().g.removeFromParent();
          } else b.g.removeFromParent();
        }
      }
      S.boxes = S.boxes.filter((b) => b.st !== 'bin' && b.st !== 'gone');

      // ---- coordination: arm + robots (v1 Python controller rule)
      const A = S.arm;
      const end = S.boxes.find((b) => b.st === 'belt' && b.ok && b.x >= XE - 0.0005);
      if (A.st === 'idle' && end && !scanning) {
        const rs = S.R.filter((r) => r.st === 'ready' && S.park[r.i].length < 3).sort((a, b) => a.n - b.n || S.park[a.i].length - S.park[b.i].length);
        if (rs.length) {
          const r = rs[0];
          const o = S.R[1 - r.i];
          r.st = 'load';
          end.st = 'arm';
          A.box = end;
          A.robot = r;
          this._armGo('pick', 0.8, this._pickPoint(conv, arm, XE), 0.05);
          A.open = 1;
          S.rr = 0.8;
          this._send('usine/coord', { [`R${r.i + 1}`]: `prend carton ${end.id}`, [`R${o.i + 1}`]: ROBOT_STATES[o.st].toLowerCase() }, `robot${r.i + 1}`);
          if (world.actor('robot1') && world.actor('robot2')) world.pulse(world.actor('robot1').comp.id, world.actor('robot2').comp.id, '#ffa94d');
        }
      }
      this._armStep(dt, arm, robots);

      // ---- robots
      S.R.forEach((r) => {
        const rob = robots[r.i];
        const body = rob.parts.body;
        const move = (target) => {
          const d = tmp2.copy(target).sub(r.pos);
          d.y = 0;
          const dist = d.length();
          const v = 90 * k * dt;
          if (dist > 0.002) r.yaw = Math.atan2(-d.z, d.x);
          r.bat = Math.max(0, r.bat - dt * 0.5);
          if (dist <= v) {
            r.pos.copy(target);
            return true;
          }
          r.pos.addScaledVector(d.normalize(), v);
          return false;
        };
        if (r.st === 'go') {
          if (!r.stop) {
            const slot = park.parts.slots[r.i][S.park[r.i].length];
            const w = slot.clone().applyMatrix4(park.group.matrixWorld);
            const local = rob.group.worldToLocal(w.clone());
            const dir = local.clone().setY(0);
            const len = dir.length();
            r.drop = { world: w, local };
            r.stop = len > 0.13 ? dir.multiplyScalar((len - 0.12) / len) : new THREE.Vector3();
          }
          if (move(r.stop)) {
            r.st = 'drop';
            r.t = 0;
            if (r.box) {
              world.scene.attach(r.box.g);
              r.box.from = r.box.g.position.clone();
            }
          }
        } else if (r.st === 'drop') {
          r.t += dt;
          const kk = Math.min(1, r.t / 0.6);
          if (r.box) {
            r.box.g.position.lerpVectors(r.box.from, tmp.copy(r.drop.world).add(new THREE.Vector3(0, BOXH / 2, 0)), easeInOut(kk));
            r.box.g.position.y += Math.sin(Math.PI * kk) * 0.04;
          }
          if (kk >= 1) {
            const b = r.box;
            if (b) {
              park.group.attach(b.g);
              b.g.rotation.set(0, 0, 0);
              b.st = 'park';
              S.park[r.i].push(b);
              S.boxes = S.boxes.filter((x) => x !== b);
            }
            r.box = null;
            r.n++;
            S.stats.park++;
            r.st = 'back';
            r.stop = null;
            this._send(`usine/robot${r.i + 1}/etat`, { depose: `place ${S.park[r.i].length}` }, `robot${r.i + 1}`);
          }
        } else if (r.st === 'back') {
          if (move(new THREE.Vector3())) {
            r.st = 'ready';
            this._send(`usine/robot${r.i + 1}/etat`, { etat: 'pret' }, `robot${r.i + 1}`);
          }
        } else if (r.st === 'ready') {
          r.bat = Math.min(100, r.bat + dt * 3);
          r.yaw += (0 - r.yaw) * Math.min(1, dt * 4);
        }
        body.position.copy(r.pos);
        let dy = r.yaw - body.rotation.y;
        while (dy > Math.PI) dy -= 2 * Math.PI;
        while (dy < -Math.PI) dy += 2 * Math.PI;
        body.rotation.y += dy * Math.min(1, dt * 8);
      });
      if (S.rr > 0) S.rr -= dt;

      // ---- parking full: evacuation (v1)
      if (full && !S.R.some((r) => r.st === 'go' || r.st === 'drop')) {
        S.evac += dt;
        if (S.evac > 3.5) {
          S.park.flat().forEach((b) => b.g.removeFromParent());
          S.park = [[], []];
          S.evac = 0;
          this._send('usine/parking', { etat: 'evacue' }, 'parking');
        }
      } else S.evac = 0;

      // ---- electrical load profile (v1, illustrative)
      const belt = !scanning && S.boxes.some((b) => b.st === 'belt');
      const moving = S.R.filter((r) => r.st === 'go' || r.st === 'back').length;
      S.load = 0.45 + (scanning ? 0.3 : 0.15) + (belt ? 0.8 * vs : 0) + (A.st !== 'idle' ? 0.9 : 0) + moving * 0.7;
      eng.set('factory.load', S.load, { unit: 'A', kind: 'logic' });
      S.belt = belt;
      S.scan = scanning;
      S.full = full;
      S.vs = vs;
      // belt texture
      if (belt) conv.parts.beltTex.offset.x -= (60 * k * vs * dt) / 0.12;
      this._msgT = (this._msgT || 0) - dt;
      if (this._msgT <= 0) {
        this._msgT = 2;
        this._send('usine/power', { v: +eng.get('bus.V', 12).toFixed(2), i: +eng.get('bus.I', 0).toFixed(2) }, 'esp-power');
      }
    },

    _pickPoint(conv, arm, XE) {
      const w = new THREE.Vector3(XE, BELT_TOP + BOXH / 2, 0).applyMatrix4(conv.group.matrixWorld);
      return arm.group.worldToLocal(w);
    },

    _armGo(st, d, to, lift = 0) {
      const A = this.S.arm;
      A.st = st;
      A.t = 0;
      A.d = d;
      A.from.copy(A.tip);
      A.to.copy(to);
      A.lift = lift;
    },

    _armStep(dt, arm, robots) {
      const A = this.S.arm;
      if (A.st !== 'idle') {
        A.t += dt;
        const kk = Math.min(1, A.t / A.d);
        const e = easeInOut(kk);
        A.tip.lerpVectors(A.from, A.to, e);
        A.tip.y += Math.sin(Math.PI * kk) * A.lift;
        if (A.st === 'grab') A.open = 1 - kk;
        if (A.st === 'release') A.open = kk;
        if (kk >= 1) {
          if (A.st === 'pick') this._armGo('grab', 0.3, A.tip.clone());
          else if (A.st === 'grab') {
            arm.group.add(A.box.g);
            A.box.g.rotation.set(0, 0, 0);
            const rob = robots[A.robot.i];
            const w = new THREE.Vector3(0, rob.parts.topY + BOXH / 2, 0).applyMatrix4(rob.parts.body.matrixWorld);
            this._armGo('carry', 1.1, arm.group.worldToLocal(w), 0.12);
          } else if (A.st === 'carry') this._armGo('release', 0.3, A.tip.clone());
          else if (A.st === 'release') {
            const b = A.box;
            const r = A.robot;
            const rob = robots[r.i];
            rob.parts.body.add(b.g);
            b.g.position.set(0, rob.parts.topY + BOXH / 2, 0);
            b.g.rotation.set(0, 0, 0);
            b.st = 'robot';
            r.box = b;
            r.st = 'go';
            A.box = null;
            this._send(`usine/robot${r.i + 1}/cmd`, { va_a: `place ${this.S.park[r.i].length + 1}`, carton: b.id }, `robot${r.i + 1}`);
            this._armGo('home', 0.8, new THREE.Vector3(0.12, 0.32, 0.12), 0.04);
          } else A.st = 'idle';
        }
      }
      solveArm(arm.parts, A.tip, A.open);
      if (A.box && (A.st === 'grab' || A.st === 'carry' || A.st === 'release')) {
        A.box.g.position.copy(A.tip);
        if (A.box.g.parent !== arm.group) arm.group.add(A.box.g);
      } else if (A.box && A.st === 'pick') {
        // box waits at the end of the belt
      }
    },

    /** Visual state of devices (runs even when paused). */
    render(dt) {
      const S = this.S;
      if (!S) return;
      const cam = world.actor('camera');
      if (cam) {
        cam.parts.cone.visible = S.scan;
        cam.parts.ringMat.emissiveIntensity = S.scan ? 2.2 : 0.15;
        this._camT = (this._camT || 0) + dt;
        if (this._camT > 0.2) {
          this._camT = 0;
          const label = S.scan ? 'SCANNING' : S.cam.show > 0 ? (S.cam.res ? 'ACCEPTED' : 'REJECTED') : 'READY';
          const col = S.scan ? '#4dabf7' : S.cam.show > 0 ? (S.cam.res ? '#3ddc84' : '#ff6b6b') : '#8b9bab';
          cam.parts.screen.draw((g, w, h) => {
            g.fillStyle = '#05080b';
            g.fillRect(0, 0, w, h);
            g.fillStyle = col;
            g.font = '700 44px Space Grotesk, Inter, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(label, w / 2, h / 2 + 2);
          });
        }
      }
      const rej = world.actor('reject');
      if (rej?.parts.rod) {
        const target = S.ver > 0.5 ? 1 : 0;
        S.ext += (target - S.ext) * Math.min(1, dt * 14);
        rej.parts.rod.scale.y = 0.02 + 0.2 * S.ext;
        rej.parts.push.position.z = -0.035 - 0.2 * S.ext;
      }
      const pres = world.actor('presence');
      if (pres?.parts.beam) pres.parts.beam.material.opacity = S.scan ? 0.95 : 0.35;
      const opta = world.actor('opta');
      if (opta?.parts.leds) {
        const on = [S.belt, S.scan, S.ver > 0, S.arm.st !== 'idle'];
        opta.parts.leds.forEach((l, i) => (l.material = on[i] ? M.ledGreen : M.ledOff));
      }
      this._blink = (this._blink || 0) + dt;
      ['robot1', 'robot2'].forEach((role, i) => {
        const rob = world.actor(role);
        if (!rob) return;
        const r = S.R[i];
        const moving = r.st !== 'ready';
        rob.parts.status.material = moving ? M.ledBlue : M.ledGreen;
        rob.parts.mast.material = moving && Math.sin(this._blink * 8) > 0 ? M.ledAmber : M.ledOff;
      });
      const park = world.actor('parking');
      if (park?.parts.screen && (this._pkT = (this._pkT || 0) + dt) > 0.3) {
        this._pkT = 0;
        const n = S.park[0].length + S.park[1].length;
        park.parts.screen.draw((g, w, h) => {
          g.fillStyle = '#05080b';
          g.fillRect(0, 0, w, h);
          g.fillStyle = n >= 6 ? '#ffa94d' : '#e8eef4';
          g.font = '700 54px JetBrains Mono, monospace';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(`${n} / 6`, w / 2, h / 2 + 3);
        });
      }
      const pc = world.actor('pc');
      if (pc?.parts.screen && (this._pcT = (this._pcT || 0) + dt) > 0.5) {
        this._pcT = 0;
        drawDashboard(pc.parts.screen, S, engine);
      }
    },
  };
  return model;
}

function drawDashboard(scr, S, engine) {
  scr.draw((g, w, h) => {
    g.fillStyle = '#0d141b';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#15202b';
    g.fillRect(0, 0, w, 52);
    g.fillStyle = '#e8eef4';
    g.font = '700 26px Space Grotesk, Inter, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('Mini-factory supervision', 18, 27);
    const V = engine.get('bus.V', 12);
    const alert = V < 11.5 ? ['Undervoltage 12 V', '#ff6b6b'] : S.full ? ['Parking full: evacuation', '#ffa94d'] : ['Nominal', '#3ddc84'];
    g.fillStyle = alert[1];
    g.font = '600 20px Inter, sans-serif';
    g.textAlign = 'right';
    g.fillText(alert[0], w - 18, 27);
    g.textAlign = 'left';
    const st = S.stats;
    const q = st.ok + st.ko ? `${Math.round((st.ok / (st.ok + st.ko)) * 100)} %` : '—';
    const kpi = [['Produced', st.prod], ['Accepted', st.ok], ['Rejected', st.ko], ['Delivered', st.park], ['Quality', q]];
    const cw = (w - 36) / 5;
    kpi.forEach(([k, v], i) => {
      const x = 18 + i * cw;
      g.fillStyle = '#15202b';
      g.fillRect(x, 66, cw - 10, 92);
      g.fillStyle = '#8da2b5';
      g.font = '500 17px Inter, sans-serif';
      g.fillText(k, x + 10, 86);
      g.fillStyle = '#e8eef4';
      g.font = '700 38px JetBrains Mono, monospace';
      g.fillText(String(v), x + 10, 132);
    });
    g.font = '500 16px JetBrains Mono, monospace';
    engine.log.slice(0, 7).forEach((m, i) => {
      g.fillStyle = '#4dabf7';
      g.fillText(m.topic, 18, 186 + i * 25);
      g.fillStyle = '#8da2b5';
      g.fillText(m.payload.slice(0, 44), 300, 186 + i * 25);
    });
    g.fillStyle = '#f2b705';
    g.font = '600 15px Inter, sans-serif';
    g.fillText('SIMULATED DATA — v1 sequence logic', 18, h - 16);
  });
}
