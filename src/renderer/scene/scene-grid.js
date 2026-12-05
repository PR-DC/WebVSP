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
 * @param {GridOptions} options
 */
export const createSceneGrid = ({ scene }) => {
  /**
   * @param {number} color1
   * @param {number} color2
   * @param {number} opacity
   */
  const createGrid = (color1, color2, opacity) => {
    const grid = new THREE.GridHelper(80, 40, color1, color2);
    grid.rotateX(Math.PI / 2);
    const gridMaterial = grid.material;
    /**
     * @param {THREE.LineBasicMaterial} material
     */
    const softenGrid = (material) => {
      material.transparent = true;
      material.opacity = opacity;
    };
    if(Array.isArray(gridMaterial)) {
      gridMaterial.forEach(softenGrid);
    } else {
      softenGrid(gridMaterial);
    }
    return grid;
  };

  let grid = createGrid(0xbec7d1, 0x8793a0, 0.6);
  scene.add(grid);

  const axesHelper = new THREE.AxesHelper(10);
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
    const nextGrid = createGrid(config.color1, config.color2, config.opacity);
    const isGridVisible = grid.visible;
    scene.remove(grid);
    grid.geometry.dispose();
    if(Array.isArray(grid.material)) {
      grid.material.forEach((material) => material.dispose());
    } else {
      grid.material.dispose();
    }
    grid = nextGrid;
    grid.visible = isGridVisible;
    scene.add(grid);
    axesMaterial.transparent = config.axesOpacity !== 1;
    axesMaterial.opacity = config.axesOpacity;
  };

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

  return { setGridVisible, setOriginVisible, updateTheme, getGridObject, getOriginObject };
};
