# Component inventory (extracted from the v1 simulation)

Source: `mini_usine_simulation (3).html — 2D supervision simulation (v1)`. Generated from the platform data at build time; the live version is in the app under **Docs → Component inventory**.

**Source column:** `v1` = drawn or named in the original file · `Inferred` = implied by v1 behaviour · `Assumption` = added to complete the physical model (to be validated).

**Open specs:** number of specification values still TO BE DEFINED or TO BE VALIDATED, out of the total.

## Shared Electrical Supply

Mains-to-12 V DC supply chain taken from v1 (220 V → transformer 220:15 V → bridge rectifier → 10 000 µF filter → LM338-type 12 V regulator). It is the only element currently established as common to both installations. Two separate feeders (proposal) leave the 12 V bus: one per installation.

| # | Component | Subsystem | Source | Proposed cell | Open specs | Key v1 data | Evidence in v1 |
|---|---|---|---|---|---|---|---|
| 1 | Supply mounting panel | Regulation & distribution | Assumption | Mechanical Design & Fabrication | 2/3 | — | v1 shows the supply as a schematic only. The open training-panel layout is a visualisation choice. |
| 2 | Mains input 220 V AC | AC input & protection | v1 | Power Electronics | 2/6 | Nominal voltage: 220 V RMS; Frequency: 50 Hz; Sag test scenario: 170 V for 5 s | v1 power-chain stage 1 "Secteur et protection" and the "Chute du secteur (170 V)" test button. |
| 3 | Main switch & slow-blow fuse | AC input & protection | v1 | Power Electronics | 2/3 | Fuse rating: 0.5 A, time-delay (T) | v1 schematic: "Interrupteur" and "Fusible 0,5 A T" on the transformer primary. |
| 4 | Step-down transformer 220 : 15 V | AC/DC conversion | v1 | Power Electronics | 2/5 | Ratio: 220 V : 15 V; Rated power: ≥ 80 VA for 12 V × 4 A with margin | v1 stage 2 "Transformateur abaisseur", ratio 220:15, "prévoir au moins 80 VA". |
| 5 | Bridge rectifier D1–D4 | AC/DC conversion | v1 | Power Electronics | 2/5 | Topology: Full-wave bridge; Forward drop: ≈ 2 × 0.7 V = 1.4 V | v1 stage 3 "Pont de diodes": D1 & D4 conduct on the positive half-cycle, D2 & D3 on the negative. |
| 6 | Filter capacitor C1 10 000 µF | AC/DC conversion | v1 | Power Electronics | 2/5 | Capacitance: 10 000 µF; Voltage rating: 35 V; Ripple at 4 A: ≈ 4 V (ideal formula) | v1 stage 4 "Filtrage": C1 10 000 µF / 35 V, ΔV ≈ I / (2·f·C). |
| 7 | Linear regulator 12 V (LM338 type) | Regulation & distribution | v1 | Power Electronics | 1/5 | Type: Linear, LM338 class, 5 A; Output: 12 V; Minimum input: ≈ 14.5 V | v1 stage 5 "Régulation": LM338-type, 5 A, 12 V while input > ≈14.5 V, needs a heatsink. |
| 8 | Output capacitor C2 100 µF | Regulation & distribution | v1 | Power Electronics | 1/2 | Capacitance: 100 µF | v1 schematic "C2 100 µF" after the regulator. |
| 9 | 12 V DC bus | Regulation & distribution | v1 | Power Electronics | 2/5 | Voltage: 12 V DC; Design load: Up to 4 A (v1 sizing); Undervoltage alarm: < 11.5 V | v1 stage 6 "Sortie 12 V DC" and "Bus 12 V DC vers ESP Conv, ESP32-CAM, Opta, robots". MHD section: "Alimentation depuis le bus 12 V". |
| 10 | ESP Power — supply monitoring | Regulation & distribution | v1 | Embedded Systems & IoT | 2/5 | Quantities: U, I, P; MQTT topic: usine/power; Publish period: 2 s in the v1 simulation | v1 module list "ESP Power" (U · I) and MQTT topic usine/power. |
| 11 | Feeder A → Mini-factory | Regulation & distribution | Assumption | Power Electronics | 2/2 | — | v1 shows one 12 V bus feeding everything. A separately protected feeder per installation is a proposal. |
| 12 | Feeder B → MHD cell | Regulation & distribution | Assumption | Power Electronics | 2/2 | — | v1 MHD electrical team: "Alimentation depuis le bus 12 V". The dedicated feeder is a proposal. |

