import { describe, expect, it } from 'vitest';
import {
  BACKGROUND_HEIGHT,
  BACKGROUND_WIDTH,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  backgroundCovers,
  computeLayout,
} from '../../src/engine/layout';

// Landscape screen sizes in CSS pixels.
const SCREENS = {
  'Pixel 7': [915, 412],
  'Galaxy Tab S9': [1280, 800],
  'iPad 4:3': [1024, 768],
  'cheap 16:9 phone': [640, 360],
  'very wide 21:9 phone': [1050, 450],
} as const;

describe('computeLayout', () => {
  it('fills a 16:9 screen exactly', () => {
    const layout = computeLayout(1920, 1080);
    expect(layout.scale).toBeCloseTo(1.2);
    expect(layout.offsetX).toBeCloseTo(0);
    expect(layout.offsetY).toBeCloseTo(0);
    expect(layout.visible).toEqual({ x: 0, y: 0, width: STAGE_WIDTH, height: STAGE_HEIGHT });
  });

  it.each(Object.entries(SCREENS))('keeps the whole safe area on screen on %s', (_, size) => {
    const [width, height] = size;
    const { scale, offsetX, offsetY } = computeLayout(width, height);
    expect(offsetX).toBeGreaterThanOrEqual(-1e-9);
    expect(offsetY).toBeGreaterThanOrEqual(-1e-9);
    expect(offsetX * 2 + STAGE_WIDTH * scale).toBeCloseTo(width);
    expect(offsetY * 2 + STAGE_HEIGHT * scale).toBeCloseTo(height);
    expect(Math.min(offsetX, offsetY)).toBeCloseTo(0);
  });

  it('shows extra width on a wide phone and extra height on a 4:3 tablet', () => {
    const phone = computeLayout(915, 412).visible;
    expect(phone.width).toBeGreaterThan(STAGE_WIDTH);
    expect(phone.height).toBeCloseTo(STAGE_HEIGHT);

    const tablet = computeLayout(1024, 768).visible;
    expect(tablet.width).toBeCloseTo(STAGE_WIDTH);
    expect(tablet.height).toBeCloseTo(1200);
  });

  it('keeps the safe area centred', () => {
    const { visible } = computeLayout(915, 412);
    expect(visible.x + visible.width / 2).toBeCloseTo(STAGE_WIDTH / 2);
    expect(visible.y + visible.height / 2).toBeCloseTo(STAGE_HEIGHT / 2);
  });

  it('rejects an empty screen', () => {
    expect(() => computeLayout(0, 400)).toThrow('positive');
    expect(() => computeLayout(800, Number.NaN)).toThrow('positive');
  });
});

describe('backgroundCovers', () => {
  it.each(Object.entries(SCREENS))('the background covers the whole %s screen', (_, size) => {
    const [width, height] = size;
    expect(backgroundCovers(computeLayout(width, height).visible)).toBe(true);
  });

  it('is bigger than the safe area on both sides', () => {
    expect(BACKGROUND_WIDTH).toBeGreaterThan(STAGE_WIDTH);
    expect(BACKGROUND_HEIGHT).toBeGreaterThan(STAGE_HEIGHT);
  });

  it('does not cover a portrait screen, which the app does not support', () => {
    expect(backgroundCovers(computeLayout(412, 915).visible)).toBe(false);
  });
});
