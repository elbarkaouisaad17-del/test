# Proposed engineering-cell organisation

**Status: proposal.** Responsibilities are not finalised. Leaders and members are deliberately left empty: **TO BE ASSIGNED**. Everything below can be edited in **Organization → Cells** (Edit mode).

The proposal builds on the four teams named in v1 for the MHD cell (mechanical, electrical, sensors & ESP, chemistry & safety). It extends them to cover both installations, the shared supply and the software.

## Cells

| Cell | Responsibilities | Related subsystems | Deliverables | Leader | Members |
|---|---|---|---|---|---|
| **Power Electronics** | Shared 12 V supply chain, protection and feeders, MHD current regulator, emergency stop, wiring | AC input & protection · AC/DC conversion · Regulation & distribution · MHD cell power supply | Load budget for both installations · Validated supply schematic and sizing note · Protection and emergency-stop scheme · MHD current-regulator design | TO BE ASSIGNED | — |
| **Mechanical Design & Fabrication** | Factory platform, conveyor frame, reject bin, parking; MHD tank, electrode supports, diaphragm, gas tubes, magnet fixture | Conveying · Electrolysis cell · Magnetic system | Factory layout drawing · Conveyor design · Sealed tank with electrode and magnet fixtures | TO BE ASSIGNED | — |
| **Automation & PLC** | Arduino Opta I/O list and ladder program, presence detection, reject actuator, automated sequences | Inspection & sorting · Supervision & control | Opta I/O list · Ladder program v1 (4 rungs) · Reject actuator selection | TO BE ASSIGNED | — |
| **Embedded Systems & IoT** | ESP32 firmware (ESP Power, ESP Conv, robots, MHD node), MQTT topics and payloads, network, sensors | Supervision & control · Measurement & monitoring | Frozen MQTT specification · ESP Power firmware · MHD measurement node firmware | TO BE ASSIGNED | — |
| **Robotics & Vision** | Arm kinematics and gripper, mobile robots and navigation, ESP32-CAM inspection method | Handling · Logistics · Inspection & sorting | Arm design · Robot platform and navigation · Inspection criteria and method | TO BE ASSIGNED | — |
| **Electrochemistry & Safety** | Electrolyte, electrode materials, H₂ storage, ventilation, shutdown procedure, MHD test protocol | Electrolysis cell · Gas handling · Safety & ventilation | Risk assessment · Electrolyte and electrode selection · ON/OFF magnet test protocol | TO BE ASSIGNED | — |
| **Software & Digital Twin** | Supervisor Python controller, dashboard, this platform, link to live data | Supervision & control | Twin v1 review · Controller architecture · Live MQTT link | TO BE ASSIGNED | — |

## Interfaces between cells

| Interface | Cells | What must be agreed |
|---|---|---|
| Load budget | Power ↔ every cell | Current and voltage of every load, both installations |
| Opta I/O list | Automation ↔ Embedded ↔ Robotics | Which signals are wired to the Opta, which go over MQTT |
| MQTT specification | Embedded ↔ Software ↔ Robotics | Topics, payloads, QoS, broker |
| Arm ↔ robot handover | Robotics ↔ Mechanical ↔ Automation | Heights, positions, timing, safety |
| MHD test rig | Electrochemistry ↔ Mechanical ↔ Power ↔ Embedded | Tank, magnets, current source, sensors, protocol |

## Roles that span cells (to assign)

- **Project coordinator**: runs the weekly meeting, owns the timeline and the reference project file.
- **Safety officer**: signs off every MHD run (risk assessment, PPE, ventilation, no ignition sources).
- **Documentation owner**: keeps datasheets and drawings linked to the components in the twin.

## How to make it real in the platform

1. **Organization → Members** (Edit mode): add each person with their cell and role.
2. **Organization → Cells → Edit**: choose the leader, adjust responsibilities, subsystems and deliverables.
3. **Kanban**: assign tasks to members, update status and progress every week.
4. In the **3D twin**, set each component's **responsible cell** and **development status**.
5. **⋯ → Export project file** after the meeting and share it with the club.
