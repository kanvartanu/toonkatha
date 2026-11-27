import { expect, test, type Page } from '@playwright/test';

// 3D TEST (spike) page checks. Software WebGL is slow here, so allow time.
test.setTimeout(120_000);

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
