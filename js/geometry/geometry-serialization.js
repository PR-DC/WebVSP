/**
 * @file WebVSP geometry serialization module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */
/** @typedef {import('../types.js').AirfoilsState} AirfoilsState */
/** @typedef {import('../types.js').BoxDesignParams} BoxDesignParams */
/** @typedef {import('../types.js').CylinderDesignParams} CylinderDesignParams */
/** @typedef {import('../types.js').ConeDesignParams} ConeDesignParams */
/** @typedef {import('../types.js').DisplayMode} DisplayMode */
/** @typedef {import('../types.js').DiskDesignParams} DiskDesignParams */
/** @typedef {import('../types.js').EllipsoidDesignParams} EllipsoidDesignParams */
/** @typedef {import('../types.js').PodDesignParams} PodDesignParams */
/** @typedef {import('../types.js').BorDesignParams} BorDesignParams */
/** @typedef {import('../types.js').HumanAnthropometricParams} HumanAnthropometricParams */
/** @typedef {import('../types.js').HumanPoseParams} HumanPoseParams */
/** @typedef {import('../types.js').DuctDesignParams} DuctDesignParams */
/** @typedef {import('../types.js').PropCurves} PropCurves */
/** @typedef {import('../types.js').PropDesignParams} PropDesignParams */
/** @typedef {import('../types.js').PropMoreParams} PropMoreParams */
/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */
/** @typedef {import('../types.js').MassProps} MassProps */
/** @typedef {import('../types.js').WingSectionState} WingSectionState */
/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */
/** @typedef {import('../types.js').WvspFile} WvspFile */
/** @typedef {import('../types.js').WvspGeometryData} WvspGeometryData */
/** @typedef {import('../types.js').WingParams} WingParams */
/** @typedef {import('../types.js').XSecState} XSecState */
/** @typedef {import('../types.js').RocketProfileState} RocketProfileState */
/** @typedef {import('../types.js').PropSectionState} PropSectionState */
import { getEffectiveDisplayMode } from '../ui/geometry-browser-panel.js';
/** @typedef {import('../ui/geometry-browser-panel.js').GeometryNode} GeometryNode */
/** @typedef {import('../ui/geometry-browser-panel.js').GeometryState} GeometryState */
/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
/** @typedef {import('./geometry-types.js').GeometryType} GeometryType */
import {
  cloneWingPlanDefaults,
  cloneBoxDesignDefaults,
  cloneCylinderDesignDefaults,
  cloneConeDesignDefaults,
  cloneDiskDesignDefaults,
  cloneEllipsoidDesignDefaults,
  clonePodDesignDefaults,
  cloneBorDesignDefaults,
  cloneDuctDesignDefaults,
  cloneFuselageDesignDefaults,
  cloneRocketBodyDesignDefaults,
  cloneXformDefaults,
  cloneWingXformDefaults,
  createFuselageXSecState,
  createRocketBodyProfileState,
  createBorXSecState,
  createSectionState,
  setNextXSecId,
  setNextSectionId,
  setNextPropSectionId
} from './geometry-defaults.js';
import { getMaxPropSectionId, getMaxSectionId, getMaxXSecId } from './geometry-sections.js';
import { normalizeAppearance } from './geometry-appearance.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} SerializationDeps
 * @property {() => void} clearAllGeometry
 * @property {(id: string) => void} updateGeometryMesh
 * @property {(id: string) => void} applyXformToRender
 * @property {( params: WingParams, sectionState: WingSectionState, incoming?: AirfoilsState | null ) => AirfoilsState} normalizeWingAirfoilsState
 * @property {(incoming?: GeometryAppearance | null) => GeometryAppearance} normalizeAppearanceState
 * @property {(incoming?: XSecState | null) => XSecState} normalizeFuselageXSecState
 * @property {(incoming?: RocketProfileState | null, noseLengthFrac?: number) => RocketProfileState} normalizeRocketProfile
 * @property {(incoming?: ImageGeometryData | null) => ImageGeometryData} normalizeImageParams
 * @property {(incoming?: BoxDesignParams | null) => BoxDesignParams} normalizeBoxDesignParams
 * @property {(incoming?: CylinderDesignParams | null) => CylinderDesignParams} normalizeCylinderDesignParams
 * @property {(incoming?: ConeDesignParams | null) => ConeDesignParams} normalizeConeDesignParams
 * @property {(incoming?: DiskDesignParams | null) => DiskDesignParams} normalizeDiskDesignParams
 * @property {(incoming?: EllipsoidDesignParams | null) => EllipsoidDesignParams} normalizeEllipsoidDesignParams
 * @property {(incoming?: PodDesignParams | null) => PodDesignParams} normalizePodDesignParams
 * @property {(incoming?: BorDesignParams | null) => BorDesignParams} normalizeBorDesignParams
 * @property {(incoming?: HumanAnthropometricParams | null) => HumanAnthropometricParams} normalizeHumanAnthropometricParams
 * @property {(incoming?: HumanPoseParams | null) => HumanPoseParams} normalizeHumanPoseParams
 * @property {(incoming?: DuctDesignParams | null) => DuctDesignParams} normalizeDuctDesignParams
 * @property {(incoming?: XSecState | null) => XSecState} normalizeBorXSecState
 * @property {(incoming?: PropDesignParams | null) => PropDesignParams} normalizePropDesignParams
 * @property {(incoming?: PropCurves | null) => PropCurves} normalizePropCurves
 * @property {(incoming?: PropSectionState | null) => PropSectionState} normalizePropSectionState
 * @property {(incoming?: PropMoreParams | null) => PropMoreParams} normalizePropMoreParams
 * @property {(incoming?: WvspGeometryData['external'] | null) => WvspGeometryData['external']} normalizeExternalParams
 * @property {(incoming?: MassProps | null) => MassProps} normalizeMassProps
 * @property {(mode: DisplayMode) => void} setDisplayMode
 */

