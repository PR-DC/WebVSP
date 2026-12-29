/**
 * @file WebVSP scene active section module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';

/** @typedef {import('../types.js').ThemeName} ThemeName */

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/**
 * Displays the selected station on a rendered component.
 */
class WEBVSP_SCENE_ACTIVE_SECTION {

  /**
   * Creates the active section controller for the active Three.js scene.
   * @returns {object}
   */
  static createSceneActiveSection() {
    const materials = {
      base: new LineMaterial({
        color: 0x8c98a6,
        linewidth: 1.4,
        transparent: true,
        opacity: 0.85
      }),
      active: new LineMaterial({
        color: 0xff4b5a,
        linewidth: 2.8,
        transparent: true,
        opacity: 0.95
      })
    };
    const boxMaterial = new THREE.LineBasicMaterial({
      color: 0xff4b5a,
      transparent: true,
      opacity: 0.95,
      depthTest: false
    });

    /**
     * @param {number} width
     * @param {number} height
     */
    const setResolution = (width, height) => {
      const safeWidth = Math.max(1, Math.round(width));
      const safeHeight = Math.max(1, Math.round(height));
      materials.base.resolution.set(safeWidth, safeHeight);
      materials.active.resolution.set(safeWidth, safeHeight);
    };

    /**
     * @param {ThemeName} theme
     */
    const updateTheme = (theme) => {
      if(theme === 'light') {
        materials.base.color.set('#4b5a6b');
      } else {
        materials.base.color.set('#9fb1c4');
      }
    };

    /**
     * @typedef {'sectionWires' | 'sectionInnerWires' | 'skinGuides'} RenderLineKey
     */

    /**
     * @param {GeometryRender} render
     * @param {RenderLineKey} key
     */
    const clearLineGroup = (render, key) => {
      const lines = render[key] ?? [];
      lines.forEach((lineObj) => {
        const line = lineObj;
        render.pivot.remove(line);
        line.geometry.dispose();
      });
      render[key] = [];
    };

    /**
     * @param {GeometryRender} render
     * @param {Float32Array[]} rows
     * @param {Float32Array[]} [innerRows]
     */
    const updateSectionWires = (render, rows, innerRows = []) => {
      render.sectionRows = rows;
      render.sectionInnerRows = innerRows;
      clearLineGroup(render, 'sectionWires');
      clearLineGroup(render, 'sectionInnerWires');
      const createLines = (sourceRows, target) => sourceRows.forEach((row) => {
        if(row.length < 6) {
          return;
        }
        const data = Array.from(row);
        const geom = new LineGeometry();
        geom.setPositions(data);
        const line = new Line2(geom, materials.base);
        line.computeLineDistances();
        line.userData.nodeId = render.mesh.userData.nodeId;
        line.position.copy(render.mesh.position);
        render.pivot.add(line);
        render[target]?.push(line);
      });
      createLines(rows, 'sectionWires');
      createLines(innerRows, 'sectionInnerWires');
    };

    /**
     * @param {GeometryRender} render
     * @param {Float32Array[]} guides
     */
    const updateSkinningGuides = (render, guides) => {
      render.skinGuideRows = guides;
      clearLineGroup(render, 'skinGuides');
      guides.forEach((row) => {
        if(row.length < 6) {
          return;
        }
        const data = Array.from(row);
        const geom = new LineGeometry();
        geom.setPositions(data);
        const line = new Line2(geom, materials.active);
        line.computeLineDistances();
        line.userData.nodeId = render.mesh.userData.nodeId;
        line.position.copy(render.mesh.position);
        line.visible = !!render.skinGuidesEnabled;
        line.renderOrder = 12;
        line.material.depthTest = false;
        render.pivot.add(line);
        render.skinGuides?.push(line);
      });
    };

    /**
     * @param {GeometryRender} render
     * @param {boolean} enabled
     */
    const setSkinningGuidesVisible = (render, enabled) => {
      render.skinGuidesEnabled = enabled;
      if(!render.skinGuides) {
        return;
      }
      render.skinGuides.forEach((lineObj) => {
        const line = lineObj;
        line.visible = enabled;
      });
    };

    /**
     * @param {GeometryRender} render
     * @param {number | null} activeIndex
     * @param {boolean} enabled
     */
    const updateSectionBox = (render, activeIndex, enabled) => {
      if(!render.sectionRows || render.sectionRows.length < 2) {
        if(render.sectionBox) {
          render.sectionBox.visible = false;
        }
        return;
      }
      if(activeIndex === null || activeIndex < 0 || activeIndex >= render.sectionRows.length - 1) {
        if(render.sectionBox) {
          render.sectionBox.visible = false;
        }
        return;
      }
      if(!enabled) {
        if(render.sectionBox) {
          render.sectionBox.visible = false;
        }
        return;
      }

      const rowA = render.sectionRows[activeIndex];
      const rowB = render.sectionRows[activeIndex + 1];
      const min = new THREE.Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
      const max = new THREE.Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);

      /**
       * @param {Float32Array} row
       */
      const updateBounds = (row) => {
        for(let i = 0; i < row.length; i += 3) {
          const x = row[i];
          const y = row[i + 1];
          const z = row[i + 2];
          if(x < min.x) min.x = x;
          if(y < min.y) min.y = y;
          if(z < min.z) min.z = z;
          if(x > max.x) max.x = x;
          if(y > max.y) max.y = y;
          if(z > max.z) max.z = z;
        }
      };
      updateBounds(rowA);
      updateBounds(rowB);

      if(!Number.isFinite(min.x) || !Number.isFinite(max.x)) {
        if(render.sectionBox) {
          render.sectionBox.visible = false;
        }
        return;
      }

      const epsilon = Math.min(1, max.distanceTo(min)) * 1.0e-4;
      const size = new THREE.Vector3(
        Math.max(epsilon, max.x - min.x),
        Math.max(epsilon, max.y - min.y),
        Math.max(epsilon, max.z - min.z)
      );
      const center = new THREE.Vector3((min.x + max.x) * 0.5, (min.y + max.y) * 0.5, (min.z + max.z) * 0.5);
      const boxGeom = new THREE.BoxGeometry(size.x, size.y, size.z);
      boxGeom.translate(center.x, center.y, center.z);
      const edges = new THREE.EdgesGeometry(boxGeom);
      boxGeom.dispose();

      if(!render.sectionBox) {
        render.sectionBox = new THREE.LineSegments(edges, boxMaterial);
        render.sectionBox.renderOrder = 20;
        render.sectionBox.userData.nodeId = render.mesh.userData.nodeId;
        render.pivot.add(render.sectionBox);
      } else {
        render.sectionBox.geometry.dispose();
        render.sectionBox.geometry = edges;
      }
      render.sectionBox.position.copy(render.mesh.position);
      render.sectionBox.visible = true;
    };

