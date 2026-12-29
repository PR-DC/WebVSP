/**
 * @file WebVSP geometry mesh update module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../types.js').AirfoilParams} AirfoilParams */

/** @typedef {import('../types.js').BoxDesignParams} BoxDesignParams */

/** @typedef {import('../types.js').SphereDesignParams} SphereDesignParams */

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

/** @typedef {import('../types.js').MassProps} MassProps */

/** @typedef {import('../types.js').PropCurves} PropCurves */

/** @typedef {import('../types.js').PropDesignParams} PropDesignParams */

/** @typedef {import('../types.js').PropMoreParams} PropMoreParams */

/** @typedef {import('../types.js').PropSectionState} PropSectionState */

/** @typedef {import('../types.js').WingSectionState} WingSectionState */

/** @typedef {import('../types.js').WingControlSurfaceState} WingControlSurfaceState */

/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */

/** @typedef {import('../types.js').ExternalGeometryData} ExternalGeometryData */

/** @typedef {import('../types.js').WingParams} WingParams */

/** @typedef {import('../types.js').XSecState} XSecState */

/** @typedef {import('../types.js').RocketProfileState} RocketProfileState */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import { cloneAirfoilDefaults, cloneMassPropsDefaults } from './geometry-defaults.js';
import { applySkinningDefaults } from './geometry-skinning.js';
import {
  buildFuselageMeshFromSections,
  buildRocketBodyMesh,
  buildRocketBodySectionRows,
  buildRocketBodyInnerSectionRows,
  buildBoxMesh,
  buildSphereMesh,
  buildCylinderMesh,
  buildConeMesh,
  buildDiskMesh,
  buildPlaneMesh,
  buildEllipsoidMesh,
  buildPodMesh,
  buildBorMesh,
  buildHumanMesh,
  buildDuctMesh,
  buildPropMesh,
  buildImagePlaneMesh,
  buildWingMeshFromSections
} from './geometry-mesh-builder.js';
import { ensureHumanDataLoaded, isHumanDataReady } from '../human-data-loader.js';
import { formatMassValue, getSymmetryCopies, getVolumeDecimals, roundToDecimals } from '../helpers.js';
import { WEBVSP_CONTROL_SURFACE_MESH } from './geometry-control-surfaces.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} StateApi
 * @property {(id: string) => WingSectionState | null} getWingSectionState
 * @property {(id: string) => { sections: AirfoilParams[] } | null} getWingAirfoilsState
 * @property {(id: string) => WingControlSurfaceState | null} getWingControlSurfaceState
 * @property {(id: string) => XSecState | null} getFuselageXSecState
 * @property {(id: string) => RocketProfileState | null} getRocketBodyProfile
 * @property {(id: string) => HumanAnthropometricParams | null} getHumanAnthropometricParams
 * @property {(id: string) => HumanPoseParams | null} getHumanPoseParams
 * @property {(id: string) => ImageGeometryData | null} getImageParams
 * @property {(id: string) => ExternalGeometryData | null} getExternalParams
 * @property {(id: string) => PropDesignParams | null} getPropDesignParams
 * @property {(id: string) => PropCurves | null} getPropCurves
 * @property {(id: string) => PropSectionState | null} getPropSectionState
 * @property {(id: string) => PropMoreParams | null} getPropMoreParams
 */

/**
 * Coordinates per-component mesh updates and derived measurements.
 */
class WEBVSP_GEOMETRY_MESH_UPDATE {

