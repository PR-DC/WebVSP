/**
 * @file WebVSP scene selection module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import type { GeometryRender, ThemeName } from '../types.js';

type OutlinePassLike = {
  selectedObjects: THREE.Object3D[];
  enabled: boolean;
};

type EdgeCompositePassLike = {
  uniforms: Record<string, { value: any }>;
};

type SelectionOptions = {
  renderByNode: Map<string, GeometryRender>;
  outlinePassLight: OutlinePassLike;
  edgeCompositePass: EdgeCompositePassLike;
};

export const createSceneSelection = (options: SelectionOptions) => {
  const { renderByNode, outlinePassLight, edgeCompositePass } = options;
  const edgeStrengthByTheme: Record<ThemeName, number> = {
    dark: 1.6,
    light: 1.2
  };

  const updateEdgeCompositeStrength = (hasSelection: boolean) => {
    const theme = document.body.dataset.theme === 'light' ? 'light' : 'dark';
    edgeCompositePass.uniforms.strength.value = hasSelection ? edgeStrengthByTheme[theme] : 0;
  };

  const collectSelectionMeshes = (render: GeometryRender): THREE.Mesh[] => {
    const meshes: THREE.Mesh[] = [render.mesh];
    for(const obj of render.symmetry) {
      if(obj instanceof THREE.Mesh) {
        meshes.push(obj);
      }
    }
    return meshes;
  };

  const updateOutlineSelection = (render: GeometryRender | null) => {
    const meshes = render ? collectSelectionMeshes(render) : [];
    outlinePassLight.selectedObjects = meshes;
    outlinePassLight.enabled = meshes.length > 0;
    updateEdgeCompositeStrength(meshes.length > 0);
  };

  const updateOutlineSelectionById = (id: string | null) => {
    if(!id) {
      updateOutlineSelection(null);
      return;
    }
    const render = renderByNode.get(id) ?? null;
    updateOutlineSelection(render);
  };

  const setSelection = (id: string | null) => {
    updateOutlineSelectionById(id);
  };

  return { updateOutlineSelection, updateOutlineSelectionById, setSelection };
};
