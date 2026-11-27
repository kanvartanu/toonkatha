import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HindiText, Id, formats, parseFormat, type FormatName } from '../../src/formats';

const FIXTURES = join(__dirname, '..', 'fixtures', 'formats');

type Draft = ReturnType<typeof JSON.parse>;

function load(file: string): Draft {
  return JSON.parse(readFileSync(join(FIXTURES, file), 'utf8'));
}

function variant(file: string, change: (draft: Draft) => void): Draft {
  const draft = load(file);
  change(draft);
  return draft;
}

function expectValid(name: FormatName, data: unknown): void {
  const result = parseFormat(name, data);
  expect(result.ok ? 'ok' : result.error).toBe('ok');
}

function expectInvalid(name: FormatName, data: unknown, message: string): void {
  const result = parseFormat(name, data);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).toContain(message);
}

describe('sample files', () => {
  const files = readdirSync(FIXTURES).filter((file) => file.endsWith('.json'));

  it('has at least one sample for every format', () => {
    for (const name of Object.keys(formats)) {
      expect(
        files.some((file) => file.split('.')[0] === name),
        name,
      ).toBe(true);
    }
  });

  it.each(files)('%s is valid', (file) => {
    const name = file.split('.')[0] as FormatName;
    expect(Object.keys(formats)).toContain(name);
    expectValid(name, load(file));
  });
});

describe('common', () => {
  it('ids are lowercase words joined by dashes', () => {
    expect(Id.safeParse('river-1').success).toBe(true);
    expect(Id.safeParse('River 1').success).toBe(false);
    expect(Id.safeParse('-river').success).toBe(false);
    expect(Id.safeParse('').success).toBe(false);
  });

  it('Hindi text must be in Devanagari', () => {
    expect(HindiText.safeParse('नदी').success).toBe(true);
    expect(HindiText.safeParse('{hero} नदी पर').success).toBe(true);
    expect(HindiText.safeParse('nadi').success).toBe(false);
    expect(HindiText.safeParse('   ').success).toBe(false);
  });
});

describe('character', () => {
  const file = 'character.builtin.json';

  it('rejects an unknown kind', () => {
    expectInvalid(
      'character',
      variant(file, (d) => (d.kind = 'robot')),
      'kind',
    );
  });

  it('rejects a built-in character without a rig', () => {
    expectInvalid(
      'character',
      variant(file, (d) => delete d.rigId),
      'rigId',
    );
  });

  it('rejects fields that belong to another kind', () => {
    expectInvalid(
      'character',
      variant('character.photo.json', (d) => (d.rigId = 'gajju-rig')),
      'rigId',
    );
  });

  it('rejects an unknown trait', () => {
    expectInvalid(
      'character',
      variant(file, (d) => d.traits.push('teleport')),
      'traits',
    );
  });

  it('rejects a trait listed twice', () => {
    expectInvalid(
      'character',
      variant(file, (d) => d.traits.push('brave')),
      'trait "brave" is used more than once',
    );
  });

  it('rejects a Hindi name not in Devanagari', () => {
    expectInvalid(
      'character',
      variant(file, (d) => (d.name.hi = 'Gajju')),
      'Devanagari',
    );
  });

  it('rejects a newer schema version', () => {
    expectInvalid(
      'character',
      variant(file, (d) => (d.schemaVersion = 2)),
      'schemaVersion',
    );
  });
});

describe('rig', () => {
  const file = 'rig.json';

  it('rejects a rig without a head', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => {
        d.joints = d.joints.filter((joint: Draft) => joint.id !== 'head');
      }),
      'missing the "head" joint',
    );
  });

  it('rejects an unknown parent', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => (d.joints[3].parent = 'chest')),
      'unknown parent',
    );
  });

  it('rejects a root with a parent', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => (d.joints[0].parent = 'body')),
      'no parent',
    );
  });

  it('rejects a second joint without a parent', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => (d.joints[7].parent = null)),
      'needs a parent',
    );
  });

  it('rejects a joint outside the image', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => (d.joints[7].position.x = 301)),
      'outside the image',
    );
  });

  it('rejects a duplicate joint id', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => (d.joints[4].id = 'arm-left')),
      'more than once',
    );
  });

  it('rejects a parent loop', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => {
        d.joints[1].parent = 'head';
      }),
      'parent loop',
    );
  });

  it('rejects a mouth outside the image', () => {
    expectInvalid(
      'rig',
      variant(file, (d) => (d.mouth.y = -5)),
      'mouth is outside',
    );
  });
});

describe('body', () => {
  const file = 'body.json';

  it('rejects a neck point outside the image', () => {
    expectInvalid(
      'body',
      variant(file, (d) => (d.neck.y = 700)),
      'neck point is outside',
    );
  });

  it('rejects a face bigger than the body', () => {
    expectInvalid(
      'body',
      variant(file, (d) => (d.faceSize = 500)),
      'face is bigger',
    );
  });

  it('rejects a body with no Hindi name', () => {
    expectInvalid(
      'body',
      variant(file, (d) => delete d.name.hi),
      'name.hi',
    );
  });
});

