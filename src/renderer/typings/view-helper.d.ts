export {};

declare module "three/examples/jsm/helpers/ViewHelper.js" {
  import { Camera, Object3D, WebGLRenderer } from "three";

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


