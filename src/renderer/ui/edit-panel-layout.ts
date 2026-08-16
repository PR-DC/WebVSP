/**
 * @file WebVSP edit panel layout module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import { storageKeys } from '../state.js';
import type { createScene } from '../scene/scene.js';
import type { GeometryType } from '../geometry/geometry-types.js';
import { getGeometryTabs } from '../geometry/geometry-registry.js';

type Scene = ReturnType<typeof createScene>;

export const createLayoutUI = (state: AppState, scene: Scene) => {
  const setupTabs = () => {
    const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.editor-tab'));
    const panels = Array.from(document.querySelectorAll<HTMLElement>('.tab-panel'));

    const activateTab = (target?: string | null) => {
      const resolved = target ?? 'gen';
      tabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === resolved));
      panels.forEach((panel) => {
        panel.classList.toggle('active', panel.dataset.panel === resolved);
      });
      document.body.dataset.activeEditorTab = resolved;
      document.dispatchEvent(new CustomEvent('editor-tab-change', { detail: resolved }));
    };

    const rememberTab = (tabId: string) => {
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

  const updateEditorTitle = (name: string) => {
    const title = document.getElementById('editor-title');
    if(title) {
      title.textContent = name;
    }
  };

  const setEditorOpen = (isOpen: boolean) => {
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

  const setEditorMode = (type: GeometryType) => {
    const allowed = getGeometryTabs(type);
    const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.editor-tab'));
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
    getTabsForType: (type: GeometryType) => getGeometryTabs(type)
  };
};
