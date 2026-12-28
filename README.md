# WebVSP — Web Vehicle Sketch Pad

Other languages: 🇷🇸 [sr-Latn](README/README.sr-Latn.md) | 🇷🇸 [sr-Cyrl](README/README.sr-Cyrl.md) | 🇫🇷 [fr](README/README.fr.md) | 🇪🇸 [es](README/README.es.md) | 🇩🇪 [de](README/README.de.md) | 🇮🇹 [it](README/README.it.md) | 🇵🇹 [pt](README/README.pt.md)

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP.svg?v1" width="150" alt="WebVSP" />
</p>

WebVSP is a **web-first**, **WebAssembly-powered** geometry editor for **fast aircraft concept sketching** ✈️. It is inspired by the rapid workflow of [OpenVSP](https://openvsp.org/), but focused on what matters most in the earliest phase: **drawing flying objects quickly with parametric building blocks**.

<p align="center">
  <img src="https://pr-dc.com/img/github/WebVSP_gui.png?v1" width="800">
</p>

Instead of starting from a blank CAD environment, WebVSP gives you **predefined, parameterized aircraft elements** (wings, fuselages, tails, and other common components). You change a few meaningful parameters (span, sweep, taper, dihedral, cross section shapes, etc.) and immediately see the result in 3D. This makes early iteration feel like *sketching*, but with geometry that is already structured and exportable.

A key goal is **accessibility without compromise**:
- 🎓 **School / students:** learn aircraft geometry concepts by experimenting visually (no heavy setup, no expensive tools).
- 🏭 **Industry / teams:** move faster in early design, communicate concepts clearly, and export clean geometry for review or downstream tools.
- 🌍 **Everyone:** use it casually or professionally, WebVSP is designed to be practical, lightweight, and approachable.

And because WebVSP is **web-first**, you can run it **directly in a browser** - **no installation required** ✅. That means you can open it on almost any machine, start sketching immediately, and share results faster. (A desktop Electron build is available too, when you want a dedicated offline app.)

---

## ✨ Why WebVSP

### ⚙️ Fast, Parametric Aircraft Sketching
Create aircraft concepts using predefined, parameterized geometry (wings, fuselage, etc.) and iterate in seconds.

### WebAssembly Geometry
WebAssembly powers geometry updates. C++ generates aircraft and anthropometric human geometry and evaluates design curves. Desktop and browser builds share the JavaScript renderer.

### 🌐 Works in the Browser (No Install)
Open WebVSP and start sketching immediately, ideal for classrooms, quick reviews, and lightweight workflows.

### 🖥️ Optional Desktop App
Electron + Three.js provide a native-feeling desktop experience when needed.

### 📦 Clean Exports
Export to **STL** and **GLB** for visualization and collaboration, or keep **WVSP** files for iteration.

---

## ✅ Status

WebVSP is currently **alpha** 🧪 — usable for early geometry exploration and export, but still evolving.

**What works today**

- Parametric editing with live viewport updates ⚡
- Save/load project files (WVSP) 💾
- Export **STL** and **GLB** 📤
- Desktop packaging via Electron 🖥️

---

## 📥 Installation

### 🧰 Download a packaged build

Grab the latest installer/portable build from the repo’s **Releases** page:

- 👉 [Releases](../../releases)

---

## 🚀 Getting Started

1. Launch WebVSP.
2. Add geometry from the **Geom Browser** ➕
3. Adjust parameters in the **Geom Editor** 🎛️ and inspect results in the viewport 👀
4. Export to **STL** or **GLB** when you are ready to share 🔁

---

### Zoom and grid

Use the mouse wheel over a detail to zoom toward it. Press **F** or click **Fit** in the viewport toolbar to frame all visible parts. To inspect one small component, select it in the Geom Browser and press **Shift+F** or hold **Shift** while clicking **Fit**.

The grid stays on the XY plane. Its spacing adapts to the view in both camera modes. The viewport statistics show the width of one grid square in model units.

### Basic shapes

In the **Geom Browser**, choose **Primitive**, pick **Box**, **Sphere**, **Cylinder**, **Cone**, **Disk**, **Plane**, or **Ellipsoid**, then click **+ Add**. Use **Design → Shape** to change an existing primitive in place. The new shape keeps the component's placement, appearance, material settings, and custom name.

**Plane** creates a two-sided rectangular surface centered at the local origin, with width along X and height along Z. It has zero thickness. Use **Mass → Include Thin Shell** to give it mass per unit area. Use **Image** for a textured reference.

Project files and automation use the individual shape names. For example, a sphere uses the `sphere` type and a single positive `sphere.design.radius` in model units.

### Wing control surfaces

Select a wing and open **Control Surfaces**. Span limits run from 0 at the root to 1 at the tip. Set the inboard and outboard fractions of local chord measured from the trailing edge. Gap uses model length units and deflection uses degrees. Resolve overlap warnings before export. GLB retains separate named meshes. Binary STL stores triangles without part names.

Renderer automation and the editor share `app.geometry.controlSurfaces`. With an existing wing ID in `wingId`, use the following operations.

```js
const controls = app.geometry.controlSurfaces;
const flap = controls.edit(wingId, 'add', { name: 'Flap', kind: 'flap', spanStart: 0.1, spanEnd: 0.4 });
controls.edit(wingId, 'update', { gapEnabled: true, gap: 0.02, deflection: 15 }, flap.id);
const copy = controls.edit(wingId, 'duplicate', { name: 'Outer flap', spanStart: 0.5, spanEnd: 0.9 });
controls.edit(wingId, 'select', {}, flap.id);
controls.edit(wingId, 'delete', {}, copy.id);
```

Use `controls.get(wingId)` to inspect the live state and `controls.overlaps(controls.get(wingId))` to list conflicting ID pairs. Edits default to the selected surface.

### Text models and command-line previews

WebVSP projects are editable JSON. Use the CLI to validate a project, render a PNG preview, export visible geometry, or evaluate user-defined fit and clearance requirements. The same commands work from a checkout and from the installed desktop executable. See the [authoring guide](docs/model-format.md), [buildability policies](docs/buildability-policy.md), and [model properties](docs/model-properties.md).

## 🛠️ Build from Source

### ✅ Prerequisites

- Node.js + npm (recommended: LTS) 🟩
- Emscripten SDK for the C++ WebAssembly module

Activate Emscripten using its SDK environment script before building. On Windows, set `EMSDK` to the SDK directory and make Python available on `PATH`, or point `EMSDK_PYTHON` to the SDK's Python executable.

### ▶️ Build & Run (Desktop)

```bash
npm install
npm run build
npm run dev
```

### 🌍 Optional Web Build

```bash
npm run build:web
```

### Geometry tests

Run `npm test` to build and exercise the Electron editor through its GUI. The suite checks editor inputs, compares rendered topology and coordinates against the [frozen shape reference](tester/fixtures/shape-baseline.json), and exercises file round trips and session recovery. Its control inventory and case results are written to `dist/test-result.json`.

Run `npm run test:web` for browser fullscreen, geometry creation, project Save and Open, and mesh downloads. Run `npm run test:packaged` after building the unpacked Windows application to check the packaged editor through its GUI. Set `WEBVSP_GUI_FILTER` to part of a workflow name to rerun matching desktop workflows.

---

## 📄 File Formats

### 🗂️ WVSP

Native file format: WVSP files store your parametric project state for iteration and sharing.

### 📦 Exports

* **STL**: for 3D printing and simple downstream workflows
* **GLB**: for fast visualization in web/3D viewers and sharing

---

## 🌍 Translations

The UI ships with translations for:

* `en` (English) 🇬🇧
* `sr-Latn` (Serbian, Latin) 🇷🇸
* `sr-Cyrl` (Serbian, Cyrillic) 🇷🇸
* `fr` (French) 🇫🇷
* `es` (Spanish) 🇪🇸
* `de` (German) 🇩🇪
* `it` (Italian) 🇮🇹
* `pt` (Portuguese) 🇵🇹

Localization contributions are welcome.

---

## 🤝 Contributing

PRs and issues are welcome

When opening an issue, please include:

* Steps to reproduce
* Logs/screenshots if relevant

---

## Next Steps

* CoG analysis and weight/balance tools
* Aerodynamic analysis and reporting
* 3D environments for project visualization
* Expanded import/export targets for downstream CAD and CFD

---

## License

```
Copyright (C) 2026 PR-DC [info@pr-dc.com](mailto:info@pr-dc.com)

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Lesser General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Lesser General Public License for more details.

You should have received a copy of the GNU Lesser General Public License
along with this program. If not, see: [https://www.gnu.org/licenses/](https://www.gnu.org/licenses/)

```