    /**
     * @param {GeometryRender} render
     * @param {number | null} activeIndex
     * @param {boolean} enabled
     */
    const setActiveSection = (render, activeIndex, enabled) => {
      render.activeSectionIndex = activeIndex;
      if(!render.sectionWires && !render.sectionInnerWires) {
        return;
      }
      [render.sectionWires ?? [], render.sectionInnerWires ?? []].forEach((lines) => {
        lines.forEach((lineObj, index) => {
          const line = lineObj;
          const isActive = enabled && activeIndex !== null && index === activeIndex;
          line.material = isActive ? materials.active : materials.base;
          line.visible = enabled;
          line.renderOrder = isActive ? 10 : 1;
          line.material.depthTest = !isActive;
        });
      });
      const lines = [...(render.sectionWires ?? []), ...(render.sectionInnerWires ?? [])];
      for(const obj of render.symmetry) {
        if(obj instanceof THREE.Group) {
          obj.children.forEach((clone, index) => {
            const source = lines[index];
            if(source) {
              clone.material = source.material;
              clone.visible = source.visible;
              clone.renderOrder = source.renderOrder;
            }
          });
        }
      }
    };

    /**
     * Line2 extends Mesh. Keep section guides inside a group so mesh consumers
     * never count them as solids or replace their line materials.
     * @param {GeometryRender} render
     * @param {THREE.Matrix4} matrix World-space symmetry transform.
     * @returns {THREE.Group | null} Section guides sharing the original geometry.
     */
    const cloneSectionWires = (render, matrix) => {
      const lines = [...(render.sectionWires ?? []), ...(render.sectionInnerWires ?? [])];
      if(!lines.length) {
        return null;
      }
      const group = new THREE.Group();
      group.matrixAutoUpdate = false;
      group.matrix.copy(matrix);
      group.visible = render.mesh.visible;
      for(const line of lines) {
        const clone = new Line2(line.geometry, line.material);
        clone.matrixAutoUpdate = false;
        clone.userData.nodeId = render.mesh.userData.nodeId;
        clone.visible = line.visible;
        clone.renderOrder = line.renderOrder;
        clone.matrix.copy(line.matrixWorld);
        group.add(clone);
      }
      return group;
    };

    return {
      updateTheme,
      setResolution,
      updateSectionWires,
      updateSkinningGuides,
      setSkinningGuidesVisible,
      updateSectionBox,
      setActiveSection,
      cloneSectionWires
    };
  }
}

export const { createSceneActiveSection } = WEBVSP_SCENE_ACTIVE_SECTION;
