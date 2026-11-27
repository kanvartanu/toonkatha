import type { Point } from '../../formats/common';
import type { Skeleton } from './skeleton';

// A bone runs from its parent pin to its own pin. The root is a bone of zero
// length at the root pin.
export interface Bone {
  id: string;
  from: Point;
  to: Point;
}

export function bonesOf(skeleton: Skeleton): Bone[] {
  return skeleton.pins.map((pin) => {
    const parent = skeleton.pins.find((candidate) => candidate.id === pin.parent);
    return { id: pin.id, from: parent ? parent.position : pin.position, to: pin.position };
  });
}

export interface WeightOptions {
  // Mesh points this close to a bone (in mesh units) start its distance count.
  seedRadius: number;
  // Higher values make limbs stiffer and joints sharper.
  power: number;
  // A bone has no pull on a point when it is this much further away (along
  // the mesh) than the point's nearest bone.
  reach: number;
  // How many bones may move one point.
  maxInfluences: number;
}

export const DEFAULT_WEIGHT_OPTIONS: WeightOptions = {
  seedRadius: 10,
  power: 3,
  reach: 16,
  maxInfluences: 4,
};

export interface Weights {
  bones: readonly string[];
  perVertex: number;
  // For vertex v and slot k: bone index[v * perVertex + k] with weight[...].
  index: Uint16Array;
  weight: Float32Array;
}

function distanceToBone(p: Point, bone: Bone): number {
  const dx = bone.to.x - bone.from.x;
  const dy = bone.to.y - bone.from.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((p.x - bone.from.x) * dx + (p.y - bone.from.y) * dy) / lengthSquared),
        );
  return Math.hypot(p.x - (bone.from.x + t * dx), p.y - (bone.from.y + t * dy));
}

interface Neighbour {
  to: number;
  length: number;
}

function neighbours(vertices: Float32Array, indices: Uint32Array): Neighbour[][] {
  const count = vertices.length / 2;
  const lists: Neighbour[][] = Array.from({ length: count }, () => []);
  const seen = new Set<number>();
  const link = (a: number, b: number) => {
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const key = low * count + high;
    if (seen.has(key)) return;
    seen.add(key);
    const length = Math.hypot(
      (vertices[a * 2] as number) - (vertices[b * 2] as number),
      (vertices[a * 2 + 1] as number) - (vertices[b * 2 + 1] as number),
    );
    lists[a]?.push({ to: b, length });
    lists[b]?.push({ to: a, length });
  };
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] as number;
    const b = indices[t + 1] as number;
    const c = indices[t + 2] as number;
    link(a, b);
    link(b, c);
    link(c, a);
  }
  return lists;
}

// Shortest distances along mesh sides from the seed points (Dijkstra).
function meshDistances(graph: Neighbour[][], seeds: Map<number, number>): Float64Array {
  const distance = new Float64Array(graph.length).fill(Infinity);
  const heap: [number, number][] = [];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if ((heap[up] as [number, number])[0] <= item[0]) break;
      heap[i] = heap[up] as [number, number];
      i = up;
    }
    heap[i] = item;
  };
  const pop = (): [number, number] => {
    const top = heap[0] as [number, number];
    const last = heap.pop() as [number, number];
    if (heap.length > 0) {
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        if (left >= heap.length) break;
        const right = left + 1;
        const child =
          right < heap.length &&
          (heap[right] as [number, number])[0] < (heap[left] as [number, number])[0]
            ? right
            : left;
        if ((heap[child] as [number, number])[0] >= last[0]) break;
        heap[i] = heap[child] as [number, number];
        i = child;
      }
      heap[i] = last;
    }
    return top;
  };
  for (const [vertex, start] of seeds) {
    distance[vertex] = start;
    push([start, vertex]);
  }
  while (heap.length > 0) {
    const [d, vertex] = pop();
    if (d > (distance[vertex] as number)) continue;
    for (const { to, length } of graph[vertex] ?? []) {
      const next = d + length;
      if (next < (distance[to] as number)) {
        distance[to] = next;
        push([next, to]);
      }
    }
  }
  return distance;
}

// How strongly each bone moves each mesh point. Distances are measured along
// the mesh, so a point on one leg is far from the other leg's bone even when
// the legs are close together on screen.
export function computeWeights(
  vertices: Float32Array,
  indices: Uint32Array,
  bones: readonly Bone[],
  options: WeightOptions = DEFAULT_WEIGHT_OPTIONS,
): Weights {
  if (bones.length === 0) throw new Error('computeWeights: needs at least one bone');
  const count = vertices.length / 2;
  const boneCount = bones.length;
  const point = (v: number): Point => ({
    x: vertices[v * 2] as number,
    y: vertices[v * 2 + 1] as number,
  });
  const graph = neighbours(vertices, indices);

  const straight = bones.map((bone) =>
    Float64Array.from({ length: count }, (_, v) => distanceToBone(point(v), bone)),
  );
  const alongMesh = straight.map((direct) => {
    const seeds = new Map<number, number>();
    let nearest = 0;
    direct.forEach((d, v) => {
      if (d <= options.seedRadius) seeds.set(v, d);
      if (d < (direct[nearest] as number)) nearest = v;
    });
    if (seeds.size === 0 && count > 0) seeds.set(nearest, direct[nearest] as number);
    return meshDistances(graph, seeds);
  });

  // Dense weights first (points x bones), then trimmed to the strongest bones.
  const dense = new Float64Array(count * boneCount);
  for (let v = 0; v < count; v++) {
    const reachable = alongMesh.some((distances) => Number.isFinite(distances[v]));
    // A separate island of the mesh, cut off from every bone, uses straight-line distance.
    const distances = Array.from({ length: boneCount }, (_, b) =>
      reachable ? (alongMesh[b]?.[v] as number) : (straight[b]?.[v] as number),
    );
    const nearest = Math.min(...distances);
    let total = 0;
    for (let b = 0; b < boneCount; b++) {
      const d = distances[b] as number;
      // Bones much further away than the nearest one fade out to nothing.
      const fade = Math.max(0, 1 - (d - nearest) / options.reach) ** 2;
      const w = Number.isFinite(d) ? fade / Math.pow(d + 1, options.power) : 0;
      dense[v * boneCount + b] = w;
      total += w;
    }
    for (let b = 0; b < boneCount; b++)
      dense[v * boneCount + b] = (dense[v * boneCount + b] as number) / total;
  }

  const perVertex = Math.min(options.maxInfluences, boneCount);
  const index = new Uint16Array(count * perVertex);
  const weight = new Float32Array(count * perVertex);
  for (let v = 0; v < count; v++) {
    const ranked = Array.from({ length: boneCount }, (_, b) => b).sort(
      (a, b) =>
        (dense[v * boneCount + b] as number) - (dense[v * boneCount + a] as number) || a - b,
    );
    const top = ranked.slice(0, perVertex);
    const total = top.reduce((sum, b) => sum + (dense[v * boneCount + b] as number), 0);
    top.forEach((b, k) => {
      index[v * perVertex + k] = b;
      weight[v * perVertex + k] =
        total > 0 ? (dense[v * boneCount + b] as number) / total : k === 0 ? 1 : 0;
    });
  }
  return { bones: bones.map((bone) => bone.id), perVertex, index, weight };
}
