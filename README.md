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
2. Add geometry from the **Model** panel ➕
3. Adjust parameters in the **Geom Editor** 🎛️ and inspect results in the viewport 👀
4. Export to **STL** or **GLB** when you are ready to share 🔁

---

### Zoom and grid

Use the mouse wheel over a detail to zoom toward it. Press **F** or click **Fit** in the viewport toolbar to frame all visible parts. To inspect one small component, select it in the **Model** panel and press **Shift+F** or hold **Shift** while clicking **Fit**.

The grid stays on the XY plane. Its spacing adapts to the view in both camera modes. The viewport statistics show the width of one grid square in model units.

### Mass, center of gravity and inertia

In **Model**, click the quartered circle below the component tree to open **Mass properties**. As you edit, the panel updates each marker’s position, mass and XYZ readout. Coordinates use model units. Hover over a number for its full precision.

* **Complete model** combines all components, including hidden ones.
* **Selected components** starts with the active component. Click **Components**, then pick parts in the viewport or Model tree. Pick a part again to remove it.
* **Individual components** shows a marker for each component. Click **Component**, then pick a part in the 3D view or Model tree to isolate its center. Pick the same part again to show all centers.

Set **Surface type** in **Design**. **Solid** uses the enclosed volume. **Thin surface** shows **Thickness** in local length units. Zero means unset. Planes, disks and propeller blades show thickness directly. Under **Skin settings**, enable **Use project skin** to share a thickness and density. Both start at zero.

In **Mass**, choose density, mass per area or assigned mass. The calculation follows the component design.

For a fuselage in **Thin wall** mode or a rocket body, set the wall thickness at each station or apply one value to every station. For a selected group of analytical skins, use the thickness action under **Selected components** in **Mass properties**.

**Inertia at CoG** shows the tensor in model axes, radii of gyration and principal axes. To add a standalone mass, choose **Point mass** in **Model** and click **Add**. A component’s additional point mass counts once, independent of symmetry.

**Export** saves the current scope. Use a `.csv` filename for a spreadsheet or `.json` for the full report. An asterisk identifies a partial result. Check the CSV notes for missing inputs. See [mass properties](docs/mass-properties.md) for construction rules, offsets and spreadsheet columns.

### Basic shapes

In the **Model** panel, choose **Primitive**, pick **Box**, **Sphere**, **Cylinder**, **Cone**, **Disk**, **Plane**, or **Ellipsoid**, then click **+ Add**. Use **Design → Shape** to change an existing primitive in place. The new shape keeps the component's placement, appearance, material settings, and custom name.

**Plane** creates a two-sided rectangular surface centered at the local origin, with width along X and height along Z. It has zero thickness. Set **Design → Thickness** to model a finite plate without changing the rendered sheet. Use **Image** for a textured reference.

Project files and automation use the individual shape names. For example, a sphere uses the `sphere` type and a single positive `sphere.design.radius` in model units.

### Importing a propeller

