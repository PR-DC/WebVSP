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
 * @param {ExporterDeps} options
 */
export const createSceneExporters = ({ geomGroup, renderByNode }) => {
  const buildExportGroup = () => {
    const group = new THREE.Group();
    geomGroup.updateMatrixWorld(true);
    renderByNode.forEach((render) => {
      /**
       * @param {THREE.Mesh} mesh
       */
      const addMesh = (mesh) => {
        if(!mesh.visible) {
          return;
        }
        mesh.updateMatrixWorld(true);
        const clone = new THREE.Mesh(mesh.geometry, mesh.material);
        clone.matrixAutoUpdate = false;
        clone.matrix.copy(mesh.matrixWorld);
        clone.matrixWorld.copy(mesh.matrixWorld);
        group.add(clone);
      };
      addMesh(render.mesh);
      render.symmetry.forEach((obj) => {
        if(obj instanceof THREE.Mesh) {
          addMesh(obj);
        }
      });
    });
    group.updateMatrixWorld(true);
    return group;
  };

  const exportStlBinary = () => {
    const exporter = new STLExporter();
    const group = buildExportGroup();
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
  };

  const exportGlb = () =>
    new Promise((resolve) => {
      const exporter = new GLTFExporter();
      const group = buildExportGroup();
      exporter.parse(
        group,
        (result) => {
          resolve(result instanceof ArrayBuffer ? result : null);
        },
        () => resolve(null),
        { binary: true }
      );
    });

  return { buildExportGroup, exportStlBinary, exportGlb };
};
