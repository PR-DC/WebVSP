export {};

declare module "three/examples/jsm/lines/Line2.js" {
  import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
  import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
  import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

  export class Line2 extends LineSegments2 {
    constructor(geometry?: LineGeometry, material?: LineMaterial);
  }
}

declare module "three/examples/jsm/lines/LineSegments2.js" {
  import { Object3D } from "three";
  export class LineSegments2 extends Object3D {
    computeLineDistances(): this;
  }
}

declare module "three/examples/jsm/lines/LineMaterial.js" {
  import { Material, Vector2 } from "three";
  export class LineMaterial extends Material {
    linewidth: number;
    resolution: Vector2;
    depthTest: boolean;
    constructor(params?: Record<string, unknown>);
  }
}

declare module "three/examples/jsm/lines/LineGeometry.js" {
  export class LineGeometry {
    setPositions(positions: number[]): void;
  }
}

declare module "three/examples/jsm/lines/LineSegmentsGeometry.js" {
  export class LineSegmentsGeometry {
    setPositions(positions: number[]): void;
  }
}
