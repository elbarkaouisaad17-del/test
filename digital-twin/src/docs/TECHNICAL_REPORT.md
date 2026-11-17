# Technical report — Club engineering digital twin v1

**Scope:** an interactive 3D digital twin of the club's two installations, the Smart Mini-Factory and the MHD Electrolysis Cell, with the shared 12 V supply, an editable data model, an organisation module and a simulation framework.
**Source analysed:** `mini_usine_simulation (3).html`, a 547-line 2D supervision simulation (canvas + JavaScript, French UI), called **v1** below.
**Date:** November 2026.

---

## 1. What v1 contains

v1 is a single page with three canvases and a dashboard.

| v1 section | Content | Nature |
|---|---|---|
| Header + 5 KPI cards | Boxes produced, accepted, rejected, delivered to parking, quality rate; status pill (nominal / undervoltage / parking full) | Simulated |
| Main canvas (top) | Supply schematic: mains → 0.5 A T fuse → switch → transformer 220:15 → bridge D1–D4 → C1 10 000 µF → LM338-type regulator → C2 100 µF → load; **ESP Power** module reading U, I, P | Analytical + animation |
| Main canvas (bottom) | Side view of the factory: **PC superviseur** (Python controller, MQTT) with links to every module; 12 V bus; conveyor (**ESP Conv**); **ESP32-CAM** on a gantry; reject cylinder and **Rejets** bin; **Arduino Opta**; 2-link **robotic arm** with inverse kinematics; robots **R1, R2** on mapped lanes; **parking** 2 × 3 places | Sequence logic + animation |
| Side panel | Module states, **ladder rungs** (Convoyeur, Scan caméra, Vérin rejet, Bras), V/I history, **MQTT message log** | Simulated |
| Supply section | Six-stage waveform view (40 ms), mains slider 160–250 V, six explanatory cards with sizing values | Analytical |
| MHD section | Cell cross-section (cathode −, anode +, diaphragm, H₂ to storage, O₂ to vent), current 0.5–6 A, magnets ON/OFF, B 0–0.5 T, Lorentz force display, magnet layout (S front, N back), 12 explanatory cards incl. teams, safety, test protocol | Illustrative model + animation |

**How the factory works in v1.** A box enters every 3.2 s when the entry is free (`usine/conv/entree`). It stops under the camera, which scans for 1.3 s (`usine/ai/capture`) and decides, at random with 15 % rejects, accept or reject (`usine/ai/qualite`). A rejected box is pushed by the cylinder (`usine/conv/verin1`). An accepted box reaches the end of the belt. The controller picks the ready robot with fewer deliveries and a free place (`usine/coord`). The arm runs pick → grab → carry → release → home. It places the box on that robot, which receives its mission (`usine/robotN/cmd`), drives to the farthest free place of its lane, drops the box (`usine/robotN/etat`) and returns. Robots lose battery while moving and recharge while waiting. When the 6 places are full, the parking is evacuated (`usine/parking`). Bus voltage and current are published every 2 s (`usine/power`). Below 11.5 V the belt runs at 40 % speed and an alert is raised.

**How the MHD cell works in v1.** A current regulator fed by the 12 V bus drives 0.5–6 A through an alkaline electrolyte (KOH/NaOH 20–30 %). Electrodes are nickel or stainless steel, and a diaphragm separates H₂ (cathode) from O₂ (anode). Neodymium magnets (S in front, N behind) create B perpendicular to the ionic current J. The force density f = J × B points upward and stirs the electrolyte. The expected benefit is faster bubble release. v1 displays a "gain thanks to the magnets" computed from an **illustrative** bubble-coverage model. v1 itself says the values are orders of magnitude to confirm by measurement. Its proposed test: at constant current, measure U with and without magnets.

