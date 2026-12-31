/**
 * @file Camera and light groups in the Scene tree.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { createTreeRow, createTreeEye } from './geometry-browser-panel.js';

/**
 * Presents project cameras and lights without creating geometry nodes or
 * changing the geometry selection restored on return to Design.
 */
export class WEBVSP_RENDER_TREE {

  /**
   * Connects the shared tree panel to the active scene.
   * @param {import('./workspaces.js').WEBVSP_WORKSPACES} workspace Render inspector and scene.
   */
  constructor(workspace) {
    this.workspace = workspace;
    this.setup = workspace.setup;
    this.root = document.getElementById('render-tree');
    this.camera = document.getElementById('render-camera');
    this.light = document.getElementById('render-source');
    this.browser = document.getElementById('geom-browser');
    // Showing or hiding the tree changes the width available to the observer.
    this.observer = new ResizeObserver(() => {
      if(this.setup.active) this.setup.scene.resize();
    });
    this.observer.observe(this.browser);
  }

  /**
   * Names the shared browser for its current contents. Keep the translation
   * attributes in sync so changing languages retains the workspace title.
   * @param {boolean} render Whether the browser is showing cameras and lights.
   * @returns {void}
   */
  setWorkspace(render) {
    const title = this.browser.querySelector('.geom-header span');
    const button = document.querySelector('.sidebar-button[data-panel="geom"]');
    title.dataset.i18n = render ? 'panel.scene' : 'panel.geomBrowser';
    title.textContent = t(title.dataset.i18n);
    button.dataset.i18nAriaLabel = render ? 'panel.scene' : 'sidebar.geom';
    button.setAttribute('aria-label', t(button.dataset.i18nAriaLabel));
  }

  /**
   * Refreshes the active camera separately from the selected transform.
   * Editing a light leaves the output camera marked in the camera group.
   * @returns {void}
   */
  sync() {
    const { cameras, lights, shot, selected } = this.setup;
    const focus = this.root.contains(document.activeElement) ? document.activeElement : null;
    const previous = focus?.closest('.tree-item');
    const eye = focus?.classList.contains('tree-visibility');
    this.camera.replaceChildren(...[null, ...cameras.items].map((camera) => this.row(camera, camera === shot)));
    this.light.replaceChildren(...lights.map((light) => this.row(light, false)));
    if(previous) {
      const rows = (previous.dataset.help === 'render-camera' ? this.camera : this.light).children;
      const row = [...rows].find((item) => item.dataset.name === previous.dataset.name);
      row?.querySelector(eye ? '.tree-visibility' : '.render-select')?.focus({ preventScroll: true });
    }
    if(this.last !== selected) {
      this.last = selected;
      this.root.querySelector('.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  /**
   * Uses the same row and eye as geometry. Selecting a light aims the
   * inspector and shared gizmo at it without changing the rendered shot.
   * @param {import('../types.js').RenderCamera|import('../types.js').RenderLight|null} record Null follows the editor.
   * @param {boolean} active Whether this camera supplies the output.
   * @returns {HTMLLIElement} Keyboard and pointer accessible row.
   */
  row(record, active) {
    const light = this.setup.lights.includes(record);
    const selected = record === this.setup.selected;
    const name = record?.name ?? t('render.current');
    const { item, label } = createTreeRow(name, selected);
    item.dataset.name = record?.name ?? '';
    item.dataset.help = light ? 'render-source' : 'render-camera';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'render-select';
    button.dataset.help = item.dataset.help;
    button.setAttribute('aria-pressed', String(selected));
    button.title = name;
    if(light) {
      const eye = createTreeEye(record.enabled);
      eye.dataset.help = 'render-enabled';
      eye.addEventListener('click', (event) => {
        event.stopPropagation();
        if(this.setup.job) return;
        record.enabled = !record.enabled;
        this.setup.commitLight();
        this.workspace.syncSetup();
      });
      item.append(eye);
    } else {
      const icon = this.workspace.look.querySelector('svg').cloneNode(true);
      icon.dataset.help = 'render-camera';
      button.append(icon);
      if(active) button.setAttribute('aria-current', 'true');
    }
    button.append(label);
    item.append(button);
    item.addEventListener('click', () => {
      if(this.setup.job) return;
      this.workspace.setOpen(true);
      this.setup.select(record);
      if(record) this.setup.reveal(record);
      this.workspace.inspector.show(light ? 'light' : 'camera');
    });
    return item;
  }
}
