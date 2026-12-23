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

  const buildExportGroup = (exportScale = 1) => {
    const scale = resolveScale(exportScale);
    const scaleMatrix = new THREE.Matrix4().makeScale(scale, scale, scale);
    const group = new THREE.Group();
    geomGroup.updateMatrixWorld(true);
    renderByNode.forEach((render, nodeId) => {
      /**
       * @param {THREE.Mesh} mesh
       * @param {number} instanceIndex
       */
      const addMesh = (mesh, instanceIndex) => {
        if(!mesh.visible) {
          return;
        }
        mesh.updateMatrixWorld(true);
        const transform = scaleMatrix.clone().multiply(mesh.matrixWorld);
        const geometry = mesh.geometry.clone();
        geometry.applyMatrix4(transform);
        const clone = new THREE.Mesh(geometry, mesh.material);
        clone.name = mesh.name;
        clone.userData = { ...mesh.userData, nodeId, instanceIndex };
        group.add(clone);
      };
      addMesh(render.mesh, 0);
      let instanceIndex = 1;
      render.symmetry.forEach((obj) => {
        if(obj instanceof THREE.Mesh) {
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
};
