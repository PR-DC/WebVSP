/**
 * @file WebVSP scene theme module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type * as THREE from 'three';
import type { GeometryRender, ThemeName } from '../types.js';

type EdgeCompositePassLike = {
  uniforms: Record<string, { value: any }>;
};

type ThemeOptions = {
  renderer: THREE.WebGLRenderer;
  outlinePassLight: { enabled: boolean };
  edgeCompositePass: EdgeCompositePassLike;
  outlineLightData: { edgeGlow: number };
  ambient: THREE.AmbientLight;
  directional: THREE.DirectionalLight;
  grid: { updateTheme: (theme: ThemeName) => void };
  viewHelper: { setNegativeColors: (value: number) => void };
  activeSection: { updateTheme: (theme: ThemeName) => void };
  updateOutlineSelection: (render: GeometryRender | null) => void;
};

export const createSceneTheme = (options: ThemeOptions) => {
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

  const setOutlineTheme = (theme: ThemeName) => {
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
};
