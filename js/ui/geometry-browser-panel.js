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
 * @property {boolean} [visibleBeforeBoolean] Previous visibility to restore when a Boolean releases this input. Newly linked inputs start hidden and can be shown independently.
 * @property {DisplayModeSetting} [displayMode] Node override or inherit. Omission is treated as inherit.
 * @property {GeometryNode[]} children Child nodes in the saved order. For Boolean components the first child is the target and the optional second child is the tool.
 */

/**
 * @typedef {object} GeometryBrowserOptions
 * @property {import('../geometry/geometry-booleans.js').WEBVSP_BOOLEANS} booleans Operation evaluator.
 * @property {(node: GeometryNode, pointMass?: boolean) => void} [onAddGeometry]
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
 * @property {(ids:string[], recipe:import('../types.js').BooleanParams & {density?: number}, id?:string) => GeometryNode} setBoolean Creates or edits an ordered construction.
 * @property {(id: string, shape: GeometryType) => boolean} setPrimitiveShape
 * @property {(id: string) => GeometryNode | null} removeGeometry
 * @property {(id: string, label: string) => GeometryNode | null} renameGeometry
 * @property {(id: string, visible: boolean) => GeometryNode | null} setGeometryVisible
 * @property {(id: string) => GeometryNode | null} selectGeometry
 * @property {(id: string) => GeometryNode | null} getGeometry
 * @property {() => GeometryState} getState
 */

/**
 * Manages component selection, hierarchy, naming and display state in the geometry tree.
 */
class WEBVSP_GEOMETRY_BROWSER_PANEL {

  /**
   * Initializes the next available component number for each geometry type.
   * @param {Partial<Record<GeometryType, number>>} [seed]
   * @returns {Record<GeometryType, number>}
   */
  static createNextIndexByType(seed) {
    const nextIndex = {};
    getGeometryDefinitions().forEach((def) => {
      const value = seed?.[def.type];
      nextIndex[def.type] = typeof value === 'number' && value > 0 ? value : 1;
    });
    return nextIndex;
  }

  /**
   * Creates an independent copy of the geometry state.
   * @returns {GeometryState}
   */
  static cloneGeomState() {
    return JSON.parse(
      JSON.stringify({
        root: state.root,
        nextIndexByType: state.nextIndexByType,
        selectedId: state.selectedId
      })
    );
  }

