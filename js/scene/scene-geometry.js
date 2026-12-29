/**
 * @file WebVSP scene geometry module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').DisplayMode} DisplayMode */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/** @typedef {import('../types.js').XFormParams} XFormParams */

/**
 * @typedef {'lit' | 'unlit'} MaterialMode
 */

/**
 * @typedef {object} GeometryMeshOptions
 * @property {{rows: number, columns: number, interleaved: boolean}} [wallLayout] Original exterior rings of a station wall.
 * @property {number} [skinIndexCount] Indices before generated cap faces.
 * @property {number} [physicalIndexCount] Indices before display-only faces.
 * @property {MaterialMode} [materialMode]
 * @property {Float32Array} [normals] Local unit normals, one XYZ vector per vertex. Defaults to area-weighted face averaging.
 */

/**
 * @typedef {object} ActiveSectionApi
 * @property {(render: GeometryRender, rows: Float32Array[], innerRows?: Float32Array[]) => void} updateSectionWires
 * @property {(render: GeometryRender, guides: Float32Array[]) => void} updateSkinningGuides
 * @property {(render: GeometryRender, enabled: boolean) => void} setSkinningGuidesVisible
 * @property {(render: GeometryRender, activeIndex: number | null, enabled: boolean) => void} updateSectionBox
 * @property {(render: GeometryRender, activeIndex: number | null, enabled: boolean) => void} setActiveSection
 * @property {( render: GeometryRender, matrix: THREE.Matrix4 ) => THREE.Group | null} cloneSectionWires
 */

/**
 * @typedef {object} GeometryOptions
 * @property {THREE.Group} geomGroup
 * @property {Map<string, GeometryRender>} renderByNode
 * @property {ActiveSectionApi} activeSection
 * @property {GeometryAppearance} fallbackAppearance
 * @property {() => void} updateCameraClippingForVisible
 * @property {(render: GeometryRender | null) => void} updateOutlineSelection
 * @property {(id: string | null) => void} updateOutlineSelectionById
 * @property {() => DisplayMode} getDefaultDisplayMode
 * @property {(mode: MaterialMode) => THREE.MeshBasicMaterial | THREE.MeshPhongMaterial} createBaseMaterial
 * @property {(render: GeometryRender, mode: MaterialMode) => void} ensureBaseMaterial
 * @property {(render: GeometryRender, geometry: THREE.BufferGeometry) => void} updateWireframe
 * @property {(render: GeometryRender, appearance: GeometryAppearance) => void} applyAppearance
 * @property {(render: GeometryRender, mode: DisplayMode) => void} applyDisplayMode
 */

/**
 * @typedef {XFormParams['symmetry']} SymmetryParams
 */

/**
 * Builds the rendered surfaces and wire overlays for each component.
 */
class WEBVSP_SCENE_GEOMETRY {

