import { z } from 'zod';
import { Id } from './formats/common';
import { MAX_EPISODES_PER_PAIR } from './formats/episode';

// All randomness in the app goes through this file (ESLint blocks Math.random
// and crypto.getRandomValues elsewhere). Changing hashSeed or nextUint32
// changes every child's episodes; the golden-value tests guard against that.

const CHILD_SEED = /^[0-9a-f]{16}$/;
export const ChildSeed = z.string().regex(CHILD_SEED, 'must be 16 lowercase hex characters');

export function generateChildSeed(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface EpisodeSeedInput {
  characterIds: readonly [string, string];
  episodeNumber: number;
  childSeed: string;
}

export function makeEpisodeSeed({
  characterIds,
  episodeNumber,
  childSeed,
}: EpisodeSeedInput): string {
  for (const id of characterIds) Id.parse(id);
  if (characterIds[0] === characterIds[1]) {
    throw new Error('makeEpisodeSeed: the two characters must be different');
  }
  if (
    !Number.isInteger(episodeNumber) ||
    episodeNumber < 1 ||
    episodeNumber > MAX_EPISODES_PER_PAIR
  ) {
    throw new Error(`makeEpisodeSeed: episode number must be 1 to ${MAX_EPISODES_PER_PAIR}`);
  }
  ChildSeed.parse(childSeed);
  return `${characterIds[0]}|${characterIds[1]}|${episodeNumber}|${childSeed}`;
}

// cyrb128: turns a string into four 32-bit numbers to start the generator.
function hashSeed(seed: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < seed.length; i++) {
    const k = seed.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

const TWO_TO_32 = 0x100000000;

export class Random {
  readonly seed: string;
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: string) {
    if (seed.length === 0) throw new Error('Random: the seed must not be empty');
    this.seed = seed;
    [this.a, this.b, this.c, this.d] = hashSeed(seed);
    // Warm up so that similar seeds don't start with similar numbers.
    for (let i = 0; i < 15; i++) this.nextUint32();
  }

  // sfc32: a small, fast generator with good statistical quality.
  nextUint32(): number {
    this.a >>>= 0;
    this.b >>>= 0;
    this.c >>>= 0;
    this.d >>>= 0;
    const t = (this.a + this.b + this.d) >>> 0;
    this.d = (this.d + 1) >>> 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) >>> 0;
    return t;
  }

  /** A number from 0 (included) to 1 (not included). */
  next(): number {
    return this.nextUint32() / TWO_TO_32;
  }

  /** A whole number from min to max, both included. */
  int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new Error('Random.int: min and max must be whole numbers');
    }
    if (min > max) throw new Error('Random.int: min must not be bigger than max');
    const range = max - min + 1;
    if (range > TWO_TO_32) throw new Error('Random.int: range is too big');
    // Throw away the top slice of numbers so every result is equally likely.
    const limit = TWO_TO_32 - (TWO_TO_32 % range);
    let value = this.nextUint32();
    while (value >= limit) value = this.nextUint32();
    return min + (value % range);
  }

  /** True with the given probability (0 to 1). */
  chance(probability: number): boolean {
    if (!(probability >= 0 && probability <= 1)) {
      throw new Error('Random.chance: probability must be from 0 to 1');
    }
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Random.pick: the list is empty');
    return items[this.int(0, items.length - 1)] as T;
  }

  /** `count` different items, in random order. */
  pickMany<T>(items: readonly T[], count: number): T[] {
    if (!Number.isInteger(count) || count < 0) {
      throw new Error('Random.pickMany: count must be a whole number, 0 or more');
    }
    if (count > items.length) {
      throw new Error(`Random.pickMany: asked for ${count} items from a list of ${items.length}`);
    }
    return this.shuffle(items).slice(0, count);
  }

  /** A shuffled copy. The original list is not changed. */
  shuffle<T>(items: readonly T[]): T[] {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [result[i], result[j]] = [result[j] as T, result[i] as T];
    }
    return result;
  }

  /**
   * A separate generator for one part of the work (for example "pattern" or
   * "lines"). It depends only on this seed and the label, not on how many
   * numbers were drawn before, so changing one part never shifts another.
   */
  fork(label: string): Random {
    if (label.length === 0) throw new Error('Random.fork: the label must not be empty');
    return new Random(`${this.seed}/${label}`);
  }
}
