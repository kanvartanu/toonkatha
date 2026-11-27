// The package ships its TypeScript source as its types, which fails this
// project's strict checks. These are the parts of its API that ToonKatha uses.
declare module '@kninnug/constrainautor' {
  export interface DelaunatorLike {
    coords: ArrayLike<number>;
    triangles: Uint32Array;
    halfedges: Int32Array;
    hull: Uint32Array;
  }

  export default class Constrainautor {
    constructor(del: DelaunatorLike, edges?: readonly [number, number][]);
    constrainOne(segP1: number, segP2: number): number;
    constrainAll(edges: readonly [number, number][]): this;
  }
}
