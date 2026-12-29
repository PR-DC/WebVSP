/**
 * @file WebVSP scene grid module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').ThemeName} ThemeName */

/**
 * @typedef {object} GridOptions
 * @property {THREE.Scene} scene
 */

/**
 * Maintains the reference grid and origin at the current camera scale.
 */
class WEBVSP_SCENE_GRID {

  /**
   * Builds the XY reference grid and scales its spacing with the current view.
   * @param {GridOptions} options
   * @returns {object}
   */
  static createSceneGrid({ scene }) {
    // The mesh has one unit per cell. Only its transform changes while navigating.
    const grid = new THREE.GridHelper(100, 100);
    grid.rotateX(Math.PI / 2);
    grid.material.transparent = true;
    grid.material.depthWrite = false;
    scene.add(grid);

    const axesHelper = new THREE.AxesHelper(5);
    const axesMaterial = axesHelper.material;
    axesMaterial.depthTest = false;
    axesMaterial.depthWrite = false;
    axesMaterial.linewidth = 3;
    axesHelper.renderOrder = 2;
    scene.add(axesHelper);

    /**
     * @param {ThemeName} theme
     */
    const updateTheme = (theme) => {
      const config =
        theme === 'light'
          ? { color1: 0x4f5b6b, color2: 0x8c98a6, opacity: 0.35, axesOpacity: 0.65 }
          : { color1: 0xbec7d1, color2: 0x8793a0, opacity: 0.6, axesOpacity: 1 };
      const major = new THREE.Color(config.color1);
      const minor = new THREE.Color(config.color2);
      const colors = grid.geometry.getAttribute('color');
      // GridHelper stores four vertices per pair of perpendicular lines.
      for(let index = 0; index < colors.count; index += 1) {
        const color = Math.floor(index / 4) % 5 === 0 ? major : minor;
        colors.setXYZ(index, color.r, color.g, color.b);
      }
      colors.needsUpdate = true;
      grid.material.opacity = config.opacity;
      axesMaterial.transparent = config.axesOpacity !== 1;
      axesMaterial.opacity = config.axesOpacity;
    };

    updateTheme('dark');

    /**
     * Choose a 1, 2 or 5 multiple of a power of ten in model units. A small
     * overlap between levels prevents flicker near a spacing boundary.
     * @param {number} viewHeight Visible height at the orbit target in model units.
     * @param {number} pixels Viewport height in CSS pixels.
     * @param {THREE.Vector3} target Current orbit target in world coordinates.
     */
    const updateScale = (viewHeight, pixels, target) => {
      if(!(viewHeight > 0) || !Number.isFinite(viewHeight) || !(pixels > 0)) {
        return;
      }
      const unitsPerPixel = viewHeight / pixels;
      const cellPixels = grid.scale.x / unitsPerPixel;
      if(cellPixels < 36 || cellPixels > 110) {
        const desired = unitsPerPixel * 64;
        const decade = 10 ** Math.floor(Math.log10(desired));
        const fraction = desired / decade;
        const step = decade * (fraction < 1.5 ? 1 : fraction < 3.2 ? 2 : fraction < 7 ? 5 : 10);
        grid.scale.setScalar(step);
        axesHelper.scale.setScalar(step);
      }
      // Recenter in whole major cells. The XY lattice remains fixed to the
      // world origin, including while panning far from it. Z stays at zero.
      const major = grid.scale.x * 5;
      grid.position.set(Math.round(target.x / major) * major, Math.round(target.y / major) * major, 0);
    };

    /** @returns {number | null} Minor cell width in model units, or null if hidden. */
    const getSpacing = () => grid.visible ? grid.scale.x : null;

    /**
     * @param {boolean} visible
     */
    const setGridVisible = (visible) => {
      grid.visible = visible;
    };

    /**
     * @param {boolean} visible
     */
    const setOriginVisible = (visible) => {
      axesHelper.visible = visible;
    };

    const getGridObject = () => grid;

    const getOriginObject = () => axesHelper;

    return { setGridVisible, setOriginVisible, updateTheme, updateScale, getSpacing, getGridObject, getOriginObject };
  }
}

export const { createSceneGrid } = WEBVSP_SCENE_GRID;
