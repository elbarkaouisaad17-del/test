# Club Engineering Twin — Smart Mini-Factory & MHD Electrolysis Cell

An interactive 3D digital twin of the club's two independent installations and their shared 12 V DC supply. It was built from the original 2D simulation `mini_usine_simulation (3).html` (called **v1**).

## Open it

**Double-click `digital-twin.html`.** It opens in any recent browser (Chrome, Edge, Firefox, Safari). Nothing to install, and it works offline: the 3D engine is inside the file.

- Phone (Android): open the file with Chrome.
- iPhone: use the hosted link if you have one; the Files preview does not run web pages.
- Full instructions: `docs/HOW_TO_USE.md`, or **Docs → How to use** inside the app.

## What is inside

| Path | Content |
|---|---|
| `digital-twin.html` | The platform (single self-contained file, ~0.9 MB) |
| `docs/TECHNICAL_REPORT.md` | Analysis of v1, architecture, simulation framework, engineering findings, tests |
| `docs/COMPONENT_INVENTORY.md` | Every component extracted from v1, with source, evidence and open specs; connections; MQTT topics |
| `docs/ASSUMPTIONS_AND_MISSING_INFO.md` | Assumptions made, missing information per installation, risks |
| `docs/ENGINEERING_CELLS.md` | Proposed cell organisation with empty placeholders for leaders and members |
| `docs/ROADMAP_2027.md` | Plan to the March 2027 demonstration (project and platform) |
| `docs/HOW_TO_USE.md` | Opening and using the platform |
| `data/project-v1-default.json` | The default project data; can be imported via ⋯ → Import |
| `source/` | Source code for the software cell (see below) |

## Main features

- 3D hall with three separate zones: **System A — Smart Mini-Factory**, **System B — MHD Electrolysis Cell**, **Shared 12 V DC supply**.
- 47 selectable components. Each has function, operating principle, tagged specifications, connections, subsystem, responsible cell, development status, tasks, documentation and evidence in v1.
- **Present** mode (clean, read-only, guided tour) and **Edit** mode (move/rotate in 3D, add/delete/rename components, subsystems, connections, specs, notes, undo/redo).
- Simulation framework with labelled model classes. The factory runs the v1 sequence in 3D. The supply chain is analytical and the MHD cell uses Faraday's law with the f = J × B direction. A test log computes results only from measured runs.
- Organisation: dashboard, Kanban, timeline with milestones, cells, members, editable tasks with dependencies.
- Autosave in the browser; export/import of the project file; CSV exports.

## For developers (`source/`)

```bash
cd source
npm install          # three 0.170.0, esbuild 0.24.0, marked 12.0.2
node build.mjs       # → dist/digital-twin.html (+ docs, ZIP)
node tests/e2e.cjs   # end-to-end checks (needs Playwright + Chromium)
```

The code is plain JavaScript ES modules, bundled into the single HTML file by esbuild. See the technical report, section 3, for the module map and data model, and section 4.3 for adding physical models.
