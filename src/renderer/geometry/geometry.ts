/**
 * @file WebVSP geometry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { DisplayMode, ExternalGeometryData, GeometryAppearance, WvspGeometryData } from '../types.js';
import type { GeometryType } from './geometry-types.js';
import type { AppState } from '../state.js';
import type { createScene } from '../scene/scene.js';
import { createGeometryState } from './geometry-state.js';
import { createGeometryMesh } from './geometry-mesh-update.js';
import { createGeometrySerialization } from './geometry-serialization.js';
import { cloneXformDefaults } from './geometry-defaults.js';
import type { WEBVSP_APP } from '../win-app.js';

type Scene = ReturnType<typeof createScene>;

export const createGeometry = (state: AppState, scene: Scene) => {
  const setDisplayMode = (mode: DisplayMode) => {
    state.displayMode = mode;
    scene.setDisplayMode(mode);
  };

  const stateApi = createGeometryState(state, scene);
  const meshApi = createGeometryMesh(state, scene, {
    getWingSectionState: stateApi.getWingSectionState,
    getWingAirfoilsState: stateApi.getWingAirfoilsState,
    getFuselageXSecState: stateApi.getFuselageXSecState,
    getHumanAnthropometricParams: stateApi.getHumanAnthropometricParams,
    getHumanPoseParams: stateApi.getHumanPoseParams,
    getImageParams: stateApi.getImageParams,
    getExternalParams: stateApi.getExternalParams,
    getPropDesignParams: stateApi.getPropDesignParams,
    getPropCurves: stateApi.getPropCurves,
    getPropSectionState: stateApi.getPropSectionState,
    getPropMoreParams: stateApi.getPropMoreParams
  });

  type MeshUpdateHandler = {
    type: GeometryType;
    hasData: (entry: WvspGeometryData) => boolean;
    update: (id: string, entry: WvspGeometryData) => void;
  };

  const meshUpdateHandlers: MeshUpdateHandler[] = [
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
      type: 'box',
      hasData: (entry) => !!entry.box?.design,
      update: (id, entry) => {
        if(entry.box?.design) {
          meshApi.updateBoxMesh(id, entry.box.design);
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

  const meshUpdateByType = meshUpdateHandlers.reduce<Partial<Record<GeometryType, MeshUpdateHandler>>>(
    (acc, handler) => {
      acc[handler.type] = handler;
      return acc;
    },
    {}
  );

  type ChordDivsHandler = {
    type: GeometryType;
    get: (entry: WvspGeometryData) => number | null;
    set: (entry: WvspGeometryData, value: number) => boolean;
  };

  const chordDivsHandlers: ChordDivsHandler[] = [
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

  const chordDivsByType = chordDivsHandlers.reduce<Partial<Record<GeometryType, ChordDivsHandler>>>((acc, handler) => {
    acc[handler.type] = handler;
    return acc;
  }, {});

  const setAppearance = (id: string, appearance: GeometryAppearance) => {
    stateApi.ensureXform(id);
    const entry = stateApi.getGeometryEntry(id);
    if(entry) {
      entry.appearance = appearance;
    }
    scene.setGeometryAppearance(id, appearance);
  };

  const getChordDivisions = (id: string): number | null => {
    const entry = stateApi.getGeometryEntry(id);
    if(!entry) {
      return null;
    }
    const handler = entry.type ? chordDivsByType[entry.type] : null;
    return handler ? handler.get(entry) : null;
  };

  const updateGeometryMesh = (id: string) => {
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

  const setChordDivisions = (id: string, value: number) => {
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
    clearAllGeometry: stateApi.clearAllGeometry,
    updateGeometryMesh,
    applyXformToRender: meshApi.applyXformToRender,
    normalizeWingAirfoilsState: stateApi.normalizeWingAirfoilsState,
    normalizeAppearanceState: stateApi.normalizeAppearanceState,
    normalizeFuselageXSecState: stateApi.normalizeFuselageXSecState,
    normalizeImageParams: stateApi.normalizeImageParams,
    normalizeBoxDesignParams: stateApi.normalizeBoxDesignParams,
    normalizeConeDesignParams: stateApi.normalizeConeDesignParams,
    normalizeDiskDesignParams: stateApi.normalizeDiskDesignParams,
    normalizeEllipsoidDesignParams: stateApi.normalizeEllipsoidDesignParams,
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

  const setExternalGeometry = (id: string, payload: ExternalGeometryData) => {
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
    getActiveWingAirfoil: stateApi.getActiveWingAirfoil,
    getFuselageDesignParams: stateApi.getFuselageDesignParams,
    getBoxDesignParams: stateApi.getBoxDesignParams,
    getConeDesignParams: stateApi.getConeDesignParams,
    getDiskDesignParams: stateApi.getDiskDesignParams,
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
    getMassProps: stateApi.getMassProps,
    normalizeMassProps: stateApi.normalizeMassProps,
    setAppearance,
    normalizeWingAirfoilsState: stateApi.normalizeWingAirfoilsState,
    insertWingAirfoil: stateApi.insertWingAirfoil,
    removeWingAirfoil: stateApi.removeWingAirfoil,
    applyXformToRender: meshApi.applyXformToRender,
    removeGeometry: stateApi.removeGeometry,
    clearAllGeometry: stateApi.clearAllGeometry,
    buildWvspData: serializationApi.buildWvspData,
    applyWvspData: serializationApi.applyWvspData
  };
};

export type Geometry = ReturnType<typeof createGeometry>;

/**
 * Geometry controller owned by the global application instance.
 */
export interface WEBVSP_GEOMETRY extends Geometry {}

/**
 * Class for WebVSP geometry control.
 */
export class WEBVSP_GEOMETRY {

  readonly app: WEBVSP_APP;

  /**
   * Creates the geometry controller and attaches its modules.
   * @param app Owning global application.
   */
  constructor(app: WEBVSP_APP) {
    this.app = app;
    Object.assign(this, createGeometry(app.state, app.scene));
  }
}