  /**
   * Opens the rename dialog.
   * @param {GeometryNode} node
   * @returns {void}
   */
  static openRenameDialog(node) {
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

  /**
   * Closes the rename dialog.
   * @returns {void}
   */
  static closeRenameDialog() {
    const dialog = document.getElementById('rename-dialog');
    if(dialog) {
      dialog.classList.remove('open');
    }
    renameNodeTarget = null;
  }

  /**
   * Applies the pending component name and refreshes the geometry tree.
   * @returns {void}
   */
  static confirmRename() {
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
   * Updates the geometry label.
   * @param {string} id
   * @param {string} label
   * @returns {void}
   */
  static updateGeometryLabel(id, label) {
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
   * Finds the node.
   * @param {GeometryNode} node
   * @param {string} id
   * @returns {GeometryNode | undefined}
   */
  static findNode(node, id) {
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
   * Returns the geometry node.
   * @param {string} id
   * @returns {GeometryNode | null}
   */
  static getGeometryNode(id) {
    return findNode(state.root, id) ?? null;
  }

  /**
   * Finds the parent.
   * @param {GeometryNode} node
   * @param {string} id
   * @returns {GeometryNode | undefined}
   */
  static findParent(node, id) {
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
   * Builds the geometry label.
   * @param {GeometryType} type
   * @param {number} nextIndex
   * @param {string} [labelOverride]
   * @returns {string}
   */
  static buildGeometryLabel(type, nextIndex, labelOverride) {
    const trimmed = labelOverride?.trim();
    if(trimmed) {
      return trimmed;
    }
    const labelKey = getGeometryLabelKey(type);
    return `${t(labelKey)} ${nextIndex}`;
  }

  /**
   * Adds the geometry.
   * @param {GeometryType} type
   * @param {string} parentId
   * @param {string} [labelOverride]
   * @param {boolean} [allowNonAddable=false]
   * @returns {GeometryNode | null}
   */
  static addGeometry(type, parentId, labelOverride, allowNonAddable = false) {
    const definition = getGeometryDefinition(type);
    if(!definition || (!definition.addable && !allowNonAddable)) {
      return null;
    }
    const parent = findNode(state.root, parentId) ?? state.root;
    if(parent.type === 'boolean') {
      return null;
    }
    let nextIndex = state.nextIndexByType[type] ?? 1;
    while(findNode(state.root, type + '-' + nextIndex)) {
      nextIndex += 1;
    }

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
  }

  /**
   * Adds the external geometry.
   * @param {string} [label]
   * @returns {GeometryNode | null}
   */
  static addExternalGeometry(label) {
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
   * Removes the node.
   * @param {string} id
   * @returns {GeometryNode | undefined}
   */
  static removeNode(id) {
    if(id === 'root') {
      return;
    }
    const parent = findParent(state.root, id);
    if(!parent) {
      return;
    }
    const node = findNode(state.root, id);
    if(parent.type === 'boolean') {
      return;
    }
    // Removing an operation releases its sources and preserves every nested recipe.
    parent.children.splice(parent.children.indexOf(node), 1, ...(node.type === 'boolean' ? node.children : []));
    state.selectedId = 'root';
    return node;
  }

  /**
   * Opens the rename dialog for the requested tree node.
   * @param {string} id
   * @returns {GeometryNode | undefined}
   */
  static renameNode(id) {
    const node = findNode(state.root, id);
    if(!node) {
      return;
    }
    openRenameDialog(node);
    return node;
  }

  /**
   * Sets the root visibility.
   * @param {boolean} visible
   * @returns {void}
   */
  static setRootVisibility(visible) {

    /**
     * @param {GeometryNode} node
     */
    const apply = (node) => {
      node.visible = visible;
      // Show the assembled model without also exposing its source geometry.
      if(node.type !== 'boolean' || !visible) node.children.forEach(apply);
    };
    apply(state.root);
  }

  /**
   * Creates the common Model row without coupling its label to a source of data.
   * @param {string} name Geometry, camera or light name.
   * @param {boolean} selected Whether the row is being edited.
   * @returns {{item:HTMLLIElement,label:HTMLSpanElement}} Row and its label.
   */
  static createTreeRow(name, selected) {
    const item = document.createElement('li');
    item.className = 'tree-item';
    item.classList.toggle('selected', selected);
    const label = document.createElement('span');
    label.className = 'tree-label';
    label.textContent = name;
    item.append(label);
    return { item, label };
  }

  /**
   * Builds the shared visibility button for a Model row.
   * @param {boolean} visible Whether this row is visible or enabled.
   * @returns {HTMLButtonElement} Eye button without click handlers.
   */
  static createTreeEye(visible) {
    const visibilityBtn = document.createElement('button');
    visibilityBtn.className = 'tree-visibility';
    visibilityBtn.type = 'button';
    visibilityBtn.dataset.visible = visible ? 'true' : 'false';
    const visibilityKey = visible ? 'toggle.hide' : 'toggle.show';
    visibilityBtn.dataset.i18nAriaLabel = visibilityKey;
    visibilityBtn.dataset.i18nTitle = visibilityKey;
    visibilityBtn.setAttribute('aria-label', t(visibilityKey));
    visibilityBtn.title = t(visibilityKey);
    return visibilityBtn;
  }

  /**
   * Renders the tree.
   * @param {HTMLElement} container
   * @param {GeometryBrowserOptions} options
   * @returns {void}
   */
  static renderTree(container, options) {
    container.innerHTML = '';

    /**
     * @param {GeometryNode} node
     * @param {HTMLElement} parentEl
     */
    const renderNode = (node, parentEl, input = false) => {
      const { item, label } = createTreeRow(node.label, node.id === state.selectedId);
      item.dataset.id = node.id;
      const visibilityBtn = createTreeEye(node.visible);
      visibilityBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        const nextVisible = !node.visible;
        if(node.type === 'vehicle') {
          setRootVisibility(nextVisible);
          getGeometryNodes().forEach((child) => options.onToggleVisibility?.(child, child.visible));
        } else {
          node.visible = nextVisible;
          options.onToggleVisibility?.(node, nextVisible);
        }
        options.onStateChange?.();
        renderTree(container, options);
      });
      item.prepend(visibilityBtn);
      const failure = options.booleans?.errors.get(node.id);
      if(failure) {
        label.title = t('boolean.' + failure);
        label.classList.add('invalid');
      }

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
        document.getElementById('menu-delete').disabled = input;
        showMenu(event.clientX, event.clientY);
      });

      parentEl.appendChild(item);

      if(node.children.length > 0) {
        const list = document.createElement('ul');
        list.className = 'tree-list';
        parentEl.appendChild(list);
        for(const child of node.children) {
          renderNode(child, list, node.type === 'boolean');
        }
      }
    };

    renderNode(state.root, container);
  }

  /**
   * Returns the geometry state.
   * @returns {GeometryState}
   */
  static getGeometryState() {
    return cloneGeomState();
  }

  /**
   * Returns the geometry nodes.
   * @returns {GeometryNode[]}
   */
  static getGeometryNodes() {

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
   * Returns the effective display mode.
   * @param {string} id
   * @param {DisplayMode} fallback
   * @returns {DisplayMode}
   */
  static getEffectiveDisplayMode(id, fallback) {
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
   * Sets the geometry state.
   * @param {GeometryState} next
   * @param {Record<string,import('../types.js').WvspGeometryData>} [geometries] Saved parameters for legacy operation names.
   * @returns {void}
   */
  static setGeometryState(next, geometries = {}) {
    state.root = structuredClone(next.root);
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
      if(node.type === 'boolean') {
        const recipe = geometries[node.id]?.boolean;
        const index = Number(node.id.split('-').at(-1));
        if(recipe && node.label === buildGeometryLabel('boolean', index)) {
          node.label = t('boolean.' + recipe.operation) + ' ' + index;
        }
        // Older trees saved the pre-operation state in visible and forced
        // all input meshes off. Keep the same initial view on first load.
        for(const child of node.children) {
          if(child.visibleBeforeBoolean === undefined) {
            child.visibleBeforeBoolean = child.visible ?? true;
            child.visible = false;
          }
        }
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
   * Sets the geometry selection.
   * @param {string} id
   * @param {{ notify?: boolean }} [options]
   * @returns {void}
   */
  static setGeometrySelection(id, options) {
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
   * Selects the geometry node.
   * @param {string} id
   * @returns {void}
   */
  static selectGeometryNode(id) {
    setGeometrySelection(id);
  }

  /**
   * Shows the menu.
   * @param {number} x
   * @param {number} y
   * @returns {void}
   */
  static showMenu(x, y) {
    const menu = document.getElementById('geom-menu');
    if(!menu) {
      return;
    }
    menu.style.display = 'block';
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
  }

  /**
   * Hides the menu.
   * @returns {void}
   */
  static hideMenu() {
    const menu = document.getElementById('geom-menu');
    if(menu) {
      menu.style.display = 'none';
    }
  }

  /**
   * Connects the geometry tree, context menu and component creation controls.
   * @param {GeometryBrowserOptions} [options]
   * @returns {GeometryBrowser}
   */
  static initGeometryBrowser(options = {}) {
    const treeEl = document.getElementById('geom-tree');
    renameOptions = options;
    renameContainer = treeEl;

    const restoreInput = (input) => {
      input.visible = input.visibleBeforeBoolean ?? true;
      delete input.visibleBeforeBoolean;
      options.onToggleVisibility?.(input, input.visible);
    };

    /**
     * @type {GeometryBrowser}
     */
    const browser = {
      addGeometry: (type, parentId = 'root', label) => {
        const pointMass = type === 'point-mass';
        const node = pointMass ? addGeometry('external', parentId, label ?? t('mass.pointMass'), true)
          : addGeometry(type, parentId, label);
        if(!node) {
          return null;
        }
        options.onAddGeometry?.(node, pointMass);
        options.onStateChange?.();
        if(treeEl) {
          renderTree(treeEl, options);
        }
        return node;
      },
      setBoolean: (ids, { density, ...recipe }, id) => {
        if(density !== undefined && (!Number.isFinite(density) || density < 0)) {
          throw new RangeError('density');
        }
        const current = id ? getGeometryNode(id) : null;
        const operands = ids.map(getGeometryNode);
        // Only roots and this operation's own children can be consumed.
        // An ancestor of the edit target would introduce a dependency cycle.
        if((id && current?.type !== 'boolean') || operands.some((node) => !node || node.type === 'vehicle'
          || (findParent(state.root, node.id)?.type !== 'vehicle' && !current?.children.includes(node))
          || (id && findNode(node, id)))) {
          throw new Error('inputs');
        }
        const data = options.booleans.evaluate(recipe, ids);
        options.onStateChange?.();
        const previous = options.booleans.settings(id)?.operation;
        const node = current ?? addGeometry('boolean', 'root', undefined, true);
        const suffix = Number(node.label.split(' ').at(-1));
        if(!current || (previous !== recipe.operation && Number.isInteger(suffix) && suffix > 0
          && node.label === t('boolean.' + previous) + ' ' + suffix)) {
          const prefix = t('boolean.' + recipe.operation) + ' ';
          const names = new Set(getGeometryNodes().map((item) => item.label));
          let index = 1;
          while(names.has(prefix + index)) index++;
          node.label = prefix + index;
        }
        const released = node.children.filter((child) => !operands.includes(child));
        released.forEach(restoreInput);
        for(const input of operands) {
          if(!node.children.includes(input)) {
            input.visibleBeforeBoolean = input.visible;
            input.visible = false;
          }
        }
        state.root.children = state.root.children.filter((child) => !operands.includes(child)).concat(released);
        node.children = operands;
        state.selectedId = node.id;
        options.booleans.install(node, recipe, data, density);
        options.onRename?.(node);
        options.onSelect?.(node);
        renderTree(treeEl, options);
        options.onStateChange?.();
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
        if(node.type === 'boolean') node.children.forEach(restoreInput);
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
          getGeometryNodes().forEach((child) => options.onToggleVisibility?.(child, child.visible));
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

    document.addEventListener('webvsp:boolean-status', () => renderTree(treeEl, options));
    // Keep one tab stop for the toolbar. Arrow keys move focus without
    // toggling the gizmo or changing the active inspector.
    const toolbar = document.querySelector('#geom-browser .model-tools');
    const buttons = [...toolbar.querySelectorAll('button')];
    toolbar.addEventListener('focusin', (event) => {
      for(const button of buttons) {
        button.tabIndex = button === event.target ? 0 : -1;
      }
    });
    toolbar.addEventListener('keydown', (event) => {
      const index = buttons.indexOf(event.target);
      if(index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
      const next = {
        ArrowRight: (index + 1) % buttons.length,
        ArrowLeft: (index + buttons.length - 1) % buttons.length,
        Home: 0,
        End: buttons.length - 1
      };
      if(Object.hasOwn(next, event.key)) {
        event.preventDefault();
        buttons[next[event.key]].focus();
      }
    });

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
    const point = new Option(t('mass.pointMass'), 'point-mass');
    point.dataset.i18n = 'mass.pointMass';
    addTypeSelect.add(point);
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

    document.addEventListener('click', (event) => {
      if(!event.target.closest('#help-button')) hideMenu();
    });

    document.addEventListener('keydown', (event) => {
      if(event.key === 'Escape') {
        hideMenu();
      }
    });

    renderTree(treeEl, options);
    return browser;
  }
}

const {
  createNextIndexByType,
  cloneGeomState,
  openRenameDialog,
  closeRenameDialog,
  confirmRename,
  findNode,
  findParent,
  buildGeometryLabel,
  addGeometry,
  removeNode,
  renameNode,
  setRootVisibility,
  renderTree,
  showMenu,
  hideMenu
} = WEBVSP_GEOMETRY_BROWSER_PANEL;

export const {
  createTreeRow,
  createTreeEye,
  updateGeometryLabel,
  getGeometryNode,
  addExternalGeometry,
  getGeometryState,
  getGeometryNodes,
  getEffectiveDisplayMode,
  setGeometryState,
  setGeometrySelection,
  selectGeometryNode,
  initGeometryBrowser
} = WEBVSP_GEOMETRY_BROWSER_PANEL;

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