## System A — Smart Mini-Factory

Automated mini production line from v1: boxes enter a conveyor, an ESP32-CAM inspects them, a cylinder rejects bad ones, a robotic arm loads accepted boxes onto two mobile robots that deliver them to a 6-place parking. Coordinated by a supervisor PC (Python controller) over MQTT, with an Arduino Opta running a ladder program.

| # | Component | Subsystem | Source | Proposed cell | Open specs | Key v1 data | Evidence in v1 |
|---|---|---|---|---|---|---|---|
| 1 | Factory base platform | Supervision & control | Assumption | Mechanical Design & Fabrication | 1/3 | — | v1 is a side view. A tabletop platform is assumed for the physical model. |
| 2 | Supervisor PC — controller & dashboard | Supervision & control | v1 | Software & Digital Twin | 2/5 | Controller software: Python (simulated in v1); Protocol: MQTT; Dashboard KPIs: Produced, accepted, rejected, delivered, quality rate | v1 "PC superviseur · Contrôleur Python · MQTT", KPI cards and MQTT message log. |
| 3 | Wi-Fi access point | Supervision & control | Assumption | Embedded Systems & IoT | 2/3 | — | Not in v1. ESP32 MQTT clients need a wireless network, so one is assumed. |
| 4 | Arduino Opta PLC | Supervision & control | v1 | Automation & PLC | 3/6 | Language: Ladder (LD); Rungs: Convoyeur · Scan caméra · Vérin rejet · Bras; Supply: 12 V DC from factory bus | v1 module "Arduino Opta" and panel "Programme ladder (Arduino Opta)" with rungs Convoyeur, Scan caméra, Vérin rejet, Bras. |
| 5 | Factory 12 V distribution block | Supervision & control | Inferred | Power Electronics | 2/2 | — | v1 bus "12 V DC vers ESP Conv, ESP32-CAM, Opta, robots" implies a local distribution point. |
| 6 | Belt conveyor | Conveying | v1 | Mechanical Design & Fabrication | 2/5 | Stop at inspection: Yes, during scan | v1 side view "Convoyeur · ESP Conv" and ladder rung "Convoyeur". |
| 7 | ESP Conv — conveyor node | Conveying | v1 | Embedded Systems & IoT | 2/3 | Board: ESP32 | v1 module list "ESP Conv" (running / stopped). v1 draws no MQTT link to it. |
| 8 | Infeed / box entry | Conveying | Inferred | Mechanical Design & Fabrication | 2/3 | v1 cycle: 3.2 s (simulation parameter) | v1 creates a box at the conveyor start every 3.2 s when the entry is free and publishes usine/conv/entree. |
| 9 | ESP32-CAM inspection station | Inspection & sorting | v1 | Robotics & Vision | 3/6 | Camera module: ESP32-CAM; Topics: usine/ai/capture · usine/ai/qualite; v1 reject rate: 15 % random (simulation only) | v1 gantry with "ESP32-CAM", ACCEPTÉ / REJETÉ display, topics usine/ai/capture and usine/ai/qualite. |
| 10 | Inspection presence sensor | Inspection & sorting | Inferred | Automation & PLC | 2/2 | — | v1 stops each box exactly under the camera, which requires detecting it at the inspection point. |
| 11 | Reject cylinder (Vérin 1) | Inspection & sorting | v1 | Automation & PLC | 2/3 | Stroke time: ≈ 0.9 s in v1 (simulation) | v1 "Vérin rejet" rung and command usine/conv/verin1 {"cmd":"pousser"}. |
| 12 | Reject bin | Inspection & sorting | v1 | Mechanical Design & Fabrication | 2/2 | — | v1 red box labelled "Rejets" under the reject cylinder. |
| 13 | Robotic arm (pick & place) | Handling | v1 | Robotics & Vision | 4/6 | Link lengths: Equal in v1 (L1 = L2); absolute values to be defined; Cycle time: ≈ 3.3 s in v1 (simulation) | v1 "Bras robotisé": 2 equal links with inverse kinematics; sequence pick → grab → carry → release → home. |
| 14 | Mobile robot R1 (ESP Robot 1) | Logistics | v1 | Robotics & Vision | 3/6 | Controller: ESP32 ("ESP Robot 1"); Topics: usine/robot1/cmd · usine/robot1/etat; Lane: Lane 1 | v1 robot R1, module "ESP Robot 1", topics usine/robot1/cmd and usine/robot1/etat. |
| 15 | Mobile robot R2 (ESP Robot 2) | Logistics | v1 | Robotics & Vision | 3/6 | Controller: ESP32 ("ESP Robot 2"); Topics: usine/robot2/cmd · usine/robot2/etat; Lane: Lane 2 | v1 robot R2, module "ESP Robot 2", topics usine/robot2/cmd and usine/robot2/etat. |
| 16 | Robot home & charging point | Logistics | Inferred | Power Electronics | 2/2 | — | In v1 the robot battery recharges while the robot waits at the loading position. |
| 17 | Mapped lanes | Logistics | v1 | Robotics & Vision | 1/2 | Number of lanes: 2 | v1 dashed lines labelled "voies cartographiées". |
| 18 | Parking / delivery area | Logistics | v1 | Mechanical Design & Fabrication | 1/3 | Capacity: 6 places (2 × 3); Topic: usine/parking | v1 "Parking · n / 6", alert "Parking plein : évacuation", topic usine/parking. |

