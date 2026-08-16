/**
 * @file WebVSP scene geometry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import type { DisplayMode, GeometryAppearance, GeometryRender, XFormParams } from '../types.js';

type MaterialMode = 'lit' | 'unlit';

type GeometryMeshOptions = {
  materialMode?: MaterialMode;
};

type ActiveSectionApi = {
  updateSectionWires: (render: GeometryRender, rows: Float32Array[]) => void;
  updateSkinningGuides: (render: GeometryRender, guides: Float32Array[]) => void;
  setSkinningGuidesVisible: (render: GeometryRender, enabled: boolean) => void;
  updateSectionBox: (render: GeometryRender, activeIndex: number | null, enabled: boolean) => void;
  setActiveSection: (render: GeometryRender, activeIndex: number | null, enabled: boolean) => void;
  cloneSectionWires: (
    render: GeometryRender,
    matrix: THREE.Matrix4,
    baseMatrices: THREE.Matrix4[],
    addToScene: (obj: THREE.Object3D) => void
  ) => THREE.Object3D[];
};

type GeometryOptions = {
  geomGroup: THREE.Group;
  renderByNode: Map<string, GeometryRender>;
  activeSection: ActiveSectionApi;
  fallbackAppearance: GeometryAppearance;
  updateCameraClippingForVisible: () => void;
  updateOutlineSelection: (render: GeometryRender | null) => void;
  updateOutlineSelectionById: (id: string | null) => void;
  getDefaultDisplayMode: () => DisplayMode;
  createBaseMaterial: (mode: MaterialMode) => THREE.MeshBasicMaterial | THREE.MeshPhongMaterial;
  ensureBaseMaterial: (render: GeometryRender, mode: MaterialMode) => void;
  updateWireframe: (render: GeometryRender, geometry: THREE.BufferGeometry) => void;
  applyAppearance: (render: GeometryRender, appearance: GeometryAppearance) => void;
  applyDisplayMode: (render: GeometryRender, mode: DisplayMode) => void;
};

type SymmetryParams = XFormParams['symmetry'];

export const createSceneGeometry = (options: GeometryOptions) => {
  const {
    geomGroup,
    renderByNode,
    activeSection,
    fallbackAppearance,
    updateCameraClippingForVisible,
    updateOutlineSelection,
    updateOutlineSelectionById,
    getDefaultDisplayMode,
    createBaseMaterial,
    ensureBaseMaterial,
    updateWireframe,
    applyAppearance,
    applyDisplayMode
  } = options;

  const getSymmetryMatrices = (symmetry: SymmetryParams): THREE.Matrix4[] => {
    const matrices: THREE.Matrix4[] = [];
    if(symmetry.planarXY) {
      matrices.push(new THREE.Matrix4().makeScale(1, 1, -1));
    }
    if(symmetry.planarXZ) {
      matrices.push(new THREE.Matrix4().makeScale(1, -1, 1));
    }
    if(symmetry.planarYZ) {
      matrices.push(new THREE.Matrix4().makeScale(-1, 1, 1));
    }
    if(symmetry.axialAxis !== 'none' && symmetry.axialCount > 1) {
      const count = Math.max(2, Math.round(symmetry.axialCount));
      for(let i = 1; i < count; i += 1) {
        const angle = (i * Math.PI * 2) / count;
        const rot = new THREE.Matrix4();
        if(symmetry.axialAxis === 'x') {
          rot.makeRotationX(angle);
        } else if(symmetry.axialAxis === 'y') {
          rot.makeRotationY(angle);
        } else {
          rot.makeRotationZ(angle);
        }
        matrices.push(rot);
      }
    }
    return matrices;
  };

  const updateSymmetryClones = (id: string, xform: XFormParams) => {
    const render = renderByNode.get(id);
    if(!render) {
      return;
    }
    for(const obj of render.symmetry) {
      geomGroup.remove(obj);
    }
    render.symmetry = [];

    const symMatrices = getSymmetryMatrices(xform.symmetry);
    if(symMatrices.length === 0) {
      return;
    }

    render.mesh.updateMatrixWorld(true);
    render.pivot.updateMatrixWorld(true);
    const baseMeshMatrix = render.mesh.matrixWorld.clone();
    const baseWireMatrix = render.wire?.matrixWorld.clone();
    const baseSectionMatrices = render.sectionWires?.map((line) => line.matrixWorld.clone()) ?? [];

    for(const sym of symMatrices) {
      const meshClone = new THREE.Mesh(render.mesh.geometry, render.mesh.material);
      meshClone.matrixAutoUpdate = false;
      meshClone.userData.symmetry = true;
      meshClone.userData.nodeId = id;
      meshClone.matrix.copy(sym.clone().multiply(baseMeshMatrix));
      meshClone.visible = render.mesh.visible;
      geomGroup.add(meshClone);
      render.symmetry.push(meshClone);

      if(render.wire && baseWireMatrix) {
        const wireClone = new THREE.LineSegments(render.wire.geometry, render.wire.material);
        wireClone.matrixAutoUpdate = false;
        wireClone.visible = render.wire.visible;
        wireClone.userData.nodeId = id;
        wireClone.matrix.copy(sym.clone().multiply(baseWireMatrix));
        geomGroup.add(wireClone);
        render.symmetry.push(wireClone);
      }

      const sectionClones = activeSection.cloneSectionWires(render, sym, baseSectionMatrices, (obj) =>
        geomGroup.add(obj)
      );
      if(sectionClones.length > 0) {
        render.symmetry.push(...sectionClones);
      }
    }

    updateOutlineSelection(render);
  };

  const withRender = (id: string, handler: (render: GeometryRender) => void) => {
    const render = renderByNode.get(id);
    if(!render) {
      return;
    }
    handler(render);
  };

  const applyXformToRender = (id: string, params: XFormParams) => {
    withRender(id, (render) => {
      render.group.position.set(params.xLoc, params.yLoc, params.zLoc);
      render.pivot.rotation.set(
        THREE.MathUtils.degToRad(params.xRot),
        THREE.MathUtils.degToRad(params.yRot),
        THREE.MathUtils.degToRad(params.zRot)
      );
      render.pivot.scale.setScalar(params.scale);
      render.pivot.position.set(params.rotOriginX, 0, 0);
      render.mesh.position.set(-params.rotOriginX, 0, 0);
      const pivotOffset = render.mesh.position;
      if(render.wire) {
        render.wire.position.copy(pivotOffset);
      }
      if(render.sectionWires) {
        render.sectionWires.forEach((lineObj) => {
          lineObj.position.copy(pivotOffset);
        });
      }
      if(render.sectionBox) {
        render.sectionBox.position.copy(pivotOffset);
      }
      if(render.skinGuides) {
        render.skinGuides.forEach((lineObj) => {
          lineObj.position.copy(pivotOffset);
        });
      }
      render.group.updateMatrixWorld(true);
      updateSymmetryClones(id, params);
    });
  };

  const updateGeometryMesh = (
    id: string,
    positions: Float32Array,
    indices: Uint32Array,
    label?: string,
    appearance?: GeometryAppearance,
    uvs?: Float32Array | null,
    options?: GeometryMeshOptions
  ) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if(uvs && uvs.length >= 2) {
      geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();

    const existing = renderByNode.get(id);
    const materialMode = options?.materialMode ?? 'lit';
    if(existing) {
      existing.mesh.geometry.dispose();
      existing.mesh.geometry = geometry;
      existing.mesh.userData.nodeId = id;
      if(label) {
        existing.mesh.userData.label = label;
        existing.mesh.name = label;
      }
      ensureBaseMaterial(existing, materialMode);
      updateWireframe(existing, geometry);
      if(appearance) {
        applyAppearance(existing, appearance);
      }
      applyDisplayMode(existing, existing.displayMode ?? getDefaultDisplayMode());
      updateCameraClippingForVisible();
      return;
    }

    const baseMaterial = createBaseMaterial(materialMode);

    const mesh = new THREE.Mesh(geometry, baseMaterial);
    mesh.userData.nodeId = id;
    if(label) {
      mesh.userData.label = label;
      mesh.name = label;
    }
    const group = new THREE.Group();
    const pivot = new THREE.Group();
    group.add(pivot);
    pivot.add(mesh);
    geomGroup.add(group);
    const render: GeometryRender = {
      mesh,
      group,
      pivot,
      baseMaterial,
      symmetry: [],
      sectionWires: [],
      displayMode: null,
      wireColor: fallbackAppearance.wireColor,
      materialParams: fallbackAppearance.material,
      materialMode,
      texture: null,
      textureSrc: null
    };
    renderByNode.set(id, render);
    const resolvedAppearance = appearance ?? fallbackAppearance;
    applyAppearance(render, resolvedAppearance);
    updateWireframe(render, geometry);
    applyDisplayMode(render, getDefaultDisplayMode());
    updateCameraClippingForVisible();
  };

  const setGeometryVisible = (id: string, visible: boolean) => {
    withRender(id, (render) => {
      render.mesh.visible = visible;
      if(render.wire) {
        const effective = render.displayMode ?? getDefaultDisplayMode();
        render.wire.visible = visible && effective === 'shaded-wire';
      }
      if(render.sectionWires) {
        render.sectionWires.forEach((lineObj) => {
          const line = lineObj as { visible?: boolean };
          if(line.visible !== undefined) {
            line.visible = visible && (render.activeSectionEnabled ?? false);
          }
        });
      }
      if(render.sectionBox) {
        render.sectionBox.visible = visible && (render.activeSectionBoxEnabled ?? false);
      }
      if(render.skinGuides) {
        render.skinGuides.forEach((lineObj) => {
          const line = lineObj as { visible?: boolean };
          if(line.visible !== undefined) {
            line.visible = visible && (render.skinGuidesEnabled ?? false);
          }
        });
      }
      render.symmetry.forEach((obj) => {
        obj.visible = visible;
      });
      if(!visible) {
        updateOutlineSelectionById(null);
      }
    });
  };

  const updateSectionWires = (id: string, rows: Float32Array[]) => {
    withRender(id, (render) => {
      activeSection.updateSectionWires(render, rows);
      activeSection.setActiveSection(
        render,
        render.activeSectionIndex ?? null,
        (render.activeSectionEnabled ?? false) && render.mesh.visible
      );
      activeSection.updateSectionBox(
        render,
        render.activeSectionBoxIndex ?? null,
        (render.activeSectionBoxEnabled ?? false) && render.mesh.visible
      );
    });
  };

  const updateSkinningGuides = (id: string, guides: Float32Array[]) => {
    withRender(id, (render) => {
      activeSection.updateSkinningGuides(render, guides);
    });
  };

  const removeGeometry = (id: string) => {
    const render = renderByNode.get(id);
    if(render) {
      for(const obj of render.symmetry) {
        geomGroup.remove(obj);
      }
      if(render.sectionWires) {
        render.sectionWires.forEach((lineObj) => {
          const line = lineObj as { geometry?: { dispose: () => void } };
          render.pivot.remove(lineObj);
          line.geometry?.dispose();
        });
      }
      if(render.skinGuides) {
        render.skinGuides.forEach((lineObj) => {
          const line = lineObj as { geometry?: { dispose: () => void } };
          render.pivot.remove(lineObj);
          line.geometry?.dispose();
        });
      }
      if(render.sectionBox) {
        render.pivot.remove(render.sectionBox);
        render.sectionBox.geometry.dispose();
        (render.sectionBox.material as THREE.Material).dispose();
      }
      render.mesh.geometry.dispose();
      (render.mesh.material as THREE.Material).dispose();
      geomGroup.remove(render.group);
      if(render.wire) {
        render.wire.geometry.dispose();
        (render.wire.material as THREE.Material).dispose();
      }
      if(render.texture) {
        render.texture.dispose();
      }
      renderByNode.delete(id);
      updateCameraClippingForVisible();
    }
  };

  const setGeometryLabel = (id: string, label: string) => {
    withRender(id, (render) => {
      render.mesh.name = label;
      render.mesh.userData.label = label;
    });
  };

  const setSectionHighlight = (id: string, activeIndex: number | null, enabled: boolean) => {
    withRender(id, (render) => {
      render.activeSectionEnabled = enabled;
      activeSection.setActiveSection(render, activeIndex, enabled);
    });
  };

  const setSkinningGuidesVisible = (id: string, enabled: boolean) => {
    withRender(id, (render) => {
      activeSection.setSkinningGuidesVisible(render, enabled);
    });
  };

  const setSectionBoxHighlight = (id: string, activeIndex: number | null, enabled: boolean) => {
    withRender(id, (render) => {
      render.activeSectionBoxEnabled = enabled;
      render.activeSectionBoxIndex = activeIndex;
      activeSection.updateSectionBox(render, activeIndex, enabled);
    });
  };

  return {
    applyXformToRender,
    updateGeometryMesh,
    updateSectionWires,
    updateSkinningGuides,
    setGeometryVisible,
    removeGeometry,
    setGeometryLabel,
    setSectionHighlight,
    setSectionBoxHighlight,
    setSkinningGuidesVisible
  };
};