/**
 * @typedef {object} TreeApi
 * @property {() => GeometryState} getGeometryState
 * @property {(state: GeometryState) => void} setGeometryState
 * @property {(id: string) => void} selectGeometryNode
 */

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
const cloneJson = (value) => JSON.parse(JSON.stringify(value));

/**
 * @param {AppState} state
 * @param {Scene} scene
 * @param {SerializationDeps} deps
 */
export const createGeometrySerialization = (state, scene, deps) => {
  /**
   * @typedef {NonNullable<WvspGeometryData['xform']>} ResolvedXform
   */

  /**
   * @typedef {object} BuildContext
   * @property {GeometryNode} node
   * @property {WvspGeometryData} entry
   * @property {WvspGeometryData} base
   * @property {Record<string, WvspGeometryData>} geometries
   */

  /**
   * @typedef {object} ApplyContext
   * @property {GeometryNode} node
   * @property {WvspGeometryData | undefined} geometryData
   * @property {ResolvedXform} xform
   * @property {GeometryAppearance} appearance
   * @property {MassProps} massProps
   */

  /**
   * @typedef {object} GeometryHandler
   * @property {(context: BuildContext) => void} build
   * @property {(context: ApplyContext) => void} apply
   */

  /**
   * @param {GeometryType} type
   */
  const getXformDefaults = (type) => (type === 'wing' ? cloneWingXformDefaults() : cloneXformDefaults());

  /**
   * @type {Partial<Record<GeometryType, GeometryHandler>>}
   */
  const geometryHandlers = {
    wing: {
      build: ({ node, entry, base, geometries }) => {
        const incomingPlan = entry.wing?.plan ?? {};
        const { rootCap, tipCap, ...planValues } = incomingPlan;
        const plan = {
          ...cloneWingPlanDefaults(),
          ...planValues,
          solid: incomingPlan.solid === true || rootCap === 'flat' || tipCap === 'flat'
        };
        const sections = entry.wing?.sections ?? createSectionState(plan);
        const airfoils = entry.wing?.airfoils ?? deps.normalizeWingAirfoilsState(plan, sections, null);
        entry.wing = {
          plan,
          sections,
          airfoils
        };
        geometries[node.id] = {
          ...base,
          wing: {
            plan: cloneJson(plan),
            sections: cloneJson(sections),
            airfoils: cloneJson(airfoils)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const incomingPlan = geometryData?.wing?.plan ?? {};
        const { rootCap, tipCap, ...planValues } = incomingPlan;
        const plan = {
          ...cloneWingPlanDefaults(),
          ...planValues,
          solid: incomingPlan.solid === true || rootCap === 'flat' || tipCap === 'flat'
        };
        const sections = geometryData?.wing?.sections ?? createSectionState(plan);
        const airfoils = deps.normalizeWingAirfoilsState(plan, sections, geometryData?.wing?.airfoils ?? null);
        state.geometryById.set(node.id, {
          type: 'wing',
          wing: {
            plan,
            sections,
            airfoils
          },
          massProps,
          xform,
          appearance
        });
      }
    },
    fuselage: {
      build: ({ node, entry, base, geometries }) => {
        const incomingDesign = entry.fuselage?.design ?? {};
        const { startCap, endCap, solid, ...designValues } = incomingDesign;
        const xsecs = deps.normalizeFuselageXSecState(entry.fuselage?.xsecs ?? createFuselageXSecState());
        const hasWallThickness = xsecs.sections.some((section) => Number(section.wallThickness) > 0);
        const legacySolid = solid === true || startCap === 'flat' || endCap === 'flat';
        const surfaceType = ['open', 'solid', 'thin'].includes(incomingDesign.surfaceType)
          ? incomingDesign.surfaceType
          : hasWallThickness ? 'thin' : legacySolid ? 'solid' : 'open';
        const design = {
          ...cloneFuselageDesignDefaults(),
          ...designValues,
          surfaceType
        };
        entry.fuselage = { design, xsecs };
        geometries[node.id] = {
          ...base,
          fuselage: {
            design: cloneJson(design),
            xsecs: cloneJson(xsecs)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const incomingDesign = geometryData?.fuselage?.design ?? {};
        const { startCap, endCap, solid, ...designValues } = incomingDesign;
        const xsecs = deps.normalizeFuselageXSecState(geometryData?.fuselage?.xsecs ?? createFuselageXSecState());
        const hasWallThickness = xsecs.sections.some((section) => Number(section.wallThickness) > 0);
        const legacySolid = solid === true || startCap === 'flat' || endCap === 'flat';
        const surfaceType = ['open', 'solid', 'thin'].includes(incomingDesign.surfaceType)
          ? incomingDesign.surfaceType
          : hasWallThickness ? 'thin' : legacySolid ? 'solid' : 'open';
        const design = {
          ...cloneFuselageDesignDefaults(),
          ...designValues,
          surfaceType
        };
        state.geometryById.set(node.id, {
          type: 'fuselage',
          fuselage: { design, xsecs },
          massProps,
          xform,
          appearance
        });
      }
    },
    'rocket-body': {
      build: ({ node, entry, base, geometries }) => {
        const defaults = cloneRocketBodyDesignDefaults();
        const design = {
          ...defaults,
          ...(entry.rocketBody?.design ?? {}),
          customNosePoints: entry.rocketBody?.design?.customNosePoints ?? defaults.customNosePoints
        };
        const profile = deps.normalizeRocketProfile(entry.rocketBody?.profile, design.noseLengthFrac);
        entry.rocketBody = { design, profile };
        geometries[node.id] = {
          ...base,
          rocketBody: {
            design: cloneJson(design),
            profile: cloneJson(profile)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const defaults = cloneRocketBodyDesignDefaults();
        const design = {
          ...defaults,
          ...(geometryData?.rocketBody?.design ?? {}),
          customNosePoints: geometryData?.rocketBody?.design?.customNosePoints ?? defaults.customNosePoints
        };
        const profile = deps.normalizeRocketProfile(geometryData?.rocketBody?.profile, design.noseLengthFrac);
        state.geometryById.set(node.id, {
          type: 'rocket-body',
          rocketBody: { design, profile },
          massProps,
          xform,
          appearance
        });
      }
    },
    box: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.box?.design ?? cloneBoxDesignDefaults();
        entry.box = { design };
        geometries[node.id] = {
          ...base,
          box: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeBoxDesignParams(geometryData?.box?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'box',
          box: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    cylinder: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.cylinder?.design ?? cloneCylinderDesignDefaults();
        entry.cylinder = { design };
        geometries[node.id] = {
          ...base,
          cylinder: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeCylinderDesignParams(geometryData?.cylinder?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'cylinder',
          cylinder: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    cone: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.cone?.design ?? cloneConeDesignDefaults();
        entry.cone = { design };
        geometries[node.id] = {
          ...base,
          cone: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeConeDesignParams(geometryData?.cone?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'cone',
          cone: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    disk: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.disk?.design ?? cloneDiskDesignDefaults();
        entry.disk = { design };
        geometries[node.id] = {
          ...base,
          disk: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeDiskDesignParams(geometryData?.disk?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'disk',
          disk: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    ellipsoid: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.ellipsoid?.design ?? cloneEllipsoidDesignDefaults();
        entry.ellipsoid = { design };
        geometries[node.id] = {
          ...base,
          ellipsoid: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeEllipsoidDesignParams(geometryData?.ellipsoid?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'ellipsoid',
          ellipsoid: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    pod: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.pod?.design ?? clonePodDesignDefaults();
        entry.pod = { design };
        geometries[node.id] = {
          ...base,
          pod: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizePodDesignParams(geometryData?.pod?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'pod',
          pod: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    bor: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.bor?.design ?? cloneBorDesignDefaults();
        const xsecs = deps.normalizeBorXSecState(entry.bor?.xsecs ?? createBorXSecState());
        entry.bor = { design, xsecs };
        geometries[node.id] = {
          ...base,
          bor: {
            design: cloneJson(design),
            xsecs: cloneJson(xsecs)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeBorDesignParams(geometryData?.bor?.design ?? null);
        const xsecs = deps.normalizeBorXSecState(geometryData?.bor?.xsecs ?? createBorXSecState());
        state.geometryById.set(node.id, {
          type: 'bor',
          bor: { design, xsecs },
          massProps,
          xform,
          appearance
        });
      }
    },
    human: {
      build: ({ node, entry, base, geometries }) => {
        const anthropometric = deps.normalizeHumanAnthropometricParams(entry.human?.anthropometric ?? null);
        const pose = deps.normalizeHumanPoseParams(entry.human?.pose ?? null);
        entry.human = { anthropometric, pose };
        geometries[node.id] = {
          ...base,
          human: {
            anthropometric: cloneJson(anthropometric),
            pose: cloneJson(pose)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const anthropometric = deps.normalizeHumanAnthropometricParams(geometryData?.human?.anthropometric ?? null);
        const pose = deps.normalizeHumanPoseParams(geometryData?.human?.pose ?? null);
        state.geometryById.set(node.id, {
          type: 'human',
          human: { anthropometric, pose },
          massProps,
          xform,
          appearance
        });
      }
    },
    duct: {
      build: ({ node, entry, base, geometries }) => {
        const design = entry.duct?.design ?? cloneDuctDesignDefaults();
        entry.duct = { design };
        geometries[node.id] = {
          ...base,
          duct: {
            design: cloneJson(design)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizeDuctDesignParams(geometryData?.duct?.design ?? null);
        state.geometryById.set(node.id, {
          type: 'duct',
          duct: { design },
          massProps,
          xform,
          appearance
        });
      }
    },
    prop: {
      build: ({ node, entry, base, geometries }) => {
        const design = deps.normalizePropDesignParams(entry.prop?.design ?? null);
        const curves = deps.normalizePropCurves(entry.prop?.curves ?? null);
        const sections = deps.normalizePropSectionState(entry.prop?.sections ?? null);
        const more = deps.normalizePropMoreParams(entry.prop?.more ?? null);
        entry.prop = { design, curves, sections, more };
        geometries[node.id] = {
          ...base,
          prop: {
            design: cloneJson(design),
            curves: cloneJson(curves),
            sections: cloneJson(sections),
            more: cloneJson(more)
          }
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const design = deps.normalizePropDesignParams(geometryData?.prop?.design ?? null);
        const curves = deps.normalizePropCurves(geometryData?.prop?.curves ?? null);
        const sections = deps.normalizePropSectionState(geometryData?.prop?.sections ?? null);
        const more = deps.normalizePropMoreParams(geometryData?.prop?.more ?? null);
        state.geometryById.set(node.id, {
          type: 'prop',
          prop: { design, curves, sections, more },
          massProps,
          xform,
          appearance
        });
      }
    },
    image: {
      build: ({ node, entry, base, geometries }) => {
        const image = entry.image ?? deps.normalizeImageParams(null);
        entry.image = image;
        geometries[node.id] = {
          ...base,
          image: cloneJson(image)
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const image = deps.normalizeImageParams(geometryData?.image ?? null);
        state.geometryById.set(node.id, {
          type: 'image',
          image,
          massProps,
          xform,
          appearance
        });
      }
    },
    external: {
      build: ({ node, entry, base, geometries }) => {
        const external = deps.normalizeExternalParams(entry.external ?? null);
        entry.external = external;
        geometries[node.id] = {
          ...base,
          external: cloneJson(external)
        };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const external = deps.normalizeExternalParams(geometryData?.external ?? null);
        state.geometryById.set(node.id, {
          type: 'external',
          external,
          massProps,
          xform,
          appearance
        });
      }
    }
  };

  /**
   * @param {GeometryState} tree
   * @param {(root: GeometryNode) => GeometryNode[]} collectGeometryNodes
   */
  const buildWvspData = (tree, collectGeometryNodes) => {
    const geometryNodes = collectGeometryNodes(tree.root);
    /**
     * @type {Record<string, WvspGeometryData>}
     */
    const geometries = {};
    geometryNodes.forEach((node) => {
      const entry = state.geometryById.get(node.id);
      if(!entry) {
        return;
      }
      const xform = entry.xform ?? getXformDefaults(node.type);
      if(!entry.xform) {
        entry.xform = xform;
      }
      const appearance = entry.appearance ?? normalizeAppearance();
      if(!entry.appearance) {
        entry.appearance = appearance;
      }
      const massProps = deps.normalizeMassProps(entry.massProps ?? null);
      entry.massProps = massProps;
      /**
       * @type {WvspGeometryData}
       */
      const base = {
        type: node.type,
        xform: cloneJson(xform),
        appearance: cloneJson(appearance ?? normalizeAppearance()),
        massProps: cloneJson(massProps)
      };
      const handler = geometryHandlers[node.type];
      if(!handler) {
        return;
      }
      handler.build({ node, entry, base, geometries });
    });
    return {
      version: 1,
      tree,
      geometries,
      displayMode: state.displayMode,
      exportScale: state.exportScale
    };
  };

  /**
   * @param {WvspFile} data
   * @param {TreeApi} treeApi
   * @param {(root: GeometryNode) => GeometryNode[]} collectGeometryNodes
   */
  const applyWvspData = (
    data,
    treeApi,
    collectGeometryNodes
  ) => {
    deps.clearAllGeometry();
    treeApi.setGeometryState(data.tree);

    state.displayMode = data.displayMode ?? state.displayMode;
    state.exportScale = Number.isFinite(data.exportScale) && data.exportScale > 0 ? data.exportScale : 1;
    deps.setDisplayMode(state.displayMode);

    const geometryNodes = collectGeometryNodes(data.tree.root);
    geometryNodes.forEach((node) => {
      const geometryData = data.geometries[node.id];
      const xform = geometryData?.xform ?? getXformDefaults(node.type);
      const appearance = deps.normalizeAppearanceState(geometryData?.appearance ?? null);
      const massProps = deps.normalizeMassProps(geometryData?.massProps ?? null);

      const handler = geometryHandlers[node.type];
      if(handler) {
        handler.apply({ node, geometryData, xform, appearance, massProps });
      }

      deps.updateGeometryMesh(node.id);
      deps.applyXformToRender(node.id);
      scene.setGeometryLabel(node.id, node.label);
      if(typeof node.visible === 'boolean') {
        scene.setGeometryVisible(node.id, node.visible);
      }
      const effective = getEffectiveDisplayMode(node.id, state.displayMode);
      scene.setGeometryDisplayMode(node.id, effective, node.displayMode === 'inherit');
    });

    const sectionRecord = Object.fromEntries(state.geometryById.entries());
    setNextSectionId(getMaxSectionId(sectionRecord) + 1);
    setNextPropSectionId(getMaxPropSectionId(sectionRecord) + 1);

    const xsecRecord = Object.fromEntries(state.geometryById.entries());
    setNextXSecId(getMaxXSecId(xsecRecord) + 1);
    treeApi.selectGeometryNode(data.tree.selectedId || 'root');
  };

  return { buildWvspData, applyWvspData };
};