## System B — MHD Electrolysis Cell

Alkaline water electrolysis cell from v1 with permanent magnets placed so that the Lorentz force f = J × B acts on the electrolyte. Purpose: study whether magnetohydrodynamic stirring changes cell behaviour. Any efficiency effect is a hypothesis to be tested, not a result.

| # | Component | Subsystem | Source | Proposed cell | Open specs | Key v1 data | Evidence in v1 |
|---|---|---|---|---|---|---|---|
| 1 | Laboratory bench | Safety & ventilation | Assumption | Mechanical Design & Fabrication | 1/2 | — | Not in v1. A chemical-resistant bench is assumed. |
| 2 | Ventilation hood | Safety & ventilation | Inferred | Electrochemistry & Safety | 2/3 | — | v1 safety notes: "ventiler, aucune étincelle"; chemistry team: "ventilation". |
| 3 | Cell fuse | Cell power supply | v1 | Power Electronics | 1/1 | — | v1 electrical team: "fusible". |
| 4 | Emergency stop | Cell power supply | v1 | Power Electronics | 2/2 | — | v1 electrical team: "arrêt d'urgence". |
| 5 | Current regulator 0.5 – 6 A | Cell power supply | v1 | Power Electronics | 3/5 | Range: 0.5 – 6 A; Input: 12 V bus | v1 "Régulateur de courant", slider 0.5 – 6 A, fed from the 12 V bus. |
| 6 | Voltage & current sensing | Measurement & monitoring | v1 | Embedded Systems & IoT | 2/2 | — | v1 sensors team: "Mesure de U, I". |
| 7 | Sealed electrolysis tank | Electrolysis cell | v1 | Mechanical Design & Fabrication | 3/4 | — | v1 "Cuve étanche", tank cross-section with H₂ and O₂ outlets. |
| 8 | Electrolyte (KOH or NaOH 20 – 30 %) | Electrolysis cell | v1 | Electrochemistry & Safety | 2/5 | Type: KOH or NaOH; Concentration: 20 – 30 %; Handling: Gloves and goggles | v1 "Solution de KOH ou NaOH à 20-30 %. Pas de sel de cuisine". |
| 9 | Cathode (−) — H₂ side | Electrolysis cell | v1 | Electrochemistry & Safety | 2/3 | Material: Nickel or stainless steel | v1 "Cathode (−) : 2 H₂O + 2 e⁻ → H₂ + 2 OH⁻". |
| 10 | Anode (+) — O₂ side | Electrolysis cell | v1 | Electrochemistry & Safety | 1/2 | Material: Nickel or stainless steel | v1 "Anode (+) : 4 OH⁻ → O₂ + 2 H₂O + 4 e⁻". |
| 11 | Diaphragm / separator | Electrolysis cell | v1 | Mechanical Design & Fabrication | 2/2 | — | v1 "diaphragme" between the compartments; safety: "séparer H₂ et O₂ par un diaphragme". |
| 12 | Magnet — N pole (behind tank) | Magnetic system | v1 | Mechanical Design & Fabrication | 3/4 | Type: Neodymium (NdFeB) | v1 "Disposition des aimants": N (arrière), neodymium, no contact with the electrolyte. |
| 13 | Magnet — S pole (in front of tank) | Magnetic system | v1 | Mechanical Design & Fabrication | 2/3 | Type: Neodymium (NdFeB) | v1 "Disposition des aimants": S (avant). |
| 14 | H₂ collection & volume measurement | Gas handling | v1 | Electrochemistry & Safety | 2/3 | — | v1 "H₂ → stockage", sensors team "volume de gaz", chemistry team "stockage de l'H₂". |
| 15 | O₂ vent line | Gas handling | v1 | Electrochemistry & Safety | 2/2 | — | v1 "O₂ → évent". |
| 16 | Electrolyte temperature probe | Measurement & monitoring | v1 | Embedded Systems & IoT | 2/2 | — | v1 sensors team: "Mesure de … température". |
| 17 | ESP32 measurement node (MHD) | Measurement & monitoring | v1 | Embedded Systems & IoT | 2/3 | MQTT topic (v1): usine/h2/cellule | v1 sensors & ESP team: measure U, I, T, gas volume and send them over MQTT on usine/h2/cellule. |

