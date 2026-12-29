/**
 * @file WebVSP scene outline module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';

/**
 * @typedef {object} OutlineOptions
 * @property {THREE.Scene} scene
 * @property {THREE.WebGLRenderer} renderer
 * @property {() => THREE.Camera} getCamera
 */

/**
 * Configures selection highlighting in the postprocessing pipeline.
 */
class WEBVSP_SCENE_OUTLINE {

  /**
   * Creates the outline pass that highlights the selected geometry.
   * @param {OutlineOptions} options
   * @returns {object}
   */
  static createSceneOutline(options) {
    const { scene, renderer } = options;

    // Section caps use stencil masking while the scene is rendered through both
    // post-processing composers, so each off-screen target needs its own stencil buffer.
    const createRenderTarget = () => new THREE.WebGLRenderTarget(1, 1, {
      stencilBuffer: true
    });
    const composer = new EffectComposer(renderer, createRenderTarget());
    const renderPass = new RenderPass(scene, options.getCamera());
    composer.addPass(renderPass);
    const outlinePass = new OutlinePass(new THREE.Vector2(1, 1), scene, options.getCamera());
    outlinePass.visibleEdgeColor.set('#ffffff');
    outlinePass.hiddenEdgeColor.set('#ffffff');
    outlinePass.edgeStrength = 3;
    outlinePass.edgeThickness = 1;
    outlinePass.edgeGlow = 0;
    outlinePass.selectedObjects = [];
    outlinePass.enabled = false;
    const edgeCompositeShader = {
      uniforms: {
        tDiffuse: { value: null },
        tEdge1: { value: null },
        tEdge2: { value: null },
        edgeColor: { value: new THREE.Color(0xffffff) },
        strength: { value: 1.0 },
        glow: { value: 1.0 }
      },
      vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
      fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tEdge1;
      uniform sampler2D tEdge2;
      uniform vec3 edgeColor;
      uniform float strength;
      uniform float glow;
      varying vec2 vUv;
      void main() {
        vec4 baseColor = texture2D(tDiffuse, vUv);
        vec4 edge1 = texture2D(tEdge1, vUv);
        vec4 edge2 = texture2D(tEdge2, vUv);
        vec4 edgeValue = edge1 + edge2 * glow;
        float edge = max(edgeValue.r, max(edgeValue.g, edgeValue.b));
        float edgeAlpha = clamp(edge * strength, 0.0, 1.0);
        vec3 mixed = mix(baseColor.rgb, edgeColor, edgeAlpha);
        gl_FragColor = vec4(mixed, baseColor.a);
      }
    `
    };
    const edgeCompositePass = new ShaderPass(edgeCompositeShader);
    composer.addPass(edgeCompositePass);

    const outlineComposer = new EffectComposer(renderer, createRenderTarget());
    const outlineRenderPass = new RenderPass(scene, options.getCamera());
    outlineComposer.addPass(outlineRenderPass);
    const outlinePassLight = new OutlinePass(new THREE.Vector2(1, 1), scene, options.getCamera());
    outlinePassLight.visibleEdgeColor.set('#ffffff');
    outlinePassLight.hiddenEdgeColor.set('#ffffff');
    outlinePassLight.edgeStrength = 1;
    outlinePassLight.edgeThickness = 1;
    outlinePassLight.edgeGlow = 0;
    outlinePassLight.selectedObjects = [];
    outlineComposer.addPass(outlinePassLight);
    const outlineLightData = outlinePassLight;

    return {
      composer,
      renderPass,
      outlineComposer,
      outlineRenderPass,
      outlinePass,
      outlinePassLight,
      outlineLightData,
      edgeCompositePass
    };
  }
}

export const { createSceneOutline } = WEBVSP_SCENE_OUTLINE;
