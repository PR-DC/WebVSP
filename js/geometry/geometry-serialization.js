/**
 * @file WebVSP geometry serialization module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../types.js').AirfoilsState} AirfoilsState */

/** @typedef {import('../types.js').DisplayMode} DisplayMode */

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
import { WEBVSP_CONTROL_SURFACES } from './geometry-control-surface-editor.js';
import { createPrimitiveDesign, primitiveShapes } from './geometry-primitives.js';
import { migrateMassSettings } from './legacy-mass-settings.js';
import { WEBVSP_SURFACE_TYPE } from './surface-type.js';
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
 * @property {import('./geometry-booleans.js').WEBVSP_BOOLEANS} booleans Rebuilds linked results after their operands.
 * @property {(incoming?: WvspGeometryData['external'] | null) => WvspGeometryData['external']} normalizeExternalParams
 * @property {(incoming?: MassProps | null) => MassProps} normalizeMassProps
 * @property {(mode: DisplayMode) => void} setDisplayMode
 */

/**
 * @typedef {object} TreeApi
 * @property {() => GeometryState} getGeometryState
 * @property {(state: GeometryState, geometries: WvspFile['geometries']) => void} setGeometryState
 * @property {(id: string) => void} selectGeometryNode
 */

/**
 * Maps the live geometry state to versioned project data and back.
 */
class WEBVSP_GEOMETRY_SERIALIZATION {

  /**
   * Creates an independent copy of the JSON.
   * @template T
   * @param {T} value
   * @returns {T}
   */
  static cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Converts editable component data to and from versioned project snapshots.
   * @param {AppState} state
   * @param {Scene} scene
   * @param {SerializationDeps} deps
   * @returns {object}
   */
  static createGeometrySerialization(state, scene, deps) {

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

    /** @type {GeometryHandler} */
    const primitiveHandler = {
      build: ({ node, entry, base, geometries }) => {
        const shape = node.type;
        const design = entry[shape]?.design ?? createPrimitiveDesign(shape);
        geometries[node.id] = { ...base, [shape]: { design: { ...design } } };
      },
      apply: ({ node, geometryData, xform, appearance, massProps }) => {
        const shape = node.type;
        const design = createPrimitiveDesign(shape, geometryData?.[shape]?.design);
        state.geometryById.set(node.id, { type: shape, [shape]: { design }, massProps, xform, appearance });
      }
    };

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
          const controlSurfaces = entry.wing?.controlSurfaces ?? WEBVSP_CONTROL_SURFACES.normalize(null);
          entry.wing = {
            plan,
            sections,
            airfoils,
            controlSurfaces
          };
          geometries[node.id] = {
            ...base,
            wing: {
              plan: cloneJson(plan),
              sections: cloneJson(sections),
              airfoils: cloneJson(airfoils),
              controlSurfaces: cloneJson(controlSurfaces)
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
          const controlSurfaces = WEBVSP_CONTROL_SURFACES.normalize(geometryData?.wing?.controlSurfaces);
          state.geometryById.set(node.id, {
            type: 'wing',
            wing: {
              plan,
              sections,
              airfoils,
              controlSurfaces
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
      ...Object.fromEntries(primitiveShapes.map((shape) => [shape, primitiveHandler])),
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
              anthropometric: {
                ...cloneJson(anthropometric),
                lengthUnit: anthropometric.lengthUnit === 'm' ? undefined : anthropometric.lengthUnit,
                massUnit: anthropometric.massUnit === 'kg' ? undefined : anthropometric.massUnit
              },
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
      boolean: {
        build: ({ node, entry, base, geometries }) => {
          geometries[node.id] = { ...base, boolean: { ...entry.boolean } };
        },
        apply: ({ node, geometryData, xform, appearance, massProps }) => {
          state.geometryById.set(node.id, {
            type: 'boolean', boolean: { ...geometryData.boolean }, massProps, xform, appearance
          });
          deps.booleans.bind(node);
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
          ...(entry.surfaceType && { surfaceType: entry.surfaceType }),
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
        ...(scene.modules?.renderCameras?.items.length && { renderCameras: cloneJson(scene.modules.renderCameras.items) }),
        ...(scene.modules?.renderSetup?.presets.length && { renderPresets: cloneJson(scene.modules.renderSetup.presets) }),
        ...(scene.modules?.renderSetup?.environments.length && { renderEnvironments: scene.modules.renderSetup.environments.map((env) => ({ ...env })) }),
        ...(scene.modules?.renderSetup?.lights.length && { renderLights: cloneJson(scene.modules.renderSetup.lights) }),
        massSettings: { ...state.massSettings },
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
      data = migrateMassSettings(data);
      deps.clearAllGeometry();
      treeApi.setGeometryState(data.tree, data.geometries);

      state.displayMode = data.displayMode ?? state.displayMode;
      scene.modules?.renderCameras?.load(data.renderCameras);
      scene.modules?.renderSetup?.load(data.renderLights, data.renderPresets, data.renderEnvironments);
      state.massSettings = { ...data.massSettings };
      state.exportScale = Number.isFinite(data.exportScale) && data.exportScale > 0 ? data.exportScale : 1;
      deps.setDisplayMode(state.displayMode);

      // Operands must have their final mesh, transform and symmetry before evaluating a parent.
      const nodes = collectGeometryNodes(treeApi.getGeometryState().root);
      const geometryNodes = nodes.filter((node) => node.type !== 'boolean')
        .concat(nodes.filter((node) => node.type === 'boolean').reverse());
      geometryNodes.forEach((node) => {
        const geometryData = data.geometries[node.id];
        const xform = cloneJson(geometryData?.xform ?? getXformDefaults(node.type));
        const appearance = deps.normalizeAppearanceState(geometryData?.appearance ?? null);
        const massProps = deps.normalizeMassProps(geometryData?.massProps ?? null);

        const handler = geometryHandlers[node.type];
        if(handler) {
          handler.apply({ node, geometryData, xform, appearance, massProps });
          const entry = state.geometryById.get(node.id);
          if(entry) WEBVSP_SURFACE_TYPE.restore(entry, geometryData?.surfaceType);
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
  }
}

const { cloneJson } = WEBVSP_GEOMETRY_SERIALIZATION;

export const { createGeometrySerialization } = WEBVSP_GEOMETRY_SERIALIZATION;
