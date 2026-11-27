import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFormat } from '../../src/formats';
import { skeletonFromParts } from '../../src/engine/puppet/from-parts';
import { MIN_AREA_RATIO, Puppet, bendIsSafe } from '../../src/engine/puppet/puppet';
import {
  REST_POSE,
  createSkeleton,
  dragPin,
  posedPins,
  poseTransforms,
} from '../../src/engine/puppet/skeleton';
import { checkBend, deform } from '../../src/engine/puppet/skin';
import { bonesOf, computeWeights } from '../../src/engine/puppet/weights';
import { Random } from '../../src/random';
import { SAMPLE_PUPPETS, type SamplePuppet } from './puppet-samples';

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 4);

function makePuppet(sample: SamplePuppet): Puppet {
  return new Puppet(sample.vertices, sample.indices, sample.skeleton);
}

const ARM = SAMPLE_PUPPETS.arm!;

const degrees = (value: number) => (value * Math.PI) / 180;

function expectSafe(puppet: Puppet, angles: Record<string, number>, label: string): void {
  const report = puppet.check({ offset: { x: 0, y: 0 }, angles });
  expect({ label, ...report, safe: bendIsSafe(report) }).toMatchObject({ label, safe: true });
}

describe('createSkeleton', () => {
  const pin = (id: string, parent: string | null) => ({ id, parent, position: { x: 0, y: 0 } });

  it('puts parents before children', () => {
    const skeleton = createSkeleton([
      pin('hand', 'elbow'),
      pin('elbow', 'root'),
      pin('root', null),
    ]);
    expect(skeleton.pins.map((p) => p.id)).toEqual(['root', 'elbow', 'hand']);
    expect(skeleton.root.id).toBe('root');
  });

  it.each([
    ['no root', [pin('a', 'b'), pin('b', 'a')], 'exactly one'],
    ['two roots', [pin('a', null), pin('b', null)], 'exactly one'],
    ['an unknown parent', [pin('a', null), pin('b', 'c')], 'unknown parent'],
    ['a duplicate pin', [pin('a', null), pin('a', null)], 'more than once'],
    ['a loop', [pin('root', null), pin('a', 'b'), pin('b', 'a')], 'loop'],
  ])('rejects %s', (_, pins, message) => {
    expect(() => createSkeleton(pins)).toThrow(message);
  });
});

describe('poses', () => {
  const { skeleton } = ARM();

  it('the rest pose leaves every pin where it is', () => {
    for (const pin of skeleton.pins) {
      const at = posedPins(skeleton, REST_POSE).get(pin.id)!;
      close(at.x, pin.position.x);
      close(at.y, pin.position.y);
    }
  });

  it('turning a bone carries the pins below it', () => {
    const pins = posedPins(skeleton, { offset: { x: 0, y: 0 }, angles: { elbow: Math.PI / 2 } });
    close(pins.get('elbow')!.x, 15);
    close(pins.get('elbow')!.y, 115);
    close(pins.get('hand')!.x, 15);
    close(pins.get('hand')!.y, 200);
  });

  it('turns add up along the chain', () => {
    const pins = posedPins(skeleton, {
      offset: { x: 0, y: 0 },
      angles: { elbow: Math.PI / 2, hand: -Math.PI / 2 },
    });
    close(pins.get('hand')!.x, 100);
    close(pins.get('hand')!.y, 115);
  });

  it('the offset moves everything', () => {
    const pins = posedPins(skeleton, { offset: { x: 7, y: -3 }, angles: {} });
    close(pins.get('hand')!.x, 192);
    close(pins.get('hand')!.y, 27);
  });

  it('dragging a pin points its bone at the target and keeps its length', () => {
    const pose = dragPin(skeleton, REST_POSE, 'hand', { x: 100, y: 300 });
    const hand = posedPins(skeleton, pose).get('hand')!;
    close(hand.x, 100);
    close(hand.y, 115);
  });

  it('dragging the root moves the whole puppet', () => {
    const pose = dragPin(skeleton, REST_POSE, 'shoulder', { x: 25, y: 40 });
    expect(pose.offset).toEqual({ x: 10, y: 10 });
  });

  it('dragging onto the parent pin changes nothing', () => {
    expect(dragPin(skeleton, REST_POSE, 'hand', { x: 100, y: 30 })).toEqual(REST_POSE);
  });
});

