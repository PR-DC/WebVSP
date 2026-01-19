export {};

declare module "three/examples/jsm/controls/OrbitControls.js" {
  import { Camera } from "three";

  export class OrbitControls {
    constructor(camera: Camera, domElement: HTMLElement);
    enableDamping: boolean;
    dampingFactor: number;
    screenSpacePanning: boolean;
    enabled: boolean;
    target: { set: (x: number, y: number, z: number) => void };
    update: () => void;
  }
}


