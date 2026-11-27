import { expect, test, type Page } from '@playwright/test';

const BACKGROUNDS = ['forest', 'river', 'night-sky'] as const;

async function openStage(page: Page, background: string): Promise<void> {
  await page.goto(`/?bg=${background}`);
  await expect(page.getByTestId('stage')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('stage')).toHaveAttribute('data-background', background);
}

for (const background of BACKGROUNDS) {
  test(`shows the ${background} background filling the screen`, async ({ page }) => {
    await openStage(page, background);
    const viewport = page.viewportSize();
    const box = await page.getByTestId('stage-canvas').boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: viewport?.width, height: viewport?.height });
    await expect(page).toHaveScreenshot(`${background}.png`, { maxDiffPixelRatio: 0.01 });
  });
}

test('the stage follows the screen size', async ({ page }) => {
  await openStage(page, 'forest');
  await page.setViewportSize({ width: 1000, height: 600 });
  await expect
    .poll(async () => page.getByTestId('stage-canvas').boundingBox())
    .toEqual({ x: 0, y: 0, width: 1000, height: 600 });
});

test('the stage makes no requests outside the app', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL ?? '') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      outside.push(url);
    }
  });
  for (const background of BACKGROUNDS) await openStage(page, background);
  expect(outside).toEqual([]);
});
