/**
 * @file WebVSP io panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ExternalGeometryData, WvspFile } from '../types.js';
import type { Geometry } from '../geometry/geometry.js';
import type { createScene } from '../scene/scene.js';
import { addExternalGeometry, type GeometryNode, type GeometryState } from './geometry-browser-panel.js';
import type { createHistoryManager } from '../history.js';
import { clearSessionSnapshot, setLastSavedSnapshot } from '../session.js';

type TreeApi = {
  getGeometryState: () => GeometryState;
  setGeometryState: (state: GeometryState) => void;
  selectGeometryNode: (id: string) => void;
};

export const attachFileHandlers = (
  geometry: Geometry,
  scene: ReturnType<typeof createScene>,
  treeApi: TreeApi,
  collectGeometryNodes: (root: GeometryNode) => GeometryNode[],
  history?: ReturnType<typeof createHistoryManager> | null,
  fileApi = window.webvsp?.file
) => {
  const saveBtn = document.getElementById('save-wvsp');
  const loadBtn = document.getElementById('load-wvsp');
  const exportStlBtn = document.getElementById('export-stl');
  const exportGlbBtn = document.getElementById('export-glb');
  const importStlInput = document.getElementById('import-stl') as HTMLInputElement | null;
  const importGlbInput = document.getElementById('import-glb') as HTMLInputElement | null;
  const downloadBlob = (data: BlobPart | BlobPart[], filename: string, mimeType: string) => {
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
  };

  const resolveImportLabel = (fileName?: string | null) => {
    if(!fileName) {
      return undefined;
    }
    const trimmed = fileName.replace(/\.[^/.]+$/, '');
    return trimmed.length > 0 ? trimmed : fileName;
  };

  const mergeGeometries = (geometries: THREE.BufferGeometry[]) => {
    const positions: number[] = [];
    const indices: number[] = [];
    let offset = 0;
    geometries.forEach((geometry) => {
      const position = geometry.getAttribute('position');
      if(!position) {
        return;
      }
      const posArray = position.array as ArrayLike<number>;
      for(let i = 0; i < posArray.length; i += 1) {
        positions.push(Number(posArray[i]));
      }
      const index = geometry.index;
      if(index && index.count > 0) {
        const indexArray = index.array as ArrayLike<number>;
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

  const collectGltfGeometries = (gltf: GLTF) => {
    const geometries: THREE.BufferGeometry[] = [];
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

  const registerExternalGeometry = (
    payload: { positions: number[]; indices: number[] },
    format: ExternalGeometryData['format'],
    fileName: string | null
  ) => {
    const node = addExternalGeometry(resolveImportLabel(fileName));
    if(!node) {
      return;
    }
    const externalData: ExternalGeometryData = {
      format,
      fileName,
      positions: payload.positions,
      indices: payload.indices
    };
    geometry.setExternalGeometry(node.id, externalData);
    history?.commitNow();
  };

  const importStlFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const loader = new STLLoader();
    const stlGeometry = loader.parse(buffer);
    const payload = mergeGeometries([stlGeometry]);
    stlGeometry.dispose();
    if(!payload) {
      window.alert('Failed to import STL.');
      return;
    }
    registerExternalGeometry(payload, 'stl', file.name ?? null);
  };

  const importGlbFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    const gltf = await new Promise<GLTF>((resolve, reject) => {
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
      window.alert('Failed to import GLB.');
      return;
    }
    registerExternalGeometry(payload, 'glb', file.name ?? null);
  };

  const requestWvspFile = () =>
    new Promise<File | null>((resolve) => {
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

  saveBtn?.addEventListener('click', async () => {
    try {
      const data = geometry.buildWvspData(treeApi.getGeometryState(), collectGeometryNodes);
      const payload = JSON.stringify(data, null, 2);
      if(fileApi) {
        const result = await fileApi.saveWvsp(payload);
        if(result?.error) {
          window.alert('Failed to save .wvsp file.');
          return;
        }
      } else {
        downloadBlob(payload, 'model.wvsp', 'application/json');
      }
      setLastSavedSnapshot(data);
      clearSessionSnapshot();
    } catch(err) {
      console.error(err);
      window.alert('Failed to save .wvsp file.');
    }
  });

  loadBtn?.addEventListener('click', async () => {
    try {
      if(fileApi) {
        const result = await fileApi.loadWvsp();
        if(!result || result.canceled || !result.data) {
          return;
        }
        if(result.error) {
          window.alert('Failed to load .wvsp file.');
          return;
        }
        const parsed = JSON.parse(result.data) as WvspFile;
        if(!parsed || parsed.version !== 1) {
          window.alert('Unsupported .wvsp file version.');
          return;
        }
        geometry.applyWvspData(parsed, treeApi, collectGeometryNodes);
        history?.reset();
        return;
      }
      const file = await requestWvspFile();
      if(!file) {
        return;
      }
      const text = await file.text();
      const parsed = JSON.parse(text) as WvspFile;
      if(!parsed || parsed.version !== 1) {
        window.alert('Unsupported .wvsp file version.');
        return;
      }
      geometry.applyWvspData(parsed, treeApi, collectGeometryNodes);
      history?.reset();
    } catch(err) {
      console.error(err);
      window.alert('Failed to load .wvsp file.');
    }
  });

  exportStlBtn?.addEventListener('click', async () => {
    try {
      const data = scene.exportStlBinary();
      if(!data) {
        window.alert('Failed to export STL.');
        return;
      }
      if(fileApi) {
        const result = await fileApi.exportStl(data);
        if(result?.error) {
          window.alert('Failed to export STL.');
        }
      } else {
        downloadBlob(data, 'model.stl', 'application/sla');
      }
    } catch(err) {
      console.error(err);
      window.alert('Failed to export STL.');
    }
  });

  exportGlbBtn?.addEventListener('click', async () => {
    try {
      const data = await scene.exportGlb();
      if(!data) {
        window.alert('Failed to export GLB.');
        return;
      }
      if(fileApi) {
        const response = await fileApi.exportGlb(data);
        if(response?.error) {
          window.alert('Failed to export GLB.');
        }
      } else {
        downloadBlob(data, 'model.glb', 'model/gltf-binary');
      }
    } catch(err) {
      console.error(err);
      window.alert('Failed to export GLB.');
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
      window.alert('Failed to import STL.');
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
      window.alert('Failed to import GLB.');
    } finally {
      importGlbInput.value = '';
    }
  });
};
