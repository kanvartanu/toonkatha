import { Container, Graphics } from 'pixi.js';
import { Random } from '../random';
import { BACKGROUND_HEIGHT, BACKGROUND_WIDTH, STAGE_HEIGHT, STAGE_WIDTH } from './layout';

// Placeholder backgrounds drawn with simple shapes, until real art arrives
// through the asset manifest (Day 5 and Day 77).

export const PLACEHOLDER_BACKGROUNDS = ['forest', 'river', 'night-sky'] as const;
export type PlaceholderBackground = (typeof PLACEHOLDER_BACKGROUNDS)[number];

export function isPlaceholderBackground(value: string): value is PlaceholderBackground {
  return (PLACEHOLDER_BACKGROUNDS as readonly string[]).includes(value);
}

// Where characters stand, in stage units.
export const GROUND_Y = 760;

const LEFT = (STAGE_WIDTH - BACKGROUND_WIDTH) / 2;
const TOP = (STAGE_HEIGHT - BACKGROUND_HEIGHT) / 2;
const RIGHT = LEFT + BACKGROUND_WIDTH;
const BOTTOM = TOP + BACKGROUND_HEIGHT;

function sky(g: Graphics, colors: readonly number[]): void {
  const band = (GROUND_Y - TOP) / colors.length;
  colors.forEach((color, index) => {
    g.rect(LEFT, TOP + index * band, BACKGROUND_WIDTH, band + 1).fill(color);
  });
}

function hills(g: Graphics, color: number, baseY: number, height: number, count: number): void {
  const width = BACKGROUND_WIDTH / count;
  for (let i = 0; i <= count; i++) {
    g.ellipse(LEFT + i * width, baseY, width * 0.75, height).fill(color);
  }
}

function ground(g: Graphics, color: number, edge: number): void {
  g.rect(LEFT, GROUND_Y, BACKGROUND_WIDTH, BOTTOM - GROUND_Y).fill(color);
  g.rect(LEFT, GROUND_Y, BACKGROUND_WIDTH, 14).fill(edge);
}

function tree(g: Graphics, x: number, scale: number): void {
  g.roundRect(x - 18 * scale, GROUND_Y - 170 * scale, 36 * scale, 180 * scale, 10 * scale).fill(
    0x8b5a2b,
  );
  g.circle(x, GROUND_Y - 230 * scale, 95 * scale).fill(0x2f9e44);
  g.circle(x - 70 * scale, GROUND_Y - 175 * scale, 65 * scale).fill(0x37b24d);
  g.circle(x + 70 * scale, GROUND_Y - 175 * scale, 65 * scale).fill(0x37b24d);
}

function forest(): Container {
  const g = new Graphics();
  sky(g, [0x74c0fc, 0x8fd0ff, 0xa5d8ff, 0xc5e6ff]);
  g.circle(1300, 140, 80).fill(0xffd43b);
  hills(g, 0x8ce99a, GROUND_Y + 40, 200, 5);
  ground(g, 0x69db7c, 0x51cf66);
  [-250, 120, 520, 1080, 1480, 1800].forEach((x, index) => tree(g, x, index % 2 ? 0.85 : 1.1));
  return new Container({ label: 'forest', children: [g] });
}

function river(): Container {
  const g = new Graphics();
  sky(g, [0x66d9e8, 0x99e9f2, 0xc5f6fa]);
  g.circle(250, 150, 70).fill(0xffe066);
  hills(g, 0xb2f2bb, GROUND_Y + 30, 170, 4);
  ground(g, 0x8ce99a, 0x69db7c);
  g.moveTo(LEFT, 800)
    .bezierCurveTo(200, 770, 900, 830, RIGHT, 790)
    .lineTo(RIGHT, 890)
    .bezierCurveTo(1100, 920, 300, 860, LEFT, 895)
    .closePath()
    .fill(0x4dabf7);
  for (const [x, y] of [
    [100, 835],
    [600, 850],
    [1100, 830],
    [1550, 840],
  ] as const) {
    g.roundRect(x, y, 120, 8, 4).fill(0xa5d8ff);
  }
  tree(g, 1400, 0.9);
  return new Container({ label: 'river', children: [g] });
}

function nightSky(): Container {
  const g = new Graphics();
  sky(g, [0x1b1f4b, 0x232a5c, 0x2c3570, 0x364fc7]);
  const stars = new Random('placeholder-night-sky-stars');
  for (let i = 0; i < 90; i++) {
    const x = LEFT + stars.next() * BACKGROUND_WIDTH;
    const y = TOP + stars.next() * (GROUND_Y - TOP - 150);
    g.circle(x, y, 2 + stars.next() * 3).fill(0xfff9db);
  }
  g.circle(1250, 170, 75).fill(0xfff3bf);
  g.circle(1285, 150, 65).fill(0x232a5c);
  hills(g, 0x1c3d5a, GROUND_Y + 40, 180, 5);
  ground(g, 0x1f4e3d, 0x2b6e55);
  return new Container({ label: 'night-sky', children: [g] });
}

const BUILDERS: Record<PlaceholderBackground, () => Container> = {
  forest,
  river,
  'night-sky': nightSky,
};

export function buildPlaceholderBackground(name: PlaceholderBackground): Container {
  return BUILDERS[name]();
}