describe('weights', () => {
  describe.each(Object.entries(SAMPLE_PUPPETS))('%s', (_, make) => {
    const sample = make();
    const weights = computeWeights(sample.vertices, sample.indices, bonesOf(sample.skeleton));

    it('gives every point weights that are positive and add up to 1', () => {
      const count = sample.vertices.length / 2;
      for (let v = 0; v < count; v++) {
        let total = 0;
        for (let k = 0; k < weights.perVertex; k++) {
          const w = weights.weight[v * weights.perVertex + k]!;
          expect(w).toBeGreaterThanOrEqual(0);
          total += w;
        }
        close(total, 1);
      }
    });
  });

  it("keeps one leg's points away from the other leg's bones", () => {
    const sample = SAMPLE_PUPPETS['body with close legs']!();
    const weights = computeWeights(sample.vertices, sample.indices, bonesOf(sample.skeleton));
    const rightLeg = ['hip-right', 'foot-right'].map((id) => weights.bones.indexOf(id));
    const count = sample.vertices.length / 2;
    let checked = 0;
    for (let v = 0; v < count; v++) {
      const x = sample.vertices[v * 2]!;
      const y = sample.vertices[v * 2 + 1]!;
      if (!(x < 58 && y > 95)) continue;
      checked++;
      let fromRight = 0;
      for (let k = 0; k < weights.perVertex; k++) {
        if (rightLeg.includes(weights.index[v * weights.perVertex + k]!)) {
          fromRight += weights.weight[v * weights.perVertex + k]!;
        }
      }
      expect(fromRight).toBeLessThan(0.02);
    }
    expect(checked).toBeGreaterThan(3);
  });
});

