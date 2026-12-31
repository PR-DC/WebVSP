/** @file PostNastran and PostMystran solver workspace. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WEBVSP_SOLVER_DATA } from './solver-data.js';
import { storageKeys } from '../state.js';
import { readBoolStorage, writeBoolStorage } from '../helpers.js';

/**
 * Owns the independent solver camera, mesh and current contour selection.
 */
export class WEBVSP_POST_PROCESSOR {

  /**
   * Binds file inputs and view controls without allocating a second WebGL context until opened.
   * @param {import('../win-app.js').WEBVSP_APP} app Editor owner.
   */
  constructor(app) {
    this.app = app;
    this.dialog = document.querySelector('#solver');
    this.controls = Object.fromEntries([...this.dialog.querySelectorAll('[name]')].map((el) => [el.name, el]));
    this.status = this.dialog.querySelector('.solver-status');
    this.tables = [];
    this.white = document.querySelector('#solver-white');
    this.setWhiteBackground(readBoolStorage(storageKeys.solverWhite, false), false);
    this.white.onchange = () => this.setWhiteBackground(this.white.checked);
    this.reopen = document.querySelector('#solver-open');
    this.reopen.onclick = () => this.open();
    this.input = document.querySelector('#import-solver');
    this.input.onchange = () => {
      const files = [...this.input.files];
      this.input.value = '';
      if(files.length) {
        this.importFiles(files).catch(() => {});
      }
    };
    this.dialog.onkeydown = (event) => event.stopPropagation();
    const controls = this.controls;
    controls.close.onclick = () => this.dialog.close();
    controls.fit.onclick = () => this.fit();
    window.addEventListener('webvsp:language-change', () => {
      if(!this.model) return;
      this.refreshTableLabels();
      const legend = this.dialog.querySelector('.solver-legend');
      if(!legend.hidden && controls.component.selectedIndex >= 0) {
        legend.firstElementChild.textContent = controls.table.selectedOptions[0].text + ' · ' + controls.component.selectedOptions[0].text;
      }
    });
    for(const input of [controls.table, controls.component, controls.scale, controls.edges, controls.property]) {
      input.onchange = () => {
        try {
          this.update(input === controls.table, input === controls.property);
        } catch(error) {
          this.scene.visible = false;
          this.renderer.render(this.scene, this.camera);
          this.status.textContent = app.i18n.t('solver.error') + ' · ' + error.message;
        }
      };
    }
  }

  /**
   * Accepts a deck, a punch for the current deck, or one of each in either order.
   * @param {File[]} files Selected or dropped files.
   * @returns {Promise<void>} Resolves once all selected files have been displayed.
   */
  async importFiles(files) {
    const decks = files.filter((file) => /\.(dat|bdf|nas|blk|inp)$/i.test(file.name));
    const punches = files.filter((file) => /\.(pch|pun)$/i.test(file.name));
    if(decks.length > 1 || punches.length > 1 || decks.length + punches.length !== files.length ||
      (!decks.length && !this.model)) {
      const message = this.app.i18n.t('solver.error') + ' · DAT / BDF + PCH';
      this.app.ui.notifications.add('solver.error', 'notice.solver', 'error');
      throw new Error(message);
    }
    if(decks.length) {
      await this.load(decks[0]);
    }
    if(punches.length) {
      await this.load(punches[0], true);
    }
  }

  /**
   * Applies a presentation background to the solver viewport independently of editor theme.
   * @param {boolean} white Use white with dark annotations.
   * @param {boolean} [persist=true] Save to local preferences.
   * @returns {void} Synchronizes the preference and viewer colors.
   */
  setWhiteBackground(white, persist = true) {
    this.white.checked = white;
    this.dialog.classList.toggle('solver-white', white);
    if(persist) {
      writeBoolStorage(storageKeys.solverWhite, white);
    }
  }

