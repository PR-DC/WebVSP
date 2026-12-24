/**
 * @file WebVSP geometry browser panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').DisplayMode} DisplayMode */
/** @typedef {import('../geometry/geometry-types.js').GeometryType} GeometryType */
import { t } from '../i18n.js';
import { primitiveShapes } from '../geometry/geometry-primitives.js';
import {
  getAddableGeometryDefinitions,
  getGeometryDefinition,
  getGeometryDefinitions,
  getGeometryLabelKey,
  getGeometryMenuLabelKey
} from '../geometry/geometry-registry.js';

/**
 * A node’s rendering override. Inherit uses the nearest ancestor override or the project display mode.
 * @typedef {DisplayMode | 'inherit'} DisplayModeSetting
 */

/**
 * A node in the project hierarchy. Component IDs link these nodes to the geometries map.
 * @typedef {object} GeometryNode
 * @property {string} id Unique non-empty node identifier. Reserve root for the top-level vehicle.
 * @jsonConstraint id {"minLength":1}
 * @property {string} label User-facing name displayed in the geometry browser.
 * @property {GeometryType} type Geometry kind that determines the matching parameter block.
 * @property {boolean} visible Whether the component is drawn in the viewport.
 * @property {DisplayModeSetting} [displayMode] Node override or inherit. Omission is treated as inherit.
 * @property {GeometryNode[]} children Child nodes in the saved order.
 */

/**
 * @typedef {object} GeometryBrowserOptions
 * @property {(node: GeometryNode) => void} [onAddGeometry]
 * @property {(node: GeometryNode, shape: GeometryType) => boolean} [onChangePrimitive] Updates the design and mesh before the tree changes.
 * @property {(node: GeometryNode) => void} [onSelect]
 * @property {(node: GeometryNode) => void} [onDelete]
 * @property {(node: GeometryNode) => void} [onRename]
 * @property {(node: GeometryNode, visible: boolean) => void} [onToggleVisibility]
 * @property {() => void} [onStateChange]
 */

/**
 * Project geometry tree with saved editor selection and component numbering.
 * @typedef {object} GeometryState
 * @property {GeometryNode} root The single vehicle root, with ID root and type vehicle.
 * @property {Record<GeometryType, number>} [nextIndexByType] Per-kind next default label number. Omit to let WebVSP initialize the counters to 1.
 * @property {string} [selectedId] ID of the selected node. Omit to select the root.
 */

/**
 * @typedef {object} GeometryBrowser
 * @property {(type: GeometryType, parentId?: string, label?: string) => GeometryNode | null} addGeometry
 * @property {(id: string, shape: GeometryType) => boolean} setPrimitiveShape
 * @property {(id: string) => GeometryNode | null} removeGeometry
 * @property {(id: string, label: string) => GeometryNode | null} renameGeometry
 * @property {(id: string, visible: boolean) => GeometryNode | null} setGeometryVisible
 * @property {(id: string) => GeometryNode | null} selectGeometry
 * @property {(id: string) => GeometryNode | null} getGeometry
 * @property {() => GeometryState} getState
 */

/**
 * @param {Partial<Record<GeometryType, number>>} [seed]
 * @returns {Record<GeometryType, number>}
 */
const createNextIndexByType = (seed) => {
  const nextIndex = {};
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
  },
  nextIndexByType: createNextIndexByType(),
  selectedId: 'root',
  contextTargetId: 'root'
};

const defaultRootLabels = ['Vehicle', 'Vozilo', 'Возило', 'Vehicule', 'Vehiculo', 'Fahrzeug', 'Veicolo', 'Veiculo'];

/**
 * @returns {GeometryState}
 */
function cloneGeomState() {
  return JSON.parse(
    JSON.stringify({
      root: state.root,
      nextIndexByType: state.nextIndexByType,
      selectedId: state.selectedId
    })
  );
}

/**
 * @type {GeometryNode | null}
 */
let renameNodeTarget = null;
/**
 * @type {GeometryBrowserOptions | null}
 */
let renameOptions = null;
/**
 * @type {HTMLElement | null}
 */
let renameContainer = null;

/**
 * @param {GeometryNode} node
 */
