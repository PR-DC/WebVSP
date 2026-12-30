/**
 * @file WebVSP geometry state module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../types.js').AirfoilParams} AirfoilParams */

/** @typedef {import('../types.js').AirfoilsState} AirfoilsState */

/** @typedef {import('../types.js').SphereDesignParams} SphereDesignParams */

/** @typedef {import('../types.js').BoxDesignParams} BoxDesignParams */

/** @typedef {import('../types.js').CylinderDesignParams} CylinderDesignParams */

/** @typedef {import('../types.js').ConeDesignParams} ConeDesignParams */

/** @typedef {import('../types.js').DiskDesignParams} DiskDesignParams */

/** @typedef {import('../types.js').PlaneDesignParams} PlaneDesignParams */

/** @typedef {import('../types.js').EllipsoidDesignParams} EllipsoidDesignParams */

/** @typedef {import('../types.js').PodDesignParams} PodDesignParams */

/** @typedef {import('../types.js').BorDesignParams} BorDesignParams */

/** @typedef {import('../types.js').HumanAnthropometricParams} HumanAnthropometricParams */

/** @typedef {import('../types.js').HumanPoseParams} HumanPoseParams */

/** @typedef {import('../types.js').DuctDesignParams} DuctDesignParams */

/** @typedef {import('../types.js').FuselageDesignParams} FuselageDesignParams */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').MassProps} MassProps */

/** @typedef {import('../types.js').PropCurves} PropCurves */

/** @typedef {import('../types.js').PropDesignParams} PropDesignParams */

/** @typedef {import('../types.js').PropMoreParams} PropMoreParams */

/** @typedef {import('../types.js').PropSection} PropSection */

/** @typedef {import('../types.js').PropSectionState} PropSectionState */

/** @typedef {import('../types.js').SkinControl} SkinControl */

/** @typedef {import('../types.js').SkinSide} SkinSide */

/** @typedef {import('../types.js').SkinningParams} SkinningParams */

/** @typedef {import('../types.js').WingSectionState} WingSectionState */

/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */

/** @typedef {import('../types.js').ExternalGeometryData} ExternalGeometryData */

/** @typedef {import('../types.js').WingParams} WingParams */

/** @typedef {import('../types.js').XSec} XSec */

/** @typedef {import('../types.js').XSecState} XSecState */

/** @typedef {import('../types.js').RocketProfileState} RocketProfileState */

/** @typedef {import('../types.js').RocketStation} RocketStation */

/** @typedef {import('../types.js').WvspGeometryData} WvspGeometryData */

/** @typedef {import('../types.js').XFormParams} XFormParams */

/** @typedef {import('./geometry-types.js').GeometryType} GeometryType */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import {
  allocateXSecId,
  cloneAirfoilDefaults,
  cloneAirfoilParams,
  cloneCrossSectionDefaults,
  cloneCrossSectionParams,
  cloneWingPlanDefaults,
  clonePodDesignDefaults,
  cloneBorDesignDefaults,
  cloneHumanAnthropometricDefaults,
  cloneHumanPoseDefaults,
  cloneDuctDesignDefaults,
  clonePropCurvesDefaults,
  clonePropDesignDefaults,
  clonePropMoreDefaults,
  cloneMassPropsDefaults,
  cloneFuselageDesignDefaults,
  cloneRocketBodyDesignDefaults,
  cloneSkinningParams,
  cloneXSecState,
  cloneImageDefaults,
  cloneXformDefaults,
  cloneWingXformDefaults,
  createSectionState,
  createFuselageXSecState,
  createRocketBodyProfileState,
  createBorXSecState,
  createPropSectionState,
  createSeedAirfoilParams,
  createSkinningParams
} from './geometry-defaults.js';
import { createPrimitiveDesign, primitiveShapes } from './geometry-primitives.js';
import { createDefaultAppearance, normalizeAppearance } from './geometry-appearance.js';
import { clampNonNegativeOr, clampRangeOr, getActiveItem, isPositive, positiveOr } from '../helpers.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * Maintains design and selection data indexed by component ID.
 */
class WEBVSP_GEOMETRY_STATE {

