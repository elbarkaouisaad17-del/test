// Shared PBR materials and procedural canvas textures (no image files needed).
import * as THREE from 'three';

const std = (o) => new THREE.MeshStandardMaterial(o);

export const M = {
  steel: std({ color: 0x9aa4ad, metalness: 0.75, roughness: 0.32 }),
  alu: std({ color: 0xc5ccd3, metalness: 0.65, roughness: 0.38 }),
  aluDark: std({ color: 0x6f7a85, metalness: 0.6, roughness: 0.45 }),
  darkMetal: std({ color: 0x2b3238, metalness: 0.55, roughness: 0.5 }),
  black: std({ color: 0x16191c, metalness: 0.1, roughness: 0.65 }),
  rubber: std({ color: 0x1e2226, metalness: 0, roughness: 0.92 }),
  plasticGrey: std({ color: 0x5b6670, metalness: 0.05, roughness: 0.6 }),
  plasticLight: std({ color: 0xdfe3e7, metalness: 0.02, roughness: 0.55 }),
  benchTop: std({ color: 0x3e4852, metalness: 0.05, roughness: 0.7 }),
  benchTopLight: std({ color: 0x55616c, metalness: 0.05, roughness: 0.7 }),
  board: std({ color: 0x2a3540, metalness: 0.1, roughness: 0.8 }),
  pcbBlue: std({ color: 0x1b3a6b, metalness: 0.15, roughness: 0.55 }),
  pcbBlack: std({ color: 0x121518, metalness: 0.1, roughness: 0.5 }),
  pcbGreen: std({ color: 0x0f6b5c, metalness: 0.1, roughness: 0.5 }),
  copper: std({ color: 0xc27a3e, metalness: 0.9, roughness: 0.32 }),
  amber: std({ color: 0xf2b705, metalness: 0.1, roughness: 0.45 }),
  armOrange: std({ color: 0xe8590c, metalness: 0.2, roughness: 0.42 }),
  robotGreen: std({ color: 0x2bb673, metalness: 0.15, roughness: 0.45 }),
  cardboard: std({ color: 0xc89a5e, metalness: 0, roughness: 0.9 }),
  optaBody: std({ color: 0xd8d4c8, metalness: 0.02, roughness: 0.55 }),
  yellow: std({ color: 0xf2c200, metalness: 0.05, roughness: 0.5 }),
  red: std({ color: 0xd62828, metalness: 0.05, roughness: 0.45 }),
  blue: std({ color: 0x1c7ed6, metalness: 0.05, roughness: 0.45 }),
  magnetN: std({ color: 0xc92a2a, metalness: 0.35, roughness: 0.35 }),
  magnetS: std({ color: 0x1c6fc0, metalness: 0.35, roughness: 0.35 }),
  capBlue: std({ color: 0x24508c, metalness: 0.2, roughness: 0.45 }),
  capBlack: std({ color: 0x1a1d22, metalness: 0.2, roughness: 0.45 }),
  laminate: std({ color: 0x5d646b, metalness: 0.55, roughness: 0.45 }),
  screenOff: std({ color: 0x0a0e12, metalness: 0.3, roughness: 0.25 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0xe6f2ff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  }),
  lid: new THREE.MeshPhysicalMaterial({ color: 0xdfe9f2, metalness: 0, roughness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }),
  electrolyte: new THREE.MeshStandardMaterial({
    color: 0x3b8fd1, metalness: 0, roughness: 0.15, transparent: true, opacity: 0.32, depthWrite: false,
  }),
  diaphragm: new THREE.MeshStandardMaterial({
    color: 0xe9e3d3, metalness: 0, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
  }),
  hoodGlass: new THREE.MeshStandardMaterial({
    color: 0xb9c6d2, metalness: 0.2, roughness: 0.3, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
  }),
  ledOff: std({ color: 0x2a3138, roughness: 0.4 }),
  ledGreen: std({ color: 0x3ddc84, emissive: 0x3ddc84, emissiveIntensity: 1.6 }),
  ledAmber: std({ color: 0xf2b705, emissive: 0xf2b705, emissiveIntensity: 1.6 }),
  ledRed: std({ color: 0xff4d4d, emissive: 0xff4d4d, emissiveIntensity: 1.6 }),
  ledBlue: std({ color: 0x4dabf7, emissive: 0x4dabf7, emissiveIntensity: 1.6 }),
  lightPanel: std({ color: 0xffffff, emissive: 0xf4f7ff, emissiveIntensity: 1.2 }),
  scanCone: new THREE.MeshBasicMaterial({ color: 0x4dabf7, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  beam: new THREE.MeshBasicMaterial({ color: 0xff5555, transparent: true, opacity: 0.7 }),
  bubbleH2: new THREE.MeshStandardMaterial({ color: 0xbfefff, emissive: 0x2a6f88, emissiveIntensity: 0.35, roughness: 0.1, transparent: true, opacity: 0.85 }),
  bubbleO2: new THREE.MeshStandardMaterial({ color: 0xffc4c4, emissive: 0x884040, emissiveIntensity: 0.35, roughness: 0.1, transparent: true, opacity: 0.85 }),
  tubeH2: std({ color: 0x9be7ff, metalness: 0, roughness: 0.3, transparent: true, opacity: 0.85 }),
  tubeO2: std({ color: 0xffb3b3, metalness: 0, roughness: 0.3, transparent: true, opacity: 0.85 }),
  cableRed: std({ color: 0xc92a2a, roughness: 0.6 }),
  cableBlack: std({ color: 0x1b1e22, roughness: 0.6 }),
};

/** Material for a user-chosen colour (cached). */
const colorCache = new Map();
export function colorMat(hex) {
  const key = String(hex || '#8b9bab');
  if (!colorCache.has(key)) colorCache.set(key, std({ color: new THREE.Color(key), metalness: 0.15, roughness: 0.55 }));
  return colorCache.get(key);
}

// ---------------------------------------------------------------------------
// Canvas textures
// ---------------------------------------------------------------------------
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A plane mesh carrying text (signs, number plates). */
export function textPlate(lines, opts = {}) {
  const { w = 512, h = 256, bg = '#16212c', fg = '#e8eef4', accent = '#f2b705', width = 0.3, font = 'Space Grotesk, Inter, Arial, sans-serif', border = true } = opts;
  const tex = canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    if (border) {
      g.strokeStyle = accent;
      g.lineWidth = Math.max(4, w / 80);
      g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const t = typeof ln === 'string' ? { text: ln } : ln;
      let size = t.size || (i === 0 ? h * 0.32 : h * 0.17);
      g.font = `${t.weight || (i === 0 ? 700 : 500)} ${size}px ${font}`;
      while (g.measureText(t.text).width > w * 0.9 && size > 8) {
        size -= 2;
        g.font = `${t.weight || (i === 0 ? 700 : 500)} ${size}px ${font}`;
      }
      g.fillStyle = t.color || (i === 0 ? fg : '#9fb0c0');
      const y = n === 1 ? h / 2 : h * (0.32 + (i * 0.5) / Math.max(1, n - 1)) + (i === 0 ? 0 : 0);
      g.fillText(t.text, w / 2, y);
    });
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * h) / w), mat);
  return mesh;
}