**What the twin does with the v1 "gain".** It does **not** display it. A gain from the magnets is an unvalidated hypothesis. The twin keeps what is established (Faraday's law, the direction of J × B) and replaces the gain with a **measurement log** that computes comparisons only from real data.

## 2. Architectural decisions about the project

1. **Two independent installations.** The mini-factory and the MHD cell are separate zones with no product, data or control link. The automated test *"Mini-factory and MHD cell have no direct connection"* checks this on the data.
2. **One shared element: the 12 V DC supply.** v1 feeds the MHD regulator "depuis le bus 12 V". The supply is modelled as a third zone with **two protected feeders**, A (factory) and B (MHD). The separate feeders are a proposal, marked *Assumption*.
3. **MHD data path.** v1 publishes MHD data on `usine/h2/cellule`, a topic in the factory namespace, and shows it in the same log. The twin keeps the topic name and filters the MHD messages separately. It draws **no** link between the MHD node and the factory PC. Which broker and dashboard serve the MHD data is **to be defined**.
4. **Provisional geometry.** v1 is 2D and has no dimensions. Every 3D size is tagged PROVISIONAL and is meant to be replaced by measured drawings.

## 3. Software architecture

### 3.1 Technology choice

| Need | Choice | Reason |
|---|---|---|
| Open on any device without setup | **Single self-contained HTML file** | Download and double-click. Works offline. |
| Professional 3D | **Three.js r170** (PBR materials, shadows, environment lighting, OrbitControls, TransformControls, CSS2D labels) | The most mature WebGL library; no build needed by the user |
| Maintainable code | ES modules, bundled with **esbuild** into one inline script | Readable source tree, one output file |
| UI | Plain DOM + CSS (no framework) | React or R3F would need a build or runtime compilation and add weight for no benefit to the user |
| Docs | Markdown rendered with **marked** | Same files ship in the ZIP |

The output file is about 0.9 MB and includes Three.js. The source tree is in the ZIP under `source/`.

### 3.2 Module map

```
src/
  main.js                 application controller: routing, modes, selection, menu, tour, keyboard
  store.js                project store: undo/redo, autosave, import/export, schema normalisation
  util.js                 helpers (escaping, dates, safe storage, events)
  data/schema.js          enumerations: status, provenance, spec tags, link kinds, model classes
  data/defaultProject.js  the v1 extraction: 3 systems, 14 subsystems, 47 components, 45 connections,
                          7 proposed cells, 28 tasks, 4 milestones
  scene/world.js          renderer, hall, zones, components, connections, labels, picking, gizmo, camera
  scene/builders.js       procedural 3D model for every component template (+ arm inverse kinematics)
  scene/materials.js      PBR materials and procedural canvas textures (no image files)
  sim/engine.js           simulation engine: model registry, signal bus, MQTT log
  sim/power.js            ANALYTICAL supply chain (v1 formulas) + waveforms
  sim/factory.js          SEQUENCE LOGIC port of the v1 production sequence in 3D
  sim/mhd.js              MHD: Faraday, J, f = J×B direction, visual bubbles, hypothesis view
  ui/explorer.js · inspector.js · dock.js · org.js · docs.js · charts.js · modal.js
  docs/*.md               these documents
tests/e2e.cjs             automated end-to-end checks (Playwright)
build.mjs                 build → dist/digital-twin.html, docs, ZIP
```

### 3.3 Data model (project file)

```json
{
  "schema": 1,
  "meta": { "name", "subtitle", "source", "created", "updated" },
  "systems":    [{ "id", "name", "short", "origin": [x,y,z], "color", "description" }],
  "subsystems": [{ "id", "system", "name", "description" }],
  "components": [{ "id", "role", "name", "system", "subsystem", "template", "pos": [x,y,z], "rotY", "scale", "color",
                   "provenance": "original|inferred|assumption|user", "evidence", "function", "principle",
                   "specs": [{ "k", "v", "tag": "v1|ref|prov|TBD|TBV|meas" }],
                   "cell", "status": "concept|design|prototype|testing|validated", "notes", "docs": [{ "title", "url" }] }],
  "connections": [{ "id", "from", "to", "kind": "power|data|signal|gas|mech", "label", "status": "v1|assumed", "fromPort?", "toPort?" }],
  "cells":   [{ "id", "name", "color", "responsibilities", "leader", "subsystems": [], "deliverables": [{ "text", "done" }], "notes" }],
  "members": [{ "id", "name", "cellId", "role" }],
  "tasks":   [{ "id", "title", "description", "cellId", "assigneeId", "priority", "status", "start", "deadline",
                "expected", "dependencies": [], "componentId", "progress" }],
  "milestones":   [{ "id", "title", "date" }],
  "measurements": [{ "id", "date", "magnets", "I", "U", "T", "B", "volume", "duration", "notes" }]
}
```

- Component positions are **relative to their installation origin**. Moving an origin moves the whole installation.
- `role` is a stable key the simulation uses to find its actors (for example `arm`, `robot1`, `tank`). Renaming a component never breaks the simulation. Deleting a required actor pauses the factory sequence with an explicit message.
- `normalizeProject()` validates imported files and fills missing fields. This is the hook for future schema migrations.

### 3.4 3D scene

- **Hall:** floor, walls, three floor zones with hazard-tape borders and painted titles, cable trays carrying the two feeders.
- **Coordinates:** metres, y up. Factory origin (−3.4, 0, 0.6), MHD origin (3.4, 0, 0.6), supply panel (0, 0, −2.9).
- **Components:** 47 procedural models from 40+ templates. Animated parts include the belt texture, the camera scan cone and result display, reject rod, arm joints and gripper, robot bodies and LEDs, the bridge diodes (D1/D4 vs D2/D3), regulator heat glow, Opta rung LEDs, screens (supervisor dashboard, ESP Power, CC regulator, MHD node, parking counter) and the H₂ collector level.
- **Connections:** colour by type (power amber, data violet, wired signal blue, gas cyan/pink). **Solid = present in v1, dashed = assumed.** Cables lie on the table surface within an installation and run through the floor trays between the supply and the installations. MQTT links arc above the scene and carry animated message pulses.
- **Labels:** zone labels from afar. Component labels appear near the camera and are placed nearest-first with screen-space collision avoidance.
- **Picking:** ray casting with "pick-through" on transparent shells (tank glass, electrolyte), so you can select the electrodes behind the glass.
- **Editing:** TransformControls gizmo (move/rotate, optional snapping). Positions commit to the store on release.

## 4. Simulation architecture

### 4.1 Principles

- One **engine** steps registered **models** at a fixed rate (×1/×2/×4). Each model declares its **class**:
  - **VISUAL**: animation only;
  - **SEQUENCE LOGIC**: behaviour of v1, illustrative timings and loads;
  - **ANALYTICAL**: ideal formula with stated assumptions;
  - **MEASURED**: computed from values the club typed in from real tests;
  - **VALIDATED**: a model checked against measurements, with documented error. **None exists yet.**
- Models publish **signals** on a bus (`bus.V`, `factory.load`, `mhd.h2Rate`…) tagged with their class and unit. The UI labels every number with that class.
- Models expose `reset()`, `step(dt, engine)` (model time) and `render(dt)` (visual state, also while paused).

### 4.2 Implemented models

| Model | Class | What it computes | Key assumptions |
|---|---|---|---|
| Shared 12 V supply | ANALYTICAL | Vs, peak, rectified peak, ripple ΔV = I/(2fC), Vmin, bus voltage, regulator dissipation, load before dropout, waveforms | Ideal 220:15 transformer, 0.7 V per diode, C1 = 10 000 µF, 2.5 V dropout (all v1) |
| Mini-factory sequence | SEQUENCE LOGIC | Boxes, inspection, rejects, arm, robots, parking, KPIs, ladder rungs, MQTT, load-current profile | v1 timings; random 15 % rejects; v1 load profile (0.45 A base + belt 0.8 + arm 0.9 + 0.7 per moving robot + camera) |
| MHD cell | ANALYTICAL + VISUAL | Theoretical H₂ = I·t/2F (7.61 mL/min per A at 25 °C, 1 atm), O₂ = H₂/2, J = I/A, \|f\| = J·B, direction of J × B from the actual magnet and electrode positions; bubbles and flow dots | 100 % faradaic efficiency; uniform B equal to the entered value; electrode area entered (v1 used 20 cm²) |
| MHD hypothesis view | VISUAL, off by default | Circulation arrows and faster bubble release when magnets are present | Labelled "hypothesis, not a result" everywhere it appears |
| MHD measurement log | MEASURED | Voltage efficiency 1.48 V/U, faradaic efficiency, energy per mL, ON vs OFF mean U at equal current with n and standard deviation | Uses only entered data; warns below 3 runs per group |

**Not modelled on purpose:** cell voltage, temperature, efficiency gain from the magnets, bubble dynamics, robot dynamics, motor currents. Each needs measurements or a validated model.

### 4.3 Adding a physical model later

1. Create `sim/<name>.js` exporting `create<Name>Model(world, engine)` with `{ id, name, system, kind, description, assumptions, reset, step, render }`.
2. Read inputs from the signal bus or UI parameters. Publish outputs with `engine.set('ns.signal', value, { unit, kind })`.
3. `engine.register(model)` in `main.js`. It appears in the dock's **Models** tab.
4. To replace a sequence-logic part with a physical one, keep the same signals. Example: a DC-motor model of the conveyor publishing `factory.beltSpeed` and `factory.load`.
5. **Live data:** an MQTT-over-WebSocket client (for example mqtt.js) can write real values to the same bus with `kind: 'live'`. The UI then shows LIVE next to measured values. This is planned in the roadmap.

## 5. Engineering findings from the analysis

These come from the v1 values and formulas. They are design warnings to verify, not results.

| # | Finding | Basis | Proposed action |
|---|---|---|---|
| F1 | **Shared supply capacity.** The v1 supply loses regulation above ≈ 5.3 A: Vm = 15·√2 − 1.4 ≈ 19.8 V, dropout at 14.5 V, so I_max = (19.8 − 14.5) × 2 × 50 × 0.01. The LM338 is rated 5 A. The v1 factory load reaches ≈ 3.7 A and the MHD cell alone up to 6 A. | v1 formulas; Shared supply panel | Load budget (task T-PWR-02). Decide between a larger supply and separate supplies. |
| F2 | **Regulator heat.** At 4 A the linear regulator dissipates ≈ 20–25 W (v1 shows the same order). | (Vavg − 12) × I | Heatsink calculation (T-PWR-04). |
| F3 | **MHD current regulator.** A linear constant-current regulator from 12 V would dissipate ≈ (12 − U_cell) × I, up to ≈ 60 W at 6 A with U_cell ≈ 2 V. | v1 typical cell voltage 1.8–2.4 V | Prefer a switching (buck) CC converter (T-PWR-06). |
| F4 | **Transformer rating.** Capacitor-input rectifiers draw peaky currents, so the secondary RMS current exceeds the DC load current. The 80 VA figure must be checked on the datasheet. | Standard rectifier design practice | T-PWR-03. |
| F5 | **Inspection is random in v1.** The 15 % reject rate is not a vision result. | v1 code | Define criteria and method (T-ROB-02). |
| F6 | **Opta / ESP Conv split is ambiguous.** v1 shows both an ESP Conv module and a "Convoyeur" ladder rung. | v1 UI | I/O list (T-AUT-01). |
| F7 | **Magnetic field unknown.** The 0–0.5 T slider is illustrative; the field between the electrodes depends on the magnet size and gap. | v1 note | Measure B with a gaussmeter before testing (T-CHM-03). |
| F8 | **Hydrogen safety.** H₂ is flammable from 4 to 75 % in air. | v1 safety card | Risk assessment before any run (T-CHM-01). |

## 6. Persistence, editing and sharing

- **Autosave** to the browser's local storage, 0.4 s after each change, with an explicit status in the top bar. Storage can be blocked (private mode); the UI then says so.
- **Undo/redo**: 40 steps.
- **Export / import** of the whole project as JSON, plus a paste dialog. **CSV export** of the component inventory and of the MHD test log.
- **Present / Edit modes**: Present is read-only. Edit unlocks the 3D gizmo, every field, structure and organisation editing.
- **Multi-user:** the file-based workflow (one reference project file) is the v1 sharing model. A shared online database is on the roadmap.

## 7. Quality control

The automated suite `tests/e2e.cjs` drives the built file in headless Chromium with software WebGL. It checks:

- the app loads, all 3D components and connections are built;
- camera rotate/zoom and every view preset; a click selects a component;
- the information panel has every required section, and unknown values are flagged;
- the two installations have no direct connection;
- the factory sequence advances (60 s simulated), the Faraday rate is correct, and the supply reacts to a mains sag;
- every simulated value carries its model class;
- rename, move, add a spec row, add/delete/undo a component, create a connection and a subsystem;
- create a task, move it on the Kanban, create a cell and a member; timeline and docs render;
- changes persist after a reload; export produces valid JSON;
- light theme; phone size (iPhone 13): no horizontal overflow, selection opens the info sheet, organisation page fits;
- no JavaScript errors.

The latest results are written to `tests/report.json`; the summary is in the delivery notes. A 300 s simulated run gave 80 boxes produced, 65 accepted, 14 rejected (≈ 15 %, as in v1) and 60 delivered, with parking evacuations and no deadlock.

## 8. Known limitations

- The 3D models are representative, not CAD: sizes are provisional until the club's drawings exist.
- Storage is per browser; sharing is by file until a shared backend is added.
- No live hardware connection yet (MQTT messages are simulated).
- Headless tests use software rendering; on-device performance depends on the GPU. Older phones may need labels or connections hidden.
- The UI is in English, with the v1 French identifiers kept as they are: MQTT topics, ladder rung names, *Vérin*.
