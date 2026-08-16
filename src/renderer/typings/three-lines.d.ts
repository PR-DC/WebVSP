/**
 * @file WebVSP three lines type declarations
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

export {};

declare module 'three/examples/jsm/lines/Line2.js' {
  import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
  import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
  import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

  /**
   * Class declaration for Three.js line geometry.
   */
  export class Line2 extends LineSegments2 {

    constructor(geometry?: LineGeometry, material?: LineMaterial);
  }
}

declare module 'three/examples/jsm/lines/LineSegments2.js' {
  import { Object3D } from 'three';
  /**
   * Class declaration for Three.js line segments.
   */
  export class LineSegments2 extends Object3D {

    computeLineDistances(): this;
  }
}

declare module 'three/examples/jsm/lines/LineMaterial.js' {
  import { Material, Vector2 } from 'three';
  /**
   * Class declaration for Three.js line material.
   */
  export class LineMaterial extends Material {

    linewidth: number;
    resolution: Vector2;
    depthTest: boolean;
    constructor(params?: Record<string, unknown>);
  }
}

declare module 'three/examples/jsm/lines/LineGeometry.js' {
  /**
   * Class declaration for Three.js line geometry data.
   */
  export class LineGeometry {

    setPositions(positions: number[]): void;
  }
}

declare module 'three/examples/jsm/lines/LineSegmentsGeometry.js' {
  /**
   * Class declaration for Three.js line-segment geometry data.
   */
  export class LineSegmentsGeometry {

    setPositions(positions: number[]): void;
  }
}