/** Dynamic screen: returns {mesh, draw(fn)} where draw repaints the canvas. */
export function screen(width, height, px = 256) {
  const c = document.createElement('canvas');
  c.width = px;
  c.height = Math.round((px * height) / width);
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  return {
    mesh,
    canvas: c,
    draw(fn) {
      fn(g, c.width, c.height);
      tex.needsUpdate = true;
    },
  };
}

/** Hazard tape (yellow/black diagonal) texture for zone borders. */
export function hazardTexture() {
  const t = canvasTexture(128, 32, (g, w, h) => {
    g.fillStyle = '#f2b705';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#15181b';
    for (let x = -h; x < w + h; x += 32) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 16, h);
      g.lineTo(x + 16 + h, 0);
      g.lineTo(x + h, 0);
      g.fill();
    }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Belt texture with transverse cleats (scrolls when the conveyor runs). */
export function beltTexture() {
  const t = canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#23282d';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2e353c';
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 6, h);
    g.fillStyle = 'rgba(255,255,255,0.03)';
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 1);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Floor tile texture (epoxy industrial floor). */
export function floorTexture(dark) {
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = dark ? '#1a2129' : '#c9d1d8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {
      g.fillStyle = dark ? `rgba(255,255,255,${Math.random() * 0.025})` : `rgba(0,0,0,${Math.random() * 0.03})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    g.lineWidth = 2;
    g.strokeRect(0, 0, w, h);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(12, 8);
  return t;
}

/** Floor decal with large zone title text. */
export function floorDecal(title, sub, color, width = 3.2) {
  const w = 1024;
  const h = 200;
  const tex = canvasTexture(w, h, (g) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = color;
    let fs = 84;
    g.font = `700 ${fs}px Space Grotesk, Inter, Arial, sans-serif`;
    while (g.measureText(title).width > w - 24 && fs > 30) {
      fs -= 4;
      g.font = `700 ${fs}px Space Grotesk, Inter, Arial, sans-serif`;
    }
    g.fillText(title, 10, 100);
    g.globalAlpha = 0.8;
    let fs2 = 44;
    g.font = `500 ${fs2}px Inter, Arial, sans-serif`;
    while (g.measureText(sub).width > w - 24 && fs2 > 20) {
      fs2 -= 2;
      g.font = `500 ${fs2}px Inter, Arial, sans-serif`;
    }
    g.fillText(sub, 12, 170);
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * h) / w), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
