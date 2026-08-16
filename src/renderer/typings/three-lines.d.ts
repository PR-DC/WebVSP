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

    /**
     * Creates a wide line object.
     * @param geometry Optional line geometry.
     * @param material Optional line material.
     */
    constructor(geometry?: LineGeometry, material?: LineMaterial);
  }
}

declare module 'three/examples/jsm/lines/LineSegments2.js' {
  import { Object3D } from 'three';
  /**
   * Class declaration for Three.js line segments.
   */
  export class LineSegments2 extends Object3D {

    /**
     * Computes cumulative distances along the line segments.
     * @returns Current line-segment object.
     */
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
    /**
     * Creates a wide-line material.
     * @param params Optional material parameters.
     */
    constructor(params?: Record<string, unknown>);
  }
}

declare module 'three/examples/jsm/lines/LineGeometry.js' {
  /**
   * Class declaration for Three.js line geometry data.
   */
  export class LineGeometry {

    /**
     * Replaces the line vertex positions.
     * @param positions Flat vertex-position values.
     */
    setPositions(positions: number[]): void;
  }
}

declare module 'three/examples/jsm/lines/LineSegmentsGeometry.js' {
  /**
   * Class declaration for Three.js line-segment geometry data.
   */
  export class LineSegmentsGeometry {

    /**
     * Replaces the line-segment vertex positions.
     * @param positions Flat vertex-position values.
     */
    setPositions(positions: number[]): void;
  }
}
