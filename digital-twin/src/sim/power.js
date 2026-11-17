// Shared 12 V supply — ANALYTICAL model ported from v1 (ideal components).
// Assumptions (from v1): transformer 220:15 V, 2 × 0.7 V diode drop, C1 = 10 000 µF,
// ripple ΔV = I / (2 f C), regulator holds 12 V while Vmin − 2.5 V ≥ 12 V, dissipation (Vavg − Vout) × I.
// These are design estimates, not measurements.
import { M as MAT } from '../scene/materials.js';

export const SUPPLY_DEFAULTS = { ratio: 15 / 220, C: 0.01, f: 50, diode: 1.4, dropout: 2.5, vout: 12, ratedA: 5 };

export function supply(M, I, o = SUPPLY_DEFAULTS) {
  const vs = M * o.ratio;
  const vp = vs * Math.SQRT2;
  const vm = Math.max(0, vp - o.diode);
  const dv = I / (2 * o.f * o.C);
  const vmin = Math.max(0, vm - dv);
  const vo = Math.max(0, Math.min(o.vout, vmin - o.dropout));
  const pd = Math.max(0, vm - dv / 2 - vo) * I;
  const iMax = Math.max(0, (vm - (o.vout + o.dropout)) * 2 * o.f * o.C);
  return { M, I, vs, vp, vm, dv, vmin, vo, pd, iMax, ratedA: o.ratedA, ok: vo >= 11.5 };
}

/** Waveforms over two mains periods (40 ms) for the five stages, as in v1. */
export function waveforms(P, n = 240, phase = 0, o = SUPPLY_DEFAULTS) {
  const dt = 0.04 / n;
  const w = 2 * Math.PI * o.f;
  const out = { mains: [], secondary: [], rectified: [], filtered: [], regulated: [] };
  let vc = 0;
  for (let i = -Math.round(n * 1.5); i < n; i++) {
    const t = phase + i * dt;
    const s = Math.sin(w * t);
    const r = Math.max(0, Math.abs(s * P.vp) - o.diode);
    vc = Math.max(r, vc - (P.I / o.C) * dt);
    if (i >= 0) {
      out.mains.push(s * P.M * Math.SQRT2);
      out.secondary.push(s * P.vp);
      out.rectified.push(r);
      out.filtered.push(vc);
      out.regulated.push(Math.max(0, Math.min(o.vout, vc - o.dropout)));
    }
  }
  return out;
}

/** Engine model: computes the bus state from the mains setting and the total load. */
export function createPowerModel(world) {
  const model = {
    id: 'power-chain',
    name: 'Shared 12 V supply (ideal chain)',
    system: 'power',
    kind: 'analytical',
    description: 'v1 analytical chain: transformer → bridge → C1 → linear regulator. Gives bus voltage, ripple, headroom and regulator dissipation for the current load.',
    assumptions: ['Ideal transformer 220:15 V', '0.7 V per diode', 'C1 = 10 000 µF', 'Regulator dropout 2.5 V', 'Loads are the simulated v1 load profile + MHD setpoint'],
    mains: 220,
    faultT: 0,
    countMhd: true,
    P: supply(220, 1),
    reset() {
      this.faultT = 0;
      this.P = supply(this.mains, 1);
    },
    fault(seconds = 5) {
      this.faultT = seconds;
    },
    step(dt, eng) {
      if (this.faultT > 0) {
        this.faultT -= dt;
        if (this.faultT <= 0) eng.mqtt('usine/power', { etat: 'nominal', v: 12.0 }, { system: 'factory', to: 'esp-power' });
      }
      const M = this.faultT > 0 ? 170 : this.mains;
      const iF = eng.get('factory.load', 0.6);
      const iM = this.countMhd ? eng.get('mhd.busLoad', 0) : 0;
      this.P = supply(M, iF + iM);
      eng.set('bus.V', this.P.vo, { unit: 'V', kind: 'analytical' });
      eng.set('bus.I', iF + iM, { unit: 'A', kind: 'analytical' });
      eng.set('bus.ok', this.P.ok, { kind: 'analytical' });
      eng.set('mains.V', M, { unit: 'V', kind: 'logic' });
    },
    render(dt) {
      // LEDs on the bridge alternate at a slowed-down rate (visual)
      this._ph = (this._ph || 0) + dt * 2.2;
      const br = world.actor('bridge');
      if (br?.parts.leds) {
        const pos = Math.sin(this._ph * Math.PI) > 0;
        const P = this.P;
        br.parts.leds.forEach((l, i) => {
          const on = P.M > 0 && (i === 0 || i === 3 ? pos : !pos);
          l.material = on ? MAT.ledAmber : MAT.ledOff;
        });
      }
      const reg = world.actor('regulator');
      if (reg?.parts.heatMat) {
        const k = Math.min(1, this.P.pd / 30);
        reg.parts.heatMat.emissive.setRGB(0.55 * k, 0.12 * k, 0.02 * k);
      }
      const esp = world.actor('esp-power');
      if (esp?.parts.screen && (this._scr = (this._scr || 0) + dt) > 0.25) {
        this._scr = 0;
        const P = this.P;
        esp.parts.screen.draw((g, w, h) => {
          g.fillStyle = '#05080b';
          g.fillRect(0, 0, w, h);
          g.font = '600 30px JetBrains Mono, monospace';
          g.fillStyle = P.ok ? '#3ddc84' : '#ff6b6b';
          g.fillText(`U ${P.vo.toFixed(2)} V`, 10, 36);
          g.fillStyle = '#e8eef4';
          g.fillText(`I ${P.I.toFixed(2)} A`, 10, 72);
          g.fillText(`P ${(P.vo * P.I).toFixed(0)} W`, 10, 108);
          g.font = '500 18px Inter, sans-serif';
          g.fillStyle = '#f2b705';
          g.fillText('SIMULATED', 10, h - 10);
        });
      }
    },
  };
  return model;
}

