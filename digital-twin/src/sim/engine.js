// Simulation engine: model registry + signal bus + MQTT message log.
//
// Every model declares its class (MODEL_KINDS): visual / logic / analytical / measured / validated.
// Every signal carries the class of the model that produced it, so the UI can label each number.
// A future live data bridge (MQTT over WebSocket) writes into the same bus with kind 'live'.

import { Emitter } from '../util.js';

export class SimEngine extends Emitter {
  constructor() {
    super();
    this.models = new Map();
    this.signals = new Map();
    this.log = [];
    this.running = true;
    this.speed = 1;
    this.t = 0;
  }

  /**
   * model = { id, name, system, kind, description, assumptions: [], inputs: [], outputs: [],
   *           reset(engine), step(dt, engine) }
   */
  register(model) {
    this.models.set(model.id, model);
    model.reset?.(this);
    return model;
  }

  set(name, value, meta = {}) {
    const prev = this.signals.get(name);
    this.signals.set(name, { value, unit: meta.unit ?? prev?.unit ?? '', kind: meta.kind ?? prev?.kind ?? 'logic', t: this.t });
  }
  get(name, fallback = undefined) {
    return this.signals.has(name) ? this.signals.get(name).value : fallback;
  }
  meta(name) {
    return this.signals.get(name);
  }

  mqtt(topic, payload, info = {}) {
    const entry = { t: this.t, topic, payload: typeof payload === 'string' ? payload : JSON.stringify(payload), ...info };
    this.log.unshift(entry);
    if (this.log.length > 80) this.log.length = 80;
    this.emit('mqtt', entry);
  }

  reset() {
    this.t = 0;
    this.log = [];
    for (const m of this.models.values()) m.reset?.(this);
    this.emit('reset');
  }

  /** Advance the simulation. Visual-only updates (always) are separated from model time (when running). */
  step(dt) {
    if (this.running) {
      const n = this.speed;
      for (let i = 0; i < n; i++) {
        this.t += dt;
        for (const m of this.models.values()) m.step?.(dt, this);
      }
    }
    for (const m of this.models.values()) m.render?.(dt, this);
    this.emit('tick');
  }
}
