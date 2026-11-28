import { expect, test, type Page } from '@playwright/test';

// 3D TEST (spike) page checks. The test browser draws 3D in software, and the
// soft lighting and five characters make each screenshot take several seconds,
// so each test gets four minutes. The checks themselves are unchanged.
test.setTimeout(240_000);

function watchOutside(page: Page): { outside: string[]; errors: string[] } {
  const found = { outside: [] as string[], errors: [] as string[] };
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (
      !['localhost', '127.0.0.1'].includes(url.hostname) &&
      !['blob:', 'data:'].includes(url.protocol)
    ) {
      found.outside.push(request.url());
    }
  });
  page.on('pageerror', (error) => found.errors.push(error.message));
  return found;
}

async function openSpike(page: Page) {
  await page.goto('/3d.html');
  const spike = page.getByTestId('spike');
  await expect(spike).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(spike).toHaveAttribute('data-fps', /\d+/, { timeout: 30_000 });
  return spike;
}

test('the 3D test page draws all four characters without reaching outside', async ({
  page,
}, testInfo) => {
  const watch = watchOutside(page);
  const spike = await openSpike(page);
  await expect(spike).toHaveAttribute('data-drawing-closed', 'true');
  expect(Number(await spike.getAttribute('data-drawing-triangles'))).toBeGreaterThan(500);
  expect(Number(await spike.getAttribute('data-fps'))).toBeGreaterThan(0);
  await page.screenshot({ path: testInfo.outputPath('1-day.png'), timeout: 30_000 });
  expect(watch.outside).toEqual([]);
  expect(watch.errors).toEqual([]);
});

test('the moves, night, the face styles and the camera all change the picture', async ({
  page,
}, testInfo) => {
  const watch = watchOutside(page);
  const spike = await openSpike(page);
  const canvas = page.getByTestId('spike-canvas');
  // The panel button hides or shows the rest of the panel.
  const togglePanel = () => page.locator('#hide').click();

  await togglePanel();
  const before = await canvas.screenshot({ timeout: 30_000 });
  await togglePanel();
  await page.locator('[data-clip="wave"]').click();
  await expect(spike).toHaveAttribute('data-clip', 'wave');
  await page.locator('[data-face="cartoon"]').click();
  await expect(spike).toHaveAttribute('data-face-mode', 'cartoon');
  await togglePanel();
  await page.screenshot({ path: testInfo.outputPath('2-wave-cartoon-face.png'), timeout: 30_000 });

  await togglePanel();
  await page.locator('#night').click();
  await expect(spike).toHaveAttribute('data-night', 'true');
  await page.locator('[data-clip="dance"]').click();
  await page.locator('#turn').click();
  await page.locator('#hide').click();
  const turned = await canvas.screenshot({ timeout: 30_000 });
  await page.screenshot({
    path: testInfo.outputPath('3-night-dance-side-view.png'),
    timeout: 30_000,
  });
  expect(turned.equals(before)).toBe(false);
  expect(watch.outside).toEqual([]);
  expect(watch.errors).toEqual([]);
});

test('a chosen face picture and a chosen drawing are used, on the device', async ({ page }) => {
  const watch = watchOutside(page);
  const spike = await openSpike(page);
  await page.locator('#face-file').setInputFiles('assets/spike3d/sample-face.svg');
  await expect(spike).toHaveAttribute('data-face-source', 'file');
  await page.locator('#drawing-file').setInputFiles('assets/spike3d/sample-drawing.svg');
  await expect(spike).toHaveAttribute('data-drawing-source', 'file');
  await expect(spike).toHaveAttribute('data-drawing-closed', 'true');
  expect(watch.outside).toEqual([]);
  expect(watch.errors).toEqual([]);
});

test('the page blocks any attempt to send data to another server', async ({ page }) => {
  await openSpike(page);
  const result = await page.evaluate(async () => {
    try {
      await fetch('https://example.com/collect', { method: 'POST', body: 'test' });
      return 'sent';
    } catch {
      return 'blocked';
    }
  });
  expect(result).toBe('blocked');
});

