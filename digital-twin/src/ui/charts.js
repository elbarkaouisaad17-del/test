// Canvas charts: oscilloscope-style line chart (one y-axis, direct labels, hover crosshair) and sparklines.
// Colours: validated categorical palette (dataviz reference), dark and light steps.

export const SERIES = {
  dark: ['#3987e5', '#d95926', '#199e70', '#c98500'],
  light: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100'],
};

function tokens() {
  const cs = getComputedStyle(document.documentElement);
  return {
    fg: cs.getPropertyValue('--fg').trim() || '#e6edf3',
    fg2: cs.getPropertyValue('--fg-2').trim() || '#b6c3cf',
    muted: cs.getPropertyValue('--muted').trim() || '#8396a8',
    line: cs.getPropertyValue('--line').trim() || '#243243',
    surface: cs.getPropertyValue('--surface-2').trim() || '#16202b',
    font: cs.getPropertyValue('--font-mono').trim() || 'monospace',
  };
}

function fit(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 300;
  const h = canvas.clientHeight || 120;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

/**
 * series: [{name, values:[], color}] sharing one y-axis [lo, hi] in `unit`; x spans `xLabel` (e.g. 40 ms).
 * hoverX: 0..1 or null.
 */
export function drawScope(canvas, { series, lo, hi, unit, xSpan = 40, xUnit = 'ms', hoverX = null }) {
  const { g, w, h } = fit(canvas);
  const t = tokens();
  const padL = 40;
  const padR = 92;
  const padT = 10;
  const padB = 20;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  g.clearRect(0, 0, w, h);
  const Y = (v) => padT + ph - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * ph;
  // grid
  g.strokeStyle = t.line;
  g.lineWidth = 1;
  g.font = `10px ${t.font}`;
  g.fillStyle = t.muted;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  const ticks = lo < 0 ? [lo, 0, hi] : [lo, (lo + hi) / 2, hi];
  for (const v of ticks) {
    const y = Math.round(Y(v)) + 0.5;
    g.globalAlpha = v === 0 ? 0.9 : 0.5;
    g.beginPath();
    g.moveTo(padL, y);
    g.lineTo(padL + pw, y);
    g.stroke();
    g.globalAlpha = 1;
    g.fillText(`${Math.round(v)}`, padL - 6, y);
  }
  g.textAlign = 'left';
  g.fillText(unit, 4, padT + 4);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText('0', padL, h - 5);
  g.fillText(`${xSpan} ${xUnit}`, padL + pw - 10, h - 5);
  // lines
  const labels = [];
  for (const s of series) {
    const n = s.values.length;
    if (n < 2) continue;
    g.strokeStyle = s.color;
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.beginPath();
    s.values.forEach((v, i) => {
      const x = padL + (i / (n - 1)) * pw;
      const y = Y(v);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
    labels.push({ name: s.name, color: s.color, y: Y(s.values[n - 1]) });
  }
  // direct labels at the right end, de-overlapped
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 13) labels[i].y = labels[i - 1].y + 13;
  g.font = `600 11px ${t.font}`;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  for (const l of labels) {
    g.fillStyle = l.color;
    g.beginPath();
    g.arc(padL + pw + 8, l.y, 3.5, 0, 7);
    g.fill();
    g.fillStyle = t.fg2;
    g.fillText(l.name, padL + pw + 15, l.y);
  }
  // hover crosshair
  if (hoverX != null && series[0]?.values.length) {
    const x = padL + hoverX * pw;
    g.strokeStyle = t.muted;
    g.setLineDash([3, 3]);
    g.beginPath();
    g.moveTo(x, padT);
    g.lineTo(x, padT + ph);
    g.stroke();
    g.setLineDash([]);
    const rows = series.map((s) => [s.name, s.values[Math.round(hoverX * (s.values.length - 1))], s.color]);
    const bw = 150;
    const bh = 14 + rows.length * 15;
    const bx = Math.min(x + 8, w - bw - 4);
    const by = padT + 4;
    g.fillStyle = t.surface;
    g.strokeStyle = t.line;
    g.fillRect(bx, by, bw, bh);
    g.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    g.font = `10px ${t.font}`;
    g.fillStyle = t.muted;
    g.fillText(`t = ${(hoverX * xSpan).toFixed(1)} ${xUnit}`, bx + 8, by + 9);
    rows.forEach(([n, v, c], i) => {
      g.fillStyle = c;
      g.fillRect(bx + 8, by + 18 + i * 15, 8, 3);
      g.fillStyle = t.fg;
      g.fillText(`${n}: ${v.toFixed(1)} ${unit}`, bx + 22, by + 20 + i * 15);
    });
  }
}

/** Sparkline with faint area, endpoint dot and fixed y-range. */
export function drawSpark(canvas, values, { lo, hi, color, ref = null }) {
  const { g, w, h } = fit(canvas);
  const t = tokens();
  g.clearRect(0, 0, w, h);
  const pad = 4;
  const Y = (v) => pad + (h - 2 * pad) * (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo));
  if (ref != null) {
    g.strokeStyle = t.muted;
    g.setLineDash([3, 3]);
    g.beginPath();
    g.moveTo(0, Y(ref) + 0.5);
    g.lineTo(w, Y(ref) + 0.5);
    g.stroke();
    g.setLineDash([]);
  }
  if (values.length < 2) return;
  const X = (i) => pad + (i / (values.length - 1)) * (w - 2 * pad - 4);
  g.beginPath();
  values.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
  g.lineTo(X(values.length - 1), h);
  g.lineTo(X(0), h);
  g.closePath();
  g.globalAlpha = 0.14;
  g.fillStyle = color;
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  values.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.arc(X(values.length - 1), Y(values[values.length - 1]), 3.5, 0, 7);
  g.fill();
}
