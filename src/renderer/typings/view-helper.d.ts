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

    /**
     * Creates an orientation helper for a camera and DOM element.
     * @param camera Camera represented by the helper.
     * @param domElement Element that receives pointer input.
    */
    constructor(camera: Camera, domElement: HTMLElement);
    animating: boolean;
    /**
     * Handles pointer selection on the orientation helper.
     * @param event Pointer event to process.
     * @returns True when the helper handled the event.
     */
    handleClick: (event: PointerEvent) => boolean;
    /**
     * Replaces the displayed axis labels.
     * @param labelX Optional x-axis label.
     * @param labelY Optional y-axis label.
     * @param labelZ Optional z-axis label.
     */
    setLabels: (labelX?: string, labelY?: string, labelZ?: string) => void;
    /**
     * Replaces the axis-label appearance.
     * @param font Optional CSS font declaration.
     * @param color Optional label color.
     * @param radius Optional label radius.
     */
    setLabelStyle: (font?: string, color?: string, radius?: number) => void;
    /**
     * Advances the helper animation.
     * @param delta Elapsed time in seconds.
     */
    update: (delta: number) => void;
    /**
     * Renders the helper with the supplied renderer.
     * @param renderer Three.js renderer.
     */
    render: (renderer: WebGLRenderer) => void;
    /**
     * Releases resources owned by the helper.
     */
    dispose: () => void;
  }
}
