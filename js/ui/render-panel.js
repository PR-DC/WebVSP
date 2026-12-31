/**
 * @file Render inspector pages, shared pose fields, lighting library and output.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { WEBVSP_RENDER_JOBS } from '../scene/render-jobs.js';
import { renderDefaults } from '../scene/render-settings.js';
import { downloadBlob } from './io-panel.js';
import { registerInputReset } from './input-context-menu.js';

const axes = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
const pages = ['camera', 'light', 'output'];
const options = {
  'pixels-x': 'width', 'pixels-y': 'height', aspect: 'aspect', aperture: 'aperture', focus: 'focus',
  brightness: 'brightness', rotation: 'rotation', background: 'background', backdrop: 'backdrop',
  shadow: 'shadow', hdr: 'hdr', noise: 'noise'
};

/**
 * Binds render-only controls without creating another 3D viewport.
 */
export class WEBVSP_RENDER_PANEL {

  /**
   * Looks up a field in the render inspector.
   * @param {string} name Control suffix.
   * @returns {HTMLElement} Registered control.
   */
  static control(name) {
    return document.getElementById('render-' + name);
  }

  /**
   * Connects controls to the active render workspace.
   * @param {import('./workspaces.js').WEBVSP_WORKSPACES} workspace Shared workspace actions.
   */
  constructor(workspace) {
    this.workspace = workspace;
    this.setup = workspace.setup;
    this.view = workspace.view;
    this.page = 'camera';
    for(const page of pages) {
      control('tab-' + page).addEventListener('click', () => {
        if(page === 'camera' && this.setup.selected !== this.setup.shot) this.setup.select(this.setup.shot);
        if(page === 'light' && !this.setup.lights.includes(this.setup.selected) && this.setup.lights.length) {
          this.setup.select(this.setup.lights[0]);
        }
        this.show(page);
      });
    }
    for(const key of ['aim', 'pick-focus']) {
      control(key).addEventListener('click', () => {
        this.setup.setPick(this.setup.pickMode === key ? '' : key);
        workspace.preview.setAttribute('aria-pressed', 'false');
      });
    }
    control('frame').addEventListener('change', () => {
      this.setup.showFrame = control('frame').checked;
      this.setup.guides.dirty = true;
    });
    for(const [index, key] of axes.entries()) {
      this.bind(key, () => {
        this.setup.setCoordinate(index, control(key).valueAsNumber);
        this.syncPose();
      }, 0);
    }
    for(const [id, key] of Object.entries(options)) {
      this.bind(id, () => this.edit(id, key), renderDefaults[key]);
    }
    for(const key of ['frames', 'fps']) {
      this.bind(key, () => {
        const input = control(key);
        if(!input.validity.valid || !input.value) input.value = input.defaultValue;
      }, control(key).defaultValue);
    }
    control('import-hdr').addEventListener('click', () => {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.hdr';
      picker.addEventListener('change', () => {
        if(picker.files.length) void this.importEnvironment(picker.files[0]);
      });
      picker.click();
    });
    control('remove-hdr').addEventListener('click', () => {
      const name = this.view.options.hdr;
      if(!name) return;
      for(const item of [...this.setup.cameras.items, ...this.setup.presets]) {
        if(item.options?.hdr === name) item.options.hdr = '';
      }
      this.setup.environments = this.setup.environments.filter((env) => env.name !== name);
      this.view.options.hdr = '';
      this.view.dirty = true;
      workspace.app.ui.history.commitNow();
      this.sync();
    });
    control('store').addEventListener('click', () => {
      const name = control('rig-name').value.trim();
      if(!name) return;
      this.setup.savePreset(name);
      this.sync();
      control('rigs').value = name;
      this.refresh();
    });
    control('rig-name').addEventListener('input', () => this.refresh());
    control('rigs').addEventListener('change', () => {
      const name = control('rigs').value;
      const rig = this.setup.presets.find((item) => item.name === name);
      control('rig-name').value = name;
      if(rig) this.setup.applyPreset(rig);
      this.show('light');
      this.sync();
    });
    control('delete-rig').addEventListener('click', () => {
      this.setup.presets = this.setup.presets.filter((item) => item.name !== control('rigs').value);
      control('rig-name').value = '';
      workspace.app.ui.history.commitNow();
      this.sync();
    });
    control('batch').addEventListener('click', () => this.sequence(false));
    control('turntable').addEventListener('click', () => this.sequence(true));
  }

