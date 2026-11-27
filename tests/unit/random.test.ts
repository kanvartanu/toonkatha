import { describe, expect, it } from 'vitest';
import { Random, generateChildSeed, makeEpisodeSeed } from '../../src/random';

const CHILD = 'a1b2c3d4e5f60718';

function draw(random: Random, count: number): number[] {
  return Array.from({ length: count }, () => random.nextUint32());
}

describe('Random', () => {
  it('gives the same numbers for the same seed', () => {
    expect(draw(new Random('river'), 1000)).toEqual(draw(new Random('river'), 1000));
  });

  it('gives different numbers for different seeds', () => {
    expect(draw(new Random('river'), 10)).not.toEqual(draw(new Random('river2'), 10));
  });

  it('starts differently even for seeds one letter apart', () => {
    const firsts = new Set(
      ['seed-a', 'seed-b', 'seed-c', 'seed-d', 'seed-e'].map((s) => new Random(s).nextUint32()),
    );
    expect(firsts.size).toBe(5);
  });

  it('keeps the same numbers as when the app was first built', () => {
    const random = new Random('gajju|mishti|3|a1b2c3d4e5f60718');
    expect(draw(random, 5)).toEqual([3367686309, 2244988498, 1763597888, 813897770, 999568587]);

    const helpers = new Random('golden');
    expect([helpers.int(1, 6), helpers.int(1, 6), helpers.int(1, 6), helpers.int(1, 100)]).toEqual([
      4, 2, 2, 29,
    ]);
    expect(helpers.shuffle(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'd', 'e', 'b', 'c']);
  });

  it('rejects an empty seed', () => {
    expect(() => new Random('')).toThrow('seed');
  });

  it('next() stays between 0 and 1', () => {
    const random = new Random('range');
    for (let i = 0; i < 10000; i++) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  describe('int', () => {
    it('includes both ends and nothing outside', () => {
      const random = new Random('dice');
      const seen = new Set<number>();
      for (let i = 0; i < 2000; i++) seen.add(random.int(1, 6));
      expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('is roughly even', () => {
      const random = new Random('fair');
      const counts = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 6000; i++) {
        const face = random.int(0, 5);
        counts[face] = (counts[face] ?? 0) + 1;
      }
      for (const count of counts) {
        expect(count).toBeGreaterThan(850);
        expect(count).toBeLessThan(1150);
      }
    });

    it('works with a single value and negative numbers', () => {
      const random = new Random('edges');
      expect(random.int(7, 7)).toBe(7);
      for (let i = 0; i < 100; i++) {
        const value = random.int(-3, -1);
        expect(value).toBeGreaterThanOrEqual(-3);
        expect(value).toBeLessThanOrEqual(-1);
      }
    });

    it('rejects bad ranges', () => {
      const random = new Random('bad');
      expect(() => random.int(5, 1)).toThrow('bigger');
      expect(() => random.int(0.5, 2)).toThrow('whole');
      expect(() => random.int(0, 2 ** 33)).toThrow('too big');
    });
  });

  describe('chance', () => {
    it('is always false at 0 and always true at 1', () => {
      const random = new Random('chance');
      for (let i = 0; i < 100; i++) {
        expect(random.chance(0)).toBe(false);
        expect(random.chance(1)).toBe(true);
      }
    });

    it('is true about as often as asked', () => {
      const random = new Random('coin');
      let heads = 0;
      for (let i = 0; i < 4000; i++) if (random.chance(0.25)) heads++;
      expect(heads).toBeGreaterThan(900);
      expect(heads).toBeLessThan(1100);
    });

    it('rejects probabilities outside 0 to 1', () => {
      const random = new Random('chance');
      expect(() => random.chance(1.5)).toThrow();
      expect(() => random.chance(-0.1)).toThrow();
      expect(() => random.chance(Number.NaN)).toThrow();
    });
  });

  describe('pick', () => {
    it('picks an item from the list', () => {
      const random = new Random('pick');
      const items = ['forest', 'river', 'beach'];
      for (let i = 0; i < 50; i++) expect(items).toContain(random.pick(items));
    });

    it('can pick every item', () => {
      const random = new Random('pick-all');
      const seen = new Set<string>();
      for (let i = 0; i < 200; i++) seen.add(random.pick(['a', 'b', 'c', 'd']));
      expect(seen.size).toBe(4);
    });

    it('rejects an empty list', () => {
      expect(() => new Random('empty').pick([])).toThrow('empty');
    });
  });

  describe('pickMany', () => {
    it('picks different items', () => {
      const random = new Random('many');
      const picked = random.pickMany(['a', 'b', 'c', 'd', 'e', 'f'], 4);
      expect(picked).toHaveLength(4);
      expect(new Set(picked).size).toBe(4);
    });

    it('allows zero and all', () => {
      const random = new Random('many');
      expect(random.pickMany(['a', 'b'], 0)).toEqual([]);
      expect(random.pickMany(['a', 'b'], 2).sort()).toEqual(['a', 'b']);
    });

    it('rejects asking for too many', () => {
      expect(() => new Random('many').pickMany(['a'], 2)).toThrow('asked for 2');
      expect(() => new Random('many').pickMany(['a'], -1)).toThrow();
    });
  });

  describe('shuffle', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

    it('keeps every item exactly once', () => {
      const shuffled = new Random('shuffle').shuffle(items);
      expect(shuffled.slice().sort()).toEqual(items);
    });

    it('does not change the original list', () => {
      const original = items.slice();
      new Random('shuffle').shuffle(original);
      expect(original).toEqual(items);
    });

    it('gives the same order for the same seed and a different order for another', () => {
      expect(new Random('s1').shuffle(items)).toEqual(new Random('s1').shuffle(items));
      expect(new Random('s1').shuffle(items)).not.toEqual(new Random('s2').shuffle(items));
    });

    it('handles empty and single lists', () => {
      expect(new Random('x').shuffle([])).toEqual([]);
      expect(new Random('x').shuffle(['only'])).toEqual(['only']);
    });
  });

  describe('fork', () => {
    it('is the same for the same seed and label', () => {
      expect(draw(new Random('ep').fork('pattern'), 5)).toEqual(
        draw(new Random('ep').fork('pattern'), 5),
      );
    });

    it('does not depend on how many numbers were drawn before', () => {
      const fresh = new Random('ep');
      const used = new Random('ep');
      draw(used, 37);
      expect(draw(used.fork('lines'), 5)).toEqual(draw(fresh.fork('lines'), 5));
    });

    it('differs between labels and from the parent', () => {
      const parent = new Random('ep');
      const a = draw(parent.fork('pattern'), 5);
      const b = draw(parent.fork('lines'), 5);
      expect(a).not.toEqual(b);
      expect(a).not.toEqual(draw(new Random('ep'), 5));
    });

    it('rejects an empty label', () => {
      expect(() => new Random('ep').fork('')).toThrow('label');
    });
  });
});

describe('makeEpisodeSeed', () => {
  const input = { characterIds: ['gajju', 'mishti'] as const, episodeNumber: 3, childSeed: CHILD };

  it('joins the characters, the episode number and the child seed', () => {
    expect(makeEpisodeSeed(input)).toBe('gajju|mishti|3|a1b2c3d4e5f60718');
  });

  it('is the same for the same inputs', () => {
    expect(makeEpisodeSeed(input)).toBe(makeEpisodeSeed({ ...input }));
  });

  it('changes with the episode, the child and the character order', () => {
    const base = makeEpisodeSeed(input);
    expect(makeEpisodeSeed({ ...input, episodeNumber: 4 })).not.toBe(base);
    expect(makeEpisodeSeed({ ...input, childSeed: 'ffffffffffffffff' })).not.toBe(base);
    expect(makeEpisodeSeed({ ...input, characterIds: ['mishti', 'gajju'] })).not.toBe(base);
  });

  it('gives 100 different episodes for each of many pairs and children', () => {
    const pairs: [string, string][] = [
      ['gajju', 'mishti'],
      ['mishti', 'gajju'],
      ['dadi', 'gajju'],
      ['lion-1', 'fish-2'],
    ];
    const children = [CHILD, '0000000000000000', '0123456789abcdef'];
    const seeds = new Set<string>();
    const streams = new Set<string>();
    for (const characterIds of pairs) {
      for (const childSeed of children) {
        for (let episodeNumber = 1; episodeNumber <= 100; episodeNumber++) {
          const seed = makeEpisodeSeed({ characterIds, episodeNumber, childSeed });
          seeds.add(seed);
          streams.add(draw(new Random(seed), 4).join(','));
        }
      }
    }
    expect(seeds.size).toBe(1200);
    expect(streams.size).toBe(1200);
  });

  it('can share a first number by chance, but the numbers after it differ', () => {
    const a = new Random('gajju|mishti|52|0000000000000000');
    const b = new Random('gajju|mishti|32|0123456789abcdef');
    expect(a.nextUint32()).toBe(b.nextUint32());
    expect(draw(a, 3)).not.toEqual(draw(b, 3));
  });

  it('rejects bad inputs', () => {
    expect(() => makeEpisodeSeed({ ...input, characterIds: ['Gajju', 'mishti'] })).toThrow();
    expect(() => makeEpisodeSeed({ ...input, characterIds: ['a|b', 'mishti'] })).toThrow();
    expect(() => makeEpisodeSeed({ ...input, characterIds: ['gajju', 'gajju'] })).toThrow(
      'different',
    );
    expect(() => makeEpisodeSeed({ ...input, episodeNumber: 0 })).toThrow('episode number');
    expect(() => makeEpisodeSeed({ ...input, episodeNumber: 101 })).toThrow('episode number');
    expect(() => makeEpisodeSeed({ ...input, episodeNumber: 2.5 })).toThrow('episode number');
    expect(() => makeEpisodeSeed({ ...input, childSeed: 'xyz' })).toThrow();
  });
});

describe('generateChildSeed', () => {
  it('makes 16 lowercase hex characters', () => {
    expect(generateChildSeed()).toMatch(/^[0-9a-f]{16}$/);
  });

  it('makes a new seed every time', () => {
    const seeds = new Set(Array.from({ length: 50 }, () => generateChildSeed()));
    expect(seeds.size).toBe(50);
  });

  it('can be used to make an episode seed', () => {
    const childSeed = generateChildSeed();
    expect(
      makeEpisodeSeed({ characterIds: ['gajju', 'mishti'], episodeNumber: 1, childSeed }),
    ).toContain(childSeed);
  });
});
