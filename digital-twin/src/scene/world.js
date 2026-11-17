// 3D world: renderer, environment, component objects, connections, labels, picking, camera.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildComponent } from './builders.js';
import { M, floorTexture, hazardTexture, floorDecal } from './materials.js';
import { LINK_KINDS } from '../data/schema.js';
import { Emitter, clamp, easeCubic, isTouch, prefersReducedMotion, esc } from '../util.js';

const tmpV = new THREE.Vector3();
const tmpBox = new THREE.Box3();

/** Floor areas of each installation (world coordinates). Kept apart on purpose. */
const ZONES = {
  factory: { x0: -6.15, x1: -1.75, z0: -0.55, z1: 2.25, title: 'SYSTEM A · SMART MINI-FACTORY', sub: 'Conveyor · inspection · arm · mobile robots · MQTT' },
  mhd: { x0: 2.05, x1: 4.75, z0: -0.35, z1: 1.75, title: 'SYSTEM B · MHD ELECTROLYSIS CELL', sub: 'Independent installation · H₂ / O₂ · magnets' },
  power: { x0: -1.45, x1: 1.45, z0: -3.45, z1: -2.25, title: 'SHARED 12 V DC SUPPLY', sub: 'Only common element of A and B' },
};

export class World extends Emitter {
  constructor(host, store) {
    super();
    this.host = host;
    this.store = store;
    this.objs = new Map(); // componentId -> {group, parts, ports, sig, label, comp}
    this.sysGroups = new Map();
    this.links = []; // {link, curve, obj}
    this.pulses = [];
    this.layers = { labels: true, power: true, data: true, signal: true, gas: true, mech: false, fields: true, zones: true };
    this.mode = 'present';
    this.selectedId = null;
    this.hoverId = null;
    this.frameHooks = [];
    this.tween = null;
    this.lowPower = isTouch();
    this._init();
  }

