/**
 * @file WebVSP edit panel layout module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { storageKeys } from '../state.js';

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */

/** @typedef {import('../geometry/geometry-types.js').GeometryType} GeometryType */
import { getGeometryTabs } from '../geometry/geometry-registry.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * Resolves visible parameter groups for the selected geometry and tab.
 */
class WEBVSP_EDIT_PANEL_LAYOUT {

  /**
   * Creates the layout UI.
   * @param {AppState} state
   * @param {Scene} scene
   * @returns {object}
   */
  static createLayoutUI(state, scene) {
    const setupTabs = () => {
      const tabs = Array.from(document.querySelectorAll('.editor-tab'));
      const panels = Array.from(document.querySelectorAll('.tab-panel'));

      /**
       * @param {string | null} [target]
       */
      const activateTab = (target) => {
        const resolved = target ?? 'gen';
        tabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === resolved));
        panels.forEach((panel) => {
          panel.classList.toggle('active', panel.dataset.panel === resolved);
        });
        document.body.dataset.activeEditorTab = resolved;
        document.dispatchEvent(new CustomEvent('editor-tab-change', { detail: resolved }));
      };

      /**
       * @param {string} tabId
       */
      const rememberTab = (tabId) => {
        if(!state.activeNodeId) {
          return;
        }
        state.lastTabByNode.set(state.activeNodeId, tabId);
        try {
          const obj = Object.fromEntries(state.lastTabByNode.entries());
          localStorage.setItem(storageKeys.tabState, JSON.stringify(obj));
        } catch {}
      };

      tabs.forEach((tab) => {
        tab.addEventListener('click', () => {
          const target = tab.dataset.tab;
          activateTab(target);
          if(target) {
            rememberTab(target);
          }
        });
      });

      return { activateTab };
    };

    const tabController = setupTabs();

    /**
     * @param {string} name
     */
    const updateEditorTitle = (name) => {
      const title = document.getElementById('editor-title');
      if(title) {
        title.textContent = name;
      }
    };

    /**
     * @param {boolean} isOpen
     */
    const setEditorOpen = (isOpen) => {
      const editor = document.getElementById('geom-editor');
      if(!editor) {
        return;
      }
      editor.classList.toggle('hidden', !isOpen);
      document.body.dataset.editorOpen = isOpen ? 'true' : 'false';
      document.dispatchEvent(new CustomEvent('editor-open-change', { detail: isOpen }));
      if(!isOpen && document.body) {
        document.body.dataset.activeEditorGeomType = '';
      }
      if(!isOpen) {
        scene.setSelection(null);
      }
    };

    /**
     * @param {GeometryType} type
     */
    const setEditorMode = (type) => {
      const allowed = getGeometryTabs(type);
      const tabs = Array.from(document.querySelectorAll('.editor-tab'));
      tabs.forEach((tab) => {
        const enable = allowed.includes(tab.dataset.tab ?? '');
        tab.style.display = enable ? '' : 'none';
      });
      const displayRow = document.getElementById('display-mode-row');
      if(displayRow) {
        displayRow.style.display = 'grid';
      }
      const active = document.body.dataset.activeEditorTab ?? 'gen';
      if(!allowed.includes(active)) {
        tabController.activateTab(allowed[0] ?? 'gen');
      }
    };

    return {
      tabController,
      updateEditorTitle,
      setEditorOpen,
      setEditorMode,
      getTabsForType: (type) => getGeometryTabs(type)
    };
  }
}

export const { createLayoutUI } = WEBVSP_EDIT_PANEL_LAYOUT;