function openRenameDialog(node) {
  const dialog = document.getElementById('rename-dialog');
  const input = document.getElementById('rename-input');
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
  const input = document.getElementById('rename-input');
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

/**
 * @param {string} id
 * @param {string} label
 */
export function updateGeometryLabel(id, label) {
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

/**
 * @param {GeometryNode} node
 * @param {string} id
 * @returns {GeometryNode | undefined}
 */
function findNode(node, id) {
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

/**
 * @param {string} id
 * @returns {GeometryNode | null}
 */
export function getGeometryNode(id) {
  return findNode(state.root, id) ?? null;
}

/**
 * @param {GeometryNode} node
 * @param {string} id
 * @returns {GeometryNode | undefined}
 */
function findParent(node, id) {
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

/**
 * @param {GeometryType} type
 * @param {number} nextIndex
 * @param {string} [labelOverride]
 */
const buildGeometryLabel = (type, nextIndex, labelOverride) => {
  const trimmed = labelOverride?.trim();
  if(trimmed) {
    return trimmed;
  }
  const labelKey = getGeometryLabelKey(type);
  return `${t(labelKey)} ${nextIndex}`;
};

/**
 * @param {GeometryType} type
 * @param {string} parentId
 * @param {string} [labelOverride]
 */
const addGeometry = (type, parentId, labelOverride, allowNonAddable = false) => {
  const definition = getGeometryDefinition(type);
  if(!definition || (!definition.addable && !allowNonAddable)) {
    return null;
  }
  const parent = findNode(state.root, parentId) ?? state.root;
  const nextIndex = state.nextIndexByType[type] ?? 1;
  /**
   * @type {GeometryNode}
   */
  const node = {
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

/**
 * @param {string} [label]
 */
export function addExternalGeometry(label) {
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

/**
 * @param {string} id
 */
function removeNode(id) {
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

/**
 * @param {string} id
 */
function renameNode(id) {
  const node = findNode(state.root, id);
  if(!node) {
    return;
  }
  openRenameDialog(node);
  return node;
}

/**
 * @param {boolean} visible
 */
const setRootVisibility = (visible) => {
  /**
   * @param {GeometryNode} node
   */
  const apply = (node) => {
    node.visible = visible;
    node.children.forEach(apply);
  };
  apply(state.root);
};

/**
 * @param {HTMLElement} container
 * @param {GeometryBrowserOptions} options
 */
function renderTree(container, options) {
  container.innerHTML = '';

  /**
   * @param {GeometryNode} node
   * @param {HTMLElement} parentEl
   */
  const renderNode = (node, parentEl) => {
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
        /**
         * @type {GeometryNode[]}
         */
        const toToggle = [];
        /**
         * @param {GeometryNode} current
         */
        const walk = (current) => {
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

/**
 * @returns {GeometryState}
 */
export function getGeometryState() {
  return cloneGeomState();
}

/**
 * @returns {GeometryNode[]}
 */
export function getGeometryNodes() {
  /**
   * @type {GeometryNode[]}
   */
  const nodes = [];
  /**
   * @param {GeometryNode} node
   */
  const walk = (node) => {
    if(node.type !== 'vehicle') {
      nodes.push(node);
    }
    node.children.forEach(walk);
  };
  walk(state.root);
  return nodes;
}

/**
 * @param {string} id
 * @param {DisplayMode} fallback
 * @returns {DisplayMode}
 */
export function getEffectiveDisplayMode(id, fallback) {
  if(state.root.displayMode !== 'inherit') {
    return state.root.displayMode;
  }
  /**
   * @type {GeometryNode | undefined | null}
   */
  let current = findNode(state.root, id);
  while(current) {
    if(current.displayMode !== 'inherit') {
      return current.displayMode;
    }
    current = findParent(state.root, current.id);
  }
  return fallback;
}

/**
 * @param {GeometryState} next
 */
export function setGeometryState(next) {
  state.root = next.root;
  state.nextIndexByType = createNextIndexByType(next.nextIndexByType);
  /**
   * @param {GeometryNode} node
   */
  const ensureVisibility = (node) => {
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

/**
 * @param {string} id
 * @param {{ notify?: boolean }} [options]
 */
export function setGeometrySelection(id, options) {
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

/**
 * @param {string} id
 */
export function selectGeometryNode(id) {
  setGeometrySelection(id);
}

/**
 * @param {number} x
 * @param {number} y
 */
function showMenu(x, y) {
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

/**
 * @param {GeometryBrowserOptions} [options]
 */
export function initGeometryBrowser(options = {}) {
  const treeEl = document.getElementById('geom-tree');
  renameOptions = options;
  renameContainer = treeEl;

  /**
   * @type {GeometryBrowser}
   */
  const browser = {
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
    setPrimitiveShape: (id, shape) => {
      const node = getGeometryNode(id);
      if(!node || node.type === shape || !primitiveShapes.includes(node.type) || !primitiveShapes.includes(shape)
        || !options.onChangePrimitive?.(node, shape)) {
        return false;
      }
      // Keep custom part names and the original ID, which other commands may reference.
      const suffix = Number(node.label.split(' ').at(-1));
      if(Number.isInteger(suffix) && suffix > 0 && node.label === buildGeometryLabel(node.type, suffix)) {
        node.label = buildGeometryLabel(shape, state.nextIndexByType[shape]++);
      }
      node.type = shape;
      options.onRename?.(node);
      if(state.selectedId === id) {
        options.onSelect?.(node);
      }
      if(treeEl) {
        renderTree(treeEl, options);
      }
      options.onStateChange?.();
      return true;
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

  const addTypeSelect = document.getElementById('add-geometry-type');
  const addShapeSelect = document.getElementById('add-primitive-shape');
  const designShapeSelect = document.getElementById('design-primitive-shape');
  // The menu groups the shapes. A saved node always uses its concrete type.
  const menuTypes = new Set(getAddableGeometryDefinitions().map(({ type }) =>
    primitiveShapes.includes(type) ? 'primitive' : type));
  /**
   * @param {HTMLSelectElement} select Geometry or shape picker.
   * @param {Iterable<string>} types Ordered options.
   */
  const fillOptions = (select, types) => {
    select.replaceChildren();
    for(const type of types) {
      const key = type === 'primitive' ? 'geom.type.primitive' : getGeometryMenuLabelKey(type);
      const option = new Option(t(key), type);
      option.dataset.i18n = key;
      select.add(option);
    }
  };
  fillOptions(addTypeSelect, menuTypes);
  fillOptions(addShapeSelect, primitiveShapes);
  fillOptions(designShapeSelect, primitiveShapes);
  addTypeSelect.addEventListener('change', () => {
    addShapeSelect.hidden = addTypeSelect.value !== 'primitive';
  });

  if(defaultRootLabels.includes(state.root.label)) {
    state.root.label = t('geom.vehicle');
  }
  window.addEventListener('webvsp:language-change', () => {
    if(defaultRootLabels.includes(state.root.label)) {
      state.root.label = t('geom.vehicle');
      renderTree(treeEl, options);
    }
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
    browser.addGeometry(addTypeSelect.value === 'primitive' ? addShapeSelect.value : addTypeSelect.value);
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
