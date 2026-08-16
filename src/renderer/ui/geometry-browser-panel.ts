/**
 * @file WebVSP geometry browser panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { DisplayMode } from '../types.js';
import type { GeometryType } from '../geometry/geometry-types.js';
import { t } from '../i18n.js';
import {
  getAddableGeometryDefinitions,
  getGeometryDefinition,
  getGeometryDefinitions,
  getGeometryLabelKey,
  getGeometryMenuLabelKey
} from '../geometry/geometry-registry.js';

export type DisplayModeSetting = DisplayMode | 'inherit';

export interface GeometryNode {
  id: string;
  label: string;
  type: GeometryType;
  visible: boolean;
  displayMode: DisplayModeSetting;
  children: GeometryNode[];
}

export interface GeometryBrowserOptions {
  onAddGeometry?: (node: GeometryNode) => void;
  onSelect?: (node: GeometryNode) => void;
  onDelete?: (node: GeometryNode) => void;
  onRename?: (node: GeometryNode) => void;
  onToggleVisibility?: (node: GeometryNode, visible: boolean) => void;
  onStateChange?: () => void;
}

export interface GeometryState {
  root: GeometryNode;
  nextIndexByType: Record<GeometryType, number>;
  selectedId: string;
}

export type GeometryBrowser = {
  addGeometry: (type: GeometryType, parentId?: string, label?: string) => GeometryNode | null;
  removeGeometry: (id: string) => GeometryNode | null;
  renameGeometry: (id: string, label: string) => GeometryNode | null;
  setGeometryVisible: (id: string, visible: boolean) => GeometryNode | null;
  selectGeometry: (id: string) => GeometryNode | null;
  getGeometry: (id: string) => GeometryNode | null;
  getState: () => GeometryState;
};

const createNextIndexByType = (seed?: Partial<Record<GeometryType, number>>): Record<GeometryType, number> => {
  const nextIndex = {} as Record<GeometryType, number>;
  getGeometryDefinitions().forEach((def) => {
    const value = seed?.[def.type];
    nextIndex[def.type] = typeof value === 'number' && value > 0 ? value : 1;
  });
  return nextIndex;
};

const state = {
  root: {
    id: 'root',
    label: 'Vehicle',
    type: 'vehicle',
    visible: true,
    displayMode: 'inherit',
    children: []
  } as GeometryNode,
  nextIndexByType: createNextIndexByType(),
  selectedId: 'root',
  contextTargetId: 'root'
};

const defaultRootLabels = ['Vehicle', 'Vozilo', 'Возило', 'Vehicule', 'Vehiculo', 'Fahrzeug', 'Veicolo', 'Veiculo'];

function cloneGeomState(): GeometryState {
  return JSON.parse(
    JSON.stringify({
      root: state.root,
      nextIndexByType: state.nextIndexByType,
      selectedId: state.selectedId
    })
  );
}

let renameNodeTarget: GeometryNode | null = null;
let renameOptions: GeometryBrowserOptions | null = null;
let renameContainer: HTMLElement | null = null;

function openRenameDialog(node: GeometryNode) {
  const dialog = document.getElementById('rename-dialog');
  const input = document.getElementById('rename-input') as HTMLInputElement | null;
  if(!dialog || !input) {
    return;
  }
  renameNodeTarget = node;
  input.value = node.label;
  dialog.classList.add('open');
  input.focus();
  input.select();
}

function closeRenameDialog() {
  const dialog = document.getElementById('rename-dialog');
  if(dialog) {
    dialog.classList.remove('open');
  }
  renameNodeTarget = null;
}

function confirmRename() {
  const input = document.getElementById('rename-input') as HTMLInputElement | null;
  if(!renameNodeTarget || !input) {
    closeRenameDialog();
    return;
  }
  const nextLabel = input.value.trim();
  if(nextLabel.length > 0) {
    renameNodeTarget.label = nextLabel;
    renameOptions?.onRename?.(renameNodeTarget);
    renameOptions?.onStateChange?.();
  }
  if(renameContainer && renameOptions) {
    renderTree(renameContainer, renameOptions);
  }
  closeRenameDialog();
}

export function updateGeometryLabel(id: string, label: string) {
  const node = findNode(state.root, id);
  if(!node) {
    return;
  }
  node.label = label;
  renameOptions?.onRename?.(node);
  if(renameContainer && renameOptions) {
    renderTree(renameContainer, renameOptions);
  }
}

function findNode(node: GeometryNode, id: string): GeometryNode | undefined {
  if(node.id === id) {
    return node;
  }
  for(const child of node.children) {
    const found = findNode(child, id);
    if(found) {
      return found;
    }
  }
  return undefined;
}

export function getGeometryNode(id: string): GeometryNode | null {
  return findNode(state.root, id) ?? null;
}

function findParent(node: GeometryNode, id: string): GeometryNode | undefined {
  for(const child of node.children) {
    if(child.id === id) {
      return node;
    }
    const found = findParent(child, id);
    if(found) {
      return found;
    }
  }
  return undefined;
}

const buildGeometryLabel = (type: GeometryType, nextIndex: number, labelOverride?: string) => {
  const trimmed = labelOverride?.trim();
  if(trimmed) {
    return trimmed;
  }
  const labelKey = getGeometryLabelKey(type);
  return `${t(labelKey)} ${nextIndex}`;
};

const addGeometry = (type: GeometryType, parentId: string, labelOverride?: string, allowNonAddable = false) => {
  const definition = getGeometryDefinition(type);
  if(!definition || (!definition.addable && !allowNonAddable)) {
    return null;
  }
  const parent = findNode(state.root, parentId) ?? state.root;
  const nextIndex = state.nextIndexByType[type] ?? 1;
  const node: GeometryNode = {
    id: `${type}-${nextIndex}`,
    label: buildGeometryLabel(type, nextIndex, labelOverride),
    type,
    visible: true,
    displayMode: 'inherit',
    children: []
  };
  state.nextIndexByType[type] = nextIndex + 1;
  parent.children.push(node);
  state.selectedId = node.id;
  return node;
};

export function addExternalGeometry(label?: string) {
  const node = addGeometry('external', 'root', label, true);
  if(!node) {
    return null;
  }
  if(renameOptions) {
    renameOptions.onAddGeometry?.(node);
    renameOptions.onStateChange?.();
  }
  if(renameContainer && renameOptions) {
    renderTree(renameContainer, renameOptions);
  }
  return node;
}

function removeNode(id: string) {
  if(id === 'root') {
    return;
  }
  const parent = findParent(state.root, id);
  if(!parent) {
    return;
  }
  const node = findNode(state.root, id);
  parent.children = parent.children.filter((child) => child.id !== id);
  state.selectedId = 'root';
  return node;
}

function renameNode(id: string) {
  const node = findNode(state.root, id);
  if(!node) {
    return;
  }
  openRenameDialog(node);
  return node;
}

const setRootVisibility = (visible: boolean) => {
  const apply = (node: GeometryNode) => {
    node.visible = visible;
    node.children.forEach(apply);
  };
  apply(state.root);
};

function renderTree(container: HTMLElement, options: GeometryBrowserOptions) {
  container.innerHTML = '';

  const renderNode = (node: GeometryNode, parentEl: HTMLElement) => {
    const item = document.createElement('li');
    item.dataset.id = node.id;
    item.className = 'tree-item';
    if(node.id === state.selectedId) {
      item.classList.add('selected');
    }

    const visibilityBtn = document.createElement('button');
    visibilityBtn.className = 'tree-visibility';
    visibilityBtn.type = 'button';
    visibilityBtn.dataset.visible = node.visible ? 'true' : 'false';
    const visibilityLabel = node.visible ? t('toggle.hide') : t('toggle.show');
    visibilityBtn.setAttribute('aria-label', visibilityLabel);
    visibilityBtn.title = visibilityLabel;
    visibilityBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      const nextVisible = !node.visible;
      if(node.type === 'vehicle') {
        setRootVisibility(nextVisible);
        const toToggle: GeometryNode[] = [];
        const walk = (current: GeometryNode) => {
          if(current.type !== 'vehicle') {
            toToggle.push(current);
          }
          current.children.forEach(walk);
        };
        walk(node);
        toToggle.forEach((child) => options.onToggleVisibility?.(child, nextVisible));
      } else {
        node.visible = nextVisible;
        options.onToggleVisibility?.(node, nextVisible);
      }
      options.onStateChange?.();
      renderTree(container, options);
    });
    item.appendChild(visibilityBtn);

    const label = document.createElement('span');
    label.className = 'tree-label';
    label.textContent = node.label;
    item.appendChild(label);

    item.addEventListener('click', () => {
      state.selectedId = node.id;
      renderTree(container, options);
      options.onSelect?.(node);
    });

    item.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      state.contextTargetId = node.id;
      state.selectedId = node.id;
      renderTree(container, options);
      options.onSelect?.(node);
      showMenu(event.clientX, event.clientY);
    });

    parentEl.appendChild(item);

    if(node.children.length > 0) {
      const list = document.createElement('ul');
      list.className = 'tree-list';
      parentEl.appendChild(list);
      for(const child of node.children) {
        renderNode(child, list);
      }
    }
  };

  renderNode(state.root, container);
}

export function getGeometryState(): GeometryState {
  return cloneGeomState();
}

export function getGeometryNodes(): GeometryNode[] {
  const nodes: GeometryNode[] = [];
  const walk = (node: GeometryNode) => {
    if(node.type !== 'vehicle') {
      nodes.push(node);
    }
    node.children.forEach(walk);
  };
  walk(state.root);
  return nodes;
}

export function getEffectiveDisplayMode(id: string, fallback: DisplayMode): DisplayMode {
  if(state.root.displayMode !== 'inherit') {
    return state.root.displayMode;
  }
  let current: GeometryNode | undefined | null = findNode(state.root, id);
  while(current) {
    if(current.displayMode !== 'inherit') {
      return current.displayMode;
    }
    current = findParent(state.root, current.id);
  }
  return fallback;
}

export function setGeometryState(next: GeometryState) {
  state.root = next.root;
  state.nextIndexByType = createNextIndexByType(next.nextIndexByType);
  const ensureVisibility = (node: GeometryNode) => {
    if(node.visible === undefined) {
      node.visible = true;
    }
    if(!node.displayMode) {
      node.displayMode = 'inherit';
    }
    node.children.forEach(ensureVisibility);
  };
  ensureVisibility(state.root);
  state.selectedId = findNode(state.root, next.selectedId) ? next.selectedId : 'root';
  state.contextTargetId = state.selectedId;
  if(renameContainer && renameOptions) {
    renderTree(renameContainer, renameOptions);
  }
}

export function setGeometrySelection(id: string, options?: { notify?: boolean }) {
  const node = findNode(state.root, id);
  if(!node) {
    return;
  }
  state.selectedId = node.id;
  state.contextTargetId = node.id;
  if(renameContainer && renameOptions) {
    renderTree(renameContainer, renameOptions);
  }
  if(options?.notify ?? true) {
    renameOptions?.onSelect?.(node);
  }
}

export function selectGeometryNode(id: string) {
  setGeometrySelection(id);
}

function showMenu(x: number, y: number) {
  const menu = document.getElementById('geom-menu');
  if(!menu) {
    return;
  }
  menu.style.display = 'block';
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}

function hideMenu() {
  const menu = document.getElementById('geom-menu');
  if(menu) {
    menu.style.display = 'none';
  }
}

export function initGeometryBrowser(options: GeometryBrowserOptions = {}) {
  const treeEl = document.getElementById('geom-tree');
  renameOptions = options;
  renameContainer = treeEl;

  const browser: GeometryBrowser = {
    addGeometry: (type, parentId = 'root', label) => {
      const node = addGeometry(type, parentId, label);
      if(!node) {
        return null;
      }
      options.onAddGeometry?.(node);
      options.onStateChange?.();
      if(treeEl) {
        renderTree(treeEl, options);
      }
      return node;
    },
    removeGeometry: (id) => {
      const node = removeNode(id) ?? null;
      if(!node) {
        return null;
      }
      options.onDelete?.(node);
      options.onStateChange?.();
      if(treeEl) {
        renderTree(treeEl, options);
      }
      return node;
    },
    renameGeometry: (id, label) => {
      const node = findNode(state.root, id) ?? null;
      const nextLabel = label.trim();
      if(!node || !nextLabel) {
        return null;
      }
      node.label = nextLabel;
      options.onRename?.(node);
      options.onStateChange?.();
      if(treeEl) {
        renderTree(treeEl, options);
      }
      return node;
    },
    setGeometryVisible: (id, visible) => {
      const node = findNode(state.root, id) ?? null;
      if(!node) {
        return null;
      }
      if(node.type === 'vehicle') {
        setRootVisibility(visible);
        getGeometryNodes().forEach((child) => options.onToggleVisibility?.(child, visible));
      } else {
        node.visible = visible;
        options.onToggleVisibility?.(node, visible);
      }
      options.onStateChange?.();
      if(treeEl) {
        renderTree(treeEl, options);
      }
      return node;
    },
    selectGeometry: (id) => {
      const node = findNode(state.root, id) ?? null;
      if(!node) {
        return null;
      }
      setGeometrySelection(id);
      return node;
    },
    getGeometry: (id) => getGeometryNode(id),
    getState: () => getGeometryState()
  };

  if(!treeEl) {
    return browser;
  }

  const addTypeSelect = document.getElementById('add-geometry-type') as HTMLSelectElement | null;
  const refreshAddGeometryOptions = () => {
    if(!addTypeSelect) {
      return;
    }
    const selected = addTypeSelect.value;
    addTypeSelect.innerHTML = '';
    const definitions = getAddableGeometryDefinitions();
    definitions.forEach((def) => {
      const option = document.createElement('option');
      const labelKey = getGeometryMenuLabelKey(def.type);
      option.value = def.type;
      option.setAttribute('data-i18n', labelKey);
      option.textContent = t(labelKey);
      addTypeSelect.appendChild(option);
    });
    const nextSelection = definitions.find((def) => def.type === selected)?.type ?? definitions[0]?.type;
    if(nextSelection) {
      addTypeSelect.value = nextSelection;
    }
  };

  refreshAddGeometryOptions();

  if(defaultRootLabels.includes(state.root.label)) {
    state.root.label = t('geom.vehicle');
  }
  window.addEventListener('webvsp:language-change', () => {
    if(defaultRootLabels.includes(state.root.label)) {
      state.root.label = t('geom.vehicle');
      renderTree(treeEl, options);
    }
    refreshAddGeometryOptions();
  });

  document.getElementById('rename-confirm')?.addEventListener('click', () => {
    confirmRename();
  });
  document.getElementById('rename-cancel')?.addEventListener('click', () => {
    closeRenameDialog();
  });
  document.getElementById('rename-input')?.addEventListener('keydown', (event) => {
    if(event.key === 'Enter') {
      confirmRename();
    }
    if(event.key === 'Escape') {
      closeRenameDialog();
    }
  });

  const addButton = document.getElementById('add-geometry');
  addButton?.addEventListener('click', () => {
    const selectedType = (addTypeSelect?.value ?? '') as GeometryType;
    const definition = getGeometryDefinition(selectedType);
    if(!definition || !definition.addable) {
      return;
    }
    browser.addGeometry(selectedType);
  });

  document.getElementById('menu-rename')?.addEventListener('click', () => {
    renameNode(state.contextTargetId);
    renderTree(treeEl, options);
    hideMenu();
  });

  document.getElementById('menu-delete')?.addEventListener('click', () => {
    browser.removeGeometry(state.contextTargetId);
    hideMenu();
  });

  document.addEventListener('click', () => {
    hideMenu();
  });

  document.addEventListener('keydown', (event) => {
    if(event.key === 'Escape') {
      hideMenu();
    }
  });

  renderTree(treeEl, options);
  return browser;
}
