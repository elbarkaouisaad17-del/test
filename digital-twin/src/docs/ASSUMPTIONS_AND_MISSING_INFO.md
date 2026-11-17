# Assumptions and missing technical information

This register lists what the digital twin **assumes** and what the club still **needs to decide or measure**. Each line points to the component or task where it lives in the platform. Change it there as the project becomes clearer.

## A. Assumptions made to build the twin

| # | Assumption | Why it was needed | How to validate or replace |
|---|---|---|---|
| A1 | All 3D dimensions and positions are provisional proportions (factory platform ≈ 2.6 × 1.4 m, bench ≈ 1.8 × 0.9 m, tank ≈ 0.26 × 0.20 × 0.14 m, conveyor ≈ 1.3 m). | v1 is a 2D drawing without dimensions. | Dimensioned drawings (T-MEC-01, T-MEC-03); then edit positions in Edit mode. |
| A2 | The shared supply has **two protected feeders**: A to the factory, B to the MHD cell. | Keeps the installations electrically independent downstream of the only common element. | Power Electronics cell: protection scheme (T-PWR-05). |
| A3 | A factory **12 V distribution block** splits feeder A to the modules. | v1 says the bus feeds the Opta, the ESP32 boards and the robots. | Wiring diagram. |
| A4 | A **Wi-Fi access point** exists and the **MQTT broker** runs on the supervisor PC. | ESP32 MQTT clients need a network and a broker; v1 shows neither. | Network plan (T-IOT-01). |
| A5 | A **presence sensor** detects boxes at the inspection point. | v1 stops each box exactly under the camera. | Opta I/O list (T-AUT-01). |
| A6 | Robots recharge at a **home / charging position** under the arm. | v1 recharges the battery while robots wait there. | Robot platform choice (T-ROB-01). |
| A7 | The arm has a **rotating base** in 3D. | v1 is a 2-link planar arm; it must reach both the belt and two robots in 3D. | Arm design (T-ROB-03). |
| A8 | The reject cylinder pushes boxes sideways into a bin behind the belt. | v1 pushes "down" in a side view. | Actuator selection (T-AUT-02). |
| A9 | A **laboratory bench** and a **ventilation hood** host the MHD cell. | v1 requires ventilation and no ignition source; the form is open. | Risk assessment (T-CHM-01). |
| A10 | The tank lid is transparent in the model. | So the inside of the cell is visible. | Tank design (T-MEC-03). |
| A11 | The bus current drawn by the MHD regulator equals the cell current (worst case, linear regulator). | Needed for the shared-supply budget. | Regulator topology (T-PWR-06). |
| A12 | Factory load profile from v1 (0.45 A base + 0.8 belt + 0.9 arm + 0.7 per moving robot + camera). | Only load data available. | Measure each module's current with ESP Power (T-IOT-02). |
| A13 | Engineering cells, their scopes, the task list and every date are **proposals**. | Organisation not yet finalised. | Club meeting; edit in Organization. |

## B. Missing information, by installation

### Shared 12 V supply

| # | Missing | Component |
|---|---|---|
| M1 | Real transformer, bridge, capacitor and regulator parts and datasheets | Transformer, Bridge, C1, Regulator |
| M2 | Total load of both installations, peak and average | 12 V DC bus |
| M3 | Heatsink thermal resistance and regulator temperature | Regulator |
| M4 | Fuse ratings per feeder; cable cross-sections | Feeders A/B |
| M5 | Current/voltage sensor for ESP Power, accuracy and calibration | ESP Power |

### System A: Smart Mini-Factory

| # | Missing | Component |
|---|---|---|
| M6 | Conveyor motor, driver and belt speed | Belt conveyor |
| M7 | Split of responsibilities between ESP Conv and the Arduino Opta; Opta variant and I/O assignment | ESP Conv, Arduino Opta |
| M8 | Inspection criteria, processing location (ESP32-CAM or PC), lighting | ESP32-CAM station |
| M9 | Reject actuator type, stroke, force | Reject cylinder |
| M10 | Arm degrees of freedom, link lengths, gripper, actuators, payload | Robotic arm |
| M11 | Robot chassis, drive, battery, navigation sensors, lane guidance method | R1, R2, Mapped lanes |
| M12 | Parking evacuation method | Parking |
| M13 | MQTT payload schema, QoS, broker location; dashboard technology | Supervisor PC |
| M14 | Box dimensions and feeding method | Infeed |

### System B: MHD Electrolysis Cell

| # | Missing | Component |
|---|---|---|
| M15 | Electrolyte choice (KOH or NaOH), concentration, volume | Electrolyte |
| M16 | Electrode material, active area, gap | Cathode, Anode |
| M17 | Diaphragm material and sealing | Diaphragm |
| M18 | Tank material resistant to the alkaline electrolyte; lid and seals | Tank |
| M19 | Magnet size and grade; **measured field B between the electrodes** | Magnets N, S |
| M20 | Current regulator topology and setpoint control | Current regulator |
| M21 | U, I, T sensors; gas volume measurement method; sampling rate | Sensing, Probe, H₂ collector, ESP32 node |
| M22 | Where MHD data goes (broker, dashboard), independent of the factory process | ESP32 node |
| M23 | Ventilation flow, H₂ storage method, shutdown procedure | Hood, H₂ collector |

## C. Statements the twin deliberately does **not** make

- It does **not** claim that the magnetic field improves efficiency. v1's "gain thanks to the magnets" is not displayed. The hypothesis view is off by default and labelled as a hypothesis.
- It does **not** simulate the cell voltage. It must be measured.
- It does **not** present any number as a measurement unless the club entered it in the MHD test log (tag MEASURED).
- It does **not** link the two installations: no product, data or control connection exists between them in the model.
- It does **not** name members, leaders or assignments: all are empty placeholders.

## D. Design risks found during the analysis

| # | Risk | Severity | Owner (proposed) |
|---|---|---|---|
| R1 | Shared supply undersized for both installations together: about 5.3 A before dropout, 5 A regulator rating, factory up to ≈ 3.7 A plus MHD up to 6 A. | High | Power Electronics |
| R2 | Linear MHD current regulator would dissipate up to ≈ 60 W. | High | Power Electronics |
| R3 | Hydrogen accumulation or ignition. | High | Electrochemistry & Safety |
| R4 | Caustic electrolyte handling. | Medium | Electrochemistry & Safety |
| R5 | Magnet effect smaller than measurement uncertainty: v1 itself expects "a few %". | Medium | Electrochemistry & Safety + Embedded |
| R6 | Arm reach / payload insufficient for both robot positions. | Medium | Robotics & Vision |
| R7 | Wi-Fi/MQTT latency affecting the sequence. | Low | Embedded & IoT |
