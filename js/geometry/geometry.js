/**
 * @file WebVSP geometry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').DisplayMode} DisplayMode */

/** @typedef {import('../types.js').ExternalGeometryData} ExternalGeometryData */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').WvspGeometryData} WvspGeometryData */

/** @typedef {import('./geometry-types.js').GeometryType} GeometryType */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import { WEBVSP_CONTROL_SURFACES } from './geometry-control-surface-editor.js';
import { WEBVSP_SURFACE_TYPE } from './surface-type.js';
import { WEBVSP_BOOLEANS } from './geometry-booleans.js';
import { createGeometryState } from './geometry-state.js';
import { createGeometryMesh } from './geometry-mesh-update.js';
import { createGeometrySerialization } from './geometry-serialization.js';
import { cloneXformDefaults } from './geometry-defaults.js';

/** @typedef {import('../win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * Assembles the geometry subsystems shared by the editor and automation.
 */
class WEBVSP_GEOMETRY_FACTORY {

  /**
   * Connects geometry state, mesh generation and project serialization.
   * @param {AppState} state
   * @param {Scene} scene
   * @returns {object}
   */
  static createGeometry(state, scene) {

    /**
     * @param {DisplayMode} mode
     */
    const setDisplayMode = (mode) => {
      state.displayMode = mode;
      scene.setDisplayMode(mode);
    };

    /** Returns output coordinate units represented by one model length unit. */
    const getExportScale = () => state.exportScale;

    /** Stores output coordinate units represented by one model length unit. */
    const setExportScale = (value) => {
      const scale = Number(value);
      if(!Number.isFinite(scale) || scale <= 0) {
        throw new RangeError('Export scale must be a positive number.');
      }
      state.exportScale = scale;
    };

    const stateApi = createGeometryState(state, scene);
    const controlSurfaces = new WEBVSP_CONTROL_SURFACES(state, (id) => updateGeometryMesh(id));
    const meshApi = createGeometryMesh(state, scene, {
      onGeometryChanged: (id) => booleans.changed(id),
      getWingSectionState: stateApi.getWingSectionState,
      getWingAirfoilsState: stateApi.getWingAirfoilsState,
      getWingControlSurfaceState: controlSurfaces.get.bind(controlSurfaces),
      getFuselageXSecState: stateApi.getFuselageXSecState,
      getRocketBodyProfile: stateApi.getRocketBodyProfile,
      getRocketBodyXSecState: stateApi.getRocketBodyXSecState,
      getHumanAnthropometricParams: stateApi.getHumanAnthropometricParams,
      getHumanPoseParams: stateApi.getHumanPoseParams,
      getImageParams: stateApi.getImageParams,
      getExternalParams: stateApi.getExternalParams,
      getPropDesignParams: stateApi.getPropDesignParams,
      getPropCurves: stateApi.getPropCurves,
      getPropSectionState: stateApi.getPropSectionState,
      getPropMoreParams: stateApi.getPropMoreParams
    });

    const booleans = new WEBVSP_BOOLEANS(state, scene, meshApi);
    const clearAllGeometry = () => {
      booleans.clear();
      stateApi.clearAllGeometry();
    };

    /**
     * @typedef {object} MeshUpdateHandler
     * @property {GeometryType} type
     * @property {(entry: WvspGeometryData) => boolean} hasData
     * @property {(id: string, entry: WvspGeometryData) => void} update
     */

    /**
     * @type {MeshUpdateHandler[]}
     */
    const meshUpdateHandlers = [
      {
        type: 'boolean',
        hasData: (entry) => !!entry.boolean,
        update: (id) => booleans.rebuild(id)
      },
      {
        type: 'wing',
        hasData: (entry) => !!entry.wing?.plan,
        update: (id, entry) => {
          if(entry.wing?.plan) {
            meshApi.updateWingMesh(id, entry.wing.plan);
          }
        }
      },
      {
        type: 'fuselage',
        hasData: (entry) => !!entry.fuselage?.design,
        update: (id, entry) => {
          if(entry.fuselage?.design) {
            meshApi.updateFuselageMesh(id, entry.fuselage.design);
          }
        }
      },
      {
        type: 'rocket-body',
        hasData: (entry) => !!entry.rocketBody?.design,
        update: (id, entry) => {
          if(entry.rocketBody?.design) {
            meshApi.updateRocketBodyMesh(id, entry.rocketBody.design);
          }
        }
      },
      {
        type: 'box',
        hasData: (entry) => !!entry.box?.design,
        update: (id, entry) => {
          if(entry.box?.design) {
            meshApi.updateBoxMesh(id, entry.box.design);
          }
        }
      },
      {
        type: 'sphere',
        hasData: (entry) => !!entry.sphere?.design,
        update: (id, entry) => {
          meshApi.updateSphereMesh(id, entry.sphere.design);
        }
      },
      {
        type: 'cylinder',
        hasData: (entry) => !!entry.cylinder?.design,
        update: (id, entry) => {
          if(entry.cylinder?.design) {
            meshApi.updateCylinderMesh(id, entry.cylinder.design);
          }
        }
      },
      {
        type: 'cone',
        hasData: (entry) => !!entry.cone?.design,
        update: (id, entry) => {
          if(entry.cone?.design) {
            meshApi.updateConeMesh(id, entry.cone.design);
          }
        }
      },
      {
        type: 'disk',
        hasData: (entry) => !!entry.disk?.design,
        update: (id, entry) => {
          if(entry.disk?.design) {
            meshApi.updateDiskMesh(id, entry.disk.design);
          }
        }
      },
      {
        type: 'plane',
        hasData: (entry) => !!entry.plane?.design,
        update: (id, entry) => meshApi.updatePlaneMesh(id, entry.plane.design)
      },
      {
        type: 'ellipsoid',
        hasData: (entry) => !!entry.ellipsoid?.design,
        update: (id, entry) => {
          if(entry.ellipsoid?.design) {
            meshApi.updateEllipsoidMesh(id, entry.ellipsoid.design);
          }
        }
      },
      {
        type: 'pod',
        hasData: (entry) => !!entry.pod?.design,
        update: (id, entry) => {
          if(entry.pod?.design) {
            meshApi.updatePodMesh(id, entry.pod.design);
          }
        }
      },
      {
        type: 'bor',
        hasData: (entry) => !!entry.bor?.design && !!entry.bor?.xsecs,
        update: (id, entry) => {
          if(entry.bor?.design && entry.bor.xsecs) {
            meshApi.updateBorMesh(id, entry.bor.design, entry.bor.xsecs);
          }
        }
      },
      {
        type: 'human',
        hasData: (entry) => !!entry.human,
        update: (id, entry) => {
          if(entry.human) {
            meshApi.updateHumanMesh(id, entry.human.anthropometric, entry.human.pose);
          }
        }
      },
      {
        type: 'duct',
        hasData: (entry) => !!entry.duct?.design,
        update: (id, entry) => {
          if(entry.duct?.design) {
            meshApi.updateDuctMesh(id, entry.duct.design);
          }
        }
      },
      {
        type: 'prop',
        hasData: (entry) => !!entry.prop?.design && !!entry.prop?.curves && !!entry.prop?.sections,
        update: (id, entry) => {
          if(entry.prop?.design && entry.prop.curves && entry.prop.sections && entry.prop.more) {
            meshApi.updatePropMesh(id, entry.prop.design, entry.prop.curves, entry.prop.sections, entry.prop.more);
          }
        }
      },
      {
        type: 'image',
        hasData: (entry) => !!entry.image,
        update: (id, entry) => {
          if(entry.image) {
            meshApi.updateImageMesh(id, entry.image);
          }
        }
      },
      {
        type: 'external',
        hasData: (entry) => !!entry.external,
        update: (id, entry) => {
          if(entry.external) {
            meshApi.updateExternalMesh(id, entry.external);
          }
        }
      }
    ];

    const meshUpdateByType = meshUpdateHandlers.reduce(
      (acc, handler) => {
        acc[handler.type] = handler;
        return acc;
      },
      {}
    );

    /**
     * @typedef {object} ChordDivsHandler
     * @property {GeometryType} type
     * @property {(entry: WvspGeometryData) => number | null} get
     * @property {(entry: WvspGeometryData, value: number) => boolean} set
     */

    /**
     * @type {ChordDivsHandler[]}
     */
    const chordDivsHandlers = [
      {
        type: 'wing',
        get: (entry) => entry.wing?.plan?.chordDivs ?? null,
        set: (entry, value) => {
          if(!entry.wing?.plan) {
            return false;
          }
          entry.wing.plan.chordDivs = value;
          return true;
        }
      },
      {
        type: 'fuselage',
        get: (entry) => entry.fuselage?.design?.chordDivs ?? null,
        set: (entry, value) => {
          if(!entry.fuselage?.design) {
            return false;
          }
          entry.fuselage.design.chordDivs = value;
          return true;
        }
      },
      {
        type: 'rocket-body',
        get: (entry) => entry.rocketBody?.design?.chordDivs ?? null,
        set: (entry, value) => {
          if(!entry.rocketBody?.design) {
            return false;
          }
          entry.rocketBody.design.chordDivs = value;
          return true;
        }
      },
      {
        type: 'duct',
        get: (entry) => entry.duct?.design?.chordDivs ?? null,
        set: (entry, value) => {
          if(!entry.duct?.design) {
            return false;
          }
          entry.duct.design.chordDivs = value;
          return true;
        }
      },
      {
        type: 'prop',
        get: (entry) => entry.prop?.design?.chordDivs ?? null,
        set: (entry, value) => {
          if(!entry.prop?.design) {
            return false;
          }
          entry.prop.design.chordDivs = value;
          return true;
        }
      }
    ];

    const chordDivsByType = chordDivsHandlers.reduce((acc, handler) => {
      acc[handler.type] = handler;
      return acc;
    }, {});

    /**
     * @param {string} id
     * @param {GeometryAppearance} appearance
     */
    const setAppearance = (id, appearance) => {
      stateApi.ensureXform(id);
      const entry = stateApi.getGeometryEntry(id);
      if(entry) {
        entry.appearance = appearance;
      }
      scene.setGeometryAppearance(id, appearance);
    };

    /**
     * @param {string} id
     * @returns {number | null}
     */
    const getChordDivisions = (id) => {
      const entry = stateApi.getGeometryEntry(id);
      if(!entry) {
        return null;
      }
      const handler = entry.type ? chordDivsByType[entry.type] : null;
      return handler ? handler.get(entry) : null;
    };

    /**
     * @param {string} id
     */
    const updateGeometryMesh = (id) => {
      const entry = stateApi.getGeometryEntry(id);
      if(!entry) {
        return;
      }
      const handler = entry.type ? meshUpdateByType[entry.type] : null;
      if(handler) {
        if(handler.hasData(entry)) {
          handler.update(id, entry);
        }
      }
    };

    /**
     * @param {string} id
     * @param {number} value
     */
    const setChordDivisions = (id, value) => {
      const nextValue = Math.max(4, Math.round(value));
      const entry = stateApi.getGeometryEntry(id);
      if(!entry) {
        return;
      }
      const handler = entry.type ? chordDivsByType[entry.type] : null;
      if(handler) {
        if(handler.set(entry, nextValue)) {
          updateGeometryMesh(id);
        }
      }
    };

    const serializationApi = createGeometrySerialization(state, scene, {
      booleans,
      clearAllGeometry,
      updateGeometryMesh,
      applyXformToRender: meshApi.applyXformToRender,
      normalizeWingAirfoilsState: stateApi.normalizeWingAirfoilsState,
      normalizeAppearanceState: stateApi.normalizeAppearanceState,
      normalizeFuselageXSecState: stateApi.normalizeFuselageXSecState,
      normalizeRocketProfile: stateApi.normalizeRocketProfile,
      normalizeImageParams: stateApi.normalizeImageParams,
      normalizePodDesignParams: stateApi.normalizePodDesignParams,
      normalizeBorDesignParams: stateApi.normalizeBorDesignParams,
      normalizeHumanAnthropometricParams: stateApi.normalizeHumanAnthropometricParams,
      normalizeHumanPoseParams: stateApi.normalizeHumanPoseParams,
      normalizeDuctDesignParams: stateApi.normalizeDuctDesignParams,
      normalizePropDesignParams: stateApi.normalizePropDesignParams,
      normalizePropCurves: stateApi.normalizePropCurves,
      normalizePropSectionState: stateApi.normalizePropSectionState,
      normalizePropMoreParams: stateApi.normalizePropMoreParams,
      normalizeBorXSecState: stateApi.normalizeBorXSecState,
      normalizeExternalParams: stateApi.normalizeExternalParams,
      normalizeMassProps: stateApi.normalizeMassProps,
      setDisplayMode
    });

    /**
     * @param {string} id
     * @param {ExternalGeometryData} payload
     */
    const setExternalGeometry = (id, payload) => {
      let entry = stateApi.getGeometryEntry(id);
      if(!entry) {
        entry = {
          type: 'external',
          external: payload,
          xform: cloneXformDefaults(),
          massProps: stateApi.normalizeMassProps(null)
        };
        state.geometryById.set(id, entry);
      } else {
        entry.type = 'external';
        entry.external = payload;
        if(!entry.xform) {
          entry.xform = cloneXformDefaults();
        }
      }
      if(!entry.appearance) {
        entry.appearance = stateApi.normalizeAppearanceState(entry.appearance ?? null);
      }
      updateGeometryMesh(id);
    };

    return {
      controlSurfaces,
      modules: {
        state: stateApi,
        mesh: meshApi,
        serialization: serializationApi
      },
      setDisplayMode,
      getGeometryEntry: stateApi.getGeometryEntry,
      getXform: stateApi.getXform,
      ensureXform: stateApi.ensureXform,
      getWingSectionState: stateApi.getWingSectionState,
      getWingAirfoilsState: stateApi.getWingAirfoilsState,
      getWingControlSurfaceState: controlSurfaces.get.bind(controlSurfaces),
      getActiveWingAirfoil: stateApi.getActiveWingAirfoil,
      getFuselageDesignParams: stateApi.getFuselageDesignParams,
      getRocketBodyDesignParams: stateApi.getRocketBodyDesignParams,
      getBoxDesignParams: stateApi.getBoxDesignParams,
      getSphereDesignParams: stateApi.getSphereDesignParams,
      getCylinderDesignParams: stateApi.getCylinderDesignParams,
      getConeDesignParams: stateApi.getConeDesignParams,
      getDiskDesignParams: stateApi.getDiskDesignParams,
      getPlaneDesignParams: stateApi.getPlaneDesignParams,
      getEllipsoidDesignParams: stateApi.getEllipsoidDesignParams,
      getPodDesignParams: stateApi.getPodDesignParams,
      getBorDesignParams: stateApi.getBorDesignParams,
      getHumanAnthropometricParams: stateApi.getHumanAnthropometricParams,
      getHumanPoseParams: stateApi.getHumanPoseParams,
      getDuctDesignParams: stateApi.getDuctDesignParams,
      getPropDesignParams: stateApi.getPropDesignParams,
      getPropCurves: stateApi.getPropCurves,
      getPropSectionState: stateApi.getPropSectionState,
      getPropMoreParams: stateApi.getPropMoreParams,
      getFuselageXSecState: stateApi.getFuselageXSecState,
      getRocketBodyProfile: stateApi.getRocketBodyProfile,
      getRocketBodyXSecState: stateApi.getRocketBodyXSecState,
      applyRocketBodyNoseProfile: stateApi.applyRocketBodyNoseProfile,
      getBorXSecState: stateApi.getBorXSecState,
      getActiveXSec: stateApi.getActiveXSec,
      normalizeFuselageXSecState: stateApi.normalizeFuselageXSecState,
      normalizeBorXSecState: stateApi.normalizeBorXSecState,
      normalizePropSectionState: stateApi.normalizePropSectionState,
      insertFuselageXSec: stateApi.insertFuselageXSec,
      removeFuselageXSec: stateApi.removeFuselageXSec,
      getImageParams: stateApi.getImageParams,
      normalizeImageParams: stateApi.normalizeImageParams,
      setExternalGeometry,
      getChordDivisions,
      setChordDivisions,
      updateGeometryMesh,
      getAppearance: stateApi.getAppearance,
      normalizeAppearanceState: stateApi.normalizeAppearanceState,

      /**
       * Rebuilds end caps only for generators whose shape depends on the
       * surface type. Analytical changes use the current mesh immediately.
       * @param {string} id Component ID.
       * @param {'solid'|'shell'|'thin'} surface Design choice.
       * @returns {void}
       */
      setSurfaceType: (id, surface) => {
        const entry = state.geometryById.get(id);
        if(!entry) return;
        WEBVSP_SURFACE_TYPE.set(entry, surface);
        if(entry.wing || entry.fuselage) updateGeometryMesh(id);
        else meshApi.refreshMass(id);
      },
      refreshMass: meshApi.refreshMass,
      getMassProps: stateApi.getMassProps,
      normalizeMassProps: stateApi.normalizeMassProps,
      setAppearance,
      normalizeWingAirfoilsState: stateApi.normalizeWingAirfoilsState,
      insertWingAirfoil: stateApi.insertWingAirfoil,
      removeWingAirfoil: stateApi.removeWingAirfoil,
      applyXformToRender: meshApi.applyXformToRender,
      removeGeometry: (id) => {
        booleans.release(id);
        stateApi.removeGeometry(id);
      },
      resetGeometryParams: stateApi.resetGeometryParams,
      getDefaultDesignParams: stateApi.getDefaultDesignParams,
      booleans,
      clearAllGeometry,
      getExportScale,
      setExportScale,
      buildWvspData: serializationApi.buildWvspData,
      applyWvspData: serializationApi.applyWvspData
    };
  }
}

export const { createGeometry } = WEBVSP_GEOMETRY_FACTORY;

/**
 * @typedef {ReturnType<typeof createGeometry>} Geometry
 */

/**
 * Geometry controller owned by the global application instance.
 */

/**
 * Class for WebVSP geometry control.
 */
export class WEBVSP_GEOMETRY {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Creates the geometry controller and attaches its modules.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
    Object.assign(this, createGeometry(app.state, app.scene));
  }
}
