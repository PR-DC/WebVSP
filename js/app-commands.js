/**
 * @file WebVSP app commands module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_DOCUMENTATION } from './documentation.js';

/** @typedef {import('./types.js').CameraMode} CameraMode */

/** @typedef {import('./types.js').DisplayMode} DisplayMode */

/** @typedef {import('./types.js').ThemeName} ThemeName */

/** @typedef {import('./types.js').WvspFile} WvspFile */

/** @typedef {import('./geometry/geometry-types.js').GeometryType} GeometryType */

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * Stable control surface for debugging, automation, and AI clients.
 */
export class WEBVSP_APP_COMMANDS {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Initializes the command surface for an application instance.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Lists documented editor workflows without requiring an open model.
   * @returns {object[]} Tool IDs, names, summaries and applicable component types.
   */
  listTools() {
    return WEBVSP_DOCUMENTATION.listTools();
  }

  /**
   * Explains a workflow, its controls, commands, usage and related tools.
   * @param {string} id Tool ID from listTools.
   * @returns {object|null} Tool reference or null for unknown IDs.
   */
  describeTool(id) {
    return WEBVSP_DOCUMENTATION.describeTool(id);
  }

  /**
   * Resolves a control to its explanation and saved property paths.
   * @param {string} id Control identifier, for example plan-span.
   * @returns {object|null} Control reference or null for unknown IDs.
   */
  describeControl(id) {
    return WEBVSP_DOCUMENTATION.describeControl(id);
  }

  /**
   * Looks up a saved field, including constraints, available defaults and editor controls.
   * @param {string} path Project or component path, for example wing.plan.span.
   * @returns {object|null} Field reference or null for unknown paths.
   */
  describeField(path) {
    return WEBVSP_DOCUMENTATION.describeField(path);
  }

  /**
   * Retrieves documentation for an automation command without running it.
   * @param {string} name Method name on app.commands.
   * @returns {object|null} Signature and documentation or null if unknown.
   */
  describeCommand(name) {
    return WEBVSP_DOCUMENTATION.describeCommand(name);
  }

  /**
   * Searches tools, controls, model fields and automation methods.
   * @param {string} query Search words or exact identifier.
   * @param {{offset?:number,limit?:number}} [options] Zero-based offset and page size from 1 to 100, default 25.
   * @returns {object} Total count and a page of matching IDs and descriptions.
   */
  searchHelp(query, options) {
    return WEBVSP_DOCUMENTATION.searchHelp(query, options);
  }

  /**
   * Builds a serializable snapshot of the current project.
   * @returns Current WebVSP project snapshot.
   */
  getSnapshot() {
    const ui = this.requireUi();
    return this.app.geometry.buildWvspData(ui.tree.getGeometryState(), ui.geometryManager.collectGeometryNodes);
  }

  /**
   * Applies a serialized project snapshot to the user interface.
   * @param {WvspFile} snapshot WebVSP project snapshot to apply.
   * @returns {void}
   */
  applySnapshot(snapshot) {
    this.requireUi().applySession(snapshot);
  }

  /**
   * Returns the current geometry-tree state.
   * @returns Serializable geometry-tree state.
   */
  getGeometryState() {
    return this.requireUi().geometryBrowser.getState();
  }

  /**
   * Returns one geometry entry from the application graph.
   * @param {string} id Geometry identifier.
   * @returns Matching geometry entry when present.
   */
  getGeometry(id) {
    this.requireReady();
    return this.app.geometry.getGeometryEntry(id);
  }

  /**
   * Adds a geometry node to the project.
   * @param {GeometryType} type Geometry type to create.
   * @param parentId Parent tree-node identifier.
   * @param {string} [label] Optional display label.
   * @returns Created geometry node.
   */
  addGeometry(type, parentId = 'root', label) {
    return this.requireUi().geometryBrowser.addGeometry(type, parentId, label);
  }

