// Enumerations shared by the data model, the 3D twin and the UI.

export const SCHEMA_VERSION = 1;

/** Development status of a component (ordinal). */
export const DEV_STATUS = [
  { id: 'concept', label: 'Concept' },
  { id: 'design', label: 'Design' },
  { id: 'prototype', label: 'Prototype' },
  { id: 'testing', label: 'Testing' },
  { id: 'validated', label: 'Validated' },
];

/** Where a component comes from. Shown on every information panel. */
export const PROVENANCE = {
  original: { label: 'From v1 simulation', hint: 'Present in the original 2D simulation file.' },
  inferred: { label: 'Inferred from v1', hint: 'Not drawn explicitly in v1, but implied by its behaviour.' },
  assumption: { label: 'Assumption', hint: 'Added to make the model physically complete. To be validated by the club.' },
  user: { label: 'Added by user', hint: 'Created in Edit mode.' },
};

/** Tag carried by every technical specification value. */
export const SPEC_TAGS = {
  v1: { label: 'V1 SIM', hint: 'Value proposed in the original simulation. Adapt to the real hardware.' },
  ref: { label: 'REFERENCE', hint: 'Physical constant, textbook relation or value derived from one.' },
  prov: { label: 'PROVISIONAL', hint: 'Approximate value used for the 3D layout only.' },
  TBD: { label: 'TO BE DEFINED', hint: 'No value chosen yet.' },
  TBV: { label: 'TO BE VALIDATED', hint: 'A value or claim exists but must be checked by test or datasheet.' },
  meas: { label: 'MEASURED', hint: 'Entered from a real measurement.' },
};

export const TASK_STATUS = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'To do' },
  { id: 'doing', label: 'In progress' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

export const PRIORITIES = [
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

/** Connection kinds, drawn with distinct colour AND line style. */
export const LINK_KINDS = {
  power: { label: 'Power', color: '#f2b705' },
  data: { label: 'Data / MQTT', color: '#9085e9' },
  signal: { label: 'Wired signal / control', color: '#3987e5' },
  gas: { label: 'Gas line', color: '#7fd3f0' },
  mech: { label: 'Mechanical', color: '#8b9bab' },
};

/** Simulation model classes. The UI labels every number with one of these. */
export const MODEL_KINDS = {
  visual: { label: 'VISUAL', hint: 'Animation only. Carries no physical meaning.' },
  logic: { label: 'SEQUENCE LOGIC', hint: 'Behavioural simulation of the v1 sequence. Timings and loads are illustrative.' },
  analytical: { label: 'ANALYTICAL', hint: 'Ideal textbook formula with stated assumptions. Not a measurement.' },
  measured: { label: 'MEASURED', hint: 'Computed only from values the club entered from real tests.' },
  validated: { label: 'VALIDATED', hint: 'Model checked against measurements. None yet.' },
};

/** Geometry templates available when adding a component in Edit mode. */
export const ADDABLE_TEMPLATES = [
  { id: 'generic-box', label: 'Generic block' },
  { id: 'generic-cyl', label: 'Generic cylinder' },
  { id: 'esp32', label: 'ESP32 board' },
  { id: 'sensor', label: 'Small sensor' },
  { id: 'enclosure', label: 'Electrical enclosure' },
  { id: 'motor', label: 'Motor' },
  { id: 'capacitor', label: 'Capacitor' },
  { id: 'sign', label: 'Sign / label board' },
];

/** Categorical colours (fixed order) for engineering cells. Validated palette, dark-surface steps. */
export const CELL_COLORS = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c', '#9085e9', '#e66767'];
