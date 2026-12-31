/**
 * @file Design and Render tabs and the render settings panel.
 * @license LGPL-3.0-or-later
 */

import { WEBVSP_RENDER_TREE } from './render-tree.js';
import { WEBVSP_RENDER_PANEL } from './render-panel.js';
import { downloadBlob } from './io-panel.js';
import { registerInputReset } from './input-context-menu.js';
import { t } from '../i18n.js';

/**
 * Only explicit camera and light edits enter project history. Navigation, sampling and
 * workspace switches leave the project untouched.
 */
export class WEBVSP_WORKSPACES {

  /**
   * Connects the title bar tabs, sidebar and render controls to one viewport.
   * @param {import('../win-app.js').WEBVSP_APP} app Owning application.
   * @param {import('./notifications.js').WEBVSP_NOTIFICATIONS} notices Shared notification history.
   */
  constructor(app, notices) {
    this.app = app;
    this.notices = notices;
    const view = app.scene.modules.renderView;
    this.view = view;
    this.panel = document.getElementById('render-panel');
    this.toggle = document.getElementById('render-toggle');
    this.action = document.getElementById('render-action');
    this.stop = document.getElementById('render-stop');
    this.save = document.getElementById('render-save');
    this.cameras = app.scene.modules.renderCameras;
    this.cameraName = '';
    this.name = document.getElementById('render-name');
    this.cameras.onChange = (name) => this.syncCameras(name);
    this.setup = app.scene.modules.renderSetup;
    this.inspector = new WEBVSP_RENDER_PANEL(this);
    this.setup.onChange = () => this.syncSetup();
    this.look = document.getElementById('render-look');
    this.preview = document.getElementById('render-preview');
    this.tree = new WEBVSP_RENDER_TREE(this);
    for(const button of document.querySelectorAll('.sidebar-button[data-panel]')) {
      button.addEventListener('click', () => {
        if(this.setup.active && window.innerWidth < 758) this.setOpen(false);
      });
    }
    this.look.addEventListener('click', () => this.showPreview(!view.preview));
    this.preview.addEventListener('click', () => {
      this.preview.setAttribute('aria-pressed', String(this.preview.getAttribute('aria-pressed') !== 'true'));
    });
    document.getElementById('render-create-light').addEventListener('click', () => {
      if(this.setup.job) return;
      this.setOpen(true);
      this.setup.addLight();
    });
    document.getElementById('render-delete-light').addEventListener('click', () => {
      this.setup.removeLight();
      this.inspector.show('light');
    });
    const lightName = document.getElementById('render-light-name');
    const renameLight = () => {
      const light = this.setup.selected;
      if(!this.setup.lights.includes(light)) return;
      const name = lightName.value.trim();
      if(!name || this.setup.lights.some((other) => light !== other && other.name === name)) {
        notices.add('render.source', 'render.light-conflict', 'error');
      } else if(light.name !== name) {
        light.name = name;
        this.setup.guides.dirty = true;
        app.ui.history.commitNow();
        this.tree.sync();
      }
      lightName.value = light.name;
    };
    lightName.addEventListener('change', renameLight);
    lightName.addEventListener('keydown', (event) => {
      if(event.key === 'Enter') renameLight();
    });
    for(const key of ['enabled', 'color', 'intensity', 'width', 'height']) {
      const input = document.getElementById('render-' + key);
      const apply = () => {
        const light = this.setup.selected;
        if(!this.setup.active || !this.setup.lights.includes(light)) return;
        if(key === 'enabled') light.enabled = input.checked;
        else if(key === 'color') light.color = input.value;
        else {
          if(input.validity.valid && Number.isFinite(input.valueAsNumber) && (key === 'intensity' || input.valueAsNumber > 0)) {
            light[key] = input.valueAsNumber;
          }
          input.value = light[key];
        }
        this.setup.commitLight();
        if(key === 'enabled') this.tree.sync();
      };
      input.addEventListener('change', apply);
      input.addEventListener('keydown', (event) => {
        if(event.key === 'Enter' && input.type === 'number') apply();
      });
      registerInputReset([input.id], () => {
        if(key === 'enabled') input.checked = true;
        else if(key === 'width' || key === 'height') input.value = Number((this.setup.span * (key === 'width' ? 0.5 : 0.3)).toPrecision(6));
        else input.value = input.defaultValue;
        apply();
      });
    }
    const recall = () => {
      if(this.cameraName) this.cameras.recall(this.cameraName);
      else this.setup.select(null);
    };
    document.getElementById('render-recall').addEventListener('click', recall);
    document.getElementById('render-add').addEventListener('click', () => {
      if(this.setup.job) return;
      this.setOpen(true);
      const names = new Set(this.cameras.items.map((item) => item.name));
      let name = this.name.value.trim();
      if(!name || name === this.cameraName) {
        let index = 1;
        do {
          name = t('render.camera') + ' ' + index++;
        } while(names.has(name));
      }
      if(!this.cameras.save(name)) notices.add('render.camera', 'render.conflict', 'error');
    });
    document.getElementById('render-update').addEventListener('click', () => {
      if(!this.cameras.save(this.name.value, this.cameraName)) notices.add('render.camera', 'render.conflict', 'error');
    });
    document.getElementById('render-delete').addEventListener('click', () => this.cameras.remove(this.cameraName));
    document.getElementById('render-projection').addEventListener('change', (event) => {
      if(this.setup.lens) {
        this.setup.lens.projection = event.target.value;
        this.setup.guides.dirty = true;
      } else app.ui.settings.themeUi.applyCameraMode(event.target.value, false);
      this.syncSettings();
    });
    document.getElementById('render-resolution').addEventListener('change', (event) => {
      view.resolution = event.target.value;
      this.inspector.sync();
      view.resize(view.design.clientWidth, view.design.clientHeight, app.scene.renderer.getPixelRatio());
      this.setup.guides.dirty = true;
    });
    document.getElementById('render-engine').addEventListener('change', (event) => {
      view.stop();
      view.engine = event.target.value;
      app.scene.renderFrame();
      this.update();
    });
    this.tabs = [...document.querySelectorAll('.workspace-tabs button:enabled')];
    for(const tab of this.tabs) {
      tab.addEventListener('click', () => this.select(tab));
      tab.addEventListener('keydown', (event) => {
        if(!['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? this.tabs[0] : event.key === 'End' ? this.tabs.at(-1)
          : this.tabs[(this.tabs.indexOf(tab) + (event.key === 'ArrowLeft' ? -1 : 1) + this.tabs.length) % this.tabs.length];
        next.focus();
        this.select(next);
      });
    }
    this.toggle.addEventListener('click', () => this.setOpen(this.panel.hidden));
    document.getElementById('render-close').addEventListener('click', () => this.setOpen(false));
    document.getElementById('render-light').addEventListener('change', (event) => {
      view.light = event.target.value;
      view.dirty = true;
    });
    document.getElementById('render-floor').addEventListener('change', (event) => {
      view.floor = event.target.checked;
      this.inspector.sync();
      view.dirty = true;
    });
    for(const [id, property] of [['render-exposure', 'exposure'], ['render-samples', 'limit'], ['render-fov', 'fov']]) {
      const input = document.getElementById(id);
      const apply = () => {
        const owner = property === 'fov' ? this.setup.lens ?? app.scene.modules.core.perspectiveCamera : view;
        if(Number.isFinite(input.valueAsNumber) && input.validity.valid) owner[property] = input.valueAsNumber;
        input.value = String(owner[property]);
        if(property === 'fov') {
          owner.updateProjectionMatrix?.();
          this.setup.guides.dirty = true;
        }
        this.update();
      };
      input.addEventListener('change', apply);
      registerInputReset([id], () => {
        input.value = input.defaultValue;
        apply();
      });
      input.addEventListener('keydown', (event) => {
        if(event.key === 'Enter') apply();
      });
    }
    this.action.addEventListener('click', () => {
      if(!view.tracing || view.paused) this.showPreview(true);
      view.toggle();
      this.update();
    });
    this.stop.addEventListener('click', () => {
      if(this.setup.job) this.setup.job.cancel();
      else view.stop();
      app.scene.renderFrame();
      this.update();
    });
    this.save.addEventListener('click', () => this.exportImage());
    view.onChange = () => this.update();
    view.onError = (message) => notices.add('workspace.render', message, 'error');
    document.addEventListener('visibilitychange', () => {
      // Background browser tabs can suspend animation frames for minutes.
      if(!document.hidden && view.tracing) view.lastProgress = performance.now();
    });
    window.addEventListener('webvsp:language-change', () => {
      this.tree.sync();
      this.setup.guides.dirty = true;
      this.update();
    });
    this.syncCameras();
  }

  /**
   * Toggles the camera overlay without touching the editor controls or job.
   * @param {boolean} visible Show the camera image over the scene.
   * @returns {void}
   */
  showPreview(visible) {
    this.view.preview = visible;
    this.look.setAttribute('aria-pressed', String(visible));
    if(!visible) this.preview.setAttribute('aria-pressed', 'false');
    this.update();
  }

  /**
   * Mirrors a viewport pick while keeping the chosen camera available when
   * editing light properties.
   * @returns {void}
   */
  syncSetup() {
    const { selected, lights } = this.setup;
    const editing = lights.includes(selected);
    if(this.lastSelection !== selected && selected) {
      this.setOpen(true);
      this.inspector.show(editing ? 'light' : 'camera');
    }
    this.lastSelection = selected;
    this.inspector.sync();
    this.tree.sync();
    document.getElementById('render-emitter').hidden = !editing;
    document.getElementById('render-delete-light').disabled = !editing;
    if(editing) {
      document.getElementById('render-light-name').value = selected.name;
      document.getElementById('render-enabled').checked = selected.enabled;
      for(const key of ['color', 'intensity', 'width', 'height']) {
        document.getElementById('render-' + key).value = selected[key];
      }
    }
    this.update();
  }

  /**
   * Refreshes the saved list without applying a camera on project load or undo.
   * @param {string} [name] Selected camera after an explicit save or recall.
   * @returns {void}
   */
  syncCameras(name = '') {
    this.cameraName = name;
    this.name.value = name;
    for(const id of ['render-recall', 'render-update', 'render-delete']) {
      document.getElementById(id).disabled = !name;
    }
    this.syncSettings();
  }

  /**
   * Mirrors the live shot in the editor without dispatching synthetic input events.
   * @returns {void}
   */
  syncSettings() {
    const { core, camera } = this.app.scene.modules;
    const lens = this.setup.lens;
    const ortho = lens ? lens.projection === 'orthographic' : camera.getCamera().isOrthographicCamera;
    document.getElementById('render-projection').value = ortho ? 'orthographic' : 'perspective';
    document.getElementById('render-fov').disabled = !!ortho;
    document.getElementById('render-fov').value = lens?.fov ?? core.perspectiveCamera.fov;
    for(const property of ['light', 'exposure', 'engine', 'resolution']) {
      document.getElementById('render-' + property).value = this.view[property];
    }
    document.getElementById('render-floor').checked = this.view.floor;
    document.getElementById('render-samples').value = this.view.limit;
    this.inspector.sync();
    this.update();
  }

  /**
   * Changes only viewport presentation, retaining the selected component and camera.
   * @param {HTMLButtonElement} tab Enabled workspace tab.
   * @returns {void}
   */
  select(tab) {
    if(!this.tabs.includes(tab) || tab.getAttribute('aria-selected') === 'true') return;
    const render = tab.id === 'workspace-render';
    if(!render) {
      this.showPreview(false);
      this.setup.close();
    }
    for(const button of this.tabs) {
      button.tabIndex = button === tab ? 0 : -1;
      button.setAttribute('aria-selected', String(button === tab));
    }
    document.getElementById('viewport').setAttribute('aria-labelledby', tab.id);
    document.body.dataset.workspace = render ? 'render' : 'design';
    this.tree.setWorkspace(render);
    this.view.setActive(render);
    this.setOpen(render && (window.innerWidth >= 758 || this.tree.browser.classList.contains('hidden')));
    if(render) {
      this.setup.open(this.cameraName);
      this.inspector.show('camera');
    }
    this.app.scene.resize();
    if(render) this.syncSettings();
    // Design is already drawn by the next animation frame. Finish handling
    // the tab click before submitting any work to the shared GPU process.
    if(render) this.app.scene.renderFrame();
    this.update();
  }

  /**
   * Hides the panel independently of rendering so the whole image can be inspected.
   * @param {boolean} open Requested visibility.
   * @returns {void}
   */
  setOpen(open) {
    if(open === !this.panel.hidden) return;
    this.panel.hidden = !open;
    this.toggle.setAttribute('aria-expanded', String(open));
    if(this.setup.active) this.app.scene.resize();
  }

  /**
   * Shows completed samples and the available actions in the current language.
   * @returns {void}
   */
  update() {
    const view = this.view;
    if(!view.active) return;
    const progress = document.getElementById('render-progress');
    const available = !view.empty && !view.unavailable;
    const finished = view.finished;
    const job = this.setup.job;
    this.inspector.refresh();
    const preparing = view.status === 'preparing' || view.status === 'compiling';
    this.action.disabled = !available || finished || !!job;
    this.stop.hidden = !view.tracing && !job;
    this.tree.root.inert = !!job;
    this.action.textContent = t(!view.tracing ? 'render.start' : view.paused ? 'render.resume' : 'render.pause');
    this.save.disabled = view.empty || view.failed || !!job || !!this.saving;
    this.look.disabled = view.empty || view.failed;
    this.preview.hidden = !view.preview || view.empty || view.failed;
    progress.max = view.limit;
    if(preparing) progress.removeAttribute('value');
    else progress.value = finished ? view.limit : view.fraction;
    const time = Math.floor(view.elapsed / 60) + ':' + String(view.elapsed % 60).padStart(2, '0');
    const samples = view.samples + ' / ' + view.limit;
    const eta = view.remaining;
    const estimate = eta ? ' · ' + t('render.eta') + ' ' + Math.floor(eta / 60) + ':' + String(eta % 60).padStart(2, '0') : '';
    document.getElementById('render-count').textContent = !available || !view.tracing ? ''
      : preparing ? time : samples + ' · ' + time + estimate;
    const prefix = job ? Math.min(job.index + 1, job.total) + '/' + job.total + ' · ' : '';
    document.getElementById('render-state').textContent = prefix + t(view.status === 'preview' && !view.preview ? 'render.setup' : 'render.' + view.status);
  }

  /**
   * Waits for the requested worker image. DOM controls and design overlays
   * are never part of the capture.
   * @returns {Promise<void>}
   */
  async exportImage() {
    this.saving = true;
    this.update();
    try {
      this.app.scene.renderFrame();
      const blob = await this.view.capture();
      if(!blob) return;
      if(this.app.bridge.file) {
        const result = await this.app.bridge.file.exportPng(await blob.arrayBuffer());
        if(result?.error) throw new Error(result.error);
      } else {
        downloadBlob(blob, 'model.png', 'image/png');
      }
    } catch {
      this.notices.add('render.save', 'notice.export', 'error');
    } finally {
      this.saving = false;
      this.update();
    }
  }
}
