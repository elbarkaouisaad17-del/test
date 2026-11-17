# Roadmap to March 2027

Two tracks advance together: the **engineering project** (the installations) and the **platform** (this twin). All dates are proposals and are editable in **Organization → Timeline**.

| Milestone | Date | Meaning |
|---|---|---|
| **M1** | 5 Dec 2026 | Twin v1 reviewed by every cell; cells and members confirmed |
| **M2** | 31 Jan 2027 | Design freeze for both installations and the shared supply |
| **M3** | 28 Feb 2027 | Subsystem tests complete; first measured MHD runs |
| **M4** | 26 Mar 2027 | Integrated demonstration (target) |

## Phase 0 — Kick-off and review (17 Nov → 5 Dec 2026)

**Project**
- Review this twin cell by cell: correct components, mark wrong assumptions, fill obvious values.
- Confirm the cells; add members; assign leaders and the safety officer.
- **Safety first:** H₂ and alkaline-electrolyte risk assessment before any MHD activity (T-CHM-01).
- Inventory the hardware the club already owns (T-PWR-01).

**Platform v1.0 → v1.1**
- Collect feedback on usability (phone, projector).
- Link existing datasheets and photos to components (document links).
- Agree on the "reference project file" workflow: one owner, weekly export.

## Phase 1 — Specification and design (6 Dec 2026 → 31 Jan 2027)

**Project**
- **Load budget** for both installations; decide one larger shared supply or two supplies (T-PWR-02). This resolves risk R1.
- Factory layout drawing with real dimensions (T-MEC-01); conveyor, arm, robot platform designs.
- Opta I/O list and ESP Conv / Opta split (T-AUT-01); MQTT topic and payload specification (T-IOT-01).
- Inspection criteria replacing the random 15 % (T-ROB-02).
- Electrolyte and electrode selection, tank and magnet fixture, current-regulator topology (T-CHM-02, T-MEC-03, T-MEC-04, T-PWR-06).
- Write the magnet ON/OFF **test protocol** with repetitions and uncertainty (T-CHM-03).

**Platform v1.2**
- Replace provisional positions and sizes with measured ones; add missing components.
- Optional: shared online project store so several members can edit at once.
- Import the MQTT specification into component specs.

**M2: design freeze, 31 Jan 2027.**

## Phase 2 — Build and subsystem tests (1 Feb → 28 Feb 2027)

**Project**
- Build and measure the supply: ripple, regulator temperature, per-feeder currents.
- Conveyor + Opta ladder program (4 rungs); presence sensor; reject actuator.
- Robots on their lanes; arm handover sequence.
- MHD cell assembly; field measurement with a gaussmeter; first constant-current runs with magnets ON and OFF, logged in the twin's **test log**.

**Platform v1.3**
- **Live data bridge:** MQTT over WebSocket. Real values appear in the twin tagged LIVE next to the simulated ones.
- Replace illustrative timings and load profile with measured ones (sequence-logic model → calibrated model).

**M3: subsystem tests complete, 28 Feb 2027.**

## Phase 3 — Integration and demonstration (1 Mar → 26 Mar 2027)

**Project**
- Full factory sequence running end to end; KPIs on the supervisor dashboard.
- MHD test campaign: enough runs per condition to compare mean voltages with their uncertainty. **Conclude only from the data.**
- Final documentation: drawings, schematics, code, test reports.

**Platform v1.4**
- First **validated** models: compare simulation with measurements (supply ripple, belt speed, robot cycle time) and document the error.
- Update the guided tour with real results and photos; Present mode for the demonstration.

**M4: integrated demonstration, 26 Mar 2027.**

## Beyond March 2027 (options)

- Physics models: DC-motor conveyor, robot kinematics and battery, electrochemical cell model fitted to measurements.
- Alarms and logging history; automated report generation from the test log.
- Higher-fidelity 3D (imported CAD from the mechanical cell).
- Translations: French / English interface.
