/**
 * @file WebVSP scene exporters module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/**
 * @typedef {object} ExporterDeps
 * @property {THREE.Group} geomGroup
 * @property {Map<string, GeometryRender>} renderByNode
 */

/**
 * Prepares visible components and their mirrored copies for mesh export.
 */
class WEBVSP_SCENE_EXPORTERS {

  /**
   * Builds STL and GLB exports from the visible scene geometry.
   * @param {ExporterDeps} options
   * @returns {object}
   */
  static createSceneExporters({ geomGroup, renderByNode }) {

    /** Validates a physical-coordinate scale used by mesh outputs. */
    const resolveScale = (value) => {
      const scale = Number(value ?? 1);
      if(!Number.isFinite(scale) || scale <= 0) {
        throw new RangeError('Export scale must be a positive number.');
      }
      return scale;
    };

    /** Releases the private geometry copies created for one export. */
    const disposeExportGroup = (group) => {
      group.traverse((object) => {
        if(object instanceof THREE.Mesh) {
          object.geometry.dispose();
        }
      });
    };

    /**
     * Reverses triangle winding for a mirrored (negative-scale) clone.
     * three.js `applyMatrix4` corrects normals via the normal matrix but keeps
     * index order, so a reflected half renders back-facing (white). Flipping
     * every index triple restores front-facing winding.
     * @param {THREE.BufferGeometry} geometry
     */
    const flipIndexWinding = (geometry) => {
      const index = geometry.getIndex();
      if(index) {
        const array = index.array;
        for(let i = 0; i + 2 < array.length; i += 3) {
          const temp = array[i + 1];
          array[i + 1] = array[i + 2];
          array[i + 2] = temp;
        }
        index.needsUpdate = true;
      }
    };

    const buildExportGroup = (exportScale = 1) => {
      const scale = resolveScale(exportScale);
      const scaleMatrix = new THREE.Matrix4().makeScale(scale, scale, scale);
      const group = new THREE.Group();
      geomGroup.updateMatrixWorld(true);

      /**
       * Solid meshes only. In three.js r182 `Line2`/`LineSegments2` extend
       * `THREE.Mesh`, so section-wire/outline helpers pass a plain
       * `instanceof THREE.Mesh` check and would export as stray quads.
       * @param {THREE.Object3D} obj
       */
      const isExportableMesh = (obj) =>
        obj instanceof THREE.Mesh &&
        !obj.isLineSegments2 &&
        !obj.isLine2 &&
        !(obj.geometry?.isLineSegmentsGeometry || obj.geometry?.isLineGeometry);
      renderByNode.forEach((render, nodeId) => {
        if(render.booleanInput) {
          return;
        }
        if(render.booleanError && render.mesh.visible) {
          throw new Error('Invalid Boolean result ' + nodeId + ' (' + render.booleanError + ').');
        }

        /**
         * @param {THREE.Mesh} mesh
         * @param {number} instanceIndex
         */
        const addMesh = (mesh, instanceIndex) => {
          // A specified load can have a transform and no triangle geometry.
          if(!mesh.visible || !mesh.geometry.getAttribute('position')?.count) {
            return;
          }
          mesh.updateMatrixWorld(true);
          const transform = scaleMatrix.clone().multiply(mesh.matrixWorld);
          const geometry = mesh.geometry.clone();
          if(transform.determinant() < 0) {
            flipIndexWinding(geometry);
          }
          geometry.applyMatrix4(transform);
          const clone = new THREE.Mesh(geometry, mesh.material);
          clone.name = mesh.name;
          clone.userData = { ...mesh.userData, nodeId, instanceIndex };
          group.add(clone);
        };
        addMesh(render.mesh, 0);
        render.parts?.forEach((part) => addMesh(part.mesh, 0));
        let instanceIndex = 1;
        render.symmetry.forEach((obj) => {
          if(isExportableMesh(obj)) {
            addMesh(obj, instanceIndex);
            instanceIndex += 1;
          }
        });
      });
      group.updateMatrixWorld(true);
      return group;
    };

    const exportStlBinary = (exportScale = 1) => {
      const exporter = new STLExporter();
      const group = buildExportGroup(exportScale);
      try {
        const output = exporter.parse(group, { binary: true });
        if(output instanceof ArrayBuffer) {
          return output;
        }
        if(output instanceof DataView) {
          return output.buffer;
        }
        if(typeof output === 'string') {
          return new TextEncoder().encode(output).buffer;
        }
        return null;
      } finally {
        disposeExportGroup(group);
      }
    };

    const exportGlb = (exportScale = 1) =>
      new Promise((resolve) => {
        const exporter = new GLTFExporter();
        const group = buildExportGroup(exportScale);
        const finish = (result) => {
          disposeExportGroup(group);
          resolve(result);
        };
        exporter.parse(
          group,
          (result) => {
            finish(result instanceof ArrayBuffer ? result : null);
          },
          () => finish(null),
          { binary: true }
        );
      });

    return { buildExportGroup, exportStlBinary, exportGlb };
  }
}

export const { createSceneExporters } = WEBVSP_SCENE_EXPORTERS;
