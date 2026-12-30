/**
 * @file WebVSP io panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** @typedef {import('three/examples/jsm/loaders/GLTFLoader.js').GLTF} GLTF */

/** @typedef {import('../types.js').ExternalGeometryData} ExternalGeometryData */

/** @typedef {import('../types.js').WvspFile} WvspFile */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import { addExternalGeometry } from './geometry-browser-panel.js';

/** @typedef {import('./geometry-browser-panel.js').GeometryNode} GeometryNode */

/** @typedef {import('./geometry-browser-panel.js').GeometryState} GeometryState */

/** @typedef {import('../history.js').createHistoryManager} createHistoryManager */
import { clearSessionSnapshot, setLastSavedSnapshot } from '../session.js';

/**
 * @typedef {object} TreeApi
 * @property {() => GeometryState} getGeometryState
 * @property {(state: GeometryState) => void} setGeometryState
 * @property {(id: string) => void} selectGeometryNode
 */

/**
 * Coordinates project and mesh transfers across the browser and desktop file boundaries.
 */
class WEBVSP_IO_PANEL {

  /**
   * Starts a browser download and releases its temporary object URL.
   * @param {BlobPart | BlobPart[]} data File content.
   * @param {string} filename Suggested name.
   * @param {string} mimeType Media type.
   * @returns {void}
   */
  static downloadBlob(data, filename, mimeType) {
    const blob = new Blob(Array.isArray(data) ? data : [data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  /**
   * Connects the import, export and project controls to their file operations.
   * @param {Geometry} geometry
   * @param {ReturnType<CreateScene>} scene
   * @param {TreeApi} treeApi
   * @param {(root: GeometryNode) => GeometryNode[]} collectGeometryNodes
   * @param {import('./notifications.js').WEBVSP_NOTIFICATIONS} notifications Shared message history.
   * @param {ReturnType<typeof createHistoryManager> | null} [history]
   * @param {object} [fileApi=window.webvsp?.file]
   * @returns {void}
   */
  static attachFileHandlers(
    geometry,
    scene,
    treeApi,
    collectGeometryNodes,
    notifications,
    history,
    fileApi = window.webvsp?.file
  ) {
    const saveBtn = document.getElementById('save-wvsp');
    const loadBtn = document.getElementById('load-wvsp');
    const exportStlBtn = document.getElementById('export-stl');
    const exportGlbBtn = document.getElementById('export-glb');
    const exportScaleInput = document.getElementById('export-scale');
    const importStlInput = document.getElementById('import-stl');
    const importGlbInput = document.getElementById('import-glb');

    /** Keeps the physical export scale visible and synchronized with project state. */
    const refreshExportScale = () => {
      if(exportScaleInput instanceof HTMLInputElement) {
        exportScaleInput.value = geometry.getExportScale().toString();
        exportScaleInput.setCustomValidity('');
      }
    };

    /** Returns output coordinates per model unit, or null after reporting an invalid input. */
    const readExportScale = () => {
      const value = Number(exportScaleInput?.value ?? geometry.getExportScale());
      if(!Number.isFinite(value) || value <= 0) {
        if(exportScaleInput instanceof HTMLInputElement) {
          exportScaleInput.setCustomValidity('Export scale must be greater than zero.');
          exportScaleInput.reportValidity();
        }
        return null;
      }
      exportScaleInput?.setCustomValidity('');
      geometry.setExportScale(value);
      return value;
    };

    refreshExportScale();
    exportScaleInput?.addEventListener('input', () => {
      const value = Number(exportScaleInput.value);
      exportScaleInput.setCustomValidity(Number.isFinite(value) && value > 0
        ? ''
        : 'Export scale must be greater than zero.');
      if(Number.isFinite(value) && value > 0) {
        geometry.setExportScale(value);
        history?.scheduleCommit();
      }
    });
    exportScaleInput?.addEventListener('change', () => {
      if(readExportScale() !== null) {
        history?.commitNow();
      }
    });

    /**
     * @param {string | null} [fileName]
     */
    const resolveImportLabel = (fileName) => {
      if(!fileName) {
        return undefined;
      }
      const trimmed = fileName.replace(/\.[^/.]+$/, '');
      return trimmed.length > 0 ? trimmed : fileName;
    };

    /**
     * @param {THREE.BufferGeometry[]} geometries
     */
    const mergeGeometries = (geometries) => {

      /**
       * @type {number[]}
       */
      const positions = [];

      /**
       * @type {number[]}
       */
      const indices = [];
      let offset = 0;
      geometries.forEach((geometry) => {
        const position = geometry.getAttribute('position');
        if(!position) {
          return;
        }
        const posArray = position.array;
        for(let i = 0; i < posArray.length; i += 1) {
          positions.push(Number(posArray[i]));
        }
        const index = geometry.index;
        if(index && index.count > 0) {
          const indexArray = index.array;
          for(let i = 0; i < indexArray.length; i += 1) {
            indices.push(Number(indexArray[i]) + offset);
          }
        } else {
          for(let i = 0; i < position.count; i += 1) {
            indices.push(i + offset);
          }
        }
        offset += position.count;
      });
      if(positions.length === 0 || indices.length === 0) {
        return null;
      }
      return { positions, indices };
    };

    /**
     * @param {GLTF} gltf
     */
    const collectGltfGeometries = (gltf) => {

      /**
       * @type {THREE.BufferGeometry[]}
       */
      const geometries = [];
      if(!gltf.scene) {
        return geometries;
      }
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((obj) => {
        if(!(obj instanceof THREE.Mesh)) {
          return;
        }
        const source = obj.geometry;
        if(!source) {
          return;
        }
        const cloned = source.clone();
        cloned.applyMatrix4(obj.matrixWorld);
        geometries.push(cloned);
      });
      return geometries;
    };

    /**
     * @param {{ positions: number[]; indices: number[] }} payload
     * @param {ExternalGeometryData['format']} format
     * @param {string | null} fileName
     */
    const registerExternalGeometry = (
      payload,
      format,
      fileName
    ) => {
      const node = addExternalGeometry(resolveImportLabel(fileName));
      if(!node) {
        return;
      }

      /**
       * @type {ExternalGeometryData}
       */
      const externalData = {
        format,
        fileName,
        positions: payload.positions,
        indices: payload.indices
      };
      geometry.setExternalGeometry(node.id, externalData);
      history?.commitNow();
    };

    /**
     * @param {File} file
     */
    const importStlFile = async (file) => {
      const buffer = await file.arrayBuffer();
      const loader = new STLLoader();
      const stlGeometry = loader.parse(buffer);
      const payload = mergeGeometries([stlGeometry]);
      stlGeometry.dispose();
      if(!payload) {
        notifications.add('io.importStl', 'notice.import', 'error');
        return;
      }
      registerExternalGeometry(payload, 'stl', file.name ?? null);
    };

    /**
     * @param {File} file
     */
    const importGlbFile = async (file) => {
      const buffer = await file.arrayBuffer();
      const loader = new GLTFLoader();
      const gltf = await new Promise((resolve, reject) => {
        loader.parse(
          buffer,
          '',
          (parsed) => resolve(parsed),
          (error) => reject(error)
        );
      });
      const geometries = collectGltfGeometries(gltf);
      const payload = mergeGeometries(geometries);
      geometries.forEach((geometry) => geometry.dispose());
      if(!payload) {
        notifications.add('io.importGlb', 'notice.import', 'error');
        return;
      }
      registerExternalGeometry(payload, 'glb', file.name ?? null);
    };

    const requestWvspFile = () =>
      new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.wvsp,application/json';
        input.style.display = 'none';
        document.body.append(input);
        input.addEventListener('change', () => {
          resolve(input.files?.[0] ?? null);
          input.remove();
        });
        input.click();
      });

    /**
     * Parses and applies project text from either an Open action or a dropped file.
     * @param {string} text Serialized WebVSP project.
     * @returns {boolean} True when the project was applied.
     */
    const applyWvspText = (text) => {
      const parsed = JSON.parse(text);
      if(!parsed || parsed.version !== 1) {
        notifications.add('io.load', 'notice.version', 'error');
        return false;
      }
      geometry.applyWvspData(parsed, treeApi, collectGeometryNodes);
      refreshExportScale();
      history?.reset();
      return true;
    };

    /**
     * Reads and applies a browser File selected through a picker or drag-and-drop.
     * @param {File} file WebVSP project file.
     * @returns {Promise<boolean>} True when the project was applied.
     */
    const applyWvspFile = async (file) => applyWvspText(await file.text());

    /** Returns true for a project file accepted by the browser Open picker. */
    const isWvspFile = (file) =>
      file.name.toLowerCase().endsWith('.wvsp') || file.type === 'application/json';

    /** Keeps project files droppable across the editor without changing file-input behavior. */
    const isEditorFileDrop = (event) => {
      if(event.target instanceof HTMLInputElement && event.target.type === 'file') {
        return false;
      }
      return Array.from(event.dataTransfer?.types ?? []).includes('Files');
    };

    document.addEventListener('dragover', (event) => {
      if(!isEditorFileDrop(event)) {
        return;
      }
      event.preventDefault();
      if(event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    });

    document.addEventListener('drop', async (event) => {
      if(!isEditorFileDrop(event)) {
        return;
      }
      event.preventDefault();
      const files = Array.from(event.dataTransfer?.files ?? []);
      const file = files.find(isWvspFile);
      if(!file && files.some((item) => /\.(dat|bdf|nas|blk|inp|pch|pun)$/i.test(item.name))) {
        await window.app.post.importFiles(files).catch(() => {});
        return;
      }
      if(!file) {
        notifications.add('io.load', 'notice.load', 'error');
        return;
      }
      try {
        await applyWvspFile(file);
      } catch(err) {
        console.error(err);
        notifications.add('io.load', 'notice.load', 'error');
      }
    });

    saveBtn?.addEventListener('click', async () => {
      try {
        const data = geometry.buildWvspData(treeApi.getGeometryState(), collectGeometryNodes);
        const payload = JSON.stringify(data, null, 2);
        if(fileApi) {
          const result = await fileApi.saveWvsp(payload);
          if(result?.error) {
            notifications.add('io.save', 'notice.save', 'error');
            return;
          }
        } else {
          downloadBlob(payload, 'model.wvsp', 'application/json');
        }
        setLastSavedSnapshot(data);
        clearSessionSnapshot();
      } catch(err) {
        console.error(err);
        notifications.add('io.save', 'notice.save', 'error');
      }
    });

    loadBtn?.addEventListener('click', async () => {
      try {
        if(fileApi) {
          const result = await fileApi.loadWvsp();
          if(!result || result.canceled) {
            return;
          }
          if(result.error) {
            notifications.add('io.load', 'notice.load', 'error');
            return;
          }
          if(!result.data) {
            return;
          }
          applyWvspText(result.data);
          return;
        }
        const file = await requestWvspFile();
        if(!file) {
          return;
        }
        await applyWvspFile(file);
      } catch(err) {
        console.error(err);
        notifications.add('io.load', 'notice.load', 'error');
      }
    });

    exportStlBtn?.addEventListener('click', async () => {
      try {
        const exportScale = readExportScale();
        if(exportScale === null) {
          return;
        }
        const data = scene.exportStlBinary(exportScale);
        if(!data) {
          notifications.add('io.exportStl', 'notice.export', 'error');
          return;
        }
        if(fileApi) {
          const result = await fileApi.exportStl(data);
          if(result?.error) {
            notifications.add('io.exportStl', 'notice.export', 'error');
          }
        } else {
          downloadBlob(data, 'model.stl', 'application/sla');
        }
      } catch(err) {
        console.error(err);
        notifications.add('io.exportStl', 'notice.export', 'error');
      }
    });

    exportGlbBtn?.addEventListener('click', async () => {
      try {
        const exportScale = readExportScale();
        if(exportScale === null) {
          return;
        }
        const data = await scene.exportGlb(exportScale);
        if(!data) {
          notifications.add('io.exportGlb', 'notice.export', 'error');
          return;
        }
        if(fileApi) {
          const response = await fileApi.exportGlb(data);
          if(response?.error) {
            notifications.add('io.exportGlb', 'notice.export', 'error');
          }
        } else {
          downloadBlob(data, 'model.glb', 'model/gltf-binary');
        }
      } catch(err) {
        console.error(err);
        notifications.add('io.exportGlb', 'notice.export', 'error');
      }
    });

    importStlInput?.addEventListener('change', async () => {
      const file = importStlInput.files?.[0];
      if(!file) {
        return;
      }
      try {
        await importStlFile(file);
      } catch(err) {
        console.error(err);
        notifications.add('io.importStl', 'notice.import', 'error');
      } finally {
        importStlInput.value = '';
      }
    });

    importGlbInput?.addEventListener('change', async () => {
      const file = importGlbInput.files?.[0];
      if(!file) {
        return;
      }
      try {
        await importGlbFile(file);
      } catch(err) {
        console.error(err);
        notifications.add('io.importGlb', 'notice.import', 'error');
      } finally {
        importGlbInput.value = '';
      }
    });
  }
}

export const { attachFileHandlers, downloadBlob } = WEBVSP_IO_PANEL;