describe('place', () => {
  const file = 'place.json';

  it('rejects a place with no tags', () => {
    expectInvalid(
      'place',
      variant(file, (d) => (d.tags = [])),
      'tags',
    );
  });

  it('rejects an unknown tag', () => {
    expectInvalid(
      'place',
      variant(file, (d) => d.tags.push('underground')),
      'tags',
    );
  });

  it('rejects a misspelled field', () => {
    expectInvalid(
      'place',
      variant(file, (d) => {
        d.backgroundID = d.backgroundId;
        delete d.backgroundId;
      }),
      'backgroundID',
    );
  });
});

describe('item', () => {
  const file = 'item.json';

  it('rejects an item with no kinds', () => {
    expectInvalid(
      'item',
      variant(file, (d) => (d.kinds = [])),
      'kinds',
    );
  });

  it('rejects a duplicate kind', () => {
    expectInvalid(
      'item',
      variant(file, (d) => d.kinds.push('light')),
      'more than once',
    );
  });

  it('rejects a missing Hindi gender', () => {
    expectInvalid(
      'item',
      variant(file, (d) => delete d.hindiGender),
      'hindiGender',
    );
  });
});

describe('bag', () => {
  const file = 'bag.json';

  it('accepts an empty bag', () => {
    expectValid(
      'bag',
      variant(file, (d) => (d.items = [])),
    );
  });

  it('rejects the same item twice', () => {
    expectInvalid(
      'bag',
      variant(file, (d) => d.items.push({ itemId: 'lantern', fromEpisode: 5 })),
      'more than once',
    );
  });

  it('rejects an episode number below 1', () => {
    expectInvalid(
      'bag',
      variant(file, (d) => (d.items[0].fromEpisode = 0)),
      'fromEpisode',
    );
  });
});

describe('episode', () => {
  const file = 'episode.json';

  it('rejects a missing start scene', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.startSceneId = 'intro')),
      'start scene',
    );
  });

  it('rejects a choice option that goes to an unknown scene', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[0].next.choice.options[1].goTo = 'by-plane')),
      'unknown scene "by-plane"',
    );
  });

  it('rejects a scene that goes to an unknown scene', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[1].next.sceneId = 'nowhere')),
      'unknown scene "nowhere"',
    );
  });

  it('rejects a choice with three options', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => {
        const options = d.scenes[0].next.choice.options;
        options.push({ ...options[1], id: 'swim' });
      }),
      'options',
    );
  });

  it('rejects two options with the same id', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[0].next.choice.options[1].id = 'boat')),
      'option "boat"',
    );
  });

  it('rejects an unknown speaker', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[1].steps[0].speaker = 'dadi')),
      'unknown speaker',
    );
  });

  it('rejects an unknown actor', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[0].steps[1].actor = 'narrator')),
      'unknown actor',
    );
  });

  it('rejects giving an item that is not the episode item', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[3].steps[2].itemId = 'rope')),
      'gives item "rope"',
    );
  });

  it('rejects using an item that is not listed', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => d.scenes[2].steps.push({ type: 'useItem', itemId: 'rope' })),
      'not in usesItemIds',
    );
  });

  it('rejects the same character twice', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.characters = ['gajju', 'gajju'])),
      'must be different',
    );
  });

  it('rejects an episode number above 100', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.number = 101)),
      'number',
    );
  });

  it('rejects a duplicate scene id', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => (d.scenes[2].id = 'by-boat')),
      'more than once',
    );
  });

  it('rejects a line with no audio', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => delete d.scenes[1].steps[0].audio),
      'audio',
    );
  });

  it('rejects a misspelled field', () => {
    expectInvalid(
      'episode',
      variant(file, (d) => {
        d.scenes[1].stpes = d.scenes[1].steps;
        delete d.scenes[1].steps;
      }),
      'stpes',
    );
  });
});

describe('story pattern', () => {
  const file = 'pattern.json';

  it('requires the approved flag', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => delete d.approved),
      'approved',
    );
  });

  it('rejects an approved flag that is not true or false', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => (d.approved = 'yes')),
      'approved',
    );
  });

  it('rejects a pattern with only two choice points', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => d.choicePoints.pop()),
      'choicePoints',
    );
  });

  it('rejects a line that checks a flag no choice sets', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => delete d.choicePoints[0].options[0].setFlag),
      'no choice sets it',
    );
  });

  it('rejects a duplicate line version id', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => (d.beginning[0].versions[1].id = 'begin-1')),
      'line version "begin-1"',
    );
  });

  it('rejects a line with no versions', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => (d.problem[0].versions = [])),
      'versions',
    );
  });

  it('rejects an unknown speaker role', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => (d.ending[0].speaker = 'villain')),
      'speaker',
    );
  });

  it('rejects English text in the Hindi field', () => {
    expectInvalid(
      'pattern',
      variant(file, (d) => (d.problem[0].versions[0].hi = 'A wide river is in the way!')),
      'Devanagari',
    );
  });
});

describe('parseFormat', () => {
  it('returns the parsed value', () => {
    const result = parseFormat('item', load('item.json'));
    expect(result.ok && result.value.id).toBe('lantern');
  });

  it('names the format and the path in the error', () => {
    const result = parseFormat(
      'body',
      variant('body.json', (d) => (d.neck.y = 700)),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/^body: /);
      expect(result.error).toContain('neck');
    }
  });
});