  /**
   * Binds edits and the app's standard right-click reset.
   * @param {string} id Render control suffix.
   * @param {Function} apply Commit the control.
   * @param {string|number|boolean} initial Reset value.
   * @returns {void}
   */
  bind(id, apply, initial) {
    const input = control(id);
    input.addEventListener('change', apply);
    input.addEventListener('keydown', (event) => {
      if(event.key === 'Enter' && input.type === 'number') apply();
    });
    registerInputReset([input.id], () => {
      if(input.type === 'checkbox') input.checked = initial;
      else input.value = initial;
      apply();
    });
  }

  /**
   * Shows one compact group of fields, retaining the preview and progress.
   * @param {string} page Camera, light or output.
   * @returns {void}
   */
  show(page) {
    this.setup.setPick('');
    this.page = page;
    for(const key of pages) {
      control('page-' + key).hidden = key !== page;
      control('tab-' + key).setAttribute('aria-pressed', String(key === page));
    }
    this.workspace.panel.querySelector('.editor-body').scrollTop = 0;
    this.syncPose();
  }

  /**
   * Updates a single pose editor shared between cameras and lights.
   * @returns {void}
   */
  syncPose() {
    const editingLight = this.setup.lights.includes(this.setup.selected);
    const page = editingLight ? 'light' : 'camera';
    const pose = control('pose');
    const host = control(editingLight ? 'light-pose' : 'page-camera');
    if(pose.parentElement !== host) host.append(pose);
    pose.hidden = !this.setup.selected || page !== this.page;
    this.setup.coordinates().forEach((value, index) => {
      control(axes[index]).value = Number(value.toFixed(7));
    });
  }

  /**
   * Couples custom pixel dimensions and invalidates only the affected pass.
   * @param {string} id Control suffix.
   * @param {string} key Camera option.
   * @returns {void}
   */
  edit(id, key) {
    const input = control(id);
    const { view } = this;
    const settings = view.options;
    if(input.type === 'number' && (!input.validity.valid || !Number.isFinite(input.valueAsNumber))) {
      input.value = settings[key];
      return;
    }
    settings[key] = input.type === 'number' ? input.valueAsNumber : input.type === 'checkbox' ? input.checked : input.value;
    if(['width', 'height', 'aspect'].includes(key)) {
      if(settings.aspect !== 'free') {
        const [x, y] = settings.aspect.split(':').map(Number);
        const scale = Math.min(4096 / Math.max(x, y), Math.max(16 / Math.min(x, y),
          key === 'height' ? settings.height / y : settings.width / x));
        settings.width = Math.round(scale * x);
        settings.height = Math.round(scale * y);
      }
      view.resize(view.design.clientWidth, view.design.clientHeight, this.workspace.app.scene.renderer.getPixelRatio());
      this.setup.guides.dirty = true;
    } else if(['focus', 'aperture', 'noise'].includes(key)) view.lensDirty = true;
    else view.dirty = true;
    this.sync();
  }