## Connections

| From | To | Type | Label | Source |
|---|---|---|---|---|
| Mains input 220 V AC | Main switch & slow-blow fuse | power | 220 V AC | v1 |
| Main switch & slow-blow fuse | Step-down transformer 220 : 15 V | power | Primary | v1 |
| Step-down transformer 220 : 15 V | Bridge rectifier D1–D4 | power | 15 V AC | v1 |
| Bridge rectifier D1–D4 | Filter capacitor C1 10 000 µF | power | Rectified | v1 |
| Filter capacitor C1 10 000 µF | Linear regulator 12 V (LM338 type) | power | Unregulated DC | v1 |
| Linear regulator 12 V (LM338 type) | Output capacitor C2 100 µF | power | 12 V | v1 |
| Output capacitor C2 100 µF | 12 V DC bus | power | 12 V DC | v1 |
| 12 V DC bus | ESP Power — supply monitoring | signal | U / I measurement | v1 |
| 12 V DC bus | Feeder A → Mini-factory | power | 12 V | Assumed |
| 12 V DC bus | Feeder B → MHD cell | power | 12 V | Assumed |
| Feeder A → Mini-factory | Factory 12 V distribution block | power | Feeder A — 12 V DC | Assumed |
| Feeder B → MHD cell | Cell fuse | power | Feeder B — 12 V DC | v1 |
| Factory 12 V distribution block | Arduino Opta PLC | power | 12 V | v1 |
| Factory 12 V distribution block | ESP Conv — conveyor node | power | 12 V | v1 |
| Factory 12 V distribution block | ESP32-CAM inspection station | power | 12 V → 5 V | v1 |
| Factory 12 V distribution block | Robotic arm (pick & place) | power | Arm actuators | Assumed |
| Factory 12 V distribution block | Robot home & charging point | power | Robot charging | Assumed |
| Supervisor PC — controller & dashboard | ESP Power — supply monitoring | data | usine/power | v1 |
| Supervisor PC — controller & dashboard | ESP32-CAM inspection station | data | usine/ai/capture · usine/ai/qualite | v1 |
| Supervisor PC — controller & dashboard | Arduino Opta PLC | data | usine/controleur · usine/conv/* | v1 |
| Supervisor PC — controller & dashboard | Robotic arm (pick & place) | data | Arm link (v1 drawing) | v1 |
| Supervisor PC — controller & dashboard | Mobile robot R1 (ESP Robot 1) | data | usine/robot1/cmd · etat | v1 |
| Supervisor PC — controller & dashboard | Mobile robot R2 (ESP Robot 2) | data | usine/robot2/cmd · etat | v1 |
| Supervisor PC — controller & dashboard | Parking / delivery area | data | usine/parking | v1 |
| Supervisor PC — controller & dashboard | ESP Conv — conveyor node | data | MQTT (not drawn in v1) | Assumed |
| Supervisor PC — controller & dashboard | Wi-Fi access point | data | LAN | Assumed |
| Mobile robot R1 (ESP Robot 1) | Mobile robot R2 (ESP Robot 2) | data | R1 ↔ R2 coordination (v1 drawing) | v1 |
| Arduino Opta PLC | Belt conveyor | signal | Rung: Convoyeur | v1 |
| Arduino Opta PLC | Reject cylinder (Vérin 1) | signal | Rung: Vérin rejet | v1 |
| Arduino Opta PLC | Robotic arm (pick & place) | signal | Rung: Bras | v1 |
| Arduino Opta PLC | ESP32-CAM inspection station | signal | Rung: Scan caméra (link type TBD) | v1 |
| Inspection presence sensor | Arduino Opta PLC | signal | Box present | Assumed |
| ESP Conv — conveyor node | Belt conveyor | signal | Conveyor node | v1 |
| Cell fuse | Emergency stop | power | 12 V | v1 |
| Emergency stop | Current regulator 0.5 – 6 A | power | 12 V | v1 |
| Current regulator 0.5 – 6 A | Voltage & current sensing | power | Cell current | Assumed |
| Voltage & current sensing | Anode (+) — O₂ side | power | + | v1 |
| Voltage & current sensing | Cathode (−) — H₂ side | power | − | v1 |
| Voltage & current sensing | ESP32 measurement node (MHD) | signal | U, I | v1 |
| Electrolyte temperature probe | ESP32 measurement node (MHD) | signal | T | v1 |
| H₂ collection & volume measurement | ESP32 measurement node (MHD) | signal | Gas volume | v1 |
| Sealed electrolysis tank | H₂ collection & volume measurement | gas | H₂ → storage | v1 |
| Sealed electrolysis tank | O₂ vent line | gas | O₂ → vent | v1 |
| Magnet — N pole (behind tank) | Sealed electrolysis tank | mech | Fixture (no electrolyte contact) | v1 |
| Magnet — S pole (in front of tank) | Sealed electrolysis tank | mech | Fixture (no electrolyte contact) | v1 |

## MQTT topics found in v1

| Topic | Direction / purpose in v1 |
|---|---|
| `usine/controleur` | Controller commands: {"cmd":"demarrage"}, {"cmd":"forcer_rejet"} |
| `usine/conv/entree` | New box on the conveyor: {"carton": id} |
| `usine/ai/capture` | Camera capture of a box: {"carton": id} |
| `usine/ai/qualite` | Inspection decision: {"carton": id, "decision": "accepte" | "rejete"} |
| `usine/conv/verin1` | Reject cylinder command: {"cmd":"pousser"} |
| `usine/coord` | Coordinator decision: which robot takes which box |
| `usine/robot1/cmd, usine/robot2/cmd` | Robot mission: {"va_a":"place n","carton": id} |
| `usine/robot1/etat, usine/robot2/etat` | Robot state: {"depose":"place n"} / {"etat":"pret"} |
| `usine/parking` | Parking evacuated: {"etat":"evacue"} |
| `usine/power` | Bus voltage and current {"v","i"}; mains sag events |
| `usine/h2/cellule` | MHD cell measurements {"u","i","debit_ml_min","aimants"} (v1). The twin publishes only I and the theoretical flow. |
