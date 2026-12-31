/**
 * @file WebVSP scene materials module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').DisplayMode} DisplayMode */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').GeometryMaterial} GeometryMaterial */

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/**
 * @typedef {'lit' | 'unlit'} MaterialMode
 */

/**
 * @typedef {object} MaterialsOptions
 * @property {Map<string, GeometryRender>} renderByNode
 * @property {GeometryAppearance} fallbackAppearance
 * @property {() => void} onTextureReady Invalidate any active render after asynchronous texture loading.
 */

/**
 * Resolves material parameters and owns viewport texture resources.
 */
class WEBVSP_SCENE_MATERIALS {

  /**
   * Manages the materials and texture resources shared by scene meshes.
   * @param {MaterialsOptions} options
   * @returns {object}
   */
  static createSceneMaterials(options) {
    const { renderByNode, fallbackAppearance } = options;

    /**
     * @type {DisplayMode}
     */
    let defaultDisplayMode = 'solid';

    /**
     * @param {MaterialMode} mode
     */
    const createBaseMaterial = (mode) => {
      if(mode === 'unlit') {
        return new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: 0xffffff });
      }
      return new THREE.MeshPhongMaterial({ side: THREE.DoubleSide });
    };

    /**
     * @param {GeometryRender} render
     * @param {MaterialMode} mode
     */
    const ensureBaseMaterial = (render, mode) => {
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

    /**
     * @param {GeometryRender} render
     * @param {GeometryMaterial} materialParams
     */
    const applyMaterialParams = (render, materialParams) => {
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
      // Phong cannot refract. Keep a visible tint in Design while the
      // physical renderer uses the original opacity and transmission.
      material.opacity = materialParams.alpha * (1 - 0.8 * (materialParams.transmission ?? 0));
      material.transparent = material.opacity < 1 || Boolean(material.map);
      material.needsUpdate = true;
    };

    /**
     * @param {GeometryRender} render
     * @param {GeometryAppearance} appearance
     */
    const applyAppearance = (render, appearance) => {
      render.wireColor = appearance.wireColor;
      render.materialParams = appearance.material;
      applyMaterialParams(render, appearance.material);
      if(render.wire) {
        const wireMaterial = render.wire.material;
        wireMaterial.color.set(appearance.wireColor);
      }
      render.parts?.forEach((part) => {
        if(part.wire) {
          part.wire.material.color.set(appearance.wireColor);
        }
      });
      if(render.wireMaterial) {
        render.wireMaterial.color.set(appearance.wireColor);
        render.wireMaterial.opacity = appearance.material.alpha;
        render.wireMaterial.transparent = appearance.material.alpha < 1;
      }
    };

    /**
     * @param {GeometryRender} render
     * @param {DisplayMode} mode
     */
    const applyDisplayMode = (render, mode) => {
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
        render.parts?.forEach((part) => {
          part.mesh.material = render.wireMaterial;
          if(part.wire) part.wire.visible = false;
        });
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
          render.wire.visible = render.mesh.visible;
        }
        render.parts?.forEach((part) => {
          if(render.baseMaterial) part.mesh.material = render.baseMaterial;
          if(part.wire) part.wire.visible = part.mesh.visible;
        });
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
        render.parts?.forEach((part) => {
          if(render.baseMaterial) part.mesh.material = render.baseMaterial;
          if(part.wire) part.wire.visible = false;
        });
      }
      if(render.symmetry.length > 0) {
        const wireVisible = render.wire?.visible ?? false;
        for(const obj of render.symmetry) {
          if(obj instanceof THREE.Mesh) {
            obj.material = render.mesh.material;
          } else if(obj instanceof THREE.LineSegments) {
            obj.visible = wireVisible;
          }
        }
      }
    };

    /**
     * @param {GeometryRender} render
     * @param {THREE.BufferGeometry} geometry
     */
    const updateWireframe = (render, geometry) => {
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

    /**
     * @param {DisplayMode} mode
     */
    const setDisplayMode = (mode) => {
      defaultDisplayMode = mode;
      for(const render of renderByNode.values()) {
        if(!render.displayMode) {
          applyDisplayMode(render, defaultDisplayMode);
        }
      }
    };

    const getDefaultDisplayMode = () => defaultDisplayMode;

    /**
     * @param {string} id
     * @param {DisplayMode} mode
     */
    const setGeometryDisplayMode = (id, mode, inherited = false) => {
      const render = renderByNode.get(id);
      if(!render) {
        return;
      }
      render.displayMode = inherited ? null : mode;
      applyDisplayMode(render, mode);
    };

    /**
     * @param {string} id
     * @param {GeometryAppearance} appearance
     */
    const setGeometryAppearance = (id, appearance) => {
      const render = renderByNode.get(id);
      if(!render) {
        return;
      }
      applyAppearance(render, appearance);
      applyDisplayMode(render, render.displayMode ?? defaultDisplayMode);
    };

    const textureManager = new THREE.LoadingManager();
    const textureLoader = new THREE.TextureLoader(textureManager);
    let textureBatch = Promise.resolve();
    let finishTextureBatch;
    let textureLoadFailed = false;
    textureManager.onStart = () => {
      textureLoadFailed = false;
      textureBatch = new Promise((resolve) => { finishTextureBatch = resolve; });
    };
    textureManager.onError = () => { textureLoadFailed = true; };
    textureManager.onLoad = () => finishTextureBatch();

    /**
     * @param {string} id
     * @param {string | null} src
     */
    const setGeometryTexture = (id, src) => {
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
          options.onTextureReady();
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
      setGeometryTexture,
      async whenTexturesReady() {
        await textureBatch;
        if(textureLoadFailed) {
          throw new Error('Could not load a project image.');
        }
      }
    };
  }
}

export const { createSceneMaterials } = WEBVSP_SCENE_MATERIALS;