describe('bending', () => {
  describe.each(Object.entries(SAMPLE_PUPPETS))('%s', (_, make) => {
    const sample = make();
    const puppet = makePuppet(sample);

    it('the rest pose changes nothing', () => {
      puppet.setPose(REST_POSE);
      puppet.bent.forEach((value, i) => close(value, sample.vertices[i]!));
    });

    it('moving the whole puppet keeps its shape exactly', () => {
      puppet.setPose({ offset: { x: 12, y: -5 }, angles: {} });
      for (let i = 0; i < puppet.bent.length; i += 2) {
        close(puppet.bent[i]!, sample.vertices[i]! + 12);
        close(puppet.bent[i + 1]!, sample.vertices[i + 1]! - 5);
      }
    });

    it('turning the whole puppet keeps every triangle the same size', () => {
      const report = puppet.setPose({
        offset: { x: 0, y: 0 },
        angles: { [sample.skeleton.root.id]: 0.7 },
      });
      close(report.smallestArea, 1);
      close(report.largestArea, 1);
    });

    // Joints next to a close neighbour (hips 6 units from the other leg, star
    // spikes) can only turn so far before one part is pushed into another,
    // which no bending can do without folding in 2D. Joints with room are
    // tested for bigger turns below.
    it('every joint can turn 10 degrees either way on its own without folding', () => {
      for (const pin of sample.skeleton.pins) {
        if (pin.parent === null) continue;
        for (const direction of [1, -1]) {
          expectSafe(puppet, { [pin.id]: direction * degrees(10) }, `${pin.id} ${direction}`);
        }
      }
    });

    it('poses with every joint turned up to 6 degrees at once never fold', () => {
      const random = new Random(`small-turns-${sample.skeleton.pins.length}`);
      for (let i = 0; i < 200; i++) {
        const angles: Record<string, number> = {};
        for (const pin of sample.skeleton.pins) {
          if (pin.parent !== null) angles[pin.id] = (random.next() * 2 - 1) * degrees(6);
        }
        expectSafe(puppet, angles, `pose ${i}`);
      }
    });

    it('300 random pin drags never flip or squash a triangle', () => {
      const random = new Random(`drags-${sample.skeleton.pins.length}`);
      const dragged = makePuppet(sample);
      let limited = 0;
      for (let i = 0; i < 300; i++) {
        const pin = random.pick(sample.skeleton.pins);
        const at = posedPins(sample.skeleton, dragged.pose).get(pin.id)!;
        const target = {
          x: at.x + (random.next() * 2 - 1) * 80,
          y: at.y + (random.next() * 2 - 1) * 80,
        };
        const result = dragged.dragPin(pin.id, target);
        expect(result.report.flipped).toBe(0);
        expect(result.report.smallestArea).toBeGreaterThanOrEqual(MIN_AREA_RATIO);
        expect(result.fraction).toBeGreaterThanOrEqual(0);
        expect(result.fraction).toBeLessThanOrEqual(1);
        if (result.fraction < 1) limited++;
      }
      // Some drags must reach the limit, or the test would prove nothing.
      expect(limited).toBeGreaterThan(0);
    });
  });

  it('a free arm bends 45 degrees either way at the elbow and the hand', () => {
    const puppet = makePuppet(ARM());
    for (const id of ['elbow', 'hand']) {
      for (const direction of [1, -1]) {
        expectSafe(puppet, { [id]: direction * degrees(45) }, `${id} ${direction}`);
      }
    }
  });

  it('each leg swings 30 degrees outwards, away from the other leg', () => {
    const puppet = makePuppet(SAMPLE_PUPPETS['body with close legs']!());
    expectSafe(puppet, { 'foot-left': degrees(30) }, 'left leg out');
    expectSafe(puppet, { 'foot-right': -degrees(30) }, 'right leg out');
    expectSafe(puppet, { 'foot-left': degrees(30), 'foot-right': -degrees(30) }, 'both out');
  });

  it('a drag inside the safe range is not limited', () => {
    const puppet = makePuppet(ARM());
    const result = puppet.dragPin('hand', { x: 180, y: 60 });
    expect(result.fraction).toBe(1);
  });

  it('checkBend notices a flipped triangle', () => {
    const sample = ARM();
    const flipped = sample.vertices.slice();
    const a = sample.indices[0]!;
    const b = sample.indices[1]!;
    flipped[a * 2] = sample.vertices[b * 2]!;
    flipped[a * 2 + 1] = sample.vertices[b * 2 + 1]!;
    flipped[b * 2] = sample.vertices[a * 2]!;
    flipped[b * 2 + 1] = sample.vertices[a * 2 + 1]!;
    expect(checkBend(sample.vertices, flipped, sample.indices).flipped).toBeGreaterThan(0);
  });

  it('deform rejects a pose with a missing bone', () => {
    const sample = ARM();
    const weights = computeWeights(sample.vertices, sample.indices, bonesOf(sample.skeleton));
    const transforms = poseTransforms(sample.skeleton, REST_POSE);
    transforms.delete('hand');
    expect(() => deform(sample.vertices, weights, transforms)).toThrow('"hand"');
  });
});

describe('skeletonFromParts on the real characters', () => {
  const manifest = parseFormat(
    'manifest',
    JSON.parse(readFileSync(join(__dirname, '..', '..', 'assets', 'manifest.json'), 'utf8')),
  );
  if (!manifest.ok) throw new Error(manifest.error);

  it.each(manifest.value.assets.map((art) => [art.id, art] as const))('%s', (_, art) => {
    const skeleton = skeletonFromParts(art);
    expect(skeleton.pins.map((pin) => pin.id).sort()).toEqual(
      [
        'root',
        'chest',
        'neck',
        'head-top',
        'shoulder-left',
        'hand-left',
        'shoulder-right',
        'hand-right',
        'hip-left',
        'foot-left',
        'hip-right',
        'foot-right',
        'tail-base',
        'tail-tip',
      ].sort(),
    );
    for (const pin of skeleton.pins) {
      expect(pin.position.x).toBeGreaterThanOrEqual(0);
      expect(pin.position.x).toBeLessThanOrEqual(art.size.width);
      expect(pin.position.y).toBeGreaterThanOrEqual(0);
      expect(pin.position.y).toBeLessThanOrEqual(art.size.height);
    }
    const headTop = skeleton.pins.find((pin) => pin.id === 'head-top')!;
    const neck = skeleton.pins.find((pin) => pin.id === 'neck')!;
    expect(headTop.position.y).toBeLessThan(neck.position.y);
  });
});
