// Default project content, extracted from the original 2D simulation
// "mini_usine_simulation (3).html" (referred to as "v1" everywhere).
//
// Rules applied while writing this file:
//  - Every value that appears in v1 is tagged 'v1' (v1 itself calls its sizing "proposed, to adapt").
//  - Physical constants / textbook relations are tagged 'ref'.
//  - Layout dimensions invented for the 3D scene are tagged 'prov' (provisional).
//  - Anything unknown is 'TBD' (to be defined) or 'TBV' (to be validated).
//  - No member names, leaders or assignments are invented.

import { SCHEMA_VERSION, CELL_COLORS } from './schema.js';

const s = (k, v, tag) => ({ k, v, tag });

const SYSTEMS = [
  {
    id: 'power',
    name: 'Shared Electrical Supply',
    short: 'Shared 12 V supply',
    origin: [0, 0, -2.9],
    color: '#f2b705',
    description:
      'Mains-to-12 V DC supply chain taken from v1 (220 V → transformer 220:15 V → bridge rectifier → 10 000 µF filter → LM338-type 12 V regulator). ' +
      'It is the only element currently established as common to both installations. Two separate feeders (proposal) leave the 12 V bus: one per installation.',
  },
  {
    id: 'factory',
    name: 'System A — Smart Mini-Factory',
    short: 'Mini-factory',
    origin: [-3.4, 0, 0.6],
    color: '#3987e5',
    description:
      'Automated mini production line from v1: boxes enter a conveyor, an ESP32-CAM inspects them, a cylinder rejects bad ones, a robotic arm loads accepted boxes onto two mobile robots that deliver them to a 6-place parking. ' +
      'Coordinated by a supervisor PC (Python controller) over MQTT, with an Arduino Opta running a ladder program.',
  },
  {
    id: 'mhd',
    name: 'System B — MHD Electrolysis Cell',
    short: 'MHD cell',
    origin: [3.4, 0, 0.6],
    color: '#199e70',
    description:
      'Alkaline water electrolysis cell from v1 with permanent magnets placed so that the Lorentz force f = J × B acts on the electrolyte. ' +
      'Purpose: study whether magnetohydrodynamic stirring changes cell behaviour. Any efficiency effect is a hypothesis to be tested, not a result.',
  },
];

const SUBSYSTEMS = [
  { id: 'pwr-ac', system: 'power', name: 'AC input & protection', description: 'Mains connection, switch and slow-blow fuse.' },
  { id: 'pwr-conv', system: 'power', name: 'AC/DC conversion', description: 'Transformer, bridge rectifier and filter capacitor.' },
  { id: 'pwr-reg', system: 'power', name: 'Regulation & distribution', description: '12 V regulation, 12 V bus, feeders and supply monitoring.' },

  { id: 'f-ctrl', system: 'factory', name: 'Supervision & control', description: 'Supervisor PC (Python controller, dashboard), MQTT network, Arduino Opta PLC, local 12 V distribution.' },
  { id: 'f-conv', system: 'factory', name: 'Conveying', description: 'Belt conveyor, infeed and conveyor ESP32 node.' },
  { id: 'f-insp', system: 'factory', name: 'Inspection & sorting', description: 'ESP32-CAM inspection, presence detection, reject cylinder and reject bin.' },
  { id: 'f-hand', system: 'factory', name: 'Handling', description: 'Robotic arm moving accepted boxes onto mobile robots.' },
  { id: 'f-log', system: 'factory', name: 'Logistics', description: 'Two mobile robots, mapped lanes, home/charging position and parking/delivery area.' },

  { id: 'm-pwr', system: 'mhd', name: 'Cell power supply', description: 'Fuse, emergency stop, 0.5–6 A current regulator and U/I sensing.' },
  { id: 'm-cell', system: 'mhd', name: 'Electrolysis cell', description: 'Sealed tank, alkaline electrolyte, electrodes and diaphragm.' },
  { id: 'm-mag', system: 'mhd', name: 'Magnetic system', description: 'Neodymium magnets: S in front, N behind the tank.' },
  { id: 'm-gas', system: 'mhd', name: 'Gas handling', description: 'H₂ collection/storage line and O₂ vent line.' },
  { id: 'm-meas', system: 'mhd', name: 'Measurement & monitoring', description: 'ESP32 node acquiring U, I, temperature and gas volume.' },
  { id: 'm-safe', system: 'mhd', name: 'Safety & ventilation', description: 'Ventilation of the work area; H₂/O₂ separation; PPE.' },
];