  /**
   * Creates the geometry state and its per-component accessors.
   * @param {AppState} state
   * @param {Scene} scene
   * @returns {object}
   */
  static createGeometryState(state, scene) {

    /**
     * @param {WvspGeometryData} entry
     * @returns {XFormParams}
     */
    const createXformDefaultsForEntry = (entry) =>
      entry.type === 'wing' ? cloneWingXformDefaults() : cloneXformDefaults();

    /**
     * @param {number} value
     * @param {number} fallback
     */
    const normalizeFinite = (value, fallback) => (Number.isFinite(value) ? value : fallback);

    /**
     * @param {number} value
     * @param {number} fallback
     */
    const normalizePriority = (value, fallback) =>
      Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback;

    /**
     * @param {MassProps | null} [incoming]
     * @returns {MassProps}
     */
    const normalizeMassProps = (incoming) => {
      const defaults = cloneMassPropsDefaults();
      if(!incoming) {
        return defaults;
      }
      const construction = ['auto', 'solid', 'shell', 'specified', 'excluded'].includes(incoming.construction)
        ? incoming.construction : incoming.shell ? 'shell' : 'auto';
      return {
        construction,
        massSource: ['density', 'area', 'assigned'].includes(incoming.massSource)
          ? incoming.massSource : incoming.shell ? 'area' : 'density',
        shellThickness: clampNonNegativeOr(incoming.shellThickness, 0),
        assignedMass: clampNonNegativeOr(incoming.assignedMass, 0),
        shellReference: ['inner', 'outer'].includes(incoming.shellReference) ? incoming.shellReference : 'mid',
        usePreset: incoming.usePreset === true,
        flipNormal: incoming.flipNormal === true,
        taperAxis: ['x', 'y', 'z'].includes(incoming.taperAxis) ? incoming.taperAxis : 'none',
        endThickness: clampNonNegativeOr(incoming.endThickness, 0),
        density: clampNonNegativeOr(incoming.density, defaults.density),
        massArea: clampNonNegativeOr(incoming.massArea, defaults.massArea),
        shell: construction === 'shell' || (construction === 'auto' && incoming.shell === true),
        priority: normalizePriority(incoming.priority, defaults.priority),
        pointMass: clampNonNegativeOr(incoming.pointMass, defaults.pointMass),
        cgX: normalizeFinite(incoming.cgX, defaults.cgX),
        cgY: normalizeFinite(incoming.cgY, defaults.cgY),
        cgZ: normalizeFinite(incoming.cgZ, defaults.cgZ),
        ixx: clampNonNegativeOr(incoming.ixx, defaults.ixx),
        iyy: clampNonNegativeOr(incoming.iyy, defaults.iyy),
        izz: clampNonNegativeOr(incoming.izz, defaults.izz),
        ixy: normalizeFinite(incoming.ixy, defaults.ixy),
        ixz: normalizeFinite(incoming.ixz, defaults.ixz),
        iyz: normalizeFinite(incoming.iyz, defaults.iyz),
        mass: normalizeFinite(incoming.mass, defaults.mass),
        volume: normalizeFinite(incoming.volume, defaults.volume),
        area: normalizeFinite(incoming.area, defaults.area)
      };
    };

    /**
     * @param {string} id
     * @returns {WvspGeometryData | null}
     */
    const getGeometryEntry = (id) => {
      const entry = state.geometryById.get(id);
      if(!entry) {
        return null;
      }
      if(!entry.xform) {
        entry.xform = createXformDefaultsForEntry(entry);
      }
      entry.massProps = normalizeMassProps(entry.massProps ?? null);
      return entry;
    };

    /**
     * @param {string} id
     * @param {GeometryType} [type]
     * @returns {WvspGeometryData}
     */
    const ensureGeometryEntry = (id, type) => {
      const existing = getGeometryEntry(id);
      if(existing) {
        if(type) {
          existing.type = type;
        }
        return existing;
      }

      /**
       * @type {WvspGeometryData}
       */
      const created = {
        type,
        xform: type === 'wing' ? cloneWingXformDefaults() : cloneXformDefaults(),
        massProps: cloneMassPropsDefaults()
      };
      state.geometryById.set(id, created);
      return created;
    };

    /**
     * @param {WvspGeometryData} entry
     * @returns {XFormParams}
     */
    const ensureEntryXform = (entry) => {
      if(!entry.xform) {
        entry.xform = createXformDefaultsForEntry(entry);
      }
      return entry.xform;
    };

    /**
     * @type {Partial<Record<GeometryType, (entry: WvspGeometryData) => void>>}
     */
    const entryInitializers = {
      wing: (entry) => {
        if(!entry.wing) {
          const plan = cloneWingPlanDefaults();
          const sections = createSectionState(plan);
          const seed = createSeedAirfoilParams(plan);
          const desiredCount = Math.max(1, sections.sections.length) + 1;
          entry.wing = {
            plan,
            sections,
            controlSurfaces: { surfaces: [], activeIndex: -1 },
            airfoils: {
              sections: Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed)),
              activeIndex: 0
            }
          };
        } else {
          const incomingPlan = entry.wing.plan ?? {};
          const { rootCap, tipCap, ...planValues } = incomingPlan;
          entry.wing.plan = {
            ...cloneWingPlanDefaults(),
            ...planValues,
            solid: incomingPlan.solid === true || rootCap === 'flat' || tipCap === 'flat'
          };
          if(!entry.wing.sections) {
            entry.wing.sections = createSectionState(entry.wing.plan);
          }
          if(!entry.wing.airfoils) {
            const seed = createSeedAirfoilParams(entry.wing.plan);
            const desiredCount = Math.max(1, entry.wing.sections.sections.length) + 1;
            entry.wing.airfoils = {
              sections: Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed)),
              activeIndex: 0
            };
          }
          if(!entry.wing.controlSurfaces) {
            entry.wing.controlSurfaces = { surfaces: [], activeIndex: -1 };
          }
        }
      },
      fuselage: (entry) => {
        if(!entry.fuselage) {
          entry.fuselage = {
            design: cloneFuselageDesignDefaults(),
            xsecs: createFuselageXSecState()
          };
        } else {
          if(!entry.fuselage.xsecs) {
            entry.fuselage.xsecs = createFuselageXSecState();
          }
          const incomingDesign = entry.fuselage.design ?? {};
          const { startCap, endCap, solid, ...designValues } = incomingDesign;
          const hasWallThickness = entry.fuselage.xsecs.sections
            .some((section) => Number(section.wallThickness) > 0);
          const legacySolid = solid === true || startCap === 'flat' || endCap === 'flat';
          const surfaceType = ['open', 'solid', 'thin'].includes(incomingDesign.surfaceType)
            ? incomingDesign.surfaceType
            : hasWallThickness ? 'thin' : legacySolid ? 'solid' : 'open';
          entry.fuselage.design = {
            ...cloneFuselageDesignDefaults(),
            ...designValues,
            surfaceType
          };
        }
      },
      'rocket-body': (entry) => {
        if(!entry.rocketBody) {
          entry.rocketBody = {
            design: cloneRocketBodyDesignDefaults(),
            profile: createRocketBodyProfileState()
          };
        } else {
          entry.rocketBody.design = {
            ...cloneRocketBodyDesignDefaults(),
            ...entry.rocketBody.design,
            customNosePoints: entry.rocketBody.design?.customNosePoints?.map((point) => ({ ...point }))
              ?? cloneRocketBodyDesignDefaults().customNosePoints
          };
          if(!entry.rocketBody.profile) {
            entry.rocketBody.profile = createRocketBodyProfileState();
          }
        }
      },
      ...Object.fromEntries(primitiveShapes.map((shape) => [shape, (entry) => {
        entry[shape] ??= {};
        entry[shape].design ??= createPrimitiveDesign(shape);
      }])),
      pod: (entry) => {
        if(!entry.pod) {
          entry.pod = { design: clonePodDesignDefaults() };
        } else if(!entry.pod.design) {
          entry.pod.design = clonePodDesignDefaults();
        }
      },
      bor: (entry) => {
        if(!entry.bor) {
          entry.bor = {
            design: cloneBorDesignDefaults(),
            xsecs: createBorXSecState()
          };
        } else {
          if(!entry.bor.design) {
            entry.bor.design = cloneBorDesignDefaults();
          }
          if(!entry.bor.xsecs) {
            entry.bor.xsecs = createBorXSecState();
          }
        }
      },
      human: (entry) => {
        if(!entry.human) {
          entry.human = {
            anthropometric: cloneHumanAnthropometricDefaults(),
            pose: cloneHumanPoseDefaults()
          };
        } else {
          if(!entry.human.anthropometric) {
            entry.human.anthropometric = cloneHumanAnthropometricDefaults();
          }
          if(!entry.human.pose) {
            entry.human.pose = cloneHumanPoseDefaults();
          }
        }
      },
      duct: (entry) => {
        if(!entry.duct) {
          entry.duct = { design: cloneDuctDesignDefaults() };
        } else if(!entry.duct.design) {
          entry.duct.design = cloneDuctDesignDefaults();
        }
      },
      prop: (entry) => {
        if(!entry.prop) {
          entry.prop = {
            design: clonePropDesignDefaults(),
            curves: clonePropCurvesDefaults(),
            sections: createPropSectionState(),
            more: clonePropMoreDefaults()
          };
        } else {
          if(!entry.prop.design) {
            entry.prop.design = clonePropDesignDefaults();
          }
          if(!entry.prop.curves) {
            entry.prop.curves = clonePropCurvesDefaults();
          }
          if(!entry.prop.sections) {
            entry.prop.sections = createPropSectionState();
          }
          if(!entry.prop.more) {
            entry.prop.more = clonePropMoreDefaults();
          }
        }
      },
      image: (entry) => {
        if(!entry.image) {
          entry.image = cloneImageDefaults();
        }
      },
      external: () => {}
    };

    /**
     * @param {string} id
     * @param {GeometryType} type
     * @returns {WvspGeometryData}
     */
    const ensureEntryForType = (id, type) => {
      const entry = ensureGeometryEntry(id, type);
      entry.type = type;
      entryInitializers[type]?.(entry);
      ensureEntryXform(entry);
      return entry;
    };

    /**
     * @param {string} id
     * @param {GeometryType} type
     * @param {{ ensure?: boolean }} [options]
     * @returns {WvspGeometryData | null}
     */
    const getEntryForType = (id, type, options) => {
      const entry = state.geometryById.get(id);
      if(entry?.type && entry.type !== type) {
        return null;
      }
      if(options?.ensure === false) {
        return entry ?? null;
      }
      return ensureEntryForType(id, type);
    };

    /**
     * @param {string} id
     * @param {ExternalGeometryData} [payload]
     * @returns {WvspGeometryData}
     */
    const ensureExternalEntry = (id, payload) => {
      const entry = ensureEntryForType(id, 'external');
      if(payload) {
        entry.external = payload;
      }
      return entry;
    };

    /**
     * @param {string} id
     * @returns {WingSectionState | null}
     */
    const getWingSectionState = (id) => {
      const wingEntry = getEntryForType(id, 'wing');
      const wing = wingEntry?.wing;
      if(!wing) {
        return null;
      }
      if(!wing.sections) {
        wing.sections = createSectionState(wing.plan ?? cloneWingPlanDefaults());
      }
      return wing.sections;
    };

    /**
     * @param {string} id
     * @returns {number}
     */
    const getAirfoilCountForWing = (id) => {
      const sectionState = getWingSectionState(id);
      const sectionCount = sectionState?.sections.length ?? 1;
      return Math.max(1, sectionCount) + 1;
    };

    /**
     * @param {string} id
     * @returns {AirfoilsState | null}
     */
    const getWingAirfoilsState = (id) => {
      const wingEntry = getEntryForType(id, 'wing');
      const wing = wingEntry?.wing;
      const params = wing?.plan;
      if(!params) {
        return null;
      }
      const desiredCount = getAirfoilCountForWing(id);
      const existing = wing?.airfoils;
      if(!existing) {
        const seed = createSeedAirfoilParams(params);
        const sections = Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed));

        /**
         * @type {AirfoilsState}
         */
        const created = { sections, activeIndex: 0 };
        if(wing) {
          wing.airfoils = created;
        }
        return created;
      }

      if(existing.sections.length < desiredCount) {
        const last = existing.sections[existing.sections.length - 1] ?? createSeedAirfoilParams(params);
        while(existing.sections.length < desiredCount) {
          existing.sections.push(cloneAirfoilParams(last));
        }
      } else if(existing.sections.length > desiredCount) {
        existing.sections = existing.sections.slice(0, desiredCount);
      }

      existing.activeIndex = Math.min(existing.activeIndex, Math.max(0, desiredCount - 1));
      return existing;
    };

    /**
     * @param {string} id
     * @returns {FuselageDesignParams | null}
     */
    const getFuselageDesignParams = (id) => {
      const fuselage = getEntryForType(id, 'fuselage');
      return fuselage?.fuselage?.design ?? null;
    };

    /**
     * Returns the dedicated rocket-body design block, creating a rocket entry when
     * a newly added tree node has not been materialized in geometry state yet.
     * @param {string} id
     * @returns {import('../types.js').RocketBodyDesignParams | null}
     */
    const getRocketBodyDesignParams = (id) => {
      const entry = getEntryForType(id, 'rocket-body');
      return entry?.rocketBody?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {BoxDesignParams | null}
     */
    const getBoxDesignParams = (id) => {
      const entry = getEntryForType(id, 'box');
      return entry?.box?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {SphereDesignParams | null}
     */
    const getSphereDesignParams = (id) => getEntryForType(id, 'sphere')?.sphere?.design ?? null;

    /**
     * @param {string} id
     * @returns {CylinderDesignParams | null}
     */
    const getCylinderDesignParams = (id) => {
      const entry = getEntryForType(id, 'cylinder');
      return entry?.cylinder?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {ConeDesignParams | null}
     */
    const getConeDesignParams = (id) => {
      const entry = getEntryForType(id, 'cone');
      return entry?.cone?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {DiskDesignParams | null}
     */
    const getDiskDesignParams = (id) => {
      const entry = getEntryForType(id, 'disk');
      return entry?.disk?.design ?? null;
    };

    /**
     * @param {string} id Plane node identifier.
     * @returns {PlaneDesignParams | null} Editable local XZ dimensions.
     */
    const getPlaneDesignParams = (id) => getEntryForType(id, 'plane')?.plane?.design ?? null;

    /**
     * @param {string} id
     * @returns {EllipsoidDesignParams | null}
     */
    const getEllipsoidDesignParams = (id) => {
      const entry = getEntryForType(id, 'ellipsoid');
      return entry?.ellipsoid?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {PodDesignParams | null}
     */
    const getPodDesignParams = (id) => {
      const entry = getEntryForType(id, 'pod');
      return entry?.pod?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {BorDesignParams | null}
     */
    const getBorDesignParams = (id) => {
      const entry = getEntryForType(id, 'bor');
      return entry?.bor?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {HumanAnthropometricParams | null}
     */
    const getHumanAnthropometricParams = (id) => {
      const entry = getEntryForType(id, 'human');
      return entry?.human?.anthropometric ?? null;
    };

    /**
     * @param {string} id
     * @returns {HumanPoseParams | null}
     */
    const getHumanPoseParams = (id) => {
      const entry = getEntryForType(id, 'human');
      return entry?.human?.pose ?? null;
    };

    /**
     * @param {string} id
     * @returns {DuctDesignParams | null}
     */
    const getDuctDesignParams = (id) => {
      const entry = getEntryForType(id, 'duct');
      return entry?.duct?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {PropDesignParams | null}
     */
    const getPropDesignParams = (id) => {
      const entry = getEntryForType(id, 'prop');
      return entry?.prop?.design ?? null;
    };

    /**
     * @param {string} id
     * @returns {PropCurves | null}
     */
    const getPropCurves = (id) => {
      const entry = getEntryForType(id, 'prop');
      return entry?.prop?.curves ?? null;
    };

    /**
     * @param {string} id
     * @returns {PropSectionState | null}
     */
    const getPropSectionState = (id) => {
      const entry = getEntryForType(id, 'prop');
      return entry?.prop?.sections ?? null;
    };

    /**
     * @param {string} id
     * @returns {PropMoreParams | null}
     */
    const getPropMoreParams = (id) => {
      const entry = getEntryForType(id, 'prop');
      return entry?.prop?.more ?? null;
    };

    /**
     * @param {string} id
     * @returns {XSecState | null}
     */
    const getFuselageXSecState = (id) => {
      const fuselage = getEntryForType(id, 'fuselage');
      return fuselage?.fuselage?.xsecs ?? null;
    };

    /**
     * Moves the editable body stations with the nose shoulder when the nose
     * length changes, preserving each station's relative position in the body.
     * @param {RocketStation[]} stations Ordered rocket stations.
     * @param {number} noseLengthFrac Nose length as a fraction of total length.
     */
    const alignRocketStationsToNose = (stations, noseLengthFrac) => {
      if(stations.length < 2) {
        return;
      }
      const target = Math.max(0.02, Math.min(0.9, noseLengthFrac));
      const oldShoulder = Math.max(0.02, Math.min(0.99, stations[0].x));
      const oldSpan = Math.max(Number.EPSILON, 1 - oldShoulder);
      const newSpan = 1 - target;
      stations[0].x = target;
      for(let index = 1; index < stations.length - 1; index += 1) {
        const relative = Math.max(0, Math.min(1, (stations[index].x - oldShoulder) / oldSpan));
        stations[index].x = target + relative * newSpan;
      }
      stations[stations.length - 1].x = 1;
      const gap = Math.max(Number.EPSILON,
        Math.min(1.0e-6, newSpan / Math.max(2, stations.length * 2)));
      for(let index = 1; index < stations.length - 1; index += 1) {
        const maximum = 1 - gap * (stations.length - 1 - index);
        stations[index].x = Math.min(maximum, Math.max(stations[index - 1].x + gap, stations[index].x));
      }
    };

    /** @param {string} id @returns {RocketProfileState | null} */
    const getRocketBodyProfile = (id) => {
      const entry = state.geometryById.get(id);
      if(entry?.type !== 'rocket-body') {
        return null;
      }
      entryInitializers['rocket-body'](entry);
      const profile = entry.rocketBody?.profile;
      const design = entry.rocketBody?.design;
      const stations = profile?.stations ?? [];
      const needsNormalization = stations.length < 2
        || !Number.isInteger(profile?.activeIndex)
        || profile.activeIndex < 0
        || profile.activeIndex >= stations.length
        || Math.abs((stations[0]?.x ?? Number.NaN) - (design?.noseLengthFrac ?? Number.NaN)) > 1.0e-9
        || stations.some((station, index) => !Number.isFinite(station.x)
          || !Number.isFinite(station.radius)
          || !Number.isFinite(station.thickness)
          || !Number.isFinite(station.tessellation)
          || !station.shape
          || station.thickness > station.radius
          || (index > 0 && station.x <= stations[index - 1].x));
      if(needsNormalization) {
        entry.rocketBody.profile = normalizeRocketProfile(profile, design?.noseLengthFrac);
      }
      return entry.rocketBody?.profile ?? null;
    };

    /**
     * Adapts Rocket Body stations to the shared XSec editor without creating a
     * second geometry representation. The accessors write directly to the
     * rocket profile, so shape edits and station edits use the same state.
     * @param {string} id Rocket-body geometry ID.
     * @returns {XSecState | null} Shared cross-section editor view.
     */
    const getRocketBodyXSecState = (id) => {
      const profile = getRocketBodyProfile(id);
      if(!profile) {
        return null;
      }
      return {
        get activeIndex() {
          return profile.activeIndex;
        },
        set activeIndex(value) {
          profile.activeIndex = Math.min(Math.max(Math.round(value), 0), profile.stations.length - 1);
        },
        sections: profile.stations.map((station) => {
          const shape = station.shape ?? cloneCrossSectionDefaults();
          return {
            id: station.id,
            get name() {
              return station.id;
            },
            set name(_value) {},
            get xLoc() {
              return station.x;
            },
            set xLoc(value) {
              station.x = value;
            },
            yLoc: 0,
            zLoc: 0,
            get sectUTess() {
              return station.tessellation;
            },
            set sectUTess(value) {
              station.tessellation = Math.max(1, Math.round(value));
            },
            shape,
            skinning: createSkinningParams()
          };
        }),
        clipboard: null
      };
    };

    /**
     * Applies a named or custom nose profile to a rocket body's forward stations.
     * @param {string} id Rocket-body geometry ID.
     * @param {import('../types.js').RocketBodyDesignParams['noseProfile']} profile Profile family.
     * @param {number} noseLengthFrac Nose length as a fraction of total body length.
     * @returns {RocketProfileState | null} Updated longitudinal profile.
     */
    const applyRocketBodyNoseProfile = (id, profile, noseLengthFrac) => {
      const entry = state.geometryById.get(id);
      if(entry?.type !== 'rocket-body') {
        return null;
      }
      entryInitializers['rocket-body'](entry);
      const design = entry.rocketBody.design;
      design.noseProfile = profile;
      design.noseLengthFrac = Math.max(0.02, Math.min(0.9, noseLengthFrac));
      const current = entry.rocketBody.profile;
      if(current.stations.length < 2) {
        const fallback = createRocketBodyProfileState();
        current.stations = fallback.stations;
      }
      // The first editable XSec is the nose shoulder. Keep it aligned to the
      // Design-tab nose length while preserving its user-controlled radius and
      // wall thickness; generated nose samples never enter this station list.
      alignRocketStationsToNose(current.stations, design.noseLengthFrac);
      current.activeIndex = Math.min(Math.max(current.activeIndex, 0), current.stations.length - 1);
      return current;
    };

    /**
     * @param {string} id
     * @returns {XSecState | null}
     */
    const getBorXSecState = (id) => {
      const entry = getEntryForType(id, 'bor');
      return entry?.bor?.xsecs ?? null;
    };

    /**
     * @param {XSecState} stateRef
     * @returns {XSec}
     */
    const getActiveXSec = (stateRef) => getActiveItem(stateRef);

    /**
     * @param {XSec} source
     * @param {string} fallbackName
     * @param {string} [fallbackId]
     * @returns {XSec}
     */
    const normalizeXSec = (source, fallbackName, fallbackId) => {
      const resolvedId = source.id || fallbackId || allocateXSecId().id;

      /**
       * @param {number} value
       */
      const clampOffset = (value) => Math.min(1, Math.max(-1, value));
      const yLoc = Number.isFinite(source.yLoc) ? clampOffset(source.yLoc) : 0;
      const zLoc = Number.isFinite(source.zLoc) ? clampOffset(source.zLoc) : 0;
      const shape = cloneCrossSectionParams({
        ...cloneCrossSectionDefaults(),
        ...(source.shape ?? {})
      });
      shape.width = Math.max(0, Number.isFinite(shape.width) ? shape.width : 0);
      shape.height = Math.max(0, Number.isFinite(shape.height) ? shape.height : 0);

      /**
       * @param {SkinControl} control
       * @param {SkinControl} fallback
       * @returns {SkinControl}
       */
      const normalizeControl = (control, fallback) => ({
        angle: Number.isFinite(control.angle) ? control.angle : fallback.angle,
        slew: Number.isFinite(control.slew) ? control.slew : fallback.slew,
        strength: Number.isFinite(control.strength) ? Math.max(0, control.strength) : fallback.strength,
        curvature: Number.isFinite(control.curvature) ? control.curvature : fallback.curvature,
        angleSet: !!control.angleSet,
        slewSet: !!control.slewSet,
        strengthSet: !!control.strengthSet,
        curvatureSet: !!control.curvatureSet
      });

      /**
       * @param {SkinSide} side
       * @param {SkinSide} fallback
       * @returns {SkinSide}
       */
      const normalizeSide = (side, fallback) => ({
        continuity: Number.isFinite(side.continuity)
          ? Math.min(2, Math.max(0, Math.round(side.continuity)))
          : fallback.continuity,
        left: normalizeControl(side.left, fallback.left),
        right: normalizeControl(side.right, fallback.right),
        equal: {
          angle: !!side.equal.angle,
          slew: !!side.equal.slew,
          strength: !!side.equal.strength,
          curvature: !!side.equal.curvature
        }
      });
      const fallbackSkin = createSkinningParams();
      const sourceSkin = source.skinning ? cloneSkinningParams(source.skinning) : cloneSkinningParams(fallbackSkin);

      /**
       * @type {SkinningParams}
       */
      const skinning = {
        allSym: !!sourceSkin.allSym,
        tbSym: !!sourceSkin.tbSym,
        rlSym: !!sourceSkin.rlSym,
        top: normalizeSide(sourceSkin.top, fallbackSkin.top),
        right: normalizeSide(sourceSkin.right, fallbackSkin.right),
        bottom: normalizeSide(sourceSkin.bottom, fallbackSkin.bottom),
        left: normalizeSide(sourceSkin.left, fallbackSkin.left)
      };
      return {
        id: resolvedId,
        name: source.name || fallbackName,
        xLoc: Number.isFinite(source.xLoc) ? source.xLoc : 0,
        ...(Number.isFinite(source.radius) ? { radius: Math.max(0, source.radius) } : {}),
        wallThickness: Number.isFinite(source.wallThickness) ? Math.max(0, source.wallThickness) : 0,
        yLoc,
        zLoc,
        sectUTess: Math.max(1, Math.round(source.sectUTess || 16)),
        shape,
        skinning
      };
    };

    /**
     * Normalizes the rocket's independent axial profile.
     * @param {RocketProfileState | null | undefined} incoming New profile.
     * @param {number} [noseLengthFrac] Nose length used to align the shoulder.
     * @returns {RocketProfileState}
     */
    const normalizeRocketProfile = (incoming, noseLengthFrac) => {
      const fallback = createRocketBodyProfileState();
      const source = incoming?.stations ?? [];
      let stations = source.map((station, index) => {
        const fallbackStation = fallback.stations[Math.min(index, fallback.stations.length - 1)];
        const shape = cloneCrossSectionParams({
          ...fallbackStation.shape,
          ...(station.shape ?? {})
        });
        shape.width = Math.max(0, Number.isFinite(station.shape?.width) ? shape.width : (station.radius || 0) * 2);
        shape.height = Math.max(0, Number.isFinite(station.shape?.height) ? shape.height : shape.width);
        if(shape.type === 'circle') {
          shape.height = shape.width;
        }
        const radius = shape.width * 0.5;
        return {
          id: station.id || `rocket-station-${index + 1}`,
          x: Number.isFinite(station.x) ? Math.max(0, Math.min(1, station.x)) : 0,
          radius,
          thickness: Number.isFinite(station.thickness)
            ? Math.max(0, Math.min(radius, station.thickness))
            : 0,
          tessellation: Math.max(1, Math.round(station.tessellation || 16)),
          shape
        };
      }).sort((a, b) => a.x - b.x);
      if(stations.length < 2) {
        stations = fallback.stations.map((station) => ({ ...station }));
      }
      stations[0].x = Math.max(0.02, stations[0].x);
      stations[stations.length - 1].x = 1;
      if(Number.isFinite(noseLengthFrac)) {
        alignRocketStationsToNose(stations, noseLengthFrac);
      } else {
        const gap = Math.max(Number.EPSILON,
          Math.min(1.0e-6, (stations.at(-1).x - stations[0].x) / Math.max(2, stations.length * 2)));
        for(let index = 1; index < stations.length - 1; index += 1) {
          const maximum = 1 - gap * (stations.length - 1 - index);
          stations[index].x = Math.min(maximum, Math.max(stations[index - 1].x + gap, stations[index].x));
        }
      }
      const activeIndex = Number.isInteger(incoming?.activeIndex) ? incoming.activeIndex : 0;
      return {
        stations,
        activeIndex: Math.min(Math.max(activeIndex, 0), stations.length - 1),
        endCap: incoming?.endCap === 'open' ? 'open' : 'closed'
      };
    };

    /**
     * @param {XSecState | null} [incoming]
     * @returns {XSecState}
     */
    const normalizeFuselageXSecState = (incoming) => {
      if(!incoming || incoming.sections.length < 2) {
        return createFuselageXSecState();
      }

      const cloned = cloneXSecState(incoming);
      const sections = cloned.sections.map((section, index) =>
        normalizeXSec(section, section.name || `XSec ${index + 1}`, section.id)
      );

      if(sections.length >= 2) {
        sections[0].xLoc = 0;
        sections[sections.length - 1].xLoc = 1;
        for(let i = 1; i < sections.length - 1; i += 1) {
          const prev = sections[i - 1].xLoc;
          const next = sections[i + 1].xLoc;
          const clamped = Math.min(Math.max(sections[i].xLoc, prev), next);
          sections[i].xLoc = Number.isFinite(clamped) ? clamped : prev;
        }
      }

      const activeIndex = Math.min(Math.max(incoming.activeIndex ?? 0, 0), Math.max(0, sections.length - 1));
      const clipboard = incoming.clipboard
        ? normalizeXSec(incoming.clipboard, incoming.clipboard.name || 'XSec', incoming.clipboard.id)
        : null;

      return { sections, activeIndex, clipboard };
    };

    /**
     * @param {XSecState | null} [incoming]
     * @returns {XSecState}
     */
    const normalizeBorXSecState = (incoming) => {
      if(!incoming || incoming.sections.length === 0) {
        return createBorXSecState();
      }
      const cloned = cloneXSecState(incoming);
      const base = cloned.sections[0] ?? createBorXSecState().sections[0];
      const normalized = normalizeXSec(base, base.name || 'XSec 1', base.id);
      cloned.sections = [normalized];
      cloned.activeIndex = 0;
      cloned.clipboard = null;
      return cloned;
    };

    /**
     * @param {{ sections: unknown[]; activeIndex: number } | null} stateRef
     * @param {number} index
     * @param {number} minSections
     */
    const removeIndexedSection = (
      stateRef,
      index,
      minSections
    ) => {
      if(!stateRef || stateRef.sections.length <= minSections) {
        return;
      }
      const removeAt = Math.min(Math.max(index, 0), stateRef.sections.length - 1);
      stateRef.sections.splice(removeAt, 1);
      if(removeAt < stateRef.activeIndex) {
        stateRef.activeIndex -= 1;
      } else if(removeAt === stateRef.activeIndex && stateRef.activeIndex > 0) {
        stateRef.activeIndex -= 1;
      }
    };

    /**
     * @param {string} geomId
     * @param {number} index
     * @param {number} sourceIndex
     */
    const insertFuselageXSec = (geomId, index, sourceIndex) => {
      const stateRef = getFuselageXSecState(geomId);
      if(!stateRef) {
        return;
      }
      const insertAt = Math.min(Math.max(index, 0), stateRef.sections.length);
      const sourceAt = Math.min(Math.max(sourceIndex, 0), stateRef.sections.length - 1);
      const source = stateRef.sections[sourceAt] ?? createFuselageXSecState().sections[0];
      const cloned = normalizeXSec(source, source.name || 'XSec');
      const nextId = allocateXSecId().id;
      stateRef.sections.splice(insertAt, 0, {
        ...cloned,
        id: nextId,
        name: cloned.name
      });
      if(insertAt <= stateRef.activeIndex) {
        stateRef.activeIndex += 1;
      }
    };

    /**
     * @param {string} geomId
     * @param {number} index
     */
    const removeFuselageXSec = (geomId, index) => {
      removeIndexedSection(getFuselageXSecState(geomId), index, 2);
    };

    /**
     * @param {string} id
     * @returns {ImageGeometryData | null}
     */
    const getImageParams = (id) => {
      const entry = getEntryForType(id, 'image');
      return entry?.image ?? null;
    };

    /**
     * @param {ImageGeometryData | null} [incoming]
     * @returns {ImageGeometryData}
     */
    const normalizeImageParams = (incoming) => {
      const defaults = cloneImageDefaults();
      if(!incoming) {
        return defaults;
      }
      const width = positiveOr(incoming.width, defaults.width);
      const height = positiveOr(incoming.height, defaults.height);
      const aspectCandidate =
        typeof incoming.imageAspect === 'number' && Number.isFinite(incoming.imageAspect) && incoming.imageAspect > 0
          ? incoming.imageAspect
          : height > 0
            ? width / height
            : defaults.imageAspect;
      return {
        src: incoming.src ?? null,
        fileName: incoming.fileName ?? null,
        width,
        height,
        keepAspect: typeof incoming.keepAspect === 'boolean' ? incoming.keepAspect : defaults.keepAspect,
        imageAspect: aspectCandidate ?? null
      };
    };

    /**
     * @param {PodDesignParams | null} [incoming]
     * @returns {PodDesignParams}
     */
    const normalizePodDesignParams = (incoming) => {
      const defaults = clonePodDesignDefaults();
      if(!incoming) {
        return defaults;
      }
      const fineRatio = Number.isFinite(incoming.fineRatio) ? incoming.fineRatio : defaults.fineRatio;
      return {
        length: positiveOr(incoming.length, defaults.length),
        fineRatio: Math.max(1, fineRatio)
      };
    };

    /**
     * @param {BorDesignParams | null} [incoming]
     * @returns {BorDesignParams}
     */
    const normalizeBorDesignParams = (incoming) => {
      const defaults = cloneBorDesignDefaults();
      if(!incoming) {
        return defaults;
      }
      const angle = Number.isFinite(incoming.angle) ? incoming.angle : defaults.angle;
      return {
        diameter: clampNonNegativeOr(incoming.diameter, defaults.diameter),
        angle: Math.min(180, Math.max(-180, angle))
      };
    };

    /**
     * @type {HumanAnthropometricParams['lengthUnit'][]}
     */
    const humanLengthUnits = ['mm', 'cm', 'm', 'in', 'ft', 'yd'];

    /**
     * @type {Record<HumanAnthropometricParams['lengthUnit'], number>}
     */
    const lengthUnitToMm = {
      mm: 1,
      cm: 10,
      m: 1000,
      in: 25.4,
      ft: 304.8,
      yd: 914.4
    };

    /**
     * @param {number} value
     * @param {HumanAnthropometricParams['lengthUnit']} from
     * @param {HumanAnthropometricParams['lengthUnit']} to
     */
    const convertLength = (
      value,
      from,
      to
    ) => value * (lengthUnitToMm[from] / lengthUnitToMm[to]);

    /**
     * @type {HumanAnthropometricParams['massUnit'][]}
     */
    const humanMassUnits = ['g', 'kg', 'tonne', 'lbm', 'slug', 'lbfsec2in'];

    /**
     * @type {HumanAnthropometricParams['gender'][]}
     */
    const humanGenders = ['male', 'female'];

    /**
     * @type {HumanPoseParams['presetPose'][]}
     */
    const humanPresets = ['standing', 'sitting'];

    /**
     * @param {HumanAnthropometricParams | null} [incoming]
     * @returns {HumanAnthropometricParams}
     */
    const normalizeHumanAnthropometricParams = (
      incoming
    ) => {
      const defaults = cloneHumanAnthropometricDefaults();
      if(!incoming) {
        return defaults;
      }
      const lengthUnit = humanLengthUnits.includes(incoming.lengthUnit) ? incoming.lengthUnit : defaults.lengthUnit;
      const massUnit = humanMassUnits.includes(incoming.massUnit) ? incoming.massUnit : defaults.massUnit;
      const gender = humanGenders.includes(incoming.gender) ? incoming.gender : defaults.gender;
      const statureDefault = convertLength(1755, 'mm', lengthUnit);
      const statureMin = convertLength(1500, 'mm', lengthUnit);
      const statureMax = convertLength(2000, 'mm', lengthUnit);
      return {
        lengthUnit,
        massUnit,
        gender,
        stature: clampRangeOr(incoming.stature, statureMin, statureMax, statureDefault),
        staturePct: clampRangeOr(incoming.staturePct, 0.05, 0.95, defaults.staturePct),
        bmi: clampRangeOr(incoming.bmi, 16, 55, defaults.bmi),
        bmiPct: clampRangeOr(incoming.bmiPct, 0.05, 0.95, defaults.bmiPct),
        mass: clampRangeOr(incoming.mass, 0, 1.0e6, defaults.mass),
        volume: clampRangeOr(incoming.volume, 0, 1.0e12, defaults.volume),
        autoDensity: !!incoming.autoDensity,
        age: clampRangeOr(incoming.age, 18, 80, defaults.age),
        sitFrac: clampRangeOr(incoming.sitFrac, 0.4, 0.6, defaults.sitFrac),
        showSkeleton: !!incoming.showSkeleton
      };
    };

    /**
     * @param {HumanPoseParams | null} [incoming]
     * @returns {HumanPoseParams}
     */
    const normalizeHumanPoseParams = (incoming) => {
      const defaults = cloneHumanPoseDefaults();
      if(!incoming) {
        return defaults;
      }
      const presetPose = humanPresets.includes(incoming.presetPose) ? incoming.presetPose : defaults.presetPose;
      const rlSym = !!incoming.rlSym;

      /**
       * @type {HumanPoseParams}
       */
      const normalized = {
        presetPose,
        rlSym,
        wristRt: clampRangeOr(incoming.wristRt, -90, 90, defaults.wristRt),
        forearmRt: clampRangeOr(incoming.forearmRt, -90, 90, defaults.forearmRt),
        elbowRt: clampRangeOr(incoming.elbowRt, 0, 150, defaults.elbowRt),
        shoulderAbadRt: clampRangeOr(incoming.shoulderAbadRt, -40, 170, defaults.shoulderAbadRt),
        shoulderFeRt: clampRangeOr(incoming.shoulderFeRt, -30, 180, defaults.shoulderFeRt),
        shoulderIeRt: clampRangeOr(incoming.shoulderIeRt, -30, 100, defaults.shoulderIeRt),
        hipAbadRt: clampRangeOr(incoming.hipAbadRt, -45, 45, defaults.hipAbadRt),
        hipFeRt: clampRangeOr(incoming.hipFeRt, -15, 130, defaults.hipFeRt),
        kneeRt: clampRangeOr(incoming.kneeRt, 0, 140, defaults.kneeRt),
        ankleRt: clampRangeOr(incoming.ankleRt, -15, 15, defaults.ankleRt),
        wristLt: clampRangeOr(incoming.wristLt, -90, 90, defaults.wristLt),
        forearmLt: clampRangeOr(incoming.forearmLt, -90, 90, defaults.forearmLt),
        elbowLt: clampRangeOr(incoming.elbowLt, 0, 150, defaults.elbowLt),
        shoulderAbadLt: clampRangeOr(incoming.shoulderAbadLt, -40, 170, defaults.shoulderAbadLt),
        shoulderFeLt: clampRangeOr(incoming.shoulderFeLt, -30, 180, defaults.shoulderFeLt),
        shoulderIeLt: clampRangeOr(incoming.shoulderIeLt, -30, 100, defaults.shoulderIeLt),
        hipAbadLt: clampRangeOr(incoming.hipAbadLt, -45, 45, defaults.hipAbadLt),
        hipFeLt: clampRangeOr(incoming.hipFeLt, -15, 130, defaults.hipFeLt),
        kneeLt: clampRangeOr(incoming.kneeLt, 0, 140, defaults.kneeLt),
        ankleLt: clampRangeOr(incoming.ankleLt, -15, 15, defaults.ankleLt),
        back: clampRangeOr(incoming.back, -15, 45, defaults.back),
        waist: clampRangeOr(incoming.waist, -15, 45, defaults.waist),
        nod: clampRangeOr(incoming.nod, -40, 50, defaults.nod),
        rotateHead: clampRangeOr(incoming.rotateHead, -80, 80, defaults.rotateHead)
      };
      if(rlSym) {
        normalized.wristLt = normalized.wristRt;
        normalized.forearmLt = normalized.forearmRt;
        normalized.elbowLt = normalized.elbowRt;
        normalized.shoulderAbadLt = normalized.shoulderAbadRt;
        normalized.shoulderFeLt = normalized.shoulderFeRt;
        normalized.shoulderIeLt = normalized.shoulderIeRt;
        normalized.hipAbadLt = normalized.hipAbadRt;
        normalized.hipFeLt = normalized.hipFeRt;
        normalized.kneeLt = normalized.kneeRt;
        normalized.ankleLt = normalized.ankleRt;
      }
      return normalized;
    };

    /**
     * @param {DuctDesignParams | null} [incoming]
     * @returns {DuctDesignParams}
     */
    const normalizeDuctDesignParams = (incoming) => {
      const defaults = cloneDuctDesignDefaults();
      if(!incoming) {
        return defaults;
      }
      const spine = incoming.spine ?? defaults.spine;
      const width = positiveOr(spine.width, defaults.spine.width);
      const height = positiveOr(spine.height, defaults.spine.height);
      const shape = clampRangeOr(Number(spine.shape), -1, 1, defaults.spine.shape);

      const airfoil = incoming.airfoil ?? defaults.airfoil;
      const chord = positiveOr(airfoil.chord, defaults.airfoil.chord);
      const thickness = Number.isFinite(airfoil.thickness) ? Math.max(0, airfoil.thickness) : defaults.airfoil.thickness;
      const camber = Number.isFinite(airfoil.camber) ? airfoil.camber : defaults.airfoil.camber;
      const camberLoc = Number.isFinite(airfoil.camberLoc)
        ? Math.min(1, Math.max(0, airfoil.camberLoc))
        : defaults.airfoil.camberLoc;
      const invert = !!airfoil.invert;
      const chordDivs = Number.isFinite(incoming.chordDivs)
        ? Math.max(4, Math.round(incoming.chordDivs))
        : defaults.chordDivs;

      return {
        spine: { width, height, shape },
        airfoil: { chord, thickness, camber, camberLoc, invert },
        chordDivs
      };
    };

    /**
     * @param {number} value
     * @param {string} label
     */
    const requireFinite = (value, label) => {
      if(!Number.isFinite(value)) {
        throw new Error(`Invalid prop ${label}`);
      }
      return value;
    };

    /**
     * @param {number} value
     * @param {number} min
     * @param {number} max
     * @param {string} label
     */
    const requireRange = (value, min, max, label) => {
      const finite = requireFinite(value, label);
      if(finite < min || finite > max) {
        throw new Error(`Prop ${label} out of range`);
      }
      return finite;
    };

    /**
     * @param {number} value
     * @param {number} min
     * @param {string} label
     */
    const requireMin = (value, min, label) => {
      const finite = requireFinite(value, label);
      if(finite < min) {
        throw new Error(`Prop ${label} below ${min}`);
      }
      return finite;
    };

    /**
     * @param {number} value
     * @param {string} label
     */
    const requirePositive = (value, label) => {
      if(!isPositive(value)) {
        throw new Error(`Prop ${label} must be positive`);
      }
      return value;
    };

    /**
     * @param {number} value
     * @param {string} label
     */
    const requireInteger = (value, label) => {
      const finite = requireFinite(value, label);
      if(!Number.isInteger(finite)) {
        throw new Error(`Invalid prop ${label}`);
      }
      return finite;
    };

    /**
     * @param {boolean} value
     * @param {string} label
     */
    const requireBoolean = (value, label) => {
      if(typeof value !== 'boolean') {
        throw new Error(`Invalid prop ${label}`);
      }
      return value;
    };

    /**
     * @param {PropDesignParams | null} [incoming]
     * @returns {PropDesignParams}
     */
    const normalizePropDesignParams = (incoming) => {
      if(!incoming) {
        throw new Error('Missing prop design params');
      }

      /**
       * @param {PropDesignParams['propMode']} value
       */
      const requirePropMode = (value) => {
        if(value !== 'disk' && value !== 'both' && value !== 'blades') {
          throw new Error('Invalid prop mode');
        }
        return value;
      };
      const diameter = requirePositive(incoming.diameter, 'diameter');
      const numBlades = requireMin(Math.round(requireFinite(incoming.numBlades, 'numBlades')), 1, 'numBlades');
      const rotate = requireFinite(incoming.rotate, 'rotate');
      const beta34 = requireFinite(incoming.beta34, 'beta34');
      const feather = requireFinite(incoming.feather, 'feather');
      const useBeta34 = requireBoolean(incoming.useBeta34, 'useBeta34');
      const precone = requireFinite(incoming.precone, 'precone');
      const construct = requireRange(incoming.construct, 0, 1, 'construct');
      const featherAxis = requireFinite(incoming.featherAxis, 'featherAxis');
      const featherOffset = requireFinite(incoming.featherOffset, 'featherOffset');
      const reverse = requireBoolean(incoming.reverse, 'reverse');
      const cylindricalSections = requireBoolean(incoming.cylindricalSections, 'cylindricalSections');
      const propMode = requirePropMode(incoming.propMode);
      const afLimit = requireRange(incoming.afLimit, 0, 1, 'afLimit');
      const chordDivs = requireMin(Math.round(requireFinite(incoming.chordDivs, 'chordDivs')), 4, 'chordDivs');
      return {
        diameter,
        numBlades,
        rotate,
        beta34,
        feather,
        useBeta34,
        precone,
        construct,
        featherAxis,
        featherOffset,
        reverse,
        cylindricalSections,
        propMode,
        afLimit,
        chordDivs
      };
    };

    /**
     * @param {PropCurves['chord'] | undefined} incoming
     * @returns {PropCurves['chord']}
     */
    const normalizePropCurve = (incoming) => {
      if(!incoming || !Array.isArray(incoming.points) || incoming.points.length < 2) {
        throw new Error('Prop curve requires at least 2 points');
      }
      const type = incoming.type;
      if(type !== 'linear' && type !== 'pchip' && type !== 'cedit' && type !== 'approx_cedit') {
        throw new Error('Invalid prop curve type');
      }
      const points = incoming.points
        .map((point, index) => ({
          r: requireRange(point.r, 0, 1, `curve.r[${index}]`),
          value: requireFinite(point.value, `curve.value[${index}]`)
        }))
        .sort((a, b) => a.r - b.r);
      if(points.length < 2) {
        throw new Error('Prop curve requires at least 2 points');
      }
      return { type, points };
    };

    /**
     * @param {PropCurves | null} [incoming]
     * @returns {PropCurves}
     */
    const normalizePropCurves = (incoming) => {
      if(!incoming) {
        throw new Error('Missing prop curves');
      }
      return {
        chord: normalizePropCurve(incoming.chord),
        twist: normalizePropCurve(incoming.twist),
        rake: normalizePropCurve(incoming.rake),
        skew: normalizePropCurve(incoming.skew),
        sweep: normalizePropCurve(incoming.sweep),
        axial: normalizePropCurve(incoming.axial),
        tangential: normalizePropCurve(incoming.tangential),
        thickness: normalizePropCurve(incoming.thickness),
        cli: normalizePropCurve(incoming.cli)
      };
    };

    /**
     * @param {PropSection} source
     * @returns {PropSection}
     */
    const normalizePropSection = (source) => {
      if(!source.id) {
        throw new Error('Missing prop section id');
      }
      if(typeof source.name !== 'string') {
        throw new Error('Missing prop section name');
      }
      if(!source.airfoil) {
        throw new Error('Missing prop section airfoil');
      }
      if(!source.transform) {
        throw new Error('Missing prop section transform');
      }
      const radiusFrac = requireRange(source.radiusFrac, 0, 1, 'section.radiusFrac');
      const sectUTess = requireMin(requireInteger(source.sectUTess, 'section.sectUTess'), 1, 'section.sectUTess');
      const airfoil = cloneAirfoilParams(source.airfoil);
      const transform = source.transform;
      return {
        id: source.id,
        name: source.name,
        radiusFrac,
        sectUTess,
        airfoil,
        transform: {
          deltaX: requireFinite(transform.deltaX, 'section.transform.deltaX'),
          deltaY: requireFinite(transform.deltaY, 'section.transform.deltaY'),
          theta: requireFinite(transform.theta, 'section.transform.theta'),
          scale: requirePositive(transform.scale, 'section.transform.scale'),
          shiftLE: requireFinite(transform.shiftLE, 'section.transform.shiftLE')
        }
      };
    };

    /**
     * @param {PropSectionState | null} [incoming]
     * @returns {PropSectionState}
     */
    const normalizePropSectionState = (incoming) => {
      if(!incoming || !Array.isArray(incoming.sections) || incoming.sections.length < 2) {
        throw new Error('Prop section state requires at least 2 sections');
      }
      const sections = incoming.sections.map((section) => normalizePropSection(section));
      for(let i = 1; i < sections.length; i += 1) {
        if(sections[i].radiusFrac < sections[i - 1].radiusFrac) {
          throw new Error('Prop sections must be sorted by radius');
        }
      }
      const activeIndex = requireInteger(incoming.activeIndex, 'section.activeIndex');
      if(activeIndex < 0 || activeIndex >= sections.length) {
        throw new Error('Prop section activeIndex out of range');
      }
      const clipboard = incoming.clipboard ? normalizePropSection(incoming.clipboard) : null;
      return { sections, activeIndex, clipboard };
    };

    /**
     * @param {PropMoreParams | null} [incoming]
     * @returns {PropMoreParams}
     */
    const normalizePropMoreParams = (incoming) => {
      if(!incoming) {
        throw new Error('Missing prop more params');
      }
      return {
        foldAngle: requireFinite(incoming.foldAngle, 'more.foldAngle'),
        radFoldAxis: requireRange(incoming.radFoldAxis, 0, 1, 'more.radFoldAxis'),
        axialFoldAxis: requireRange(incoming.axialFoldAxis, -1, 1, 'more.axialFoldAxis'),
        offsetFoldAxis: requireRange(incoming.offsetFoldAxis, -1, 1, 'more.offsetFoldAxis'),
        azimuthFoldDir: requireRange(incoming.azimuthFoldDir, -90, 90, 'more.azimuthFoldDir'),
        elevationFoldDir: requireRange(incoming.elevationFoldDir, -90, 90, 'more.elevationFoldDir')
      };
    };

    /**
     * @param {string} id
     * @returns {ExternalGeometryData | null}
     */
    const getExternalParams = (id) => {
      const entry = getEntryForType(id, 'external', { ensure: false });
      return entry?.external ?? null;
    };

    /**
     * @param {ExternalGeometryData | null} [incoming]
     * @returns {ExternalGeometryData}
     */
    const normalizeExternalParams = (incoming) => {
      if(!incoming) {
        return { format: 'stl', fileName: null, positions: [], indices: [] };
      }
      const format = incoming.format === 'glb' ? 'glb' : 'stl';
      const positions = Array.isArray(incoming.positions) ? incoming.positions : [];
      const indices = Array.isArray(incoming.indices) ? incoming.indices : [];
      return {
        format,
        fileName: incoming.fileName ?? null,
        positions,
        indices
      };
    };

    /**
     * @param {AirfoilsState} stateRef
     * @returns {AirfoilParams}
     */
    const getActiveWingAirfoil = (stateRef) =>
      stateRef.sections[Math.min(Math.max(stateRef.activeIndex, 0), stateRef.sections.length - 1)];

    /**
     * @param {string} id
     * @returns {GeometryAppearance | null}
     */
    const getAppearance = (id) => {
      const entry = ensureGeometryEntry(id);
      if(entry.appearance) {
        return entry.appearance;
      }
      const created = createDefaultAppearance();
      entry.appearance = created;
      return created;
    };

    /**
     * @param {GeometryAppearance | null} [incoming]
     * @returns {GeometryAppearance}
     */
    const normalizeAppearanceState = (incoming) =>
      normalizeAppearance(incoming);

    /**
     * @param {string} id
     * @returns {MassProps | null}
     */
    const getMassProps = (id) => {
      const entry = ensureGeometryEntry(id);
      entry.massProps = normalizeMassProps(entry.massProps ?? null);
      return entry.massProps;
    };

    /**
     * @param {WingParams} params
     * @param {WingSectionState} sectionState
     * @param {AirfoilsState | null} [incoming]
     * @returns {AirfoilsState}
     */
    const normalizeWingAirfoilsState = (
      params,
      sectionState,
      incoming
    ) => {
      const desiredCount = Math.max(1, sectionState.sections.length) + 1;
      let sections = (incoming?.sections ?? []).map((section) => cloneAirfoilParams(section));
      if(sections.length === 0) {
        const seed = createSeedAirfoilParams(params);
        sections = Array.from({ length: desiredCount }, () => cloneAirfoilParams(seed));
      } else if(sections.length < desiredCount) {
        const last = sections[sections.length - 1] ?? createSeedAirfoilParams(params);
        while(sections.length < desiredCount) {
          sections.push(cloneAirfoilParams(last));
        }
      } else if(sections.length > desiredCount) {
        sections = sections.slice(0, desiredCount);
      }

      const nextIndex = Math.min(Math.max(incoming?.activeIndex ?? 0, 0), sections.length - 1);
      return { sections, activeIndex: nextIndex };
    };

    /**
     * @param {string} geomId
     * @param {number} index
     * @param {number} sourceIndex
     */
    const insertWingAirfoil = (geomId, index, sourceIndex) => {
      const stateRef = getWingAirfoilsState(geomId);
      if(!stateRef) {
        return;
      }
      const insertAt = Math.min(Math.max(index, 0), stateRef.sections.length);
      const sourceAt = Math.min(Math.max(sourceIndex, 0), stateRef.sections.length - 1);
      const source = stateRef.sections[sourceAt] ?? cloneAirfoilDefaults();
      stateRef.sections.splice(insertAt, 0, cloneAirfoilParams(source));
      if(insertAt <= stateRef.activeIndex) {
        stateRef.activeIndex += 1;
      }
    };

    /**
     * @param {string} geomId
     * @param {number} index
     */
    const removeWingAirfoil = (geomId, index) => {
      removeIndexedSection(getWingAirfoilsState(geomId), index, 2);
    };

    /**
     * @param {string} id
     */
    const removeGeometry = (id) => {
      scene.removeGeometry(id);
      state.geometryById.delete(id);
      if(state.activeGeometryId === id) {
        state.activeGeometryId = null;
        scene.setSelection(null);
        state.lastSectionIndex = null;
      }
      scene.updateStatsMesh();
    };

    /**
     * Restores all editable geometry parameters for one node while preserving
     * identity, placement, appearance, and mass properties.
     * @param {string} id Geometry node identifier.
     * @returns {boolean} Whether a parameter block was reset.
     */
    const resetGeometryParams = (id) => {
      const entry = state.geometryById.get(id);
      if(!entry || entry.type === 'external' || !entryInitializers[entry.type]) {
        return false;
      }
      const key = entry.type === 'rocket-body' ? 'rocketBody' : entry.type;
      delete entry[key];
      entryInitializers[entry.type](entry);
      return true;
    };

    /**
     * Returns a fresh default design block without changing the project.
     * @param {string} type Geometry type.
     * @returns {any | null} Default design parameters.
     */
    const getDefaultDesignParams = (type) => {
      const entry = { type };
      const initializer = entryInitializers[type];
      if(!initializer) {
        return null;
      }
      initializer(entry);
      const key = type === 'rocket-body' ? 'rocketBody' : type;
      return entry[key]?.design ?? entry[key]?.plan ?? null;
    };

    const clearAllGeometry = () => {
      const ids = Array.from(state.geometryById.keys());
      ids.forEach((id) => removeGeometry(id));
      state.geometryById.clear();
      state.lastTabByNode.clear();
      state.activeGeometryId = null;
      state.activeNodeId = null;
      state.lastSectionIndex = null;
      scene.setSelection(null);
      scene.updateStatsMesh();
    };

    return {
      getGeometryEntry,
      getWingSectionState,
      getWingAirfoilsState,
      getActiveWingAirfoil,
      getFuselageDesignParams,
      getRocketBodyDesignParams,
      getBoxDesignParams,
      getSphereDesignParams,
      getCylinderDesignParams,
      getConeDesignParams,
      getDiskDesignParams,
      getPlaneDesignParams,
      getEllipsoidDesignParams,
      getPodDesignParams,
      getBorDesignParams,
      getHumanAnthropometricParams,
      getHumanPoseParams,
      getDuctDesignParams,
      getPropDesignParams,
      getPropCurves,
      getPropSectionState,
      getPropMoreParams,
      getFuselageXSecState,
      getRocketBodyProfile,
      getRocketBodyXSecState,
      applyRocketBodyNoseProfile,
      getBorXSecState,
      getActiveXSec,
      normalizeFuselageXSecState,
      normalizeRocketProfile,
      normalizeBorXSecState,
      insertFuselageXSec,
      removeFuselageXSec,
      getImageParams,
      normalizeImageParams,
      // Keep the per-shape state API available to existing scripts.
      normalizeBoxDesignParams: (incoming) => createPrimitiveDesign('box', incoming),
      normalizeSphereDesignParams: (incoming) => createPrimitiveDesign('sphere', incoming),
      normalizeCylinderDesignParams: (incoming) => createPrimitiveDesign('cylinder', incoming),
      normalizeConeDesignParams: (incoming) => createPrimitiveDesign('cone', incoming),
      normalizeDiskDesignParams: (incoming) => createPrimitiveDesign('disk', incoming),
      normalizePlaneDesignParams: (incoming) => createPrimitiveDesign('plane', incoming),
      normalizeEllipsoidDesignParams: (incoming) => createPrimitiveDesign('ellipsoid', incoming),
      normalizePodDesignParams,
      normalizeBorDesignParams,
      normalizeHumanAnthropometricParams,
      normalizeHumanPoseParams,
      normalizeDuctDesignParams,
      normalizePropDesignParams,
      normalizePropCurves,
      normalizePropSectionState,
      normalizePropMoreParams,
      getExternalParams,
      normalizeExternalParams,
      getAppearance,
      normalizeAppearanceState,
      getMassProps,
      normalizeMassProps,
      normalizeWingAirfoilsState,
      insertWingAirfoil,
      removeWingAirfoil,
      ensureExternalEntry,
      getXform: (id) => {
        const entry = getGeometryEntry(id);
        if(!entry) {
          return null;
        }
        return ensureEntryXform(entry);
      },
      ensureXform: (id) => ensureEntryXform(ensureGeometryEntry(id)),
      removeGeometry,
      resetGeometryParams,
      getDefaultDesignParams,
      clearAllGeometry
    };
  }
}

export const { createGeometryState } = WEBVSP_GEOMETRY_STATE;
