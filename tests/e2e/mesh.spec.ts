import { expect, test } from '@playwright/test';

// The mesh work runs in the browser and software WebGL is slow here, so these
// tests get more time than the default.
test.setTimeout(90_000);

test('both characters pass the mesh check in the debug view', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?debug=mesh');
  const report = page.getByTestId('mesh-report');
  await expect(report).toBeVisible({ timeout: 60_000 });
  await expect(report).toHaveAttribute('data-passes', 'true');
  for (const id of ['char-gajju', 'char-mishti']) {
    const line = await page.getByTestId(`mesh-report-${id}`).innerText();
    expect(line).toContain('uncovered 0');
    expect(line).toContain('bad 0');
    expect(line).toContain('overlapping 0');
    expect(Number(/of (\d+) pixels/.exec(line)?.[1])).toBeGreaterThan(10_000);
  }
  expect(errors).toEqual([]);
});

type Page = import('@playwright/test').Page;
type ScreenPoint = { x: number; y: number };

async function pinsOf(page: Page, id: string): Promise<Record<string, ScreenPoint>> {
  return JSON.parse((await page.getByTestId(`bend-${id}`).getAttribute('data-pins')) ?? '{}');
}

async function dragPinBy(
  page: Page,
  id: string,
  pin: string,
  dx: number,
  dy: number,
): Promise<void> {
  const start = (await pinsOf(page, id))[pin]!;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) {
    await page.mouse.move(start.x + (dx * step) / 8, start.y + (dy * step) / 8);
  }
  await page.mouse.up();
}

test('dragging a pin bends the character without folding the mesh', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?debug=mesh');
  const bend = page.getByTestId('bend-char-gajju');
  await expect(bend).toBeVisible({ timeout: 60_000 });

  // Turning the left arm 25 degrees outwards around the shoulder is well inside
  // its safe range. The turn is worked out from the pins on screen, so it is
  // the same on phone and tablet.
  const pins = await pinsOf(page, 'char-gajju');
  const shoulder = pins['shoulder-left']!;
  const hand = pins['hand-left']!;
  const turn = (25 * Math.PI) / 180;
  const vx = hand.x - shoulder.x;
  const vy = hand.y - shoulder.y;
  const target = {
    x: shoulder.x + Math.cos(turn) * vx - Math.sin(turn) * vy,
    y: shoulder.y + Math.sin(turn) * vx + Math.cos(turn) * vy,
  };
  await dragPinBy(page, 'char-gajju', 'hand-left', target.x - hand.x, target.y - hand.y);
  await expect(bend).toHaveAttribute('data-last-fraction', '1.000');
  const moved = (await pinsOf(page, 'char-gajju'))['hand-left']!;
  // Screen positions are rounded to whole pixels, so allow 3 pixels.
  expect(Math.hypot(moved.x - target.x, moved.y - target.y)).toBeLessThan(3);
  await expect(bend).toHaveAttribute('data-flipped', '0');

  // A huge drag goes past the safe range: the pin stops and the mesh stays whole.
  await dragPinBy(page, 'char-gajju', 'hand-left', 200, 300);
  await expect(bend).toHaveAttribute('data-flipped', '0');
  expect(Number(await bend.getAttribute('data-smallest'))).toBeGreaterThanOrEqual(0.1);
  expect(Number(await bend.getAttribute('data-last-fraction'))).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('the comparison notices a mesh with missing triangles', async ({ page }) => {
  await page.goto('/?bg=forest');
  await expect(page.getByTestId('stage')).toHaveAttribute('data-characters', '2', {
    timeout: 60_000,
  });
  // The page loads the app's own modules from the dev server.
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { Stage } = (await load(
      '/src/engine/stage.ts',
    )) as typeof import('../../src/engine/stage');
    const { AssetLibrary } = (await load(
      '/src/engine/assets.ts',
    )) as typeof import('../../src/engine/assets');
    const { buildCharacterMesh, compareMeshToParts } = (await load(
      '/src/engine/mesh-view.ts',
    )) as typeof import('../../src/engine/mesh-view');
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;width:200px;height:200px;left:-9999px';
    document.body.appendChild(host);
    const stage = await Stage.create(host);
    const library = await AssetLibrary.load('/');
    const art = library.characterArt('char-gajju');
    const textures = await library.loadCharacterTextures(art);
    const whole = buildCharacterMesh(stage.renderer, art, textures);
    const good = compareMeshToParts(stage.renderer, whole, textures);
    const half = whole.mesh.indices.length / 6;
    const broken = {
      ...whole,
      mesh: { ...whole.mesh, indices: whole.mesh.indices.slice(0, Math.floor(half) * 3) },
    };
    const bad = compareMeshToParts(stage.renderer, broken, textures);
    stage.destroy();
    return { good: good.difference, bad: bad.difference, compared: bad.compared };
  });
  expect(result.good).toBeLessThan(0.01);
  expect(result.compared).toBeGreaterThan(10_000);
  expect(result.bad).toBeGreaterThan(0.2);
});