  /**
   * Validates a local Radiance file in an independent worker before embedding
   * its bytes once in the project. Discard late replies after a project load.
   * @param {File} file Radiance RGBE file.
   * @returns {Promise<void>}
   */
  async importEnvironment(file) {
    const library = this.setup.environments;
    let worker;
    try {
      if(!file.size || file.size > 16777216) throw new RangeError('HDR');
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      worker = new Worker(new URL('../scene/render-import.js', import.meta.url), { type: 'module' });
      const valid = await new Promise((resolve, reject) => {
        worker.onmessage = (event) => resolve(event.data);
        worker.onerror = worker.onmessageerror = reject;
        worker.postMessage(data);
      });
      if(!valid) throw new Error('HDR');
      if(library !== this.setup.environments || !this.setup.active || this.setup.job) return;
      let env = library.find((item) => item.data === data);
      if(!env) {
        const base = file.name.trim().slice(0, 150) || 'HDR';
        let name = base;
        let index = 2;
        while(library.some((item) => item.name === name)) name = base + ' ' + index++;
        env = { name, data };
        library.push(env);
        this.workspace.app.ui.history.commitNow();
      }
      this.view.options.hdr = env.name;
      this.view.dirty = true;
      this.sync();
    } catch {
      this.workspace.notices.add('render.hdr', 'render.invalid-hdr', 'error');
    } finally {
      worker?.terminate();
    }
  }

  /**
   * Synchronizes project libraries and values without emitting edits.
   * @returns {void}
   */
  sync() {
    const rig = control('rigs').value;
    control('rigs').replaceChildren(new Option('—', ''), ...this.setup.presets.map(({ name }) => new Option(name, name)));
    control('rigs').value = this.setup.presets.some(({ name }) => name === rig) ? rig : '';
    control('hdr').replaceChildren(new Option('—', ''), ...this.setup.environments.map(({ name }) => new Option(name, name)));
    for(const [id, key] of Object.entries(options)) {
      const input = control(id);
      if(input.type === 'checkbox') input.checked = this.view.options[key];
      else input.value = this.view.options[key];
    }
    control('custom').hidden = this.view.resolution !== 'custom';
    control('backdrop').parentElement.hidden = this.view.options.background !== 'color';
    control('shadow').disabled = !this.view.floor;
    control('remove-hdr').disabled = !this.view.options.hdr;
    control('light').disabled = !!this.view.options.hdr;
    control('frame').disabled = !this.setup.shot;
    const ortho = control('projection').value === 'orthographic';
    for(const key of ['focus', 'aperture', 'pick-focus']) control(key).disabled = ortho;
    this.syncPose();
    this.refresh();
  }

  /**
   * Updates availability during and after a job without overwriting edits.
   * @returns {void}
   */
  refresh() {
    const busy = !!this.setup.job;
    this.workspace.panel.querySelector('.editor-body').inert = busy;
    for(const key of pages) control('tab-' + key).disabled = busy;
    control('store').disabled = !control('rig-name').value.trim();
    control('delete-rig').disabled = !control('rigs').value;
    control('batch').disabled = !this.setup.cameras.items.length || this.view.empty || this.view.unavailable || busy;
    control('turntable').disabled = this.view.empty || this.view.unavailable || busy;
  }

  /**
   * Exports a camera ZIP or a single playable animated PNG via the host.
   * @param {boolean} orbit Generate a rotating shot.
   * @returns {Promise<void>}
   */
  async sequence(orbit) {
    if(this.setup.job) return;
    const { workspace } = this;
    const jobs = new WEBVSP_RENDER_JOBS(this.setup);
    workspace.showPreview(true);
    try {
      const blob = await jobs.run(orbit ? Number(control('frames').value) : 0, orbit ? Number(control('fps').value) : 0);
      if(!blob) return;
      const file = workspace.app.bridge.file;
      if(file) {
        const result = await (orbit ? file.exportApng : file.exportZip)(await blob.arrayBuffer());
        if(result?.error) throw new Error(result.error);
      } else downloadBlob(blob, orbit ? 'turntable.apng' : 'cameras.zip', blob.type);
    } catch {
      workspace.notices.add('workspace.render', 'notice.export', 'error');
    } finally {
      workspace.syncSettings();
    }
  }
}

const { control } = WEBVSP_RENDER_PANEL;
