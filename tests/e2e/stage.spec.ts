import { expect, test, type Page } from '@playwright/test';

const BACKGROUNDS = ['forest', 'river', 'night-sky'] as const;

async function openStage(page: Page, background: string): Promise<void> {
  await page.goto(`/?bg=${background}`);
  const stage = page.getByTestId('stage');
  await expect(stage).toHaveAttribute('data-ready', 'true');
  await expect(stage).toHaveAttribute('data-background', background);
  await expect(stage).toHaveAttribute('data-characters', '2');
}

// A full-page screenshot of the WebGL stage takes 3 to 5 seconds on the phone
// profile (software rendering at 2.6x pixel density), and Playwright needs two
// matching shots in a row, so these tests get more time than the defaults.
const SCREENSHOT_TIMEOUT = 20_000;

for (const background of BACKGROUNDS) {
  test(`shows the ${background} background filling the screen`, async ({ page }) => {
    test.setTimeout(60_000);
    await openStage(page, background);
    const viewport = page.viewportSize();
    const box = await page.getByTestId('stage-canvas').boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: viewport?.width, height: viewport?.height });
    await expect(page).toHaveScreenshot(`${background}.png`, {
      maxDiffPixelRatio: 0.01,
      timeout: SCREENSHOT_TIMEOUT,
    });
  });
}

test('two characters stand on the stage, drawn from the manifest', async ({ page, baseURL }) => {
  const loaded: string[] = [];
  page.on('requestfinished', (request) => loaded.push(request.url()));
  await openStage(page, 'forest');
  expect(loaded).toContain(`${baseURL}/manifest.json`);
  for (const name of ['gajju', 'mishti']) {
    for (const part of ['head', 'body', 'arm-left', 'arm-right', 'leg-left', 'leg-right', 'tail']) {
      expect(loaded).toContain(`${baseURL}/characters/${name}/${part}.svg`);
    }
  }
});

test('the stage follows the screen size', async ({ page }) => {
  await openStage(page, 'forest');
  await page.setViewportSize({ width: 1000, height: 600 });
  // PixiJS resizes on the next frame, and software rendering draws only 5 to
  // 15 frames a second here, so a resize can take over 5 seconds.
  await expect
    .poll(async () => page.getByTestId('stage-canvas').boundingBox(), { timeout: 15_000 })
    .toEqual({ x: 0, y: 0, width: 1000, height: 600 });
});

test('the stage makes no requests outside the app and shows no errors', async ({
  page,
  baseURL,
}) => {
  const outside: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL ?? '') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      outside.push(url);
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  for (const background of BACKGROUNDS) await openStage(page, background);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});