  /**
   * Rebuilds the selected geometry from the current parameter state.
   * @param {AppState} state
   * @param {Scene} scene
   * @param {StateApi} stateApi
   * @returns {object}
   */
  static createGeometryMesh(state, scene, stateApi) {
    const pendingHumanUpdates = new Set();

    /**
     * @param {Float32Array} positions
     * @param {Uint32Array} indices
     */
    const computeMeshStats = (positions, indices) => {
      const vertexCount = Math.floor(positions.length / 3);
      const indexCount = indices.length - (indices.length % 3);
      const useIndices = indexCount >= 3;
      const triCount = useIndices ? Math.floor(indexCount / 3) : Math.floor(vertexCount / 3);
      let volume = 0;
      let area = 0;

      for(let t = 0; t < triCount; t += 1) {
        const base = t * 3;
        const i0 = useIndices ? indices[base] : base;
        const i1 = useIndices ? indices[base + 1] : base + 1;
        const i2 = useIndices ? indices[base + 2] : base + 2;
        if(i0 >= vertexCount || i1 >= vertexCount || i2 >= vertexCount) {
          continue;
        }
        const a = i0 * 3;
        const b = i1 * 3;
        const c = i2 * 3;
        const x0 = positions[a];
        const y0 = positions[a + 1];
        const z0 = positions[a + 2];
        const x1 = positions[b];
        const y1 = positions[b + 1];
        const z1 = positions[b + 2];
        const x2 = positions[c];
        const y2 = positions[c + 1];
        const z2 = positions[c + 2];

        const ax = x1 - x0;
        const ay = y1 - y0;
        const az = z1 - z0;
        const bx = x2 - x0;
        const by = y2 - y0;
        const bz = z2 - z0;
        const cx = ay * bz - az * by;
        const cy = az * bx - ax * bz;
        const cz = ax * by - ay * bx;
        area += 0.5 * Math.hypot(cx, cy, cz);

        volume += (x0 * (y1 * z2 - z1 * y2) + x1 * (y2 * z0 - z2 * y0) + x2 * (y0 * z1 - z0 * y1)) / 6;
      }

      return { volume: Math.abs(volume), area };
    };

    /**
     * @param {MassProps} massProps
     */
    const updateMassOutputs = (massProps) => {
      const massOutput = document.getElementById('mass-output');
      const volumeOutput = document.getElementById('mass-volume');
      const areaOutput = document.getElementById('mass-area-output');
      if(massOutput) {
        massOutput.value = formatMassValue(massProps.mass);
      }
      if(volumeOutput) {
        volumeOutput.value = formatMassValue(massProps.volume);
      }
      if(areaOutput) {
        areaOutput.value = formatMassValue(massProps.area);
      }
    };

    /**
     * @param {string} id
     * @param {Float32Array} positions
     * @param {Uint32Array} indices
     */
    const updateMassProps = (id, positions, indices) => {
      const entry = state.geometryById.get(id);
      if(!entry) {
        return;
      }
      if(entry.type === 'image') {
        entry.massProps = cloneMassPropsDefaults();
        return;
      }
      const massProps = entry.massProps ?? cloneMassPropsDefaults();
      const { volume: rawVolume, area: rawArea } = computeMeshStats(positions, indices);
      const scale = Number.isFinite(entry.xform?.scale) ? (entry.xform?.scale ?? 1) : 1;
      const scaleArea = rawArea * scale * scale;
      const scaleVolume = rawVolume * scale * scale * scale;
      const symmCopies = getSymmetryCopies(entry.xform?.symmetry);
      const density = Number.isFinite(massProps.density) ? Math.max(0, massProps.density) : 1;
      const massArea = Number.isFinite(massProps.massArea) ? Math.max(0, massProps.massArea) : 1;
      const pointMass = Number.isFinite(massProps.pointMass) ? Math.max(0, massProps.pointMass) : 0;
      massProps.density = density;
      massProps.massArea = massArea;
      massProps.shell = !!massProps.shell;
      massProps.pointMass = pointMass;
      massProps.area = scaleArea * symmCopies;
      massProps.volume = scaleVolume * symmCopies;
      const baseMass = massProps.shell ? massProps.area * massProps.massArea : massProps.volume * massProps.density;
      massProps.mass = baseMass + pointMass;
      entry.massProps = massProps;
      if(state.activeGeometryId === id) {
        updateMassOutputs(massProps);
      }
    };

    /**
     * @param {Float32Array} positions
     * @param {number[]} spanDivsPerSection
     * @returns {Float32Array[]}
     */
    const buildSectionRows = (positions, spanDivsPerSection) => {
      const safeDivs = spanDivsPerSection.length
        ? spanDivsPerSection.map((value) => Math.max(1, Math.round(value)))
        : [1];
      const totalRows = safeDivs.reduce((sum, value) => sum + value, 0) + 1;
      const rowStride = positions.length / totalRows;
      if(!Number.isFinite(rowStride) || rowStride <= 0 || rowStride % 3 !== 0) {
        return [];
      }
      const pointsPerRow = rowStride / 3;
      if(!Number.isInteger(pointsPerRow)) {
        return [];
      }

      /**
       * @type {Float32Array[]}
       */
      const rows = [];
      let rowIndex = 0;
      for(let i = 0; i <= safeDivs.length; i += 1) {
        const start = rowIndex * rowStride;
        const end = start + rowStride;
        if(end > positions.length) {
          break;
        }
        rows.push(positions.slice(start, end));
        if(i < safeDivs.length) {
          rowIndex += safeDivs[i];
        }
      }
      return rows;
    };

    /**
     * @param {Float32Array} positions
     * @param {Uint32Array} indices
     * @returns {Float32Array[]}
     */
    const buildLineRowsFromIndices = (positions, indices) => {

      /**
       * @type {Float32Array[]}
       */
      const rows = [];
      for(let i = 0; i + 1 < indices.length; i += 2) {
        const a = indices[i] * 3;
        const b = indices[i + 1] * 3;
        if(a + 2 >= positions.length || b + 2 >= positions.length) {
          continue;
        }
        rows.push(
          new Float32Array([
            positions[a],
            positions[a + 1],
            positions[a + 2],
            positions[b],
            positions[b + 1],
            positions[b + 2]
          ])
        );
      }
      return rows;
    };

    /**
     * @param {Float32Array} guides
     * @param {number} sectionCount
     * @returns {Float32Array[]}
     */
    const buildSkinningGuideRows = (guides, sectionCount) => {
      const sideCount = 4;
      if(sectionCount <= 0 || guides.length < sideCount * 3) {
        return [];
      }
      const totalRows = guides.length / (sideCount * 3);
      if(!Number.isFinite(totalRows) || totalRows % 1 !== 0) {
        return [];
      }

      /**
       * @type {Float32Array[]}
       */
      const rows = [];
      for(let side = 0; side < sideCount; side += 1) {
        const start = side * totalRows * 3;
        const end = start + totalRows * 3;
        rows.push(guides.slice(start, end));
      }
      return rows;
    };

    /**
     * @param {number} volume
     * @param {HumanAnthropometricParams['lengthUnit']} unit
     */
    const updateAnthroVolumeOutput = (volume, unit) => {
      const output = document.getElementById('anthro-volume');
      if(!output) {
        return;
      }
      output.value = Number.isFinite(volume) ? roundToDecimals(volume, getVolumeDecimals(unit)).toString() : '-';
    };

    /**
     * @param {string} id
     */
    const applyXformToRender = (id) => {
      const params = state.geometryById.get(id)?.xform;
      if(!params) {
        return;
      }
      scene.applyXformToRender(id, params);
    };

    /**
     * @param {string} id
     */
    const applyGeometryAppearance = (id) => {
      const appearance = state.geometryById.get(id)?.appearance;
      if(appearance) {
        scene.setGeometryAppearance(id, appearance);
      }
    };

    /**
     * @param {string} id
     * @param {Float32Array} positions
     * @param {Uint32Array} indices
     */
    const finalizeMeshUpdate = (id, positions, indices) => {
      updateMassProps(id, positions, indices);
      applyXformToRender(id);
      if(state.activeGeometryId === id) {
        scene.setSelection(id);
      }
      scene.updateStatsMesh();
    };

    /**
     * @typedef {NonNullable<AppState['wasmApi']>} WasmApiRef
     */

    /**
     * @template T
     * @param {string} id
     * @param {T} params
     * @param {(wasmApi: WasmApiRef, params: T) => { positions: Float32Array; indices: Uint32Array; normals?: Float32Array }} build
     */
    const updateWasmMesh = (
      id,
      params,
      build
    ) => {
      const wasmApi = state.wasmApi;
      if(!wasmApi) {
        return;
      }
      const meshData = build(wasmApi, params);
      scene.updateGeometryMesh(id, meshData.positions, meshData.indices, undefined, undefined, undefined, {
        normals: meshData.normals
      });
      applyGeometryAppearance(id);
      finalizeMeshUpdate(id, meshData.positions, meshData.indices);
    };

    /**
     * @param {string} id
     * @param {WingParams} params
     */
    const updateWingMesh = (id, params) => {
      const wasmApi = state.wasmApi;
      if(!wasmApi) {
        return;
      }

      const airfoilsState = stateApi.getWingAirfoilsState(id);
      const airfoils = airfoilsState?.sections ?? [cloneAirfoilDefaults(), cloneAirfoilDefaults()];
      const rootParams = airfoils[0];
      params.camber = rootParams.camber ?? 0;
      params.camberLoc = rootParams.camberLoc ?? 0.2;
      params.thickness = rootParams.thickness ?? 0.1;
      params.sharpTE = rootParams.sharpTE ?? true;

      const sectionState = stateApi.getWingSectionState(id);
      if(!sectionState) {
        return;
      }

      /**
       * @type {{ positions: Float32Array; indices: Uint32Array }}
       */
      let meshData;
      if(sectionState.sections.length === 1) {
        const only = sectionState.sections[0];
        params.span = only.span;
        params.rootChord = only.rootChord;
        params.tipChord = only.tipChord;
        params.sweep = only.sweep;
        params.dihedral = only.dihedral;
        params.twist = only.twist;
        params.twistLoc = only.twistLoc;
      }
      meshData = buildWingMeshFromSections(wasmApi, params, sectionState, airfoils);

      const controlState = stateApi.getWingControlSurfaceState(id);
      const hasEnabledSurfaces = controlState?.surfaces.some((surface) => surface.enabled) ?? false;
      let renderedPositions = meshData.positions;
      let renderedIndices = meshData.indices;
      let massPositions = meshData.positions;
      let massIndices = meshData.indices;
      let renderedParts = [];
      if(hasEnabledSurfaces && controlState) {
        const partitioned = WEBVSP_CONTROL_SURFACE_MESH.partition({
          loftPositions: meshData.loftPositions ?? meshData.positions,
          sectionState,
          controlState,
          solid: params.solid === true
        });
        renderedPositions = partitioned.main.positions;
        renderedIndices = partitioned.main.indices;
        renderedParts = partitioned.parts.map((part) => ({
          id: part.id,
          label: part.label,
          positions: part.mesh.positions,
          indices: part.mesh.indices
        }));
        const combined = WEBVSP_CONTROL_SURFACE_MESH.combineMeshes([partitioned.main, ...partitioned.parts.map((part) => part.mesh)]);
        massPositions = combined.positions;
        massIndices = combined.indices;
      }

      scene.updateGeometryMesh(id, renderedPositions, renderedIndices);
      scene.updateGeometryParts(id, renderedParts);
      applyGeometryAppearance(id);
      const spanDivsPerSection = sectionState.sections.length
        ? sectionState.sections.map((section) => section.sectUTess)
        : [params.spanDivs];
      const rows = buildSectionRows(meshData.loftPositions ?? meshData.positions, spanDivsPerSection);
      scene.updateSectionWires(id, rows);
      finalizeMeshUpdate(id, massPositions, massIndices);
    };

    /**
     * @param {string} id
     * @param {FuselageDesignParams} design
     */
    const updateFuselageMesh = (id, design) => {
      const wasmApi = state.wasmApi;
      if(!wasmApi) {
        return;
      }
      const xsecState = stateApi.getFuselageXSecState(id);
      if(!xsecState || xsecState.sections.length < 2) {
        return;
      }
      const meshData = buildFuselageMeshFromSections(wasmApi, design, xsecState);
      if(meshData.skinDefaults) {
        applySkinningDefaults(xsecState, meshData.skinDefaults);
      }
      scene.updateGeometryMesh(id, meshData.positions, meshData.indices);
      applyGeometryAppearance(id);
      const spanDivsPerSection = xsecState.sections.slice(0, -1).map((section) => section.sectUTess);
      const rows = buildSectionRows(meshData.loftPositions ?? meshData.positions, spanDivsPerSection);
      scene.updateSectionWires(id, rows);
      const guideRows = meshData.skinGuides ? buildSkinningGuideRows(meshData.skinGuides, xsecState.sections.length) : [];
      scene.updateSkinningGuides(id, guideRows);
      finalizeMeshUpdate(id, meshData.positions, meshData.indices);
    };

    /** @param {string} id @param {import('../types.js').RocketBodyDesignParams} design */
    const updateRocketBodyMesh = (id, design) => {
      const profile = stateApi.getRocketBodyProfile(id);
      if(!profile || !state.wasmApi) {
        return;
      }
      const meshData = buildRocketBodyMesh(state.wasmApi, design, profile);
      scene.updateGeometryMesh(id, meshData.positions, meshData.indices);
      applyGeometryAppearance(id);
      scene.updateSectionWires(
        id,
        buildRocketBodySectionRows(state.wasmApi, design, profile),
        buildRocketBodyInnerSectionRows(state.wasmApi, design, profile)
      );
      finalizeMeshUpdate(id, meshData.positions, meshData.indices);
    };

    /**
     * Update a shaded rectangular surface with ordinary geometry materials.
     * @param {string} id Plane node identifier.
     * @param {PlaneDesignParams} params Editable rectangle dimensions.
     */
    const updatePlaneMesh = (id, params) => {
      const { positions, indices } = buildPlaneMesh(params);
      scene.updateGeometryMesh(id, positions, indices);
      applyGeometryAppearance(id);
      finalizeMeshUpdate(id, positions, indices);
    };

    /**
     * @param {string} id
     * @param {ImageGeometryData} params
     */
    const updateImageMesh = (id, params) => {
      const meshData = buildImagePlaneMesh(params);
      const appearance = state.geometryById.get(id)?.appearance;
      scene.updateGeometryMesh(id, meshData.positions, meshData.indices, undefined, appearance, meshData.uvs, {
        materialMode: 'unlit'
      });
      scene.setGeometryTexture(id, params.src);
      finalizeMeshUpdate(id, meshData.positions, meshData.indices);
    };

    /**
     * @param {string} id
     * @param {BoxDesignParams} params
     */
    const updateBoxMesh = (id, params) => {
      updateWasmMesh(id, params, buildBoxMesh);
    };

    /**
     * @param {string} id
     * @param {SphereDesignParams} params
     */
    const updateSphereMesh = (id, params) => {
      updateWasmMesh(id, params, buildSphereMesh);
    };

    /**
     * @param {string} id
     * @param {CylinderDesignParams} params
     */
    const updateCylinderMesh = (id, params) => {
      updateWasmMesh(id, params, buildCylinderMesh);
    };

    /**
     * @param {string} id
     * @param {ConeDesignParams} params
     */
    const updateConeMesh = (id, params) => {
      updateWasmMesh(id, params, buildConeMesh);
    };

    /**
     * @param {string} id
     * @param {DiskDesignParams} params
     */
    const updateDiskMesh = (id, params) => {
      updateWasmMesh(id, params, buildDiskMesh);
    };

    /**
     * @param {string} id
     * @param {EllipsoidDesignParams} params
     */
    const updateEllipsoidMesh = (id, params) => {
      updateWasmMesh(id, params, buildEllipsoidMesh);
    };

    /**
     * @param {string} id
     * @param {PodDesignParams} params
     */
    const updatePodMesh = (id, params) => {
      updateWasmMesh(id, params, buildPodMesh);
    };

    /**
     * @param {string} id
     * @param {BorDesignParams} design
     * @param {XSecState} xsecs
     */
    const updateBorMesh = (id, design, xsecs) => {
      if(!xsecs.sections.length) {
        return;
      }
      updateWasmMesh(id, design, (wasmApi, params) => buildBorMesh(wasmApi, params, xsecs));
    };

    /**
     * @param {string} id
     * @param {HumanAnthropometricParams} anthropometric
     * @param {HumanPoseParams} pose
     */
    const updateHumanMesh = (id, anthropometric, pose) => {
      const wasmApi = state.wasmApi;
      if(!wasmApi) {
        return;
      }
      const runUpdate = () => {
        const meshData = buildHumanMesh(wasmApi, anthropometric, pose);
        scene.updateGeometryMesh(id, meshData.positions, meshData.indices);
        if(Number.isFinite(meshData.volume)) {
          anthropometric.volume = meshData.volume;
        }
        if(state.activeGeometryId === id) {
          updateAnthroVolumeOutput(meshData.volume, anthropometric.lengthUnit);
        }
        if(meshData.skeletonPositions && meshData.skeletonIndices) {
          const guideRows = buildLineRowsFromIndices(meshData.skeletonPositions, meshData.skeletonIndices);
          scene.updateSkinningGuides(id, guideRows);
          scene.setSkinningGuidesVisible(id, anthropometric.showSkeleton);
        }
        applyGeometryAppearance(id);
        finalizeMeshUpdate(id, meshData.positions, meshData.indices);
      };

      if(isHumanDataReady()) {
        runUpdate();
        return;
      }
      if(pendingHumanUpdates.has(id)) {
        return;
      }
      pendingHumanUpdates.add(id);
      ensureHumanDataLoaded(wasmApi)
        .then(() => {
          // The first asset load can outlive edits, history snapshots or deletion of this geometry.
          const currentAnthropometric = stateApi.getHumanAnthropometricParams(id);
          const currentPose = stateApi.getHumanPoseParams(id);
          if(currentAnthropometric && currentPose) {
            updateHumanMesh(id, currentAnthropometric, currentPose);
          }
        })
        .catch(() => {
          console.error('Unable to load human data for mesh generation');
        })
        .finally(() => {
          pendingHumanUpdates.delete(id);
        });
    };

    /**
     * @param {string} id
     * @param {DuctDesignParams} design
     */
    const updateDuctMesh = (id, design) => {
      updateWasmMesh(id, design, buildDuctMesh);
    };

    /**
     * @param {string} id
     * @param {ExternalGeometryData} params
     */
    const updateExternalMesh = (id, params) => {
      const positions = params.positions ?? [];
      const indices = params.indices ?? [];
      if(positions.length === 0) {
        return;
      }
      const vertexCount = Math.floor(positions.length / 3);
      const resolvedIndices =
        indices.length > 0 ? new Uint32Array(indices) : Uint32Array.from({ length: vertexCount }, (_, index) => index);
      const resolvedPositions = new Float32Array(positions);
      scene.updateGeometryMesh(id, resolvedPositions, resolvedIndices);
      applyGeometryAppearance(id);
      finalizeMeshUpdate(id, resolvedPositions, resolvedIndices);
    };

    /**
     * @param {string} id
     * @param {PropDesignParams} design
     * @param {PropCurves} curves
     * @param {PropSectionState} sections
     * @param {PropMoreParams} more
     */
    const updatePropMesh = (
      id,
      design,
      curves,
      sections,
      more
    ) => {
      const wasmApi = state.wasmApi;
      if(!wasmApi) {
        return;
      }
      const bladeCount = Math.max(1, Math.round(design.numBlades));
      const meshData = buildPropMesh(wasmApi, design, curves, sections, more);
      scene.updateGeometryMesh(id, meshData.positions, meshData.indices);
      applyGeometryAppearance(id);
      const spanDivsPerSection = sections.sections.slice(0, -1).map((section) => section.sectUTess);
      const includeBlades = design.propMode !== 'disk';
      const rows = includeBlades
        ? buildSectionRows(meshData.loftPositions.subarray(0, meshData.loftPositions.length / bladeCount), spanDivsPerSection)
        : [];
      scene.updateSectionWires(id, rows);
      finalizeMeshUpdate(id, meshData.positions, meshData.indices);
    };

    return {
      applyXformToRender,
      updateWingMesh,
      updateFuselageMesh,
      updateRocketBodyMesh,
      updateBoxMesh,
      updateSphereMesh,
      updateCylinderMesh,
      updateConeMesh,
      updateDiskMesh,
      updatePlaneMesh,
      updateEllipsoidMesh,
      updatePodMesh,
      updateBorMesh,
      updateHumanMesh,
      updateDuctMesh,
      updatePropMesh,
      updateImageMesh,
      updateExternalMesh
    };
  }
}

export const { createGeometryMesh } = WEBVSP_GEOMETRY_MESH_UPDATE;