  /**
   * Creates or edits a linked solid or surface result in one undoable step.
   * @param {string[]} ids Target and optional tool in evaluation order.
   * @param {import('./types.js').BooleanParams & {density?: number}} recipe Operation and wall width in model units.
   * Optional nonnegative density in mass per cubic model unit overrides only the result's mass settings.
   * @param {string} [id] Existing operation to edit.
   * @returns {object} Result tree node.
   */
  setBoolean(ids, recipe, id) {
    return this.requireUi().geometryBrowser.setBoolean(ids, recipe, id);
  }

  /**
   * Resolves the original component and triangle for a current result face.
   * @param {string} id Boolean component ID.
   * @param {number} face Zero-based triangle in the current tessellation.
   * @returns {object|null} Triangle origin, or null if unavailable.
   */
  getFaceSource(id, face) {
    const source = this.app.scene.getGeometryRender(id)?.mesh.geometry.userData.faceSources?.[face];
    return source ? { ...source } : null;
  }

  /**
   * Switches a primitive's shape in place, preserving its ID and placement.
   * @param {string} id Geometry identifier.
   * @param {import('./geometry/geometry-primitives.js').PrimitiveShape} shape Destination primitive.
   * @returns {boolean} Whether a different shape was applied.
   */
  setPrimitiveShape(id, shape) {
    return this.requireUi().geometryBrowser.setPrimitiveShape(id, shape);
  }

  /**
   * Removes a geometry node from the project.
   * @param {string} id Geometry identifier.
   * @returns Geometry-browser removal result.
   */
  removeGeometry(id) {
    return this.requireUi().geometryBrowser.removeGeometry(id);
  }

  /**
   * Renames a geometry node.
   * @param {string} id Geometry identifier.
   * @param {string} label New display label.
   * @returns Geometry-browser rename result.
   */
  renameGeometry(id, label) {
    return this.requireUi().geometryBrowser.renameGeometry(id, label);
  }

  /**
   * Updates a geometry node's visibility.
   * @param {string} id Geometry identifier.
   * @param {boolean} visible Requested visibility state.
   * @returns Geometry-browser visibility result.
   */
  setGeometryVisible(id, visible) {
    return this.requireUi().geometryBrowser.setGeometryVisible(id, visible);
  }

  /**
   * Selects a geometry node.
   * @param {string} id Geometry identifier.
   * @returns Geometry-browser selection result.
   */
  selectGeometry(id) {
    return this.requireUi().geometryBrowser.selectGeometry(id);
  }

  /**
   * Applies the requested geometry display mode.
   * @param {DisplayMode} mode Display mode to apply.
   * @returns {void}
   */
  setDisplayMode(mode) {
    this.requireReady();
    this.app.geometry.setDisplayMode(mode);
  }

  /**
   * Applies the requested interface theme.
   * @param {ThemeName} theme Theme to apply.
   * @returns {void}
   */
  setTheme(theme) {
    this.requireUi().settings.themeUi.applyTheme(theme);
  }

  /**
   * Applies the requested scene camera mode.
   * @param {CameraMode} mode Camera mode to apply.
   * @returns {void}
   */
  setCameraMode(mode) {
    this.requireUi().settings.themeUi.applyCameraMode(mode);
  }

  /**
   * Saves the active camera, lens, lighting and output settings in this project.
   * @param {string} name Unique camera name, up to 80 characters.
   * @param {string} [replace] Existing camera name to update or rename.
   * @returns {boolean} False if the name conflicts or the camera to update is missing.
   */
  saveRenderCamera(name, replace) {
    return this.app.scene.modules.renderCameras.save(name, replace);
  }

  /**
   * Restores a saved camera and its render settings without starting a render.
   * @param {string} name Name from getSnapshot().renderCameras.
   * @returns {boolean} Whether the camera was found.
   */
  recallRenderCamera(name) {
    return this.app.scene.modules.renderCameras.recall(name);
  }

  /**
   * Removes a saved camera without changing the visible model or view.
   * @param {string} name Name of the camera to delete.
   * @returns {boolean} Whether the camera was removed.
   */
  removeRenderCamera(name) {
    return this.app.scene.modules.renderCameras.remove(name);
  }

