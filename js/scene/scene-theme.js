/**
 * @file WebVSP scene theme module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {typeof import('three')} THREE */

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/** @typedef {import('../types.js').ThemeName} ThemeName */

/**
 * @typedef {object} EdgeCompositePassLike
 * @property {Record<string, { value: any }>} uniforms
 */

/**
 * @typedef {object} ThemeOptions
 * @property {THREE.WebGLRenderer} renderer
 * @property {{ enabled: boolean }} outlinePassLight
 * @property {EdgeCompositePassLike} edgeCompositePass
 * @property {{ edgeGlow: number }} outlineLightData
 * @property {THREE.AmbientLight} ambient
 * @property {THREE.DirectionalLight} directional
 * @property {{ updateTheme: (theme: ThemeName) => void }} grid
 * @property {{ setNegativeColors: (value: number) => void }} viewHelper
 * @property {{ updateTheme: (theme: ThemeName) => void }} activeSection
 * @property {(render: GeometryRender | null) => void} updateOutlineSelection
 */

/**
 * Applies theme colors to the renderer and scene helpers.
 */
class WEBVSP_SCENE_THEME {

  /**
   * Applies the current theme to scene colors and viewport helpers.
   * @param {ThemeOptions} options
   * @returns {object}
   */
  static createSceneTheme(options) {
    const {
      renderer,
      outlinePassLight,
      edgeCompositePass,
      outlineLightData,
      ambient,
      directional,
      grid,
      viewHelper,
      activeSection,
      updateOutlineSelection
    } = options;

    /**
     * @param {ThemeName} theme
     */
    const setOutlineTheme = (theme) => {
      if(theme === 'light') {
        renderer.setClearColor(0xe9edf2, 1);
        outlinePassLight.enabled = false;
        edgeCompositePass.uniforms.edgeColor.value.set('#2b2f36');
        edgeCompositePass.uniforms.glow.value = 0;
        ambient.intensity = 0.65;
        directional.intensity = 0.65;
        grid.updateTheme(theme);
        viewHelper.setNegativeColors(0.75);
        activeSection.updateTheme(theme);
      } else {
        renderer.setClearColor(0x0b1015, 1);
        outlinePassLight.enabled = true;
        edgeCompositePass.uniforms.edgeColor.value.set('#ffffff');
        edgeCompositePass.uniforms.glow.value = outlineLightData.edgeGlow;
        ambient.intensity = 0.7;
        directional.intensity = 0.7;
        grid.updateTheme(theme);
        viewHelper.setNegativeColors(0.6);
        activeSection.updateTheme(theme);
      }
      updateOutlineSelection(null);
    };

    return { setOutlineTheme };
  }
}

export const { createSceneTheme } = WEBVSP_SCENE_THEME;
