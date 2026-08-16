/**
 * @file WebVSP orbit controls type declarations
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

export {};

declare module 'three/examples/jsm/controls/OrbitControls.js' {
  import { Camera } from 'three';

  /**
   * Class declaration for Three.js orbit controls.
   */
  export class OrbitControls {

    /**
     * Creates orbit controls for a camera and DOM element.
     * @param camera Camera to control.
     * @param domElement Element that receives pointer input.
     */
    constructor(camera: Camera, domElement: HTMLElement);
    enableDamping: boolean;
    dampingFactor: number;
    screenSpacePanning: boolean;
    enabled: boolean;
    target: { set: (x: number, y: number, z: number) => void };
    /**
     * Updates the camera from the current control state.
     */
    update: () => void;
  }
}