  /**
   * Shows or hides the scene grid.
   * @param {boolean} visible Requested grid visibility.
   * @returns {void}
   */
  setGridVisible(visible) {
    this.requireUi().settings.setGridVisible(visible);
  }

  /**
   * Shows or hides the scene origin.
   * @param {boolean} visible Requested origin visibility.
   * @returns {void}
   */
  setOriginVisible(visible) {
    this.requireUi().settings.setOriginVisible(visible);
  }

  /**
   * Applies the requested interface language.
   * @param {Parameters<WEBVSP_APP['i18n']['applyLanguage']>[0]} language Language code to apply.
   * @returns Promise that resolves after translations are applied.
   */
  setLanguage(language) {
    return this.app.i18n.applyLanguage(language);
  }

  /**
   * Starts the interactive application tutorial.
   * @returns {void}
   */
  startTutorial() {
    this.requireReady();
    this.app.tutorial.start();
  }

  /**
   * Resets the scene camera to its default view.
   * @returns {void}
   */
  resetView() {
    this.requireReady();
    this.app.scene.resetView();
  }

  /**
   * Fits the camera to all visible geometry or to a single component.
   * @param {string} [id] Visible component identifier, including its symmetry copies.
   * @returns {void}
   */
  fitToVisible(id) {
    this.requireReady();
    this.app.scene.fitToVisible(id);
  }

  /**
   * Centers the camera rotation point on visible geometry.
   * @returns {void}
   */
  centerToVisible() {
    this.requireReady();
    this.app.scene.centerToVisible();
  }

  /**
   * Aligns the camera with a principal axis.
   * @param {'x' | 'y' | 'z' | '-x' | '-y' | '-z'} axis Principal view axis.
   * @returns {void}
   */
  setViewAxis(axis) {
    this.requireReady();
    this.app.scene.setViewAxis(axis);
  }

  /**
   * Restores the previous history state.
   * @returns {void}
   */
  undo() {
    this.requireUi().history?.undo();
  }

  /**
   * Reapplies the next history state.
   * @returns {void}
   */
  redo() {
    this.requireUi().history?.redo();
  }

  /**
   * Returns a detached copy of one component's editable mass settings and cached measurements.
   * @param {string} id Geometry identifier.
   * @returns {import('./types.js').MassProps} Component mass settings.
   */
  getComponentMassSettings(id) {
    this.requireReady();
    const massProps = this.app.geometry.getMassProps(id);
    if(!massProps) {
      throw new Error(`Unknown geometry component ${id}.`);
    }
    return JSON.parse(JSON.stringify(massProps));
  }

  /**
   * Updates editable component mass settings for automation and AI clients.
   * Density is mass per cubic model unit. Legacy solid and shell requests
   * update the component design, including native caps where applicable.
   * @param {string} id Geometry identifier.
   * @param {Partial<import('./types.js').MassProps>} settings Mass-setting fields to update.
   * @returns {import('./types.js').MassProps} Normalized component mass settings.
   */
  setComponentMassSettings(id, settings) {
    this.requireReady();
    if(!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      throw new TypeError('Component mass settings must be an object.');
    }
    const entry = this.app.geometry.getGeometryEntry(id);
    if(!entry) {
      throw new Error(`Unknown geometry component ${id}.`);
    }
    const editable = new Set([
      'construction', 'massSource', 'shellThickness', 'assignedMass', 'usePreset', 'shellReference',
      'flipNormal', 'taperAxis', 'endThickness',
      'density', 'massArea', 'shell', 'priority', 'pointMass', 'cgX', 'cgY', 'cgZ',
      'ixx', 'iyy', 'izz', 'ixy', 'ixz', 'iyz'
    ]);
    const unknown = Object.keys(settings).filter((key) => !editable.has(key));
    if(unknown.length) {
      throw new Error(`Unknown component mass setting${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}.`);
    }
    const current = this.app.geometry.getMassProps(id);
    const legacy = settings.shell === undefined || settings.construction ? {} : {
      construction: settings.shell ? 'shell' : 'solid',
      massSource: settings.shell && settings.shellThickness === undefined ? 'area' : 'density'
    };
    entry.massProps = this.app.geometry.normalizeMassProps({ ...current, ...legacy, ...settings });
    const requested = settings.construction ?? legacy.construction;
    if(requested === 'solid' || requested === 'shell') {
      entry.massProps.construction = 'auto';
      entry.massProps.shell = false;
      if(entry.human?.anthropometric) entry.human.anthropometric.autoDensity = false;
      this.app.geometry.setSurfaceType(id, requested);
    } else {
      this.app.geometry.refreshMass(id);
    }
    const ui = this.requireUi();
    if(this.app.state.activeGeometryId === id) {
      const node = ui.geometryBrowser.getGeometry(id);
      ui.editPanel.genUi.applyGenInputs(node, this.app.geometry.getAppearance(id));
    }
    this.scheduleHistoryCommit();
    return this.getComponentMassSettings(id);
  }

