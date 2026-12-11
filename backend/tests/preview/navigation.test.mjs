import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';

test('the published event appears in the listing and opens by client navigation', async t => {
  const origin = process.env.FRONTEND_URL;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const slug = '/events/preview-soundcheck';
  const title = 'Preview Soundcheck';
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (text === 'PREVIEW SOUNDCHECK') window.drewPublishedTitle = true;
      return original.call(this, text, ...args);
    };
  });
  const canvasPage = await page.goto(origin + '/events');
  assert.equal(canvasPage.status(), 200);
  await page.waitForFunction(() => window.drewPublishedTitle);
  await page.goto(origin);
  const link = page.getByRole('link', { name: title, exact: true });
  await link.waitFor();
  await page.evaluate(() => { window.previewNavigationMarker = true; });
  await link.click();
  await page.waitForURL(origin + slug);
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.previewNavigationMarker), true);
  assert.equal((await page.request.get(origin + '/events/battle-of-bands')).status(), 404);
  assert.equal((await page.request.get(origin + '/events/hack-yuvaan')).status(), 404);
});
