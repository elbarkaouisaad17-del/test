# How to open and use the digital twin

The platform is **one HTML file**: `digital-twin.html`. Nothing to install, no server, no account.

## 1. Opening it

| Device | What to do |
|---|---|
| **Windows / macOS / Linux PC** | Double-click `digital-twin.html`. It opens in your default browser (Chrome, Edge, Firefox or Safari, a recent version). |
| **Android phone** | Copy the file to the phone (Drive, USB, e-mail) and open it with **Chrome** (Files app → tap the file → *Open with Chrome*). |
| **iPhone / iPad** | The Files app preview does not run web pages. Use the hosted link if you have one, or open the file from Safari via a cloud drive that serves HTML. A PC is the easiest way to present from a file. |
| **Projector / presentation** | Open on a PC, press the browser's full-screen key (F11), use **Present** mode and the **Guided tour**. |

**Internet:** not required. The 3D engine (Three.js) is embedded in the file. With internet the interface uses the Inter, Space Grotesk and JetBrains Mono fonts; offline it falls back to system fonts. Everything else works the same.

**Requirements:** a browser with WebGL (every recent desktop and mobile browser). If WebGL is missing, the Organization and Docs views still work.

## 2. The screen

- **Top bar:** project name · views (**3D twin**, **Organization**, **Docs**) · **Present / Edit** switch · save status · **⋯** project menu.
- **3D twin view**
  - **Explorer** (left): installations → subsystems → components, with search. The dot colour shows development status.
  - **3D stage** (centre): camera presets **Global**, **Shared supply**, **Mini-factory**, **MHD cell**; **Guided tour**; **Layers** (labels, zone markings, MHD field vectors, each connection type).
  - **Information panel** (right): everything about the selected component or installation.
  - **Simulation dock** (bottom): Mini-factory · MHD cell · Shared supply · MQTT log · Models.
- On a **phone**, the three panels open as sheets from the bottom bar: **Explore · Info · Simulate**.

## 3. Moving around in 3D

| Action | Mouse | Touch |
|---|---|---|
| Rotate | Left-drag | One-finger drag |
| Zoom | Wheel | Pinch |
| Pan | Right-drag (or Shift + drag) | Two-finger drag |
| Select | Click an object or its label | Tap |
| Fly to selection | **F** key or **Zoom to** in the panel | **Zoom to** |
| Deselect | **Esc** or click empty floor | Tap empty floor |

Clicking a **zone label** (System A, System B, Shared supply) shows that installation's overview.

## 4. Reading the information

Every specification carries a tag:

- **V1 SIM**: value taken from the original 2D simulation. v1 calls its sizing *proposed, to adapt to the real hardware*.
- **REFERENCE**: physical constant or textbook relation (for example Faraday's law).
- **PROVISIONAL**: approximate dimension used only to build the 3D layout.
- **TO BE DEFINED / TO BE VALIDATED**: open decisions for the engineering cells.
- **MEASURED**: entered from a real test.

Each component also states its **source**: *From v1 simulation*, *Inferred from v1* (implied by v1's behaviour), *Assumption* (added to complete the physical model) or *Added by user*.

Every simulated number shows its **model class**: VISUAL (animation only), SEQUENCE LOGIC (behaviour of v1, illustrative timings), ANALYTICAL (ideal formula), MEASURED (your test data). **No value is a real measurement unless it is tagged MEASURED.**

## 5. Present mode and Edit mode

- **Present** (default): a clean, read-only interface for visitors, professors and students. Use the **Guided tour**.
- **Edit**: everything becomes editable.
  - **3D:** select an object, then drag the gizmo. Use **Move (W)** and **Rotate (E)**; **Snap** gives 1 cm / 15° steps. You can also type x, y, z in the panel.
  - **Information panel:** name, installation, subsystem, responsible cell, status, function, principle, specification rows with tags, connections (add/remove), document links, notes.
  - **Structure:** **＋ Component** (generic models: block, cylinder, ESP32, sensor, enclosure, motor, capacitor, sign), **＋ New subsystem**, ✎ to rename a subsystem, **Duplicate**, **Delete**.
  - **Undo / Redo** in the edit toolbar (Ctrl+Z / Ctrl+Y).
  - **Organization:** create and edit tasks, drag cards between Kanban columns (or use ◀ ▶), edit cells, deliverables, members and milestones.

## 6. Saving and sharing

- Changes **save automatically in this browser** (local storage). The top bar shows *Saved in this browser · time*.
- Saved data stays on **this device and this browser**. To share with the club, use **⋯ → Export project file**. It downloads a `.json` file. Others load it with **⋯ → Import project file**, or **Paste project JSON** on devices without a file picker.
- **⋯ → Export component inventory** gives a CSV for spreadsheets. In the MHD dock, **Export CSV** saves the measured runs.
- **⋯ → Reset to v1 data** returns to the content extracted from the original simulation.
- Suggested practice: one person keeps the reference project file and publishes a new export after each weekly meeting.

## 7. Using the simulation

- **Mini-factory:** watch the v1 sequence in 3D. **Force a reject** sends the next box to the bin. **Mains sag to 170 V** shows the effect of an undervoltage (the belt slows down, as in v1). **Pause** and speed (×1, ×2, ×4) are in the dock header.
- **MHD cell:** turn electrolysis on or off, set the current (0.5–6 A), put the magnets in place or remove them, set the assumed field B and the electrode area. Outputs are theoretical (Faraday) and analytical (J, f). The **cell voltage is not simulated**; measure it.
- **Test log:** after each real run, **＋ Add run** and enter I, magnets ON/OFF, measured U, temperature, gas volume and duration. The platform computes voltage efficiency, faradaic efficiency, energy per mL and an ON/OFF comparison **only from your entries**. It warns when there are fewer than 3 runs per group.
- **Shared supply:** change the mains voltage, include or exclude the MHD load, and read ripple, regulator dissipation and the load budget against the dropout limit and the 5 A regulator rating. The oscilloscope traces support hover for values.
- **MQTT log:** messages use the v1 topic names (`usine/…`). They are simulated; no broker is connected.

## 8. Keyboard shortcuts

`Esc` deselect / close tour · `F` fly to selection · `W` move gizmo · `E` rotate gizmo · `Delete` delete selected (Edit mode, with confirmation) · `Ctrl+Z` undo · `Ctrl+Y` or `Ctrl+Shift+Z` redo.

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| Blank 3D area | Update the browser; check that hardware acceleration / WebGL is enabled. |
| "Not saved: storage blocked" | Private browsing or blocked site data. Use **Export project file** before closing. |
| Changes missing on another computer | Expected: storage is per browser. Export, then import on the other device. |
| Slow on an old phone | Close other tabs; use the **Layers** menu to hide labels and connections. |