  /**
   * Assigns one uniform solid density so the selected visible geometry has the requested mass.
   * Density is solved in model units and persisted in every selected component. Components with
   * non-zero point mass are rejected because point masses are not changed by this operation.
   * @param {number} targetMass Requested distributed geometry mass.
   * @param {{componentIds?: string[] | null}} [options] Optional component subset.
   * @returns {{targetMass: number, densityMassPerModelUnitCubed: number,
   *   componentIds: string[], report: object}} Density assignment and saved-density report.
   */
  setTargetMass(targetMass, options = {}) {
    this.requireReady();
    const mass = Number(targetMass);
    if(!Number.isFinite(mass) || mass <= 0) {
      throw new RangeError('Target mass must be a positive number.');
    }
    if(!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new TypeError('Target-mass options must be an object.');
    }
    const componentIds = options.componentIds ?? null;
    if(componentIds !== null && (!Array.isArray(componentIds)
      || componentIds.some((id) => typeof id !== 'string' || !id.trim()))) {
      throw new TypeError('Target-mass component IDs must be non-empty strings.');
    }
    const calibration = this.analyzeMassProperties({ scale: 1, targetMass: mass, componentIds });
    const selectedIds = calibration.components.map(({ id }) => id);
    const pointMassIds = selectedIds.filter((id) => this.getComponentMassSettings(id).pointMass > 0);
    if(pointMassIds.length) {
      throw new Error(`Target mass requires zero point mass for: ${pointMassIds.join(', ')}.`);
    }
    const density = calibration.densityAssignment.density;
    selectedIds.forEach((id) => this.setComponentMassSettings(id, { density, shell: false }));
    this.commitHistory();
    return {
      targetMass: mass,
      densityMassPerModelUnitCubed: density,
      componentIds: selectedIds,
      report: this.analyzeMassProperties({ componentIds: selectedIds })
    };
  }

  /**
   * Immediately commits pending project changes to history.
   * @returns {void}
   */
  commitHistory() {
    this.requireUi().history?.commitNow();
  }

  /**
   * Schedules pending project changes for a history commit.
   * @returns {void}
   */
  scheduleHistoryCommit() {
    this.requireUi().history?.scheduleCommit();
  }

  /**
   * Exports visible geometry as binary STL data.
   * @param {number} [scale=this.app.state.exportScale]
   * @returns File-export result or raw data when no bridge is available.
   */
  exportStl(scale = this.app.state.exportScale) {
    this.requireReady();
    const data = this.app.scene.exportStlBinary(scale);
    if(!data || !this.app.bridge?.file) {
      return Promise.resolve(data);
    }
    return this.app.bridge.file.exportStl(data);
  }

  /**
   * Exports visible geometry as GLB data.
   * @param {number} [scale=this.app.state.exportScale]
   * @returns File-export result or raw data when no bridge is available.
   */
  async exportGlb(scale = this.app.state.exportScale) {
    this.requireReady();
    const data = await this.app.scene.exportGlb(scale);
    if(!data || !this.app.bridge?.file) {
      return data;
    }
    return this.app.bridge.file.exportGlb(data);
  }