  // ------------------------------------------------------------------ setup
  _init() {
    const w = this.host.clientWidth || 800;
    const h = this.host.clientHeight || 600;
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.lowPower ? 1.75 : 2));
    r.setSize(w, h);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'gl';
    r.domElement.setAttribute('aria-label', '3D view of the installations. Drag to rotate, pinch or scroll to zoom, tap a component to inspect it.');
    r.domElement.setAttribute('role', 'img');
    this.host.appendChild(r.domElement);
    this.renderer = r;

    const lr = new CSS2DRenderer();
    lr.setSize(w, h);
    lr.domElement.className = 'labels-layer';
    this.host.appendChild(lr.domElement);
    this.labelRenderer = lr;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.02, 160);
    this.camera.position.set(0.5, 6, 10);

    const oc = new OrbitControls(this.camera, r.domElement);
    oc.enableDamping = true;
    oc.dampingFactor = 0.08;
    oc.maxPolarAngle = Math.PI * 0.49;
    oc.minDistance = 0.25;
    oc.maxDistance = 45;
    oc.target.set(0, 0.6, -0.3);
    oc.screenSpacePanning = true;
    this.controls = oc;
    oc.addEventListener('start', () => {
      this.tween = null;
    });

    const tc = new TransformControls(this.camera, r.domElement);
    tc.setSize(0.8);
    tc.addEventListener('dragging-changed', (e) => {
      oc.enabled = !e.value;
      if (!e.value) this._commitTransform();
    });
    tc.addEventListener('objectChange', () => this._liveTransform());
    this.gizmo = tc;
    this.scene.add(tc.getHelper());

    this._lights();
    this._environment();
    this._pointer();

    this.selBox = new THREE.Box3Helper(new THREE.Box3(), 0xf2b705);
    this.selBox.visible = false;
    this.selBox.material.depthTest = false;
    this.selBox.renderOrder = 10;
    this.scene.add(this.selBox);
    this.hoverBox = new THREE.Box3Helper(new THREE.Box3(), 0x9fb0c0);
    this.hoverBox.visible = false;
    this.hoverBox.material.transparent = true;
    this.hoverBox.material.opacity = 0.6;
    this.scene.add(this.hoverBox);

    this.linkGroup = new THREE.Group();
    this.scene.add(this.linkGroup);
    this.pulseGeo = new THREE.SphereGeometry(0.018, 10, 8);

    new ResizeObserver(() => this.resize()).observe(this.host);
    this.clock = new THREE.Clock();
    this.syncAll();
    this.frame('global', true);
  }

  _lights() {
    const hemi = new THREE.HemisphereLight(0xdde6ef, 0x1d232a, 0.55);
    this.scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(-3, 9, 6);
    sun.castShadow = true;
    const ms = this.lowPower ? 1024 : 2048;
    sun.shadow.mapSize.set(ms, ms);
    const c = sun.shadow.camera;
    c.left = -8;
    c.right = 8;
    c.top = 7;
    c.bottom = -7;
    c.near = 1;
    c.far = 25;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.sun = sun;
    const fill = new THREE.DirectionalLight(0xbfd4ff, 0.45);
    fill.position.set(6, 4, -4);
    this.scene.add(fill);
  }

  _environment() {
    const env = new THREE.Group();
    this.envGroup = env;
    this.scene.add(env);
    // floor
    this.floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(true), roughness: 0.85, metalness: 0.05 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 16), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    floor.userData.isFloor = true;
    env.add(floor);
    this.floor = floor;
    // walls
    this.wallMat = new THREE.MeshStandardMaterial({ color: 0x1f2832, roughness: 0.9 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(26, 4.6, 0.2), this.wallMat);
    back.position.set(0, 2.3, -4.3);
    back.receiveShadow = true;
    env.add(back);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.6, 12), this.wallMat);
    left.position.set(-8.6, 2.3, 1.7);
    left.receiveShadow = true;
    env.add(left);
    const band = new THREE.Mesh(new THREE.BoxGeometry(26, 0.12, 0.02), M.amber);
    band.position.set(0, 1.2, -4.19);
    env.add(band);
    for (let x = -12; x <= 12; x += 3) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 0.3), this.wallMat);
      col.position.set(x, 2.3, -4.1);
      col.castShadow = true;
      env.add(col);
    }
    // wall-mounted light bars along the back wall
    for (const x of [-6, -2, 2, 6]) {
      const fx = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.08), M.lightPanel);
      fx.position.set(x, 3.6, -4.15);
      env.add(fx);
    }
    // zones
    const hz = hazardTexture();
    this.zoneGroup = new THREE.Group();
    env.add(this.zoneGroup);
    const sysColor = { factory: '#3987e5', mhd: '#199e70', power: '#f2b705' };
    for (const [id, zn] of Object.entries(ZONES)) {
      const w = zn.x1 - zn.x0;
      const d = zn.z1 - zn.z0;
      const tint = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshStandardMaterial({ color: sysColor[id], transparent: true, opacity: 0.08, roughness: 1, depthWrite: false }),
      );
      tint.rotation.x = -Math.PI / 2;
      tint.position.set((zn.x0 + zn.x1) / 2, 0.003, (zn.z0 + zn.z1) / 2);
      tint.receiveShadow = true;
      this.zoneGroup.add(tint);
      const stripe = (len, x, z, rot) => {
        const t = hz.clone();
        t.needsUpdate = true;
        t.repeat.set(len / 0.5, 1);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.08), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = rot;
        m.position.set(x, 0.004, z);
        m.receiveShadow = true;
        this.zoneGroup.add(m);
      };
      stripe(w, (zn.x0 + zn.x1) / 2, zn.z0, 0);
      stripe(w, (zn.x0 + zn.x1) / 2, zn.z1, 0);
      stripe(d, zn.x0, (zn.z0 + zn.z1) / 2, Math.PI / 2);
      stripe(d, zn.x1, (zn.z0 + zn.z1) / 2, Math.PI / 2);
      const decal = floorDecal(zn.title, zn.sub, sysColor[id], Math.min(3.0, w * 0.86));
      decal.position.set(zn.x0 + 0.1 + Math.min(3.0, w * 0.86) / 2, 0.006, zn.z1 - 0.32);
      this.zoneGroup.add(decal);
      // big zone label (HTML)
      const el = document.createElement('button');
      el.className = `zone-label zone-${id}`;
      el.type = 'button';
      el.innerHTML = `<span class="zl-k">${id === 'power' ? 'Shared' : id === 'factory' ? 'System A' : 'System B'}</span><span class="zl-n">${
        id === 'power' ? '12 V DC supply' : id === 'factory' ? 'Smart Mini-Factory' : 'MHD Electrolysis Cell'
      }</span>`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.emit('zone', id);
      });
      const lbl = new CSS2DObject(el);
      lbl.position.set((zn.x0 + zn.x1) / 2, id === 'power' ? 2.45 : 2.0, (zn.z0 + zn.z1) / 2);
      lbl.userData.zone = id;
      this.scene.add(lbl);
      (this.zoneLabels ||= []).push(lbl);
    }
    // aisle line between the installations
    const aisle = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 5.5), new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.35 }));
    aisle.rotation.x = -Math.PI / 2;
    aisle.position.set(0.15, 0.004, 0.9);
    env.add(aisle);
    // cable trays from the shared supply (feeders run inside)
    const trayMat = M.aluDark;
    const tray = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, 0.12), trayMat);
      m.position.set((x0 + x1) / 2, 0.0175, (z0 + z1) / 2);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      m.receiveShadow = true;
      env.add(m);
    };
    tray(-4.75, -1.9, 0.66, -1.9);
    tray(0.92, -1.75, 2.62, -1.75);
    tray(0.66, -2.8, 0.66, -1.9);
    tray(0.92, -2.8, 0.92, -1.75);
    this.applyTheme(true);
  }

  applyTheme(dark) {
    this.dark = dark;
    const bg = dark ? 0x0b1118 : 0xdfe5ea;
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.Fog(bg, 16, 34);
    this.floorMat.map = floorTexture(dark);
    this.floorMat.needsUpdate = true;
    this.wallMat.color.set(dark ? 0x1f2832 : 0xb9c3cc);
    this.hemi.intensity = dark ? 0.55 : 0.9;
    this.scene.environmentIntensity = dark ? 0.55 : 0.75;
  }

  // ------------------------------------------------------------------ components
  _sig(c) {
    return [c.template, c.color, c.role, c.pole, c.system, c.template === 'sign' ? c.name : ''].join('|');
  }

  _sysGroup(sysId) {
    if (!this.sysGroups.has(sysId)) {
      const g = new THREE.Group();
      g.userData.systemId = sysId;
      this.scene.add(g);
      this.sysGroups.set(sysId, g);
    }
    const g = this.sysGroups.get(sysId);
    const s = this.store.system(sysId);
    if (s) g.position.fromArray(s.origin || [0, 0, 0]);
    return g;
  }

  syncAll() {
    const comps = this.store.p.components;
    const seen = new Set();
    const rebuilt = [];
    for (const s of this.store.p.systems) this._sysGroup(s.id);
    for (const c of comps) {
      seen.add(c.id);
      const rec = this.objs.get(c.id);
      const sig = this._sig(c);
      if (!rec || rec.sig !== sig) {
        if (rec) this._disposeObj(c.id);
        this._createObj(c, sig);
        rebuilt.push(c.id);
      } else {
        rec.comp = c;
        this._applyTransform(c);
        this._updateLabel(c);
      }
    }
    for (const id of [...this.objs.keys()]) if (!seen.has(id)) {
      this._disposeObj(id);
      rebuilt.push(id);
    }
    this.roleMap = new Map(comps.filter((c) => c.role).map((c) => [c.role, c.id]));
    this.buildLinks();
    if (this.selectedId && !this.objs.has(this.selectedId)) this.select(null);
    else if (this.selectedId) this._attachGizmo();
    if (rebuilt.length) this.emit('rebuilt', rebuilt);
  }

  _createObj(c, sig) {
    const built = buildComponent(c);
    const g = built.group;
    g.userData.componentId = c.id;
    g.name = c.id;
    const parent = this._sysGroup(c.system);
    parent.add(g);
    // label
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'c-label';
    el.dataset.id = c.id;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.emit('pick', c.id, { fromLabel: true });
    });
    const label = new CSS2DObject(el);
    g.add(label);
    const rec = { group: g, parts: built.parts, ports: built.ports, sig, label, comp: c, localTop: 0.2 };
    this.objs.set(c.id, rec);
    this._applyTransform(c);
    // label height from local bounding box (measured once, before animation)
    g.updateMatrixWorld(true);
    tmpBox.makeEmpty();
    g.traverse((o) => {
      if (o.isMesh && o.geometry) {
        o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        tmpBox.union(b);
      }
    });
    if (!tmpBox.isEmpty()) {
      const top = g.worldToLocal(new THREE.Vector3(0, tmpBox.max.y, 0)).y;
      const cx = tmpBox.getCenter(new THREE.Vector3());
      const lc = g.worldToLocal(cx.clone());
      rec.localTop = top;
      label.position.set(lc.x, top + 0.03, lc.z);
    }
    this._updateLabel(c);
    this._refreshPickables();
  }

  _disposeObj(id) {
    const rec = this.objs.get(id);
    if (!rec) return;
    if (this.gizmo.object === rec.group) this.gizmo.detach();
    rec.label.element.remove();
    rec.group.removeFromParent();
    rec.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose();
      }
    });
    this.objs.delete(id);
    this._refreshPickables();
  }

  _applyTransform(c) {
    const rec = this.objs.get(c.id);
    if (!rec) return;
    const parent = this._sysGroup(c.system);
    if (rec.group.parent !== parent) parent.add(rec.group);
    rec.group.position.fromArray(c.pos || [0, 0, 0]);
    rec.group.rotation.y = THREE.MathUtils.degToRad(c.rotY || 0);
    const s = Number(c.scale) || 1;
    rec.group.scale.setScalar(s);
  }

  _updateLabel(c) {
    const rec = this.objs.get(c.id);
    if (!rec) return;
    const el = rec.label.element;
    el.innerHTML = `<i class="dot st-${esc(c.status)}"></i>${esc(c.name)}`;
    el.classList.toggle('is-sel', c.id === this.selectedId);
  }

  _refreshPickables() {
    this.pickables = [];
    for (const rec of this.objs.values()) rec.group.traverse((o) => o.isMesh && this.pickables.push(o));
  }

  get(id) {
    return this.objs.get(id) || null;
  }
  actor(role) {
    const id = this.roleMap?.get(role);
    return id ? this.objs.get(id) || null : null;
  }

  /** World position of a component port (default: its top). */
  portWorld(id, port = 'default', out = new THREE.Vector3()) {
    const rec = this.objs.get(id);
    if (!rec) return null;
    const p = rec.ports[port] || rec.ports.default || new THREE.Vector3(0, rec.localTop, 0);
    rec.group.updateWorldMatrix(true, false);
    return out.copy(p).applyMatrix4(rec.group.matrixWorld);
  }

  // ------------------------------------------------------------------ connections
  buildLinks() {
    for (const l of this.links) {
      l.obj.removeFromParent();
      l.obj.geometry?.dispose();
    }
    this.links = [];
    for (const link of this.store.p.connections) {
      const a = this.portWorld(link.from, link.fromPort || 'default');
      const b = this.portWorld(link.to, link.toPort || 'default');
      if (!a || !b) continue;
      const curve = this._route(link, a, b);
      const obj = this._linkObject(link, curve);
      obj.userData.linkId = link.id;
      this.linkGroup.add(obj);
      this.links.push({ link, curve, obj });
    }
    this._applyLayers();
  }

  _route(link, a, b) {
    const ca = this.store.component(link.from);
    const cb = this.store.component(link.to);
    const cross = ca && cb && ca.system !== cb.system;
    if (cross && link.kind === 'power') {
      // floor route through the cable trays
      const fromFeeder = this.get(link.from)?.ports.floor;
      const start = fromFeeder ? this.portWorld(link.from, 'floor') : a.clone();
      const trayZ = b.x < 0 ? -1.9 : -1.75;
      const pts = [a.clone(), start, new THREE.Vector3(start.x, 0.05, start.z + 0.05), new THREE.Vector3(start.x, 0.05, trayZ), new THREE.Vector3(b.x, 0.05, trayZ), new THREE.Vector3(b.x, 0.05, b.z - 0.08), new THREE.Vector3(b.x, b.y, b.z)];
      const clean = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.01);
      return new THREE.CatmullRomCurve3(clean, false, 'centripetal');
    }
    const SURF = { factory: 0.78, mhd: 0.9 };
    const elec = ['cathode', 'anode'].includes(ca?.role) || ['cathode', 'anode'].includes(cb?.role);
    if ((link.kind === 'power' || link.kind === 'signal') && ca && cb && ca.system === cb.system && SURF[ca.system] != null && !elec) {
      const y = (this.store.system(ca.system)?.origin?.[1] || 0) + SURF[ca.system] + (link.kind === 'signal' ? 0.009 : 0.005);
      const pts = [a.clone(), new THREE.Vector3(a.x, Math.max(y, Math.min(a.y, y + 0.03)), a.z), new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(b.x, y, b.z), new THREE.Vector3(b.x, Math.max(y, Math.min(b.y, y + 0.03)), b.z), b.clone()];
      const clean = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.004);
      if (clean.length >= 2) return new THREE.CatmullRomCurve3(clean, false, 'centripetal');
    }
    if (elec && link.kind === 'power' && ca && cb && ca.system === cb.system && SURF[ca.system] != null) {
      // electrode leads: along the bench, up in front of the tank, then over to the terminal
      const y = (this.store.system(ca.system)?.origin?.[1] || 0) + SURF[ca.system] + 0.005;
      const [src, dst] = ['cathode', 'anode'].includes(cb.role) ? [a, b] : [b, a];
      const front = dst.z + 0.13;
      const pts = [src.clone(), new THREE.Vector3(src.x, y, src.z), new THREE.Vector3(dst.x, y, front), new THREE.Vector3(dst.x, dst.y + 0.03, front), new THREE.Vector3(dst.x, dst.y + 0.03, dst.z + 0.03), dst.clone()];
      if (src !== a) pts.reverse();
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    }
    const d = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    if (link.kind === 'data') mid.y = Math.max(a.y, b.y) + 0.35 + d * 0.18;
    else if (link.kind === 'gas') mid.y = Math.max(a.y, b.y) + 0.06 + d * 0.1;
    else if (ca?.system === 'power') {
      mid.y -= 0.02 + d * 0.15;
      mid.z += 0.05;
    } else mid.y = Math.max(a.y, b.y) + 0.02 + d * 0.06;
    return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
  }

  _linkObject(link, curve) {
    const kind = LINK_KINDS[link.kind] || LINK_KINDS.mech;
    let color = kind.color;
    if (link.kind === 'gas') color = /O₂|O2/.test(link.label) ? '#ffb3b3' : '#9be7ff';
    const assumed = link.status === 'assumed';
    if (assumed || link.kind === 'mech') {
      const pts = curve.getPoints(48);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineDashedMaterial({ color, dashSize: 0.045, gapSize: 0.035, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      line.userData.kind = link.kind;
      return line;
    }
    const radius = { power: link.label.startsWith('Feeder') ? 0.011 : 0.0042, data: 0.003, signal: 0.0026, gas: 0.005 }[link.kind] || 0.003;
    const geo = new THREE.TubeGeometry(curve, link.kind === 'power' && radius > 0.01 ? 160 : 40, radius, 6, false);
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.5, metalness: 0.1, emissive: color, emissiveIntensity: link.kind === 'data' ? 0.5 : 0.15,
      transparent: link.kind === 'data', opacity: link.kind === 'data' ? 0.6 : 1,
    });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = link.kind !== 'data';
    m.userData.kind = link.kind;
    return m;
  }

  /** Animate a message travelling along the link between two components. */
  pulse(fromId, toId, color = '#b197fc') {
    const l = this.links.find((x) => (x.link.from === fromId && x.link.to === toId) || (x.link.from === toId && x.link.to === fromId));
    if (!l || !this.layers[l.link.kind]) return;
    const reverse = l.link.from !== fromId;
    const m = new THREE.Mesh(this.pulseGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    this.scene.add(m);
    this.pulses.push({ m, curve: l.curve, t: 0, reverse });
  }

  setLayer(name, on) {
    this.layers[name] = on;
    this._applyLayers();
    this.emit('layers', this.layers);
  }

  _applyLayers() {
    for (const l of this.links) l.obj.visible = !!this.layers[l.link.kind];
    this._lodDirty = true;
    this.zoneGroup.visible = this.layers.zones;
  }

  // ------------------------------------------------------------------ selection & picking
  _pointer() {
    const el = this.renderer.domElement;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    let down = null;
    el.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    el.addEventListener('pointerup', (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 7 || this.gizmo.dragging) return;
      const id = this.pickAt(e.clientX, e.clientY);
      this.emit('pick', id, {});
    });
    let raf = 0;
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const id = this.gizmo.dragging ? null : this.pickAt(e.clientX, e.clientY);
        if (id !== this.hoverId) {
          this.hoverId = id;
          this._lodDirty = true;
          el.style.cursor = id ? 'pointer' : '';
          this.emit('hover', id);
        }
      });
    });
    el.addEventListener('pointerleave', () => {
      this.hoverId = null;
      this.emit('hover', null);
    });
  }

  pickAt(cx, cy) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hits = this.ray.intersectObjects(this.pickables || [], false);
    if (!hits.length) return null;
    const solid = hits.find((h) => !h.object.userData.pickThrough && h.object.visible);
    const hit = solid || hits[0];
    let o = hit.object;
    while (o && !o.userData.componentId) o = o.parent;
    return o?.userData.componentId || null;
  }

  select(id) {
    this._lodDirty = true;
    const prev = this.selectedId;
    this.selectedId = id;
    if (prev && this.objs.get(prev)) this.objs.get(prev).label.element.classList.remove('is-sel');
    if (id && this.objs.get(id)) this.objs.get(id).label.element.classList.add('is-sel');
    this.selBox.visible = !!id && this.objs.has(id);
    this._attachGizmo();
  }

  setMode(mode) {
    this.mode = mode;
    this._attachGizmo();
  }

  setGizmoMode(m) {
    this.gizmo.setMode(m);
  }
  setSnap(on) {
    this.gizmo.setTranslationSnap(on ? 0.01 : null);
    this.gizmo.setRotationSnap(on ? THREE.MathUtils.degToRad(15) : null);
  }

  _attachGizmo() {
    const rec = this.selectedId ? this.objs.get(this.selectedId) : null;
    if (this.mode === 'edit' && rec) {
      if (this.gizmo.object !== rec.group) this.gizmo.attach(rec.group);
      this.gizmo.showY = this.gizmo.mode !== 'rotate';
      this.gizmo.showX = this.gizmo.mode !== 'rotate';
      this.gizmo.showZ = this.gizmo.mode !== 'rotate';
      if (this.gizmo.mode === 'rotate') this.gizmo.showY = true;
    } else this.gizmo.detach();
  }

  _liveTransform() {
    const now = performance.now();
    if (now - (this._lastLive || 0) < 60) return;
    this._lastLive = now;
    this.buildLinks();
  }

  _commitTransform() {
    const rec = this.selectedId ? this.objs.get(this.selectedId) : null;
    if (!rec) return;
    const g = rec.group;
    const pos = [g.position.x, g.position.y, g.position.z].map((v) => Math.round(v * 1000) / 1000);
    const rotY = Math.round(THREE.MathUtils.radToDeg(g.rotation.y) * 10) / 10;
    const id = this.selectedId;
    this.store.update(
      (p) => {
        const c = p.components.find((x) => x.id === id);
        if (c) {
          c.pos = pos;
          c.rotY = rotY;
        }
      },
      { kind: 'transform', id },
    );
  }

  // ------------------------------------------------------------------ camera
  _boxOf(ids) {
    const b = new THREE.Box3();
    for (const id of ids) {
      const rec = this.objs.get(id);
      if (!rec) continue;
      rec.group.updateWorldMatrix(true, true);
      tmpBox.setFromObject(rec.group, false);
      if (!tmpBox.isEmpty()) b.union(tmpBox);
    }
    return b;
  }

  /** Compute camera pose framing a box from a direction, for the current aspect ratio. */
  _poseFor(box, dir, pad = 1.15, minR = 0.15) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(minR, size.length() / 2) * pad;
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const dist = r / Math.sin(Math.min(vfov, hfov) / 2);
    const pos = center.clone().add(dir.clone().normalize().multiplyScalar(dist));
    pos.y = Math.max(pos.y, 0.25);
    return { pos, target: center };
  }

  viewPose(view) {
    const comps = this.store.p.components;
    const ofSys = (s) => comps.filter((c) => c.system === s).map((c) => c.id);
    switch (view) {
      case 'factory':
        return this._poseFor(this._boxOf(ofSys('factory').filter((id) => !['f-pc', 'f-net'].includes(id))), new THREE.Vector3(0.12, 0.95, 1), 0.78);
      case 'mhd':
        return this._poseFor(this._boxOf(ofSys('mhd')), new THREE.Vector3(0.25, 0.55, 1), 0.8);
      case 'mhd-cell': {
        const ids = ['tank', 'magnet-n', 'magnet-s', 'cathode', 'anode'].map((r) => this.roleMap.get(r)).filter(Boolean);
        return this._poseFor(this._boxOf(ids), new THREE.Vector3(0.6, 1.05, 0.8), 1.05);
      }
      case 'power': {
        const b = this._boxOf(ofSys('power').filter((id) => id !== 'pwr-panel' && id !== 'pwr-mains'));
        b.expandByPoint(new THREE.Vector3(-1.0, 1.9, -2.9));
        return this._poseFor(b, new THREE.Vector3(0.05, 0.12, 1), 0.92);
      }
      case 'global':
      default: {
        const b = this._boxOf(comps.map((c) => c.id));
        b.expandByPoint(new THREE.Vector3(-6.2, 0, 2.3)).expandByPoint(new THREE.Vector3(4.8, 0, -3.4));
        const portrait = this.camera.aspect < 0.9;
        return this._poseFor(b, new THREE.Vector3(0.05, portrait ? 1.7 : 0.72, 1), portrait ? 0.86 : 0.78);
      }
    }
  }

  frame(view, instant = false) {
    const pose = this.viewPose(view);
    this.flyTo(pose.pos, pose.target, instant);
  }

  focus(id, instant = false) {
    const rec = this.objs.get(id);
    if (!rec) return;
    const b = this._boxOf([id]);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.y < 0.35) dir.y = 0.35;
    if (rec.comp.system === 'power') dir.set(0.15, 0.25, 1);
    const pose = this._poseFor(b, dir, 2.1, 0.15);
    this.flyTo(pose.pos, pose.target, instant);
  }

  flyTo(pos, target, instant = false) {
    if (instant || prefersReducedMotion()) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.tween = null;
      return;
    }
    this.tween = { start: performance.now(), d: 1.1, p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos.clone(), t1: target.clone() };
  }

  // ------------------------------------------------------------------ loop
  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  onFrame(fn) {
    this.frameHooks.push(fn);
  }

  start() {
    const loop = () => {
      requestAnimationFrame(loop);
      this.tick();
    };
    loop();
  }

  tick() {
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.tween) {
      const tw = this.tween;
      const k = easeCubic(clamp((performance.now() - tw.start) / 1000 / tw.d, 0, 1));
      this.camera.position.lerpVectors(tw.p0, tw.p1, k);
      this.controls.target.lerpVectors(tw.t0, tw.t1, k);
      if (k >= 1) this.tween = null;
    }
    this.controls.update();
    if (this.scene.fog) {
      const cd = this.camera.position.distanceTo(this.controls.target);
      this.scene.fog.near = cd + 8;
      this.scene.fog.far = cd * 2.2 + 22;
    }
    if (this.visible === false) this.scene.updateMatrixWorld();
    for (const fn of this.frameHooks) fn(dt);
    // pulses
    for (const p of this.pulses) {
      p.t += dt / 0.8;
      const k = clamp(p.t, 0, 1);
      p.curve.getPointAt(p.reverse ? 1 - k : k, p.m.position);
    }
    this.pulses = this.pulses.filter((p) => {
      if (p.t >= 1) {
        p.m.removeFromParent();
        p.m.material.dispose();
        return false;
      }
      return true;
    });
    if (this.visible === false) return;
    // selection box follows moving objects
    if (this.selBox.visible) {
      const rec = this.objs.get(this.selectedId);
      if (rec) this.selBox.box.setFromObject(rec.group, false).expandByScalar(0.01);
    }
    if (this.hoverId && this.hoverId !== this.selectedId && this.objs.get(this.hoverId)) {
      this.hoverBox.visible = true;
      this.hoverBox.box.setFromObject(this.objs.get(this.hoverId).group, false).expandByScalar(0.008);
    } else this.hoverBox.visible = false;
    this._labelLOD();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  /**
   * Label level-of-detail: zone labels when far, component labels when close.
   * Component labels are placed nearest-first and skipped when they would overlap
   * an already placed label on screen (greedy collision avoidance).
   */
  _labelLOD() {
    this._lodFrame = ((this._lodFrame || 0) + 1) % 4;
    if (this._lodFrame !== 0 && !this._lodDirty) return;
    this._lodDirty = false;
    const on = this.layers.labels;
    const cam = this.camera.position;
    const camDist = cam.distanceTo(this.controls.target);
    const W = this.renderer.domElement.clientWidth;
    const H = this.renderer.domElement.clientHeight;
    const cands = [];
    for (const [id, rec] of this.objs) {
      rec.label.getWorldPosition(tmpV);
      const d = cam.distanceTo(tmpV);
      const big = rec.comp.template === 'platform' || rec.comp.template === 'bench' || rec.comp.template === 'panel';
      const forced = id === this.selectedId || id === this.hoverId;
      const near = d < 3.6 && camDist < 5.2 && !(big && camDist < 2.6);
      rec.label.visible = false;
      if (!on || (!forced && !near)) continue;
      const p = tmpV.clone().project(this.camera);
      if (p.z > 1 || p.z < -1) continue;
      const x = (p.x * 0.5 + 0.5) * W;
      const y = (-p.y * 0.5 + 0.5) * H;
      const w = 22 + rec.comp.name.length * 6.4;
      cands.push({ rec, d: forced ? -1 : d, box: [x - w / 2, y - 22, x + w / 2, y] });
    }
    cands.sort((a, b) => a.d - b.d);
    const placed = [];
    for (const c of cands) {
      const [x0, y0, x1, y1] = c.box;
      const hit = placed.some((b) => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]);
      if (hit && c.d >= 0) continue;
      placed.push(c.box);
      c.rec.label.visible = true;
    }
    for (const z of this.zoneLabels || []) z.visible = on && camDist > 3.6;
  }
}
