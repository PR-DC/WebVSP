/**
 * @file WebVSP view helper type declarations
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

export {};

declare module 'three/examples/jsm/helpers/ViewHelper.js' {
  import { Camera, Object3D, WebGLRenderer } from 'three';

  /**
   * Class declaration for the Three.js view helper.
   */
  export class ViewHelper extends Object3D {

    constructor(camera: Camera, domElement: HTMLElement);
    animating: boolean;
    handleClick: (event: PointerEvent) => boolean;
    setLabels: (labelX?: string, labelY?: string, labelZ?: string) => void;
    setLabelStyle: (font?: string, color?: string, radius?: number) => void;
    update: (delta: number) => void;
    render: (renderer: WebGLRenderer) => void;
    dispose: () => void;
  }
}