test('a real 3D character file is read, with its skeleton and face shapes', async ({
  page,
}, testInfo) => {
  const watch = watchOutside(page);
  const spike = await openSpike(page);

  // The test character is saved as a .glb and read back, as a real file is.
  await page.locator('#model-test').click();
  await expect(spike).toHaveAttribute('data-model-source', 'test', { timeout: 30_000 });
  await expect(spike).toHaveAttribute('data-model-bones', '17');
  await expect(spike).toHaveAttribute('data-model-missing', '');
  await expect(spike).toHaveAttribute('data-model-face', 'blink,talk,smile');

  // The same file chosen with the file picker.
  const base64 = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { makeSampleCharacter } = (await load(
      '/src/spike3d/sample-rig.ts',
    )) as typeof import('../../src/spike3d/sample-rig');
    const { exportGlb } = (await load(
      '/src/spike3d/model.ts',
    )) as typeof import('../../src/spike3d/model');
    const sample = makeSampleCharacter();
    const bytes = new Uint8Array(await exportGlb(sample.scene, sample.clips));
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(text);
  });
  await page.locator('#model-file').setInputFiles({
    name: 'test-character.glb',
    mimeType: 'model/gltf-binary',
    buffer: Buffer.from(base64, 'base64'),
  });
  await expect(spike).toHaveAttribute('data-model-source', 'file', { timeout: 30_000 });
  await expect(spike).toHaveAttribute('data-model-bones', '17');
  await expect(page.getByTestId('model-report')).toContainText('17 of 17 bones found');

  await page.locator('[data-clip="walk"]').click();
  await page.locator('#talk').click();
  await page.locator('#hide').click();
  await page.screenshot({
    path: testInfo.outputPath('4-real-character-walking.png'),
    timeout: 30_000,
  });
  expect(watch.outside).toEqual([]);
  expect(watch.errors).toEqual([]);
});

test('make your character: choices show at once, are used and are remembered', async ({
  page,
}, testInfo) => {
  const watch = watchOutside(page);
  const spike = await openSpike(page);
  await page.locator('#make-avatar').click();
  const maker = page.getByTestId('maker');
  await expect(maker).toBeVisible();
  for (const [part, option] of [
    ['hairStyle', 'plaits'],
    ['outfit', 'frock'],
    ['outfitColour', '#d466b8'],
    ['extra', 'glasses'],
  ]) {
    await page.locator(`#maker-options [data-part="${part}"][data-option="${option}"]`).click();
  }
  await expect(maker).toHaveAttribute('data-choice', /"hairStyle":"plaits"/);
  await expect(maker).toHaveAttribute('data-choice', /"extra":"glasses"/);
  await page.screenshot({
    path: testInfo.outputPath('5-make-your-character.png'),
    timeout: 30_000,
  });
  await page.locator('#maker-use').click();
  await expect(maker).toBeHidden();
  await expect(spike).toHaveAttribute('data-child', 'avatar');
  await expect(spike).toHaveAttribute('data-avatar', /"outfit":"frock"/);

  await page.reload();
  await expect(spike).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(spike).toHaveAttribute('data-child', 'avatar');
  await expect(spike).toHaveAttribute('data-avatar', /"hairStyle":"plaits"/);
  expect(watch.outside).toEqual([]);
  expect(watch.errors).toEqual([]);
});

test('a room picture behind the characters, in both looks', async ({ page }, testInfo) => {
  const watch = watchOutside(page);
  const spike = await openSpike(page);
  await page.locator('#room').click();
  await expect(spike).toHaveAttribute('data-backdrop', 'room', { timeout: 30_000 });
  await page.locator('[data-clip="wave"]').click();
  await page.locator('#hide').click();
  await page.screenshot({ path: testInfo.outputPath('6-room-soft.png'), timeout: 30_000 });
  await page.locator('#hide').click();
  await page.locator('[data-look="toon"]').click();
  await expect(spike).toHaveAttribute('data-look', 'toon');
  await page.locator('#room-file').setInputFiles('assets/spike3d/sample-room.svg');
  await expect(spike).toHaveAttribute('data-room-source', 'file', { timeout: 30_000 });
  await expect(spike).toHaveAttribute('data-backdrop', 'room');
  expect(watch.outside).toEqual([]);
  expect(watch.errors).toEqual([]);
});