  /**
   * Connects component mesh data to rendered surfaces, edges and mirrored copies.
   * @param {GeometryOptions} options
   * @returns {object}
   */
  static createSceneGeometry(options) {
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

    /**
     * @param {SymmetryParams} symmetry
     * @returns {THREE.Matrix4[]}
     */
    const getSymmetryMatrices = (symmetry) => {

      /**
       * @type {THREE.Matrix4[]}
       */
      const matrices = [];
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

    /**
     * @param {string} id
     * @param {XFormParams} xform
     */
    const updateSymmetryClones = (id, xform) => {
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
      const sources = [
        { mesh: render.mesh, wire: render.wire },
        ...Array.from(render.parts?.values() ?? []).map((part) => ({ mesh: part.mesh, wire: part.wire }))
      ];

      for(const sym of symMatrices) {
        sources.forEach((source) => {
          source.mesh.updateMatrixWorld(true);
          const meshClone = new THREE.Mesh(source.mesh.geometry, source.mesh.material);
          meshClone.name = source.mesh.name;
          meshClone.matrixAutoUpdate = false;
          meshClone.userData = { ...source.mesh.userData, symmetry: true, nodeId: id };
          meshClone.matrix.copy(sym.clone().multiply(source.mesh.matrixWorld));
          meshClone.visible = source.mesh.visible;
          geomGroup.add(meshClone);
          render.symmetry.push(meshClone);

          if(source.wire) {
            source.wire.updateMatrixWorld(true);
            const wireClone = new THREE.LineSegments(source.wire.geometry, source.wire.material);
            wireClone.matrixAutoUpdate = false;
            wireClone.visible = source.wire.visible;
            wireClone.userData = { ...source.wire.userData, symmetry: true, nodeId: id };
            wireClone.matrix.copy(sym.clone().multiply(source.wire.matrixWorld));
            geomGroup.add(wireClone);
            render.symmetry.push(wireClone);
          }
        });

        const sections = activeSection.cloneSectionWires(render, sym);
        if(sections) {
          geomGroup.add(sections);
          render.symmetry.push(sections);
        }
      }

      updateOutlineSelection(render);
    };

    /**
     * @param {string} id
     * @param {(render: GeometryRender) => void} handler
     */
    const withRender = (id, handler) => {
      const render = renderByNode.get(id);
      if(!render) {
        return;
      }
      handler(render);
    };

    /**
     * @param {string} id
     * @param {XFormParams} params
     */
    const applyXformToRender = (id, params) => {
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
        render.parts?.forEach((part) => {
          part.mesh.position.copy(pivotOffset);
          part.wire?.position.copy(pivotOffset);
        });
        if(render.sectionWires) {
          render.sectionWires.forEach((lineObj) => {
            lineObj.position.copy(pivotOffset);
          });
        }
        if(render.sectionInnerWires) {
          render.sectionInnerWires.forEach((lineObj) => {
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

    /**
     * @param {string} id
     * @param {Float32Array} positions
     * @param {Uint32Array} indices
     * @param {string} [label]
     * @param {GeometryAppearance} [appearance]
     * @param {Float32Array | null} [uvs]
     * @param {GeometryMeshOptions} [options]
     */
    const updateGeometryMesh = (
      id,
      positions,
      indices,
      label,
      appearance,
      uvs,
      options
    ) => {
      const geometry = new THREE.BufferGeometry();
      geometry.userData.wallLayout = options?.wallLayout;
      geometry.userData.skinIndexCount = options?.skinIndexCount;
      geometry.userData.physicalIndexCount = options?.physicalIndexCount;
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      if(uvs && uvs.length >= 2) {
        geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      }
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      if(options?.normals) {
        geometry.setAttribute('normal', new THREE.BufferAttribute(options.normals, 3));
      } else {
        geometry.computeVertexNormals();
      }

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

      /**
       * @type {GeometryRender}
       */
      const render = {
        mesh,
        parts: new Map(),
        group,
        pivot,
        baseMaterial,
        symmetry: [],
        sectionWires: [],
        sectionInnerWires: [],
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

    /**
     * Replaces separately named component sub-meshes while retaining the parent
     * transform, appearance, visibility, selection and symmetry behavior.
     * @param {string} id Parent geometry identifier.
     * @param {Array<{id: string; label: string; positions: Float32Array; indices: Uint32Array; restPositions?: Float32Array; skinIndexCount?: number}>} parts
     */
    const updateGeometryParts = (id, parts) => {
      withRender(id, (render) => {
        render.parts ??= new Map();
        render.parts.forEach((part) => {
          render.pivot.remove(part.mesh);
          part.mesh.geometry.dispose();
          if(part.wire) {
            render.pivot.remove(part.wire);
            part.wire.geometry.dispose();
            part.wire.material.dispose();
          }
        });
        render.parts.clear();
        parts.forEach((source) => {
          const geometry = new THREE.BufferGeometry();
          geometry.userData.surfaceId = source.id;
          geometry.userData.restPositions = source.restPositions;
          geometry.userData.skinIndexCount = source.skinIndexCount;
          geometry.setAttribute('position', new THREE.BufferAttribute(source.positions, 3));
          geometry.setIndex(new THREE.BufferAttribute(source.indices, 1));
          geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(geometry, render.mesh.material);
          mesh.name = source.label;
          mesh.userData = { nodeId: id, partId: source.id, label: source.label };
          mesh.position.copy(render.mesh.position);
          mesh.visible = render.mesh.visible;
          render.pivot.add(mesh);

          const wireGeometry = new THREE.WireframeGeometry(geometry);
          const wireMaterial = new THREE.LineBasicMaterial({
            color: new THREE.Color(render.wireColor ?? fallbackAppearance.wireColor),
            linewidth: 1
          });
          const wire = new THREE.LineSegments(wireGeometry, wireMaterial);
          wire.userData = { nodeId: id, partId: source.id };
          wire.position.copy(render.mesh.position);
          render.pivot.add(wire);
          render.parts.set(source.id, { id: source.id, label: source.label, mesh, wire });
        });
        applyDisplayMode(render, render.displayMode ?? getDefaultDisplayMode());
        updateCameraClippingForVisible();
      });
    };

    /**
     * @param {string} id
     * @param {boolean} visible
     */
    const setGeometryVisible = (id, visible) => {
      withRender(id, (render) => {
        render.mesh.visible = visible;
        if(render.wire) {
          const effective = render.displayMode ?? getDefaultDisplayMode();
          render.wire.visible = visible && effective === 'shaded-wire';
        }
        render.parts?.forEach((part) => {
          part.mesh.visible = visible;
          if(part.wire) {
            const effective = render.displayMode ?? getDefaultDisplayMode();
            part.wire.visible = visible && effective === 'shaded-wire';
          }
        });
        activeSection.setActiveSection(render, render.activeSectionIndex ?? null, visible && !!render.activeSectionEnabled);
        if(render.sectionBox) {
          render.sectionBox.visible = visible && (render.activeSectionBoxEnabled ?? false);
        }
        if(render.skinGuides) {
          render.skinGuides.forEach((lineObj) => {
            const line = lineObj;
            if(line.visible !== undefined) {
              line.visible = visible && (render.skinGuidesEnabled ?? false);
            }
          });
        }
        render.symmetry.forEach((obj) => {
          obj.visible = obj instanceof THREE.LineSegments ? !!render.wire?.visible : visible;
        });
        if(!visible) {
          updateOutlineSelectionById(null);
        }
      });
    };

    /**
     * @param {string} id
     * @param {Float32Array[]} rows
     * @param {Float32Array[]} [innerRows]
     */
    const updateSectionWires = (id, rows, innerRows = []) => {
      withRender(id, (render) => {
        activeSection.updateSectionWires(render, rows, innerRows);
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

    /**
     * @param {string} id
     * @param {Float32Array[]} guides
     */
    const updateSkinningGuides = (id, guides) => {
      withRender(id, (render) => {
        activeSection.updateSkinningGuides(render, guides);
      });
    };

    /**
     * @param {string} id
     */
    const removeGeometry = (id) => {
      const render = renderByNode.get(id);
      if(render) {
        for(const obj of render.symmetry) {
          geomGroup.remove(obj);
        }
        if(render.sectionWires) {
          render.sectionWires.forEach((lineObj) => {
            const line = lineObj;
            render.pivot.remove(lineObj);
            line.geometry?.dispose();
          });
        }
        if(render.sectionInnerWires) {
          render.sectionInnerWires.forEach((lineObj) => {
            render.pivot.remove(lineObj);
            lineObj.geometry?.dispose();
          });
        }
        if(render.skinGuides) {
          render.skinGuides.forEach((lineObj) => {
            const line = lineObj;
            render.pivot.remove(lineObj);
            line.geometry?.dispose();
          });
        }
        if(render.sectionBox) {
          render.pivot.remove(render.sectionBox);
          render.sectionBox.geometry.dispose();
          (render.sectionBox.material).dispose();
        }
        render.mesh.geometry.dispose();
        (render.mesh.material).dispose();
        geomGroup.remove(render.group);
        if(render.wire) {
          render.wire.geometry.dispose();
          (render.wire.material).dispose();
        }
        render.parts?.forEach((part) => {
          part.mesh.geometry.dispose();
          part.wire?.geometry.dispose();
          part.wire?.material.dispose();
        });
        if(render.texture) {
          render.texture.dispose();
        }
        renderByNode.delete(id);
        updateCameraClippingForVisible();
      }
    };

    /**
     * @param {string} id
     * @param {string} label
     */
    const setGeometryLabel = (id, label) => {
      withRender(id, (render) => {
        render.mesh.name = label;
        render.mesh.userData.label = label;
      });
    };

    /**
     * @param {string} id
     * @param {number | null} activeIndex
     * @param {boolean} enabled
     */
    const setSectionHighlight = (id, activeIndex, enabled) => {
      withRender(id, (render) => {
        render.activeSectionEnabled = enabled;
        activeSection.setActiveSection(render, activeIndex, enabled && render.mesh.visible);
      });
    };

    /**
     * @param {string} id
     * @param {boolean} enabled
     */
    const setSkinningGuidesVisible = (id, enabled) => {
      withRender(id, (render) => {
        activeSection.setSkinningGuidesVisible(render, enabled);
      });
    };

    /**
     * @param {string} id
     * @param {number | null} activeIndex
     * @param {boolean} enabled
     */
    const setSectionBoxHighlight = (id, activeIndex, enabled) => {
      withRender(id, (render) => {
        render.activeSectionBoxEnabled = enabled;
        render.activeSectionBoxIndex = activeIndex;
        activeSection.updateSectionBox(render, activeIndex, enabled && render.mesh.visible);
      });
    };

    return {
      applyXformToRender,
      updateGeometryMesh,
      updateGeometryParts,
      updateSectionWires,
      updateSkinningGuides,
      setGeometryVisible,
      removeGeometry,
      setGeometryLabel,
      setSectionHighlight,
      setSectionBoxHighlight,
      setSkinningGuidesVisible
    };
  }
}

export const { createSceneGeometry } = WEBVSP_SCENE_GEOMETRY;
