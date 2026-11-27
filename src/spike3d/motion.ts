// 3D TEST (spike): the moves, as joint turns over time. Real 3D characters
// from an artist would bring their own animations, played the same way.

export const CLIPS = ['idle', 'walk', 'wave', 'dance'] as const;
export type ClipName = (typeof CLIPS)[number];
export type CharacterKind = 'elephant' | 'cat' | 'kid' | 'drawing';

// Turns around the joint's own x, y and z axes, in radians, added to the
// joint's resting angle.
export interface Turn {
  x: number;
  y: number;
  z: number;
}

export interface Pose3D {
  // How far the whole character is lifted, in metres.
  lift: number;
  // Up-down squash of the whole character: 1 is normal.
  squash: number;
  joints: Record<string, Turn>;
}

export const TRUNK_SEGMENTS = 5;
export const TAIL_SEGMENTS: Record<CharacterKind, number> = {
  elephant: 3,
  cat: 6,
  kid: 0,
  drawing: 0,
};

const turn = (x = 0, y = 0, z = 0): Turn => ({ x, y, z });

export function poseAt(kind: CharacterKind, clip: ClipName, seconds: number): Pose3D {
  const t = seconds;
  const joints: Record<string, Turn> = {};
  let lift = 0;
  let squash = 1;

  if (kind === 'drawing') {
    // A drawing has no joints: it sways, hops and squashes as one piece.
    if (clip === 'idle') {
      squash = 1 + 0.03 * Math.sin(t * 2.5);
      joints.body = turn(0, 0, 0.04 * Math.sin(t * 1.5));
    } else if (clip === 'walk') {
      const step = Math.sin(t * 6);
      lift = 0.06 * Math.abs(step);
      joints.body = turn(0, 0, 0.14 * step);
    } else if (clip === 'wave') {
      joints.body = turn(0, 0.5 * Math.sin(t * 2), 0.1 * Math.sin(t * 4));
    } else {
      const hop = Math.abs(Math.sin(t * 4));
      lift = 0.25 * hop;
      squash = 0.85 + 0.25 * hop;
      joints.body = turn(0, t * 2.5, 0);
    }
    return { lift, squash, joints };
  }

  const tailCount = TAIL_SEGMENTS[kind];
  const sideSwish = (speed: number, size: number) => {
    for (let i = 0; i < tailCount; i++) {
      joints[`tail-${i}`] = turn(0, 0, size * Math.sin(t * speed - i * 0.5));
    }
  };

  if (clip === 'idle') {
    lift = 0.01 * Math.sin(t * 2);
    joints.head = turn(0.04 * Math.sin(t * 1.3), 0.15 * Math.sin(t * 0.7), 0.05 * Math.sin(t));
    joints['arm-left'] = turn(0, 0, -0.05 * Math.sin(t * 2));
    joints['arm-right'] = turn(0, 0, 0.05 * Math.sin(t * 2));
    sideSwish(2.5, 0.22);
  } else if (clip === 'walk') {
    const step = Math.sin(t * 6);
    lift = 0.04 * Math.abs(Math.cos(t * 6));
    joints['leg-left'] = turn(0.55 * step);
    joints['leg-right'] = turn(-0.55 * step);
    joints['arm-left'] = turn(-0.45 * step);
    joints['arm-right'] = turn(0.45 * step);
    joints.body = turn(0, 0.08 * step, 0.03 * step);
    joints.head = turn(0.05 * Math.sin(t * 12), -0.06 * step, 0);
    sideSwish(6, 0.18);
  } else if (clip === 'wave') {
    joints['arm-right'] = turn(0, 0, 2.3 + 0.35 * Math.sin(t * 8));
    joints['arm-left'] = turn(0, 0, -0.05 * Math.sin(t * 2));
    joints.head = turn(0, 0.2, 0.12 + 0.05 * Math.sin(t * 4));
    sideSwish(4, 0.2);
  } else {
    const beat = Math.sin(t * 5);
    lift = 0.08 * Math.abs(beat);
    joints.body = turn(0, 0.3 * Math.sin(t * 2.5), 0.12 * beat);
    joints['arm-left'] = turn(0, 0, -2.0 - 0.4 * beat);
    joints['arm-right'] = turn(0, 0, 2.0 - 0.4 * beat);
    joints['leg-left'] = turn(0.3 * Math.max(0, beat), 0, -0.1 * beat);
    joints['leg-right'] = turn(-0.3 * Math.min(0, beat), 0, -0.1 * beat);
    joints.head = turn(0, 0.25 * Math.sin(t * 2.5), -0.15 * beat);
    sideSwish(5, 0.3);
  }

  if (kind === 'elephant') {
    const raised = clip === 'wave' || clip === 'dance';
    for (let i = 0; i < TRUNK_SEGMENTS; i++) {
      const sway = 0.12 * Math.sin(t * 2 - i * 0.6);
      joints[`trunk-${i}`] = turn(raised ? -0.38 + sway : sway, 0, 0.08 * Math.sin(t * 1.5 - i));
    }
    const flap = clip === 'idle' ? 0.12 : 0.35;
    joints['ear-left'] = turn(0, flap * Math.sin(t * 3), 0);
    joints['ear-right'] = turn(0, -flap * Math.sin(t * 3), 0);
  }
  if (kind === 'cat') {
    joints['ear-left'] = turn(0, 0, 0.1 * Math.max(0, Math.sin(t * 3)));
    joints['ear-right'] = turn(0, 0, -0.1 * Math.max(0, Math.sin(t * 3 + 1)));
  }
  return { lift, squash, joints };
}

// How far the whole tail swings sideways from rest at this moment: the
// segments' side turns add up along the chain.
export function tailSwing(pose: Pose3D, kind: CharacterKind): number {
  let total = 0;
  for (let i = 0; i < TAIL_SEGMENTS[kind]; i++) total += pose.joints[`tail-${i}`]?.z ?? 0;
  return total;
}
