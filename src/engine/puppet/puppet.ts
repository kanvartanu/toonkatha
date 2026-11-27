import type { Point } from '../../formats/common';
import { REST_POSE, dragPin, findPin, poseTransforms, type Pose, type Skeleton } from './skeleton';
import { checkBend, deform, type BendReport } from './skin';
import { bonesOf, computeWeights, type Weights } from './weights';

// A bent triangle may not shrink below this share of its rest area.
export const MIN_AREA_RATIO = 0.1;

export interface DragResult {
  // How much of the requested turn was made (1 = all of it).
  fraction: number;
  report: BendReport;
}

export function bendIsSafe(report: BendReport): boolean {
  return report.flipped === 0 && report.smallestArea >= MIN_AREA_RATIO;
}

// A mesh with a skeleton: holds the pose and the bent mesh points.
export class Puppet {
  readonly rest: Float32Array;
  readonly indices: Uint32Array;
  readonly skeleton: Skeleton;
  readonly weights: Weights;
  readonly bent: Float32Array;
  private currentPose: Pose = REST_POSE;

  constructor(rest: Float32Array, indices: Uint32Array, skeleton: Skeleton, weights?: Weights) {
    this.rest = rest;
    this.indices = indices;
    this.skeleton = skeleton;
    this.weights = weights ?? computeWeights(rest, indices, bonesOf(skeleton));
    this.bent = rest.slice();
  }

  get pose(): Pose {
    return this.currentPose;
  }

  // Bends the mesh into `pose`, whatever it does to the triangles.
  setPose(pose: Pose): BendReport {
    this.currentPose = pose;
    deform(this.rest, this.weights, poseTransforms(this.skeleton, pose), this.bent);
    return checkBend(this.rest, this.bent, this.indices);
  }

  check(pose: Pose): BendReport {
    const bent = deform(this.rest, this.weights, poseTransforms(this.skeleton, pose));
    return checkBend(this.rest, bent, this.indices);
  }

  // Moves a pin towards `target`. If the full turn would turn a triangle
  // inside out or squash it, the pin stops at the furthest safe point.
  dragPin(id: string, target: Point): DragResult {
    const start = this.currentPose;
    const wanted = dragPin(this.skeleton, start, id, target);
    const atFraction = (fraction: number): Pose => {
      if (findPin(this.skeleton, id).parent === null) {
        return {
          ...wanted,
          offset: {
            x: start.offset.x + (wanted.offset.x - start.offset.x) * fraction,
            y: start.offset.y + (wanted.offset.y - start.offset.y) * fraction,
          },
        };
      }
      const from = start.angles[id] ?? 0;
      const to = wanted.angles[id] ?? 0;
      return { ...start, angles: { ...start.angles, [id]: from + (to - from) * fraction } };
    };

    let fraction = 1;
    if (!bendIsSafe(this.check(wanted))) {
      let low = 0;
      let high = 1;
      for (let i = 0; i < 20; i++) {
        const middle = (low + high) / 2;
        if (bendIsSafe(this.check(atFraction(middle)))) low = middle;
        else high = middle;
      }
      fraction = low;
    }
    const report = this.setPose(atFraction(fraction));
    return { fraction, report };
  }
}