Select a propeller and open **Design → Import propeller**. Choose an [OpenVSP BEM](https://openvsp.org/help_docs/latest/Propeller.html) file, a [QBlade horizontal-axis blade](https://docs.qblade.org/src/user/blade/blade.html) (`.bld`) or an extracted [APC geometry file](https://www.apcprop.com/technical-information/file-downloads/) (`.PE0`). For QBlade, select the referenced `.plr` and `.afl` files together with the blade to include the original profiles. Model the APC hub separately.

Review the diameter, blade count and any substitute profiles before importing. The diameter starts at the value in the file. Edit it to match the model scale. The imported curves and sections stay editable in **Blade** and **XSec**. Undo restores the previous blades in one step.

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

### PostNastran and PostMystran

Under **Import / Export → Import**, choose **Nastran / MYSTRAN**. Select a DAT, BDF or NAS bulk deck and its matching real, fixed-width PCH file together or import the deck first. You can also drop the files onto the editor. Loading another deck clears the previous results. Use **Results** in the same panel to reopen the current inspection. Solver files stay separate from the saved aircraft project.

- Select a subcase and result, then choose a component. **|T|** is translation magnitude. **Z1** and **Z2** follow the two surfaces in an isotropic shell record. Composite plies use the solver's ply numbers. The last **VM / τ max** field shows the value written by the solver. Check the output request for its interpretation.
- Filter by property ID (PID). Click the mesh for element, material and result values. Gray indicates missing results. The colorbar uses the visible range in the original solver units. For a constant result the bar shows a single value.
- Set deformation scale to zero for the original shape or one for actual translations. This requires displacement output for the same subcase. Drag to rotate, right-drag to pan, scroll to zoom and use **Reset View** to reframe.
- For presentations, enable **Settings → White results background**. The preference persists independently of the editor theme. Clear **Element edges** for uninterrupted contours.

Supported geometry includes basic-coordinate GRID points, CTRIA3 and CQUAD4 shells, and CROD, CBAR and CBEAM centerlines. Material identification uses PSHELL and PCOMP with MAT1 and MAT8. Results include Nastran and MYSTRAN grid displacement records, centroid shell stress and strain (types 33 and 74), and composite stress and strain (types 95 and 97). Use a self-contained deck with matching IDs. Unsupported cards and result tables are skipped. Binary OP2, complex output and corner stress records are outside this reader's scope.

Automation uses the same controller. Call `await app.post.load(deckFile)` and `await app.post.load(punchFile, true)` with browser File objects. Set `app.post.controls.table.value` to an index in `app.post.tables` and call `app.post.update(true)` to refresh component choices. Set the component, property or scale controls and call `app.post.update()`. Read the selected values by grid or element ID from `app.post.values`.

### Text models and command-line previews

The [tool and automation reference](docs/tools.md) connects editor controls to saved properties, examples and command signatures. In the editor, press **H** and click controls to inspect them. Use **F1** for the focused field.

For automation, download the [JSON catalog](docs/documentation.json) or use `app.commands.searchHelp('thickness')` in the renderer. From a checkout, `node js/cli.js docs field wing.plan.span` returns the field definition without opening a project. Web builds serve `documentation.json` and `tools.md` alongside the editor.

WebVSP projects are editable JSON. Use the CLI to validate a project, render a PNG preview, export visible geometry, or evaluate user-defined fit and clearance requirements. The same commands work from a checkout and from the installed desktop executable. See the [authoring guide](docs/model-format.md), [buildability policies](docs/buildability-policy.md), and [model properties](docs/model-properties.md).

## 🛠️ Build from Source

### ✅ Prerequisites

- Node.js + npm (recommended: LTS) 🟩
- Emscripten SDK for the C++ WebAssembly module

Activate Emscripten using its SDK environment script before building. On Windows, set `EMSDK` to the SDK directory and make Python available on `PATH`, or point `EMSDK_PYTHON` to the SDK's Python executable.

### ▶️ Build & Run (Desktop)

```bash
npm install
npm start
```

### 🌍 Optional Web Build

```bash
npm run build:web
```

### Coding and comment style tests

Run `npm run test:style` or `node tester --suite=style` without Electron. The scanner reads project sources throughout the checkout, excluding dependency and build output folders. It checks JavaScript and inline scripts for module conventions, naming, standalone functions, punctuation, layout and JSDoc. It verifies the generated information module as a single JSON export. The C++ checks cover file headers, free functions, Doxygen descriptions and parameter and return tags.

```bash
npm run test:style -- --changed
node tester --suite=style --rule jsdoc-description --rule jsdoc-tags js/scene
node tester --suite=style --fail-on-any --json --no-report-file tester/style/source-style.js
npm run test:style:rules
```

The default report lists the first 30 findings and saves all locations to `temp/style-report.json`. Use `--changed` to scan whole files with staged, unstaged or untracked changes. The default scan reports existing findings without failing. Use `--fail-on-any` for exit code 1 on findings. Syntax and command errors exit with code 2. Run `node tester --help` for the rule names.

`npm test` checks the source inventory, runs the style suite in strict mode and verifies documentation and schema consistency before building the GUI suite. The `sources` array in the report lists every scanned file, including files with no findings.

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

* Weight and balance tools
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