// --------------------------------------------------------------------------------------------
// Components
// pos: position relative to the system origin (metres). rotY in degrees.
// role: stable key the simulation uses to find its actors (survives renaming).
// --------------------------------------------------------------------------------------------
const COMPONENTS = [
  // ===================================== SHARED SUPPLY =====================================
  {
    id: 'pwr-panel', role: 'power-panel', system: 'power', subsystem: 'pwr-reg', template: 'panel', pos: [0, 0, 0], rotY: 0,
    name: 'Supply mounting panel', provenance: 'assumption', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 shows the supply as a schematic only. The open training-panel layout is a visualisation choice.',
    function: 'Holds the supply-chain components in one accessible place so they can be inspected and measured.',
    principle: 'Mechanical support. Components are arranged left to right in the order energy flows through them.',
    specs: [s('Board size', '≈ 2.0 × 0.8 m (visual layout)', 'prov'), s('Enclosure / IP rating', 'To be defined', 'TBD'), s('Mounting & earthing', 'To be defined', 'TBD')],
  },
  {
    id: 'pwr-mains', role: 'mains', system: 'power', subsystem: 'pwr-ac', template: 'mains', pos: [-0.85, 1.52, 0.05], rotY: 0,
    name: 'Mains input 220 V AC', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 power-chain stage 1 "Secteur et protection" and the "Chute du secteur (170 V)" test button.',
    function: 'Brings AC energy from the building mains into the 12 V supply.',
    principle: 'Single-phase sinusoidal supply. 220 V RMS corresponds to a peak of 220 × √2 ≈ 311 V.',
    specs: [
      s('Nominal voltage', '220 V RMS', 'v1'), s('Frequency', '50 Hz', 'v1'), s('Peak voltage', '≈ 311 V', 'ref'),
      s('Sag test scenario', '170 V for 5 s', 'v1'), s('Inlet / plug type', 'To be defined', 'TBD'), s('Protective earth', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'pwr-protect', role: 'fuse', system: 'power', subsystem: 'pwr-ac', template: 'fuse', pos: [-0.6, 1.52, 0.05], rotY: 0,
    name: 'Main switch & slow-blow fuse', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 schematic: "Interrupteur" and "Fusible 0,5 A T" on the transformer primary.',
    function: 'Isolates the supply and protects the transformer primary.',
    principle: 'A time-delay (T) fuse tolerates the transformer inrush current but opens on a sustained overload. The switch provides manual isolation.',
    specs: [s('Fuse rating', '0.5 A, time-delay (T)', 'v1'), s('Switch rating', 'To be defined', 'TBD'), s('Fuse holder / breaking capacity', 'To be defined', 'TBD')],
  },
  {
    id: 'pwr-transformer', role: 'transformer', system: 'power', subsystem: 'pwr-conv', template: 'transformer', pos: [-0.33, 1.52, 0.05], rotY: 0,
    name: 'Step-down transformer 220 : 15 V', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 stage 2 "Transformateur abaisseur", ratio 220:15, "prévoir au moins 80 VA".',
    function: 'Lowers the mains voltage and isolates the installations galvanically from the mains.',
    principle: 'Magnetic coupling between primary N1 and secondary N2: Vs ≈ Vp × N2/N1. Ratio 220:15 ≈ 14.7.',
    specs: [
      s('Ratio', '220 V : 15 V', 'v1'), s('Secondary', '15 V RMS ≈ 21.2 V peak', 'ref'), s('Rated power', '≥ 80 VA for 12 V × 4 A with margin', 'v1'),
      s('Actual part', 'To be selected', 'TBD'), s('Load regulation of real part', 'To be checked on datasheet', 'TBV'),
    ],
  },
  {
    id: 'pwr-bridge', role: 'bridge', system: 'power', subsystem: 'pwr-conv', template: 'bridge', pos: [-0.07, 1.52, 0.05], rotY: 0,
    name: 'Bridge rectifier D1–D4', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 stage 3 "Pont de diodes": D1 & D4 conduct on the positive half-cycle, D2 & D3 on the negative.',
    function: 'Converts the 15 V AC secondary into a full-wave rectified voltage.',
    principle: 'Four diodes conduct two at a time. The output pulses at 100 Hz and loses about 2 × 0.7 V = 1.4 V across the conducting pair.',
    specs: [
      s('Topology', 'Full-wave bridge', 'v1'), s('Output pulse frequency', '100 Hz', 'ref'), s('Forward drop', '≈ 2 × 0.7 V = 1.4 V', 'v1'),
      s('Current rating', 'To be defined (≥ total load + inrush)', 'TBD'), s('Part number', 'To be selected', 'TBD'),
    ],
  },
  {
    id: 'pwr-c1', role: 'c1', system: 'power', subsystem: 'pwr-conv', template: 'capacitor-big', pos: [0.13, 1.52, 0.05], rotY: 0,
    name: 'Filter capacitor C1 10 000 µF', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 stage 4 "Filtrage": C1 10 000 µF / 35 V, ΔV ≈ I / (2·f·C).',
    function: 'Smooths the rectified voltage into an unregulated DC voltage.',
    principle: 'The capacitor charges at each rectified peak and supplies the load between peaks. Ripple ΔV ≈ I / (2·f·C): about 4 V at 4 A with 10 000 µF.',
    specs: [
      s('Capacitance', '10 000 µF', 'v1'), s('Voltage rating', '35 V', 'v1'), s('Ripple at 4 A', '≈ 4 V (ideal formula)', 'v1'),
      s('Ripple current rating', 'To be defined', 'TBD'), s('Bleeder resistor', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'pwr-reg', role: 'regulator', system: 'power', subsystem: 'pwr-reg', template: 'regulator', pos: [0.36, 1.52, 0.05], rotY: 0,
    name: 'Linear regulator 12 V (LM338 type)', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 stage 5 "Régulation": LM338-type, 5 A, 12 V while input > ≈14.5 V, needs a heatsink.',
    function: 'Delivers a fixed 12 V to the bus regardless of ripple and mains variations, within its limits.',
    principle: 'Linear series regulation. Holds 12 V while its input stays above ≈ 14.5 V (≈ 2.5 V dropout in the v1 model). It dissipates (Vin − 12) × I as heat.',
    specs: [
      s('Type', 'Linear, LM338 class, 5 A', 'v1'), s('Output', '12 V', 'v1'), s('Minimum input', '≈ 14.5 V', 'v1'),
      s('Dissipation', '(Vin − 12) × I — see Shared supply panel', 'ref'), s('Heatsink thermal resistance', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'pwr-c2', role: 'c2', system: 'power', subsystem: 'pwr-reg', template: 'capacitor-small', pos: [0.56, 1.52, 0.05], rotY: 0,
    name: 'Output capacitor C2 100 µF', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 schematic "C2 100 µF" after the regulator.',
    function: 'Stabilises the regulator output and helps with fast load changes.',
    principle: 'Local energy reservoir at the regulator output.',
    specs: [s('Capacitance', '100 µF', 'v1'), s('Voltage rating', 'To be defined', 'TBD')],
  },
  {
    id: 'pwr-bus', role: 'bus', system: 'power', subsystem: 'pwr-reg', template: 'busbar', pos: [0.8, 1.52, 0.05], rotY: 0,
    name: '12 V DC bus', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 stage 6 "Sortie 12 V DC" and "Bus 12 V DC vers ESP Conv, ESP32-CAM, Opta, robots". MHD section: "Alimentation depuis le bus 12 V".',
    function: 'Distributes the regulated 12 V. In v1 it feeds the factory modules and the MHD current regulator.',
    principle: 'Each board steps down locally to 5 V or 3.3 V with its own regulator (v1).',
    specs: [
      s('Voltage', '12 V DC', 'v1'), s('Design load', 'Up to 4 A (v1 sizing)', 'v1'), s('Undervoltage alarm', '< 11.5 V', 'v1'),
      s('Capacity for BOTH installations', 'Factory (v1 ≤ 4 A) + MHD (0.5–6 A) can exceed the 5 A regulator. Load budget needed.', 'TBV'),
      s('Terminals / conductor size', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'pwr-esp', role: 'esp-power', system: 'power', subsystem: 'pwr-reg', template: 'esp-power', pos: [0.8, 1.2, 0.05], rotY: 0,
    name: 'ESP Power — supply monitoring', provenance: 'original', cell: 'cell-iot', status: 'concept',
    evidence: 'v1 module list "ESP Power" (U · I) and MQTT topic usine/power.',
    function: 'Measures bus voltage and current, computes power and publishes them over MQTT.',
    principle: 'An ESP32 samples a voltage and a current sensor; P = U × I. v1 publishes about every 2 s on usine/power.',
    specs: [
      s('Quantities', 'U, I, P', 'v1'), s('MQTT topic', 'usine/power', 'v1'), s('Publish period', '2 s in the v1 simulation', 'v1'),
      s('Current sensor', 'To be selected (shunt + ADC, Hall, INA2xx…)', 'TBD'), s('Accuracy / calibration', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'pwr-feedA', role: 'feeder-a', system: 'power', subsystem: 'pwr-reg', template: 'feeder', pos: [0.66, 1.06, 0.05], rotY: 0,
    name: 'Feeder A → Mini-factory', provenance: 'assumption', cell: 'cell-power', status: 'concept',
    evidence: 'v1 shows one 12 V bus feeding everything. A separately protected feeder per installation is a proposal.',
    function: 'Carries 12 V from the shared bus to the mini-factory distribution block.',
    principle: 'Dedicated protected outgoing line, so a fault in one installation does not take the other down.',
    specs: [s('Protection', 'To be defined', 'TBD'), s('Cable cross-section / length', 'To be defined', 'TBD')],
  },
  {
    id: 'pwr-feedB', role: 'feeder-b', system: 'power', subsystem: 'pwr-reg', template: 'feeder', pos: [0.92, 1.06, 0.05], rotY: 0,
    name: 'Feeder B → MHD cell', provenance: 'assumption', cell: 'cell-power', status: 'concept',
    evidence: 'v1 MHD electrical team: "Alimentation depuis le bus 12 V". The dedicated feeder is a proposal.',
    function: 'Carries 12 V from the shared bus to the MHD cell power supply.',
    principle: 'Dedicated protected outgoing line feeding the MHD fuse, emergency stop and current regulator.',
    specs: [s('Protection', 'To be defined', 'TBD'), s('Cable cross-section / length', 'To be defined', 'TBD')],
  },

  // ===================================== MINI-FACTORY ======================================
  {
    id: 'f-platform', role: 'factory-platform', system: 'factory', subsystem: 'f-ctrl', template: 'platform', pos: [0, 0, 0], rotY: 0,
    name: 'Factory base platform', provenance: 'assumption', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 is a side view. A tabletop platform is assumed for the physical model.',
    function: 'Carries the conveyor, arm, robots, lanes and parking at a working height.',
    principle: 'Mechanical base. All factory positions in the twin are relative to it.',
    specs: [s('Footprint', '≈ 2.6 × 1.4 m', 'prov'), s('Work height', '≈ 0.78 m', 'prov'), s('Material', 'To be defined', 'TBD')],
  },
  {
    id: 'f-pc', role: 'pc', system: 'factory', subsystem: 'f-ctrl', template: 'pc', pos: [-1.95, 0, 0.95], rotY: 0,
    name: 'Supervisor PC — controller & dashboard', provenance: 'original', cell: 'cell-soft', status: 'concept',
    evidence: 'v1 "PC superviseur · Contrôleur Python · MQTT", KPI cards and MQTT message log.',
    function: 'Runs the coordination logic, exchanges MQTT messages with every module and shows the monitoring dashboard.',
    principle: 'Event-driven coordination: it receives states (usine/robotN/etat, usine/ai/qualite…) and sends commands (usine/robotN/cmd, usine/coord).',
    specs: [
      s('Controller software', 'Python (simulated in v1)', 'v1'), s('Protocol', 'MQTT', 'v1'), s('MQTT broker location', 'Assumed on this PC', 'TBV'),
      s('Dashboard KPIs', 'Produced, accepted, rejected, delivered, quality rate', 'v1'), s('Hardware / OS', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'f-net', role: 'network', system: 'factory', subsystem: 'f-ctrl', template: 'router', pos: [-1.6, 0.75, 1.1], rotY: 0,
    name: 'Wi-Fi access point', provenance: 'assumption', cell: 'cell-iot', status: 'concept',
    evidence: 'Not in v1. ESP32 MQTT clients need a wireless network, so one is assumed.',
    function: 'Provides the wireless network used by the ESP32 modules to reach the MQTT broker.',
    principle: 'Standard 2.4 GHz Wi-Fi infrastructure (ESP32 radios are 2.4 GHz).',
    specs: [s('Band', '2.4 GHz (ESP32 requirement)', 'ref'), s('SSID / IP plan', 'To be defined', 'TBD'), s('Use an existing network?', 'To be decided', 'TBD')],
  },
  {
    id: 'f-opta', role: 'opta', system: 'factory', subsystem: 'f-ctrl', template: 'opta', pos: [-0.85, 0.78, 0.42], rotY: 0,
    name: 'Arduino Opta PLC', provenance: 'original', cell: 'cell-auto', status: 'concept',
    evidence: 'v1 module "Arduino Opta" and panel "Programme ladder (Arduino Opta)" with rungs Convoyeur, Scan caméra, Vérin rejet, Bras.',
    function: 'Executes the ladder program that sequences the conveyor, camera scan, reject cylinder and arm.',
    principle: 'Cyclic PLC scan of ladder logic. Each rung energises an output when its conditions are true.',
    specs: [
      s('Language', 'Ladder (LD)', 'v1'), s('Rungs', 'Convoyeur · Scan caméra · Vérin rejet · Bras', 'v1'), s('Supply', '12 V DC from factory bus', 'v1'),
      s('Variant (Lite / RS485 / WiFi)', 'To be defined', 'TBD'), s('I/O assignment', 'To be defined', 'TBD'),
      s('Split of duties with ESP Conv', 'Ambiguous in v1', 'TBV'),
    ],
  },
  {
    id: 'f-dist', role: 'factory-dist', system: 'factory', subsystem: 'f-ctrl', template: 'terminal', pos: [-1.15, 0.78, 0.56], rotY: 0,
    name: 'Factory 12 V distribution block', provenance: 'inferred', cell: 'cell-power', status: 'concept',
    evidence: 'v1 bus "12 V DC vers ESP Conv, ESP32-CAM, Opta, robots" implies a local distribution point.',
    function: 'Splits feeder A into protected branches for the factory modules.',
    principle: 'Terminal block with per-branch protection (to be defined).',
    specs: [s('Branches', 'Opta, ESP Conv, ESP32-CAM, arm, robot charging (to confirm)', 'TBV'), s('Branch protection', 'To be defined', 'TBD')],
  },
  {
    id: 'f-conveyor', role: 'conveyor', system: 'factory', subsystem: 'f-conv', template: 'conveyor', pos: [-0.4, 0.78, -0.25], rotY: 0,
    name: 'Belt conveyor', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 side view "Convoyeur · ESP Conv" and ladder rung "Convoyeur".',
    function: 'Moves boxes from the infeed through inspection to the arm pick-up point.',
    principle: 'Motor-driven belt. In v1 the belt stops while the camera scans and slows down when the 12 V bus is in undervoltage.',
    specs: [
      s('Length', '≈ 1.3 m', 'prov'), s('Belt width', '≈ 0.16 m', 'prov'), s('Belt speed', 'To be defined (v1 speed is arbitrary)', 'TBD'),
      s('Drive motor & driver', 'To be defined', 'TBD'), s('Stop at inspection', 'Yes, during scan', 'v1'),
    ],
  },
  {
    id: 'f-espconv', role: 'esp-conv', system: 'factory', subsystem: 'f-conv', template: 'esp32', pos: [-1.12, 0.78, -0.07], rotY: 0,
    name: 'ESP Conv — conveyor node', provenance: 'original', cell: 'cell-iot', status: 'concept',
    evidence: 'v1 module list "ESP Conv" (running / stopped). v1 draws no MQTT link to it.',
    function: 'ESP32 module attached to the conveyor; reports conveyor state.',
    principle: 'Wi-Fi microcontroller node. Its exact role versus the Opta is not defined in v1.',
    specs: [s('Board', 'ESP32', 'v1'), s('Responsibilities vs Opta', 'To be defined', 'TBD'), s('MQTT topics', 'usine/conv/* (to confirm)', 'TBV')],
  },
  {
    id: 'f-infeed', role: 'infeed', system: 'factory', subsystem: 'f-conv', template: 'infeed', pos: [-0.99, 0.78, -0.25], rotY: 0,
    name: 'Infeed / box entry', provenance: 'inferred', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 creates a box at the conveyor start every 3.2 s when the entry is free and publishes usine/conv/entree.',
    function: 'Point where boxes enter the line.',
    principle: 'A new box is admitted only when the previous one has moved away from the entry.',
    specs: [s('Feeding method', 'Manual or automatic — to be defined', 'TBD'), s('Entry detection', 'To be defined', 'TBD'), s('v1 cycle', '3.2 s (simulation parameter)', 'v1')],
  },
  {
    id: 'f-cam', role: 'camera', system: 'factory', subsystem: 'f-insp', template: 'camera-gantry', pos: [-0.47, 0.78, -0.25], rotY: 0,
    name: 'ESP32-CAM inspection station', provenance: 'original', cell: 'cell-robot', status: 'concept',
    evidence: 'v1 gantry with "ESP32-CAM", ACCEPTÉ / REJETÉ display, topics usine/ai/capture and usine/ai/qualite.',
    function: 'Takes an image of each box at the inspection point and returns an accept / reject decision.',
    principle: 'v1 sequence: capture → analysis (≈ 1.3 s) → decision. In v1 the decision is RANDOM (15 % rejects). No vision algorithm exists yet.',
    specs: [
      s('Camera module', 'ESP32-CAM', 'v1'), s('Topics', 'usine/ai/capture · usine/ai/qualite', 'v1'), s('Inspection criteria', 'To be defined', 'TBD'),
      s('Where the analysis runs', 'On board or on PC — to be defined', 'TBD'), s('Lighting', 'To be defined', 'TBD'), s('v1 reject rate', '15 % random (simulation only)', 'v1'),
    ],
  },
  {
    id: 'f-presence', role: 'presence', system: 'factory', subsystem: 'f-insp', template: 'sensor', pos: [-0.53, 0.78, -0.37], rotY: 0,
    name: 'Inspection presence sensor', provenance: 'inferred', cell: 'cell-auto', status: 'concept',
    evidence: 'v1 stops each box exactly under the camera, which requires detecting it at the inspection point.',
    function: 'Detects that a box has arrived under the camera so the belt can stop and the scan can start.',
    principle: 'Through-beam or reflective detection across the belt (type to be defined).',
    specs: [s('Sensor type', 'To be defined', 'TBD'), s('Connected to', 'Opta input (assumed)', 'TBV')],
  },
  {
    id: 'f-reject', role: 'reject', system: 'factory', subsystem: 'f-insp', template: 'actuator', pos: [-0.36, 0.78, -0.08], rotY: 0,
    name: 'Reject cylinder (Vérin 1)', provenance: 'original', cell: 'cell-auto', status: 'concept',
    evidence: 'v1 "Vérin rejet" rung and command usine/conv/verin1 {"cmd":"pousser"}.',
    function: 'Pushes rejected boxes off the belt into the reject bin.',
    principle: 'Triggered after a "rejete" decision through the Opta rung "Vérin rejet".',
    specs: [s('Actuator type', 'Pneumatic, electric or servo — to be defined', 'TBD'), s('Stroke / force', 'To be defined', 'TBD'), s('Stroke time', '≈ 0.9 s in v1 (simulation)', 'v1')],
  },
  {
    id: 'f-bin', role: 'bin', system: 'factory', subsystem: 'f-insp', template: 'bin', pos: [-0.36, 0.78, -0.55], rotY: 0,
    name: 'Reject bin', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 red box labelled "Rejets" under the reject cylinder.',
    function: 'Collects rejected boxes.',
    principle: 'Passive container.',
    specs: [s('Capacity', 'To be defined', 'TBD'), s('Full detection', 'To be defined', 'TBD')],
  },
  {
    id: 'f-arm', role: 'arm', system: 'factory', subsystem: 'f-hand', template: 'arm', pos: [0.4, 0.78, 0.0], rotY: 0,
    name: 'Robotic arm (pick & place)', provenance: 'original', cell: 'cell-robot', status: 'concept',
    evidence: 'v1 "Bras robotisé": 2 equal links with inverse kinematics; sequence pick → grab → carry → release → home.',
    function: 'Picks accepted boxes at the end of the conveyor and places them on a ready mobile robot.',
    principle: 'Two-link inverse kinematics. The 3D model adds a base rotation so it can reach both sides; the real number of axes is open.',
    specs: [
      s('Degrees of freedom', 'To be defined (v1 draws 2 links)', 'TBD'), s('Link lengths', 'Equal in v1 (L1 = L2); absolute values to be defined', 'v1'),
      s('Gripper', 'To be defined', 'TBD'), s('Actuators', 'Servos / steppers — to be defined', 'TBD'), s('Payload', 'To be defined', 'TBD'),
      s('Cycle time', '≈ 3.3 s in v1 (simulation)', 'v1'),
    ],
  },
  {
    id: 'f-r1', role: 'robot1', system: 'factory', subsystem: 'f-log', template: 'robot', pos: [0.52, 0.78, 0.22], rotY: 0,
    name: 'Mobile robot R1 (ESP Robot 1)', provenance: 'original', cell: 'cell-robot', status: 'concept',
    evidence: 'v1 robot R1, module "ESP Robot 1", topics usine/robot1/cmd and usine/robot1/etat.',
    function: 'Carries a box from the arm to its parking lane and comes back.',
    principle: 'States Ready → Loading → En route → Drop → Return. Battery drains while moving and recharges while waiting (v1).',
    specs: [
      s('Controller', 'ESP32 ("ESP Robot 1")', 'v1'), s('Topics', 'usine/robot1/cmd · usine/robot1/etat', 'v1'), s('Lane', 'Lane 1', 'v1'),
      s('Drive / chassis', 'To be defined', 'TBD'), s('Navigation sensors', 'To be defined', 'TBD'), s('Battery', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'f-r2', role: 'robot2', system: 'factory', subsystem: 'f-log', template: 'robot', pos: [0.52, 0.78, 0.46], rotY: 0,
    name: 'Mobile robot R2 (ESP Robot 2)', provenance: 'original', cell: 'cell-robot', status: 'concept',
    evidence: 'v1 robot R2, module "ESP Robot 2", topics usine/robot2/cmd and usine/robot2/etat.',
    function: 'Carries a box from the arm to its parking lane and comes back.',
    principle: 'Same as R1. The controller picks the ready robot with fewer deliveries (v1 coordination rule).',
    specs: [
      s('Controller', 'ESP32 ("ESP Robot 2")', 'v1'), s('Topics', 'usine/robot2/cmd · usine/robot2/etat', 'v1'), s('Lane', 'Lane 2', 'v1'),
      s('Drive / chassis', 'To be defined', 'TBD'), s('Navigation sensors', 'To be defined', 'TBD'), s('Battery', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'f-dock', role: 'dock', system: 'factory', subsystem: 'f-log', template: 'dock', pos: [0.36, 0.78, 0.34], rotY: 0,
    name: 'Robot home & charging point', provenance: 'inferred', cell: 'cell-power', status: 'concept',
    evidence: 'In v1 the robot battery recharges while the robot waits at the loading position.',
    function: 'Parks the robots under the arm and recharges them between deliveries.',
    principle: 'Charging method (contacts, connector, inductive) not defined.',
    specs: [s('Charging method', 'To be defined', 'TBD'), s('Charge current', 'To be defined', 'TBD')],
  },
  {
    id: 'f-lanes', role: 'lanes', system: 'factory', subsystem: 'f-log', template: 'lanes', pos: [0.86, 0.78, 0.34], rotY: 0,
    name: 'Mapped lanes', provenance: 'original', cell: 'cell-robot', status: 'concept',
    evidence: 'v1 dashed lines labelled "voies cartographiées".',
    function: 'Fixed paths between the loading position and the parking.',
    principle: 'Each robot follows its own lane. The guidance method is not defined.',
    specs: [s('Number of lanes', '2', 'v1'), s('Guidance (line, tags, odometry…)', 'To be defined', 'TBD')],
  },
  {
    id: 'f-parking', role: 'parking', system: 'factory', subsystem: 'f-log', template: 'parking', pos: [1.0, 0.78, 0.34], rotY: 0,
    name: 'Parking / delivery area', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 "Parking · n / 6", alert "Parking plein : évacuation", topic usine/parking.',
    function: 'Receives delivered boxes: 2 lanes × 3 places.',
    principle: 'Robots fill the farthest free place first. When all 6 places are full, the area is evacuated (v1).',
    specs: [s('Capacity', '6 places (2 × 3)', 'v1'), s('Evacuation method', 'To be defined', 'TBD'), s('Topic', 'usine/parking', 'v1')],
  },

  // ===================================== MHD CELL ==========================================
  {
    id: 'm-bench', role: 'mhd-bench', system: 'mhd', subsystem: 'm-safe', template: 'bench', pos: [0, 0, 0], rotY: 0,
    name: 'Laboratory bench', provenance: 'assumption', cell: 'cell-mech', status: 'concept',
    evidence: 'Not in v1. A chemical-resistant bench is assumed.',
    function: 'Work surface for the cell, its supply and its instruments.',
    principle: 'Mechanical support; surface must resist alkaline spills.',
    specs: [s('Footprint', '≈ 1.8 × 0.9 m', 'prov'), s('Surface material', 'Alkali resistant — to be defined', 'TBD')],
  },
  {
    id: 'm-hood', role: 'hood', system: 'mhd', subsystem: 'm-safe', template: 'hood', pos: [0, 0.9, -0.22], rotY: 0,
    name: 'Ventilation hood', provenance: 'inferred', cell: 'cell-chem', status: 'concept',
    evidence: 'v1 safety notes: "ventiler, aucune étincelle"; chemistry team: "ventilation".',
    function: 'Removes released gases (vented O₂, any H₂ leak) from the work area.',
    principle: 'Forced extraction keeps any H₂ well below its lower flammability limit.',
    specs: [s('H₂ flammability range in air', '4 – 75 %', 'ref'), s('Extraction flow', 'To be defined', 'TBD'), s('Form (hood, fan, open room)', 'To be defined', 'TBD')],
  },
  {
    id: 'm-fuse', role: 'mhd-fuse', system: 'mhd', subsystem: 'm-pwr', template: 'fuse-small', pos: [-0.78, 0.9, 0.04], rotY: 0,
    name: 'Cell fuse', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 electrical team: "fusible".',
    function: 'Protects the cell supply line.',
    principle: 'Opens on overcurrent above the regulator range.',
    specs: [s('Rating', 'To be defined (> 6 A max setpoint)', 'TBD')],
  },
  {
    id: 'm-estop', role: 'estop', system: 'mhd', subsystem: 'm-pwr', template: 'estop', pos: [-0.78, 0.9, 0.27], rotY: 0,
    name: 'Emergency stop', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 electrical team: "arrêt d\'urgence".',
    function: 'Cuts the cell current immediately.',
    principle: 'Latching mushroom push-button breaking the supply circuit.',
    specs: [s('Type', 'Latching mushroom button', 'TBV'), s('Contact rating', 'To be defined', 'TBD')],
  },
  {
    id: 'm-ccreg', role: 'cc-regulator', system: 'mhd', subsystem: 'm-pwr', template: 'cc-regulator', pos: [-0.54, 0.9, 0.12], rotY: 0,
    name: 'Current regulator 0.5 – 6 A', provenance: 'original', cell: 'cell-power', status: 'concept',
    evidence: 'v1 "Régulateur de courant", slider 0.5 – 6 A, fed from the 12 V bus.',
    function: 'Imposes a constant current through the cell.',
    principle: 'Constant-current control: the cell voltage settles wherever the electrochemistry puts it.',
    specs: [
      s('Range', '0.5 – 6 A', 'v1'), s('Input', '12 V bus', 'v1'), s('Topology', 'To be defined', 'TBD'),
      s('Dissipation if linear', '≈ (12 − Ucell) × I, up to ≈ 60 W at 6 A — a buck CC converter avoids it', 'TBV'),
      s('Setpoint control', 'Manual or ESP32 — to be defined', 'TBD'),
    ],
  },
  {
    id: 'm-uisense', role: 'ui-sense', system: 'mhd', subsystem: 'm-meas', template: 'sensor-module', pos: [-0.3, 0.9, 0.28], rotY: 0,
    name: 'Voltage & current sensing', provenance: 'original', cell: 'cell-iot', status: 'concept',
    evidence: 'v1 sensors team: "Mesure de U, I".',
    function: 'Measures cell voltage U and cell current I.',
    principle: 'U measured across the electrodes; I through a shunt or Hall sensor (to be defined).',
    specs: [s('Sensor', 'To be defined', 'TBD'), s('Accuracy needed', 'Must resolve a few % change of U', 'TBV')],
  },
  {
    id: 'm-tank', role: 'tank', system: 'mhd', subsystem: 'm-cell', template: 'tank', pos: [0, 0.9, 0.02], rotY: 0,
    name: 'Sealed electrolysis tank', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 "Cuve étanche", tank cross-section with H₂ and O₂ outlets.',
    function: 'Contains the electrolyte, electrodes and diaphragm, and channels the gases to their outlets.',
    principle: 'Two compartments separated by the diaphragm; each has its own gas outlet.',
    specs: [
      s('Dimensions', '≈ 0.26 × 0.20 × 0.14 m', 'prov'), s('Material', 'Must resist 20 – 30 % KOH/NaOH — to be defined', 'TBD'),
      s('Volume', 'To be defined', 'TBD'), s('Lid / seals', 'To be defined', 'TBD'),
    ],
  },
  {
    id: 'm-electrolyte', role: 'electrolyte', system: 'mhd', subsystem: 'm-cell', template: 'electrolyte', pos: [0, 0.9, 0.02], rotY: 0,
    name: 'Electrolyte (KOH or NaOH 20 – 30 %)', provenance: 'original', cell: 'cell-chem', status: 'concept',
    evidence: 'v1 "Solution de KOH ou NaOH à 20-30 %. Pas de sel de cuisine".',
    function: 'Conducts the ionic current between the electrodes.',
    principle: 'Alkaline solution: OH⁻ ions carry the current. Table salt is excluded because chloride would produce toxic chlorine (v1).',
    specs: [
      s('Type', 'KOH or NaOH', 'v1'), s('Concentration', '20 – 30 %', 'v1'), s('Volume', 'To be defined', 'TBD'),
      s('Handling', 'Gloves and goggles', 'v1'), s('Operating temperature', 'To be measured', 'TBD'),
    ],
  },
  {
    id: 'm-cathode', role: 'cathode', system: 'mhd', subsystem: 'm-cell', template: 'electrode', pos: [-0.08, 0.9, 0.02], rotY: 0,
    name: 'Cathode (−) — H₂ side', provenance: 'original', cell: 'cell-chem', status: 'concept',
    evidence: 'v1 "Cathode (−) : 2 H₂O + 2 e⁻ → H₂ + 2 OH⁻".',
    function: 'Electrode where hydrogen is produced.',
    principle: '2 H₂O + 2 e⁻ → H₂ + 2 OH⁻',
    specs: [s('Material', 'Nickel or stainless steel', 'v1'), s('Active area', 'To be defined (v1 illustrative model used 20 cm²)', 'TBD'), s('Gap to anode', 'To be defined', 'TBD')],
  },
  {
    id: 'm-anode', role: 'anode', system: 'mhd', subsystem: 'm-cell', template: 'electrode', pos: [0.08, 0.9, 0.02], rotY: 0,
    name: 'Anode (+) — O₂ side', provenance: 'original', cell: 'cell-chem', status: 'concept',
    evidence: 'v1 "Anode (+) : 4 OH⁻ → O₂ + 2 H₂O + 4 e⁻".',
    function: 'Electrode where oxygen is produced.',
    principle: '4 OH⁻ → O₂ + 2 H₂O + 4 e⁻',
    specs: [s('Material', 'Nickel or stainless steel', 'v1'), s('Active area', 'To be defined', 'TBD')],
  },
  {
    id: 'm-diaphragm', role: 'diaphragm', system: 'mhd', subsystem: 'm-cell', template: 'diaphragm', pos: [0, 0.9, 0.02], rotY: 0,
    name: 'Diaphragm / separator', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 "diaphragme" between the compartments; safety: "séparer H₂ et O₂ par un diaphragme".',
    function: 'Keeps H₂ and O₂ apart while letting ions through.',
    principle: 'Porous, ion-permeable separator.',
    specs: [s('Material', 'To be defined (must resist the electrolyte)', 'TBD'), s('Mounting / sealing', 'To be defined', 'TBD')],
  },
  {
    id: 'm-magN', role: 'magnet-n', system: 'mhd', subsystem: 'm-mag', template: 'magnet', pos: [0, 0.9, -0.071], rotY: 0, pole: 'N',
    name: 'Magnet — N pole (behind tank)', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 "Disposition des aimants": N (arrière), neodymium, no contact with the electrolyte.',
    function: 'Creates, with the S magnet, a magnetic field B across the electrolyte.',
    principle: 'With S in front and N behind, B points towards the front. With the ionic current J from anode to cathode, f = J × B points upward (v1). Swapping the magnets reverses f.',
    specs: [
      s('Type', 'Neodymium (NdFeB)', 'v1'), s('Field at the electrodes', 'Must be measured (v1 slider 0 – 0.5 T was illustrative)', 'TBV'),
      s('Size / grade', 'To be defined', 'TBD'), s('Effect on efficiency', 'Hypothesis under test — not validated', 'TBV'),
    ],
  },
  {
    id: 'm-magS', role: 'magnet-s', system: 'mhd', subsystem: 'm-mag', template: 'magnet', pos: [0, 0.9, 0.111], rotY: 0, pole: 'S',
    name: 'Magnet — S pole (in front of tank)', provenance: 'original', cell: 'cell-mech', status: 'concept',
    evidence: 'v1 "Disposition des aimants": S (avant).',
    function: 'Second pole of the magnetic circuit across the tank.',
    principle: 'See N magnet. Field lines run from the N face to the S face through the electrolyte.',
    specs: [s('Type', 'Neodymium (NdFeB)', 'v1'), s('Size / grade', 'To be defined', 'TBD'), s('Fixture', 'To be designed — no electrolyte contact', 'TBD')],
  },
  {
    id: 'm-h2store', role: 'h2-store', system: 'mhd', subsystem: 'm-gas', template: 'gas-collector', pos: [-0.38, 0.9, -0.14], rotY: 0,
    name: 'H₂ collection & volume measurement', provenance: 'original', cell: 'cell-chem', status: 'concept',
    evidence: 'v1 "H₂ → stockage", sensors team "volume de gaz", chemistry team "stockage de l\'H₂".',
    function: 'Collects the hydrogen and lets its volume be measured.',
    principle: 'Displayed level = theoretical Faraday volume in this twin (no measurement yet).',
    specs: [s('Storage method', 'To be defined', 'TBD'), s('Volume measurement method', 'To be defined', 'TBD'), s('Safety', 'H₂ flammable 4 – 75 % in air', 'ref')],
  },
  {
    id: 'm-o2vent', role: 'o2-vent', system: 'mhd', subsystem: 'm-gas', template: 'vent', pos: [0.24, 0.9, -0.2], rotY: 0,
    name: 'O₂ vent line', provenance: 'original', cell: 'cell-chem', status: 'concept',
    evidence: 'v1 "O₂ → évent".',
    function: 'Releases the oxygen safely into the extraction.',
    principle: 'Separate line from the anode compartment to the ventilation.',
    specs: [s('Tube material', 'To be defined', 'TBD'), s('Flame / spark precautions', 'To be defined', 'TBD')],
  },
  {
    id: 'm-temp', role: 'temp-probe', system: 'mhd', subsystem: 'm-meas', template: 'probe', pos: [0.045, 0.9, -0.025], rotY: 0,
    name: 'Electrolyte temperature probe', provenance: 'original', cell: 'cell-iot', status: 'concept',
    evidence: 'v1 sensors team: "Mesure de … température".',
    function: 'Measures electrolyte temperature (voltage and gas volume depend on it).',
    principle: 'Sheathed probe immersed in the electrolyte (type to be defined).',
    specs: [s('Sensor type', 'To be defined (alkali-resistant sheath)', 'TBD'), s('Range / accuracy', 'To be defined', 'TBD')],
  },
  {
    id: 'm-esp', role: 'mhd-esp', system: 'mhd', subsystem: 'm-meas', template: 'esp-node', pos: [0.5, 0.9, 0.18], rotY: 0,
    name: 'ESP32 measurement node (MHD)', provenance: 'original', cell: 'cell-iot', status: 'concept',
    evidence: 'v1 sensors & ESP team: measure U, I, T, gas volume and send them over MQTT on usine/h2/cellule.',
    function: 'Acquires the cell measurements and publishes them.',
    principle: 'ESP32 with analogue / digital sensor inputs; MQTT publication.',
    specs: [
      s('MQTT topic (v1)', 'usine/h2/cellule', 'v1'), s('Broker & dashboard for MHD data', 'To be defined — independent from the factory process', 'TBD'),
      s('Sampling period', 'To be defined', 'TBD'),
    ],
  },
];

const CONNECTIONS = [
  // shared supply chain
  ['pwr-mains', 'pwr-protect', 'power', '220 V AC', 'v1'],
  ['pwr-protect', 'pwr-transformer', 'power', 'Primary', 'v1'],
  ['pwr-transformer', 'pwr-bridge', 'power', '15 V AC', 'v1'],
  ['pwr-bridge', 'pwr-c1', 'power', 'Rectified', 'v1'],
  ['pwr-c1', 'pwr-reg', 'power', 'Unregulated DC', 'v1'],
  ['pwr-reg', 'pwr-c2', 'power', '12 V', 'v1'],
  ['pwr-c2', 'pwr-bus', 'power', '12 V DC', 'v1'],
  ['pwr-bus', 'pwr-esp', 'signal', 'U / I measurement', 'v1'],
  ['pwr-bus', 'pwr-feedA', 'power', '12 V', 'assumed'],
  ['pwr-bus', 'pwr-feedB', 'power', '12 V', 'assumed'],
  ['pwr-feedA', 'f-dist', 'power', 'Feeder A — 12 V DC', 'assumed'],
  ['pwr-feedB', 'm-fuse', 'power', 'Feeder B — 12 V DC', 'v1'],
  // factory power
  ['f-dist', 'f-opta', 'power', '12 V', 'v1'],
  ['f-dist', 'f-espconv', 'power', '12 V', 'v1'],
  ['f-dist', 'f-cam', 'power', '12 V → 5 V', 'v1'],
  ['f-dist', 'f-arm', 'power', 'Arm actuators', 'assumed'],
  ['f-dist', 'f-dock', 'power', 'Robot charging', 'assumed'],
  // MQTT (v1 drawing links the PC to power, cam, opta, arm, r1, r2, park)
  ['f-pc', 'pwr-esp', 'data', 'usine/power', 'v1'],
  ['f-pc', 'f-cam', 'data', 'usine/ai/capture · usine/ai/qualite', 'v1'],
  ['f-pc', 'f-opta', 'data', 'usine/controleur · usine/conv/*', 'v1'],
  ['f-pc', 'f-arm', 'data', 'Arm link (v1 drawing)', 'v1'],
  ['f-pc', 'f-r1', 'data', 'usine/robot1/cmd · etat', 'v1'],
  ['f-pc', 'f-r2', 'data', 'usine/robot2/cmd · etat', 'v1'],
  ['f-pc', 'f-parking', 'data', 'usine/parking', 'v1'],
  ['f-pc', 'f-espconv', 'data', 'MQTT (not drawn in v1)', 'assumed'],
  ['f-pc', 'f-net', 'data', 'LAN', 'assumed'],
  ['f-r1', 'f-r2', 'data', 'R1 ↔ R2 coordination (v1 drawing)', 'v1'],
  // wired control
  ['f-opta', 'f-conveyor', 'signal', 'Rung: Convoyeur', 'v1'],
  ['f-opta', 'f-reject', 'signal', 'Rung: Vérin rejet', 'v1'],
  ['f-opta', 'f-arm', 'signal', 'Rung: Bras', 'v1'],
  ['f-opta', 'f-cam', 'signal', 'Rung: Scan caméra (link type TBD)', 'v1'],
  ['f-presence', 'f-opta', 'signal', 'Box present', 'assumed'],
  ['f-espconv', 'f-conveyor', 'signal', 'Conveyor node', 'v1'],
  // MHD
  ['m-fuse', 'm-estop', 'power', '12 V', 'v1'],
  ['m-estop', 'm-ccreg', 'power', '12 V', 'v1'],
  ['m-ccreg', 'm-uisense', 'power', 'Cell current', 'assumed'],
  ['m-uisense', 'm-anode', 'power', '+', 'v1'],
  ['m-uisense', 'm-cathode', 'power', '−', 'v1'],
  ['m-uisense', 'm-esp', 'signal', 'U, I', 'v1'],
  ['m-temp', 'm-esp', 'signal', 'T', 'v1'],
  ['m-h2store', 'm-esp', 'signal', 'Gas volume', 'v1'],
  ['m-tank', 'm-h2store', 'gas', 'H₂ → storage', 'v1', 'h2', null],
  ['m-tank', 'm-o2vent', 'gas', 'O₂ → vent', 'v1', 'o2', null],
  ['m-magN', 'm-tank', 'mech', 'Fixture (no electrolyte contact)', 'v1'],
  ['m-magS', 'm-tank', 'mech', 'Fixture (no electrolyte contact)', 'v1'],
].map(([from, to, kind, label, status, fromPort, toPort], i) => ({
  id: `L${String(i + 1).padStart(3, '0')}`,
  from, to, kind, label, status,
  ...(fromPort ? { fromPort } : {}),
  ...(toPort ? { toPort } : {}),
}));

const CELLS = [
  {
    id: 'cell-power', name: 'Power Electronics',
    responsibilities: 'Shared 12 V supply chain, protection and feeders, MHD current regulator, emergency stop, wiring.',
    subsystems: ['pwr-ac', 'pwr-conv', 'pwr-reg', 'm-pwr'],
    deliverables: ['Load budget for both installations', 'Validated supply schematic and sizing note', 'Protection and emergency-stop scheme', 'MHD current-regulator design'],
  },
  {
    id: 'cell-mech', name: 'Mechanical Design & Fabrication',
    responsibilities: 'Factory platform, conveyor frame, reject bin, parking; MHD tank, electrode supports, diaphragm, gas tubes, magnet fixture (v1 mechanical team).',
    subsystems: ['f-conv', 'm-cell', 'm-mag'],
    deliverables: ['Factory layout drawing with real dimensions', 'Conveyor mechanical design', 'Sealed MHD tank with electrode and magnet fixtures'],
  },
  {
    id: 'cell-auto', name: 'Automation & PLC',
    responsibilities: 'Arduino Opta I/O list and ladder program, presence detection, reject actuator, automated sequences.',
    subsystems: ['f-insp', 'f-ctrl'],
    deliverables: ['Opta I/O list', 'Ladder program v1 (4 rungs)', 'Reject actuator selection'],
  },
  {
    id: 'cell-iot', name: 'Embedded Systems & IoT',
    responsibilities: 'ESP32 firmware (ESP Power, ESP Conv, robots, MHD node), MQTT topics and payloads, network, sensors (v1 sensors & ESP team).',
    subsystems: ['f-ctrl', 'm-meas'],
    deliverables: ['Frozen MQTT topic and payload specification', 'ESP Power metering firmware', 'MHD measurement node firmware'],
  },
  {
    id: 'cell-robot', name: 'Robotics & Vision',
    responsibilities: 'Robotic arm kinematics and gripper, mobile robots and navigation, ESP32-CAM inspection method.',
    subsystems: ['f-hand', 'f-log', 'f-insp'],
    deliverables: ['Arm design (DOF, links, gripper)', 'Mobile robot platform and navigation method', 'Inspection criteria and decision method'],
  },
  {
    id: 'cell-chem', name: 'Electrochemistry & Safety',
    responsibilities: 'Electrolyte preparation, electrode materials, H₂ storage, ventilation, shutdown procedure, MHD test protocol (v1 chemistry & safety team).',
    subsystems: ['m-cell', 'm-gas', 'm-safe'],
    deliverables: ['Risk assessment (H₂, alkaline electrolyte)', 'Electrolyte and electrode selection', 'Test protocol: magnets ON vs OFF at constant current'],
  },
  {
    id: 'cell-soft', name: 'Software & Digital Twin',
    responsibilities: 'Supervisor Python controller, dashboard, this digital-twin platform and its link to live data.',
    subsystems: ['f-ctrl'],
    deliverables: ['Digital twin v1 (this platform)', 'Supervisor controller architecture', 'Live MQTT link for the twin'],
  },
].map((c, i) => ({
  ...c,
  color: CELL_COLORS[i],
  leader: '',
  deliverables: c.deliverables.map((text) => ({ text, done: false })),
  notes: 'Proposed cell. Scope, leader and members to be confirmed by the club.',
}));

// Tasks: deadlines are proposals that lead to the March 2027 demonstration.
const T = (id, title, cellId, componentId, priority, status, start, deadline, expected, dependencies = [], description = '', progress = 0) => ({
  id, title, cellId, assigneeId: '', componentId, priority, status, start, deadline, expected, dependencies, description, progress,
});

const TASKS = [
  T('T-PWR-01', 'Inventory available power hardware', 'cell-power', 'pwr-transformer', 'high', 'todo', '2026-11-20', '2026-12-05',
    'List of parts the club already owns, with their ratings (transformer VA, diode current, capacitor voltage, regulator).', [],
    'Check what exists before buying anything: transformer, bridge, capacitors, LM338 or equivalent, heatsink, fuse holders.'),
  T('T-PWR-02', 'Load budget for both installations', 'cell-power', 'pwr-bus', 'critical', 'todo', '2026-11-25', '2026-12-15',
    'Table of current and power per load, and a decision: one shared 12 V supply or two supplies.', ['T-PWR-01'],
    'v1 sizes the supply for 4 A. The MHD cell alone may draw up to 6 A. Decide whether the shared supply is enough.'),
  T('T-PWR-03', 'Validate transformer and filter sizing', 'cell-power', 'pwr-c1', 'high', 'backlog', '2026-12-15', '2027-01-10',
    'Calculation note checked against datasheets: VA rating, ripple, minimum regulator input.', ['T-PWR-02']),
  T('T-PWR-04', 'Regulator thermal design', 'cell-power', 'pwr-reg', 'high', 'backlog', '2026-12-20', '2027-01-15',
    'Worst-case dissipation and heatsink selection with temperature margin.', ['T-PWR-02']),
  T('T-PWR-05', 'Protection and emergency-stop scheme', 'cell-power', 'm-estop', 'critical', 'backlog', '2026-12-20', '2027-01-20',
    'Single-line diagram with fuses per feeder and the MHD emergency stop.', ['T-PWR-02']),
  T('T-PWR-06', 'MHD current regulator topology', 'cell-power', 'm-ccreg', 'high', 'backlog', '2027-01-05', '2027-01-31',
    'Chosen topology (linear vs buck CC) with efficiency and dissipation estimate.', ['T-PWR-02']),
  T('T-MEC-01', 'Factory layout drawing with real dimensions', 'cell-mech', 'f-platform', 'high', 'todo', '2026-11-25', '2026-12-12',
    'Dimensioned drawing that replaces the provisional proportions of this twin.'),
  T('T-MEC-02', 'Conveyor mechanical design', 'cell-mech', 'f-conveyor', 'medium', 'backlog', '2026-12-12', '2027-01-15',
    'Belt, rollers, motor mount and frame drawings.', ['T-MEC-01']),
  T('T-MEC-03', 'Sealed tank, electrode and diaphragm mounting', 'cell-mech', 'm-tank', 'high', 'backlog', '2026-12-15', '2027-01-20',
    'Leak-tested tank drawing with electrode holders and diaphragm frame.', ['T-CHM-02']),
  T('T-MEC-04', 'Magnet fixture (S front, N back)', 'cell-mech', 'm-magN', 'medium', 'backlog', '2027-01-05', '2027-01-25',
    'Fixture holding the magnets close to the tank, never touching the electrolyte; removable for the OFF test.', ['T-MEC-03']),
  T('T-AUT-01', 'Arduino Opta I/O list', 'cell-auto', 'f-opta', 'high', 'todo', '2026-11-25', '2026-12-15',
    'I/O table: sensors, conveyor, reject actuator, arm signals. Clarifies the Opta / ESP Conv split.'),
  T('T-AUT-02', 'Select reject actuator', 'cell-auto', 'f-reject', 'medium', 'backlog', '2026-12-15', '2027-01-10',
    'Actuator type, stroke, force and driver chosen.', ['T-AUT-01']),
  T('T-AUT-03', 'Ladder program v1 (4 rungs)', 'cell-auto', 'f-opta', 'high', 'backlog', '2027-01-10', '2027-02-05',
    'Ladder program implementing Convoyeur, Scan caméra, Vérin rejet and Bras, tested on the bench.', ['T-AUT-01', 'T-AUT-02']),
  T('T-IOT-01', 'Freeze MQTT topics and payloads', 'cell-iot', 'f-pc', 'high', 'todo', '2026-11-25', '2026-12-20',
    'Specification of every topic used in v1 (usine/…) with payload schema, QoS and publisher/subscriber.'),
  T('T-IOT-02', 'ESP Power metering firmware', 'cell-iot', 'pwr-esp', 'medium', 'backlog', '2027-01-05', '2027-01-31',
    'Calibrated U/I/P publication on usine/power.', ['T-IOT-01', 'T-PWR-02']),
  T('T-IOT-03', 'ESP32-CAM capture pipeline', 'cell-iot', 'f-cam', 'medium', 'backlog', '2027-01-05', '2027-02-10',
    'Image capture on trigger and transfer to where the analysis runs.', ['T-IOT-01', 'T-ROB-02']),
  T('T-IOT-04', 'MHD measurement node: U, I, T, gas volume', 'cell-iot', 'm-esp', 'high', 'backlog', '2027-01-05', '2027-02-15',
    'ESP32 node logging calibrated measurements; data path independent of the factory process.', ['T-IOT-01', 'T-CHM-04']),
  T('T-ROB-01', 'Mobile robot platform and navigation method', 'cell-robot', 'f-r1', 'high', 'todo', '2026-12-01', '2027-01-15',
    'Chassis, drive, battery and lane-guidance method chosen for R1 and R2.'),
  T('T-ROB-02', 'Inspection criteria and decision method', 'cell-robot', 'f-cam', 'high', 'backlog', '2026-12-10', '2027-01-31',
    'What makes a box "rejected", and how it is detected. Replaces the random 15 % of v1.'),
  T('T-ROB-03', 'Robotic arm design (DOF, links, gripper)', 'cell-robot', 'f-arm', 'high', 'backlog', '2026-12-10', '2027-01-31',
    'Arm specification and kinematic model reachable from conveyor end to both robots.', ['T-MEC-01']),
  T('T-ROB-04', 'Arm-to-robot handover sequence', 'cell-robot', 'f-arm', 'medium', 'backlog', '2027-02-01', '2027-02-25',
    'Tested sequence: pick, place on ready robot, dispatch, return.', ['T-ROB-03', 'T-ROB-01', 'T-AUT-03']),
  T('T-CHM-01', 'Safety risk assessment (H₂, alkaline electrolyte)', 'cell-chem', 'm-hood', 'critical', 'todo', '2026-11-20', '2026-12-10',
    'Written risk assessment: H₂ 4–75 % flammability, ventilation, no ignition sources, PPE, spill and shutdown procedure.'),
  T('T-CHM-02', 'Electrolyte and electrode selection', 'cell-chem', 'm-electrolyte', 'high', 'backlog', '2026-12-10', '2027-01-10',
    'KOH or NaOH, concentration, electrode material and area chosen.', ['T-CHM-01']),
  T('T-CHM-03', 'Test protocol: magnets ON vs OFF', 'cell-chem', 'm-magS', 'high', 'backlog', '2027-01-05', '2027-01-31',
    'Protocol at constant current: measure U with and without magnets, repeated runs, temperature recorded, uncertainty estimated.', ['T-CHM-02']),
  T('T-CHM-04', 'Gas collection and volume measurement method', 'cell-chem', 'm-h2store', 'medium', 'backlog', '2027-01-05', '2027-01-31',
    'Method to measure H₂ volume (and compare with Faraday\'s law).', ['T-CHM-01']),
  T('T-SW-01', 'Review digital twin v1 with all cells', 'cell-soft', 'f-pc', 'medium', 'doing', '2026-11-17', '2026-12-05',
    'Each cell corrects its components, assumptions and tasks in this platform.', [], '', 20),
  T('T-SW-02', 'Supervisor controller architecture', 'cell-soft', 'f-pc', 'high', 'backlog', '2026-12-15', '2027-01-31',
    'Python controller structure: MQTT client, state machines for arm and robots, logging.', ['T-IOT-01']),
  T('T-SW-03', 'Connect the twin to live MQTT data', 'cell-soft', 'f-pc', 'medium', 'backlog', '2027-02-01', '2027-03-06',
    'Twin reads real measurements through an MQTT-over-WebSocket bridge, clearly marked LIVE.', ['T-SW-02', 'T-IOT-02']),
];

const MILESTONES = [
  { id: 'M1', title: 'Twin v1 reviewed by all cells', date: '2026-12-05' },
  { id: 'M2', title: 'Design freeze — both installations', date: '2027-01-31' },
  { id: 'M3', title: 'Subsystem tests complete', date: '2027-02-28' },
  { id: 'M4', title: 'Integrated demonstration (target)', date: '2027-03-26' },
];

export function createDefaultProject() {
  const now = new Date().toISOString();
  return {
    schema: SCHEMA_VERSION,
    meta: {
      name: 'Club Engineering Project',
      subtitle: 'Smart Mini-Factory · MHD Electrolysis Cell',
      source: 'mini_usine_simulation (3).html — 2D supervision simulation (v1)',
      created: now,
      updated: now,
    },
    systems: JSON.parse(JSON.stringify(SYSTEMS)),
    subsystems: JSON.parse(JSON.stringify(SUBSYSTEMS)),
    components: COMPONENTS.map((c) => ({ notes: '', docs: [], color: '', scale: 1, ...JSON.parse(JSON.stringify(c)) })),
    connections: JSON.parse(JSON.stringify(CONNECTIONS)),
    cells: JSON.parse(JSON.stringify(CELLS)),
    members: [],
    tasks: JSON.parse(JSON.stringify(TASKS)),
    milestones: JSON.parse(JSON.stringify(MILESTONES)),
    measurements: [],
  };
}