  /**
   * Computes scaled geometry and mass properties for the full model or a component subset.
   * @param {{scale?: number, targetMass?: number | null, componentIds?: string[] | null, includeHidden?: boolean}} [options]
   * @returns Hierarchical total, component, and symmetry-instance report.
   */
  analyzeMassProperties(options = {}) {
    this.requireReady();
    const snapshot = this.getSnapshot();
    const components = [];
    const visit = (node) => {
      const geometry = snapshot.geometries[node.id];
      if(geometry) {
        components.push({
          id: node.id,
          label: node.label,
          type: node.type,
          entry: geometry
        });
      }
      node.children.forEach(visit);
    };
    visit(snapshot.tree.root);
    return this.app.scene.analyzeMassProperties({
      scale: options.scale ?? snapshot.exportScale ?? 1,
      includeHidden: options.includeHidden === true,
      project: snapshot.massSettings,
      targetMass: options.targetMass ?? null,
      componentIds: options.componentIds ?? null,
      components
    });
  }

  /**
   * Evaluates user-defined inside, not-inside, cavity, and wall-clearance requirements.
   * All distances use the scaled output units selected by `scale` or the project's export scale.
   * @param {{schema?: 'webvsp-buildability-policy-1', requirements: Array<{
   *   id: string, relation: 'inside' | 'not-inside', subject: string, container: string,
   *   region?: 'solid' | 'envelope' | 'cavity', clearance?: number}>}} policy Relationship policy.
   * @param {{scale?: number}} [options] Output coordinate scale override.
   * @returns Buildability report with per-requirement and per-instance results.
   */
  checkBuildability(policy, options = {}) {
    this.requireReady();
    const snapshot = this.getSnapshot();
    const components = [];
    const visit = (node) => {
      if(snapshot.geometries[node.id]) {
        components.push({ id: node.id, label: node.label, type: node.type });
      }
      node.children.forEach(visit);
    };
    visit(snapshot.tree.root);
    return this.app.scene.checkBuildability({
      scale: options.scale ?? snapshot.exportScale ?? 1,
      policy,
      components
    });
  }

  /**
   * Serializes and saves the current project snapshot.
   * @returns File-operation result or serialized data when no bridge is available.
   */
  async saveSnapshot() {
    const snapshot = this.getSnapshot();
    const payload = JSON.stringify(snapshot, null, 2);
    if(!this.app.bridge?.file) {
      return { canceled: false, data: payload };
    }
    const result = await this.app.bridge.file.saveWvsp(payload);
    if(!result.canceled && !result.error) {
      this.app.session.setLastSavedSnapshot(snapshot);
      this.app.session.clearSnapshot();
    }
    return result;
  }

  /**
   * Loads and applies a WebVSP project snapshot.
   * @returns File-operation result.
   */
  async loadSnapshot() {
    if(!this.app.bridge?.file) {
      throw new Error('The file bridge is not available.');
    }
    const result = await this.app.bridge.file.loadWvsp();
    if(result.canceled || result.error || !result.data) {
      return result;
    }
    const snapshot = JSON.parse(result.data);
    if(!snapshot || snapshot.version !== 1) {
      throw new Error('Unsupported .wvsp file version.');
    }
    this.applySnapshot(snapshot);
    return result;
  }

  /**
   * Opens a URL through the restricted Electron bridge.
   * @param {string} url External URL to open.
   * @returns Bridge invocation result.
   */
  openExternal(url) {
    if(!this.app.bridge?.openExternal) {
      throw new Error('The external-link bridge is not available.');
    }
    return this.app.bridge.openExternal(url);
  }

  /**
   * Verifies that the scene and geometry controllers are initialized.
   * @returns {void}
   */
  requireReady() {
    if(!this.app.scene || !this.app.geometry) {
      throw new Error('WebVSP app is not ready.');
    }
  }

  /**
   * Returns the initialized user-interface controller.
   * @returns User-interface controller.
   */
  requireUi() {
    this.requireReady();
    if(!this.app.ui) {
      throw new Error('WebVSP UI is not ready.');
    }
    return this.app.ui;
  }
}