  /**
   * Opens the modal and initializes orbit, pan, zoom and element probing.
   * @returns {void} Reuses the renderer on subsequent visits.
   */
  open() {
    this.dialog.showModal();
    if(this.renderer) {
      this.update();
      return;
    }
    const canvas = this.dialog.querySelector('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 10000);
    this.camera.up.set(0, 0, 1);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.addEventListener('change', () => this.renderer.render(this.scene, this.camera));
    this.resize = new ResizeObserver(() => {
      if(canvas.clientWidth && canvas.clientHeight) {
        this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
        this.camera.aspect = canvas.clientWidth / canvas.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.render(this.scene, this.camera);
      }
    });
    this.resize.observe(canvas);
    canvas.onclick = (event) => this.probe(event.offsetX, event.offsetY);
  }

  /**
   * Loads one deck or punch file. A new deck clears previous results.
   * @param {File} file Local file supplied by the picker or automation.
   * @param {boolean} [results=false] True for punch data.
   * @returns {Promise<void>} Resolves after the first frame.
   */
  async load(file, results = false) {
    if(this.worker || (results && !this.model)) {
      throw new Error('GRID / PCH');
    }
    if(!this.dialog.open) {
      this.open();
    }
    const c = this.controls;
    const t = (key) => this.app.i18n.t(key);
    const start = performance.now();
    this.status.textContent = t('splash.loading');
    this.worker = new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' });
    this.input.disabled = true;
    try {
      const data = await new Promise((resolve, reject) => {
        this.worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
        this.worker.onerror = (event) => reject(new Error(event.message));
        this.worker.postMessage({ file, results });
      });
      if(results) {
        const tables = data.tables.filter((table) => {
          const offsets = table.offsets;
          // Offset zero is reserved for missing IDs because every PCH starts with a header.
          table.lookup = offsets instanceof Map ? (id) => offsets.get(id) : (id) => offsets[id] || undefined;
          return this.model.elements.some((row) => table.ply ? table.lookup(row[0])
            : row.slice(2).some(table.lookup));
        });
        if(!tables.length) {
          throw new Error('GRID / EID');
        }
        this.tables = tables;
        this.bytes = data.bytes;
      } else {
        this.model = data;
        this.reopen.hidden = false;
        this.tables = [];
        this.bytes = null;
        this.dialog.querySelector('.solver-info').textContent =
          file.name + ' · ' + data.nodes.size + ' GRID · ' + data.elements.length + ' EID';
        const properties = new Set(data.elements.map((row) => row[1]));
        c.property.replaceChildren(new Option('*', ''), ...[...properties].sort((a, b) => a - b)
          .map((id) => {
            const mids = new Set(data.properties.get(id));
            const names = [...mids].map((mid) => (data.materials.get(mid) ?? 'MID') + ' ' + mid);
            return new Option([id, ...names].join(' · '), String(id));
          }));
      }
      c.scale.value = '0';
      this.refreshTableLabels(results ? 1 : 0);
      this.update(true, !results);
      this.status.textContent = file.name + ' · ' + Math.round(performance.now() - start) + ' ms';
    } catch(error) {
      this.status.textContent = t('solver.error') + ' · ' + error.message;
      this.app.ui.notifications.add('solver.error', 'notice.import', 'error');
      throw error;
    } finally {
      this.worker.terminate();
      this.worker = null;
      this.input.disabled = false;
    }
  }

  /**
   * Rebuilds result names without changing the selected field, scale or camera.
   * @param {number} [selected] Index of the selected table, zero for geometry.
   * @returns {void}
   */
  refreshTableLabels(selected = this.controls.table.selectedIndex) {
    const select = this.controls.table;
    const t = (key) => this.app.i18n.t(key);
    select.replaceChildren(new Option(t('solver.model'), '-1'), ...this.tables.map((table, index) =>
      new Option('S' + table.subcase + ' · ' + t('solver.' + table.kind) +
        (table.ply < 0 ? ' · Z' + -table.ply : table.ply ? ' · ' + t('solver.ply') + ' ' + table.ply : ''),
        String(index))));
    select.selectedIndex = selected;
  }

  /**
   * Applies the same view settings for automation and the rendered controls.
   * @param {boolean} [reset=false] Populate components after a table change.
   * @param {boolean} [fit=false] Reframe the visible mesh.
   * @returns {void} Rebuilds the visible mesh, contours and colorbar.
   */
  update(reset = false, fit = false) {
    if(!this.model) {
      return;
    }
    const c = this.controls;
    const table = this.tables[c.table.value];
    const vector = this.tables.find((entry) => !entry.ply && entry.subcase === table?.subcase);
    if(reset) {
      const labels = !table ? [] : table.ply < 0
        ? ['Z', 'XX', 'YY', 'XY', 'θ', 'Max', 'Min', 'VM / τ max']
        : table.ply ? ['11', '22', '12', '1Z', '2Z', 'θ', 'Max', 'Min', 'VM / τ max']
        : ['|T|', 'TX', 'TY', 'TZ', 'RX', 'RY', 'RZ'];
      c.component.replaceChildren(...labels.map((label, i) => new Option(label, String(i))));
      c.component.selectedIndex = table?.ply < 0 ? 1 : 0;
    }
    c.component.disabled = !table;
    c.scale.disabled = !vector;
    this.dialog.querySelector('.solver-probe').textContent = '';
    const scale = vector ? Number(c.scale.value) : 0;
    const index = Number(c.component.value);
    const values = new Map();
    const positions = new Map();
    const rows = this.model.elements.filter((row) => !c.property.value || row[1] === Number(c.property.value));
    let min = Infinity;
    let max = -Infinity;
    const read = (offset, field) => WEBVSP_SOLVER_DATA.value(this.bytes, offset, field);
    for(const row of rows) {
      for(let i = 2; i < row.length; i++) {
        const grid = row[i];
        if(!positions.has(grid)) {
          const xyz = this.model.nodes.get(grid);
          const offset = scale ? vector.lookup(grid) : undefined;
          positions.set(grid, offset === undefined ? xyz : xyz.map((v, j) => v + scale * read(offset, j)));
        }
        const id = table?.ply ? row[0] : grid;
        const offset = table?.lookup(id);
        if(offset !== undefined && !values.has(id)) {
          const value = table.ply < 0 ? read(offset, index + (-table.ply - 1) * 8)
            : table.ply ? read(offset, index + 1) : index ? read(offset, index - 1)
            : Math.hypot(read(offset, 0), read(offset, 1), read(offset, 2));
          values.set(id, value);
          min = Math.min(min, value);
          max = Math.max(max, value);
        }
      }
    }
    this.values = values;
    this.scene.visible = true;
    const legend = this.dialog.querySelector('.solver-legend');
    legend.hidden = !values.size;
    if(values.size) {
      legend.firstElementChild.textContent = c.table.selectedOptions[0].text + ' · ' + c.component.selectedOptions[0].text;
      legend.classList.toggle('constant', min === max);
      const ticks = min === max ? [min] : [min, min * 0.75 + max * 0.25, (min + max) / 2, min * 0.25 + max * 0.75, max];
      legend.lastElementChild.replaceChildren(...ticks.map((value) => {
        const tick = document.createElement('span');
        tick.textContent = Number(value.toPrecision(5)).toString();
        return tick;
      }));
    }
    for(const object of this.scene.children) {
      object.geometry.dispose();
      object.material.dispose();
    }
    this.scene.clear();
    let triangles = 0;
    let segments = 0;
    for(const row of rows) {
      triangles += row.length - 4;
      segments += row.length === 4 ? 1 : c.edges.checked ? row.length - 2 : 0;
    }
    // Write directly into GPU attribute storage. Keep quad diagonals out of the edge overlay.
    const faces = new Float32Array(triangles * 9);
    const colors = new Float32Array(faces.length);
    const lines = new Float32Array(segments * 6);
    const lineColors = new Float32Array(lines.length);
    let faceIndex = 0;
    let lineIndex = 0;
    this.faceRows = [];
    this.lineRows = [];
    for(const row of rows) {
      const count = row.length - 2;
      const emit = (i, line) => {
        const grid = row[2 + i];
        const value = values.get(table?.ply ? row[0] : grid);
        const cursor = line ? lineIndex : faceIndex;
        (line ? lines : faces).set(positions.get(grid), cursor);
        const sample = line ? lineColors : colors;
        sample[cursor] = value === undefined || min === max ? 0.5 : (value - min) / (max - min);
        sample[cursor + 1] = value === undefined ? 0 : 1;
        sample[cursor + 2] = line && count > 2 ? 1 : 0;
        if(line) {
          lineIndex += 3;
        } else {
          faceIndex += 3;
        }
      };
      for(let i = 1; i < count - 1; i++) {
        emit(0, false);
        emit(i, false);
        emit(i + 1, false);
        this.faceRows.push(row);
      }
      if(c.edges.checked || count === 2) {
        for(let i = 0; i < (count === 2 ? 1 : count); i++) {
          emit(i, true);
          emit((i + 1) % count, true);
          this.lineRows.push(row);
        }
      }
    }
    for(const [points, samples] of [[faces, colors], [lines, lineColors]]) {
      if(points.length) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
        geometry.setAttribute('sampleData', new THREE.BufferAttribute(samples, 3));
        // Interpolate the scalar before applying the same sRGB ramp as the legend.
        // RGB interpolation directly between blue and red would give a false purple midpoint.
        const material = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          transparent: points === lines,
          polygonOffset: points === faces,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
          uniforms: { contour: { value: Boolean(table) } },
          vertexShader: `
            attribute vec3 sampleData;
            varying vec3 field;
            void main() {
              field = sampleData;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
          fragmentShader: `
            uniform bool contour;
            varying vec3 field;
            void main() {
              if(field.z > 0.5) {
                gl_FragColor = vec4(0.086, 0.145, 0.204, contour ? 0.24 : 1.0);
              } else if(!contour || field.y < 0.99999) {
                gl_FragColor = vec4(contour ? vec3(0.5) : vec3(0.57, 0.73, 0.82), 1.0);
              } else {
                vec3 delta = abs(vec3(4.0, 2.0, 0.0) - field.x * 4.0);
                gl_FragColor = vec4(clamp(2.0 - delta, 0.0, 1.0), 1.0);
              }
            }`
        });
        this.scene.add(points === lines ? new THREE.LineSegments(geometry, material) : new THREE.Mesh(geometry, material));
      }
    }
    if(fit) {
      this.fit();
    }
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Frames visible geometry in an isometric view, allowing for portrait windows.
   * @returns {void} Adjusts the solver camera and orbit target.
   */
  fit() {
    if(!this.scene.children.length) {
      return;
    }
    const box = new THREE.Box3().setFromObject(this.scene);
    box.getCenter(this.orbit.target);
    const direction = new THREE.Vector3(1, -1, 1).normalize();
    this.camera.position.copy(direction).add(this.orbit.target);
    this.camera.lookAt(this.orbit.target);
    const rotation = this.camera.quaternion.clone().invert();
    const point = new THREE.Vector3();
    const slope = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    let distance = 0;
    // Fit actual vertices in camera space, leaving more vertical margin for the colorbar.
    for(const object of this.scene.children) {
      const positions = object.geometry.attributes.position;
      for(let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).sub(this.orbit.target).applyQuaternion(rotation);
        distance = Math.max(distance, point.z + Math.max(Math.abs(point.x) * 1.1 / this.camera.aspect,
          Math.abs(point.y) * 1.33) / slope);
      }
    }
    distance = distance || 1;
    this.camera.position.copy(direction).multiplyScalar(distance).add(this.orbit.target);
    this.camera.near = distance / 10000;
    this.camera.far = distance * 100;
    this.camera.updateProjectionMatrix();
    this.orbit.update();
  }

  /**
   * Displays element and property IDs and active solver values at a picked element.
   * @param {number} x Horizontal canvas coordinate in CSS pixels.
   * @param {number} y Vertical canvas coordinate in CSS pixels.
   * @returns {number[]|undefined} Picked connectivity row.
   */
  probe(x, y) {
    const canvas = this.renderer.domElement;
    const ray = new THREE.Raycaster();
    ray.params.Line.threshold = this.camera.position.distanceTo(this.orbit.target) * 0.003;
    ray.setFromCamera(new THREE.Vector2(2 * x / canvas.clientWidth - 1, 1 - 2 * y / canvas.clientHeight), this.camera);
    const hit = ray.intersectObjects(this.scene.children)[0];
    const row = hit && (hit.object.isMesh ? this.faceRows[hit.faceIndex] : this.lineRows[hit.index / 2]);
    const table = this.tables[this.controls.table.value];
    const label = this.dialog.querySelector('.solver-probe');
    const mids = row && this.model.properties.get(row[1]);
    const mid = mids?.[table?.ply > 0 ? table.ply - 1 : 0];
    const material = mid ? ' · ' + (this.model.materials.get(mid) ?? 'MID') + ' ' + mid : '';
    label.textContent = row ? 'EID ' + row[0] + ' · PID ' + row[1] + material + ' · ' +
      (table?.ply ? this.values.get(row[0]) ?? '—' : row.slice(2).map((grid) =>
        'G' + grid + (table ? ' = ' + (this.values.get(grid) ?? '—') : '')).join(' · ')) : '';
    return row;
  }
}
