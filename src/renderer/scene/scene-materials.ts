/**
 * @file WebVSP scene materials module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import type { DisplayMode, GeometryAppearance, GeometryMaterial, GeometryRender } from '../types.js';

type MaterialMode = 'lit' | 'unlit';

type MaterialsOptions = {
  renderByNode: Map<string, GeometryRender>;
  fallbackAppearance: GeometryAppearance;
};

export const createSceneMaterials = (options: MaterialsOptions) => {
  const { renderByNode, fallbackAppearance } = options;
  let defaultDisplayMode: DisplayMode = 'solid';

  const createBaseMaterial = (mode: MaterialMode) => {
    if(mode === 'unlit') {
      return new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: 0xffffff });
    }
    return new THREE.MeshPhongMaterial({ side: THREE.DoubleSide });
  };

  const ensureBaseMaterial = (render: GeometryRender, mode: MaterialMode) => {
    const existing = render.baseMaterial;
    if(mode === 'unlit' && existing instanceof THREE.MeshBasicMaterial) {
      render.materialMode = mode;
      return;
    }
    if(mode === 'lit' && existing instanceof THREE.MeshPhongMaterial) {
      render.materialMode = mode;
      return;
    }
    const next = createBaseMaterial(mode);
    if(render.texture) {
      next.map = render.texture;
    }
    if(existing) {
      existing.dispose();
    }
    render.baseMaterial = next;
    render.materialMode = mode;
  };

  const applyMaterialParams = (render: GeometryRender, materialParams: GeometryMaterial) => {
    const material = render.baseMaterial;
    if(!material) {
      return;
    }
    if(material instanceof THREE.MeshPhongMaterial) {
      // Approximate ambient reflection by blending it into emissive.
      const emissive = {
        r: Math.min(1, materialParams.emissive.r + materialParams.ambient.r),
        g: Math.min(1, materialParams.emissive.g + materialParams.ambient.g),
        b: Math.min(1, materialParams.emissive.b + materialParams.ambient.b)
      };
      material.specular.setRGB(materialParams.specular.r, materialParams.specular.g, materialParams.specular.b);
      material.emissive.setRGB(emissive.r, emissive.g, emissive.b);
      material.shininess = materialParams.shininess;
    }
    material.opacity = materialParams.alpha;
    material.transparent = materialParams.alpha < 1 || Boolean(material.map);
    material.needsUpdate = true;
  };

  const applyAppearance = (render: GeometryRender, appearance: GeometryAppearance) => {
    render.wireColor = appearance.wireColor;
    render.materialParams = appearance.material;
    applyMaterialParams(render, appearance.material);
    if(render.wire) {
      const wireMaterial = render.wire.material as THREE.LineBasicMaterial;
      wireMaterial.color.set(appearance.wireColor);
    }
    if(render.wireMaterial) {
      render.wireMaterial.color.set(appearance.wireColor);
      render.wireMaterial.opacity = appearance.material.alpha;
      render.wireMaterial.transparent = appearance.material.alpha < 1;
    }
  };

  const applyDisplayMode = (render: GeometryRender, mode: DisplayMode) => {
    const wireColor = render.wireColor ?? fallbackAppearance.wireColor;
    const materialMode = render.materialMode ?? 'lit';
    const diffuse = render.materialParams?.diffuse ?? fallbackAppearance.material.diffuse;
    const baseColor = materialMode === 'unlit' ? { r: 1, g: 1, b: 1 } : diffuse;
    if(mode === 'wireframe') {
      if(!render.wireMaterial) {
        render.wireMaterial = new THREE.MeshBasicMaterial({
          wireframe: true,
          side: THREE.DoubleSide
        });
      }
      render.wireMaterial.side = THREE.DoubleSide;
      render.mesh.material = render.wireMaterial;
      render.wireMaterial.color.set(wireColor);
      const alpha = render.materialParams?.alpha ?? 1;
      render.wireMaterial.opacity = alpha;
      render.wireMaterial.transparent = alpha < 1;
      if(render.wire) {
        render.wire.visible = false;
      }
    } else if(mode === 'shaded-wire') {
      if(render.baseMaterial) {
        render.mesh.material = render.baseMaterial;
        render.baseMaterial.wireframe = false;
        render.baseMaterial.color.setRGB(baseColor.r, baseColor.g, baseColor.b);
      }
      if(render.materialParams) {
        applyMaterialParams(render, render.materialParams);
      }
      if(render.wire) {
        render.wire.visible = true;
      }
    } else {
      if(render.baseMaterial) {
        render.mesh.material = render.baseMaterial;
        render.baseMaterial.wireframe = false;
        render.baseMaterial.color.setRGB(baseColor.r, baseColor.g, baseColor.b);
      }
      if(render.materialParams) {
        applyMaterialParams(render, render.materialParams);
      }
      if(render.wire) {
        render.wire.visible = false;
      }
    }
    if(render.symmetry.length > 0) {
      const wireVisible = render.wire?.visible ?? false;
      for(const obj of render.symmetry) {
        if(obj instanceof THREE.LineSegments) {
          obj.visible = wireVisible;
        }
      }
    }
  };

  const updateWireframe = (render: GeometryRender, geometry: THREE.BufferGeometry) => {
    const wireGeom = new THREE.WireframeGeometry(geometry);
    if(render.wire) {
      render.wire.geometry.dispose();
      render.wire.geometry = wireGeom;
    } else {
      const wireColor = render.wireColor ?? fallbackAppearance.wireColor;
      const wireMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(wireColor),
        linewidth: 1
      });
      const wire = new THREE.LineSegments(wireGeom, wireMat);
      render.wire = wire;
      render.pivot.add(wire);
    }
  };

  const setDisplayMode = (mode: DisplayMode) => {
    defaultDisplayMode = mode;
    for(const render of renderByNode.values()) {
      if(!render.displayMode) {
        applyDisplayMode(render, defaultDisplayMode);
      }
    }
  };

  const getDefaultDisplayMode = () => defaultDisplayMode;

  const setGeometryDisplayMode = (id: string, mode: DisplayMode, inherited = false) => {
    const render = renderByNode.get(id);
    if(!render) {
      return;
    }
    render.displayMode = inherited ? null : mode;
    applyDisplayMode(render, mode);
  };

  const setGeometryAppearance = (id: string, appearance: GeometryAppearance) => {
    const render = renderByNode.get(id);
    if(!render) {
      return;
    }
    applyAppearance(render, appearance);
    applyDisplayMode(render, render.displayMode ?? defaultDisplayMode);
  };

  const textureLoader = new THREE.TextureLoader();

  const setGeometryTexture = (id: string, src: string | null) => {
    const render = renderByNode.get(id);
    if(!render || !render.baseMaterial) {
      return;
    }
    if(!src) {
      if(render.texture) {
        render.texture.dispose();
      }
      render.texture = null;
      render.textureSrc = null;
      render.baseMaterial.map = null;
      render.baseMaterial.needsUpdate = true;
      applyMaterialParams(render, render.materialParams ?? fallbackAppearance.material);
      applyDisplayMode(render, render.displayMode ?? defaultDisplayMode);
      return;
    }
    if(render.textureSrc === src) {
      return;
    }
    render.textureSrc = src;
    textureLoader.load(
      src,
      (texture) => {
        if(render.textureSrc !== src) {
          texture.dispose();
          return;
        }
        if(render.texture) {
          render.texture.dispose();
        }
        const baseMaterial = render.baseMaterial;
        if(!baseMaterial) {
          texture.dispose();
          return;
        }
        render.texture = texture;
        baseMaterial.map = texture;
        baseMaterial.needsUpdate = true;
        applyMaterialParams(render, render.materialParams ?? fallbackAppearance.material);
        applyDisplayMode(render, render.displayMode ?? defaultDisplayMode);
      },
      undefined,
      () => {
        if(render.textureSrc === src) {
          render.textureSrc = null;
        }
      }
    );
  };

  return {
    createBaseMaterial,
    ensureBaseMaterial,
    applyMaterialParams,
    applyAppearance,
    applyDisplayMode,
    updateWireframe,
    setDisplayMode,
    getDefaultDisplayMode,
    setGeometryDisplayMode,
    setGeometryAppearance,
    setGeometryTexture
  };
};
