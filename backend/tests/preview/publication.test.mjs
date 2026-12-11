import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import argon2 from 'argon2';
import { chromium } from 'playwright-core';
import { prisma } from '../../src/lib/prisma.ts';

test('staff publish one snapshot, retain newer edits and roll back through the desk', { timeout: 240000 }, async t => {
  assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/yuvaan_import_test(?:_\d+)?$/);
  const origin = process.env.FRONTEND_URL;
  const path = origin + '/api/v1/admin/dashboard/publication';
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage();
  const id = randomUUID();
  const email = id + '@example.test';
  const password = randomUUID();
  t.after(async () => {
    await browser.close();
    await prisma.factionMembership.deleteMany({ where: { userId: id } });
    await prisma.user.deleteMany({ where: { id } });
    await prisma.$disconnect();
  });
  assert.equal((await page.request.get(path)).status(), 401);
  await prisma.user.create({ data: { id, email, name: 'Publication test', role: 'ADMIN',
    emailVerifiedAt: new Date(), passwordHash: await argon2.hash(password) } });
  assert.equal((await page.request.post(origin + '/api/v1/auth/login', { data: {email, password} })).status(), 200);
  assert.equal((await page.request.post(path + '/publish')).status(), 403);
  async function status() { return (await (await page.request.get(path)).json()).data; }
  const before = await status();
  assert.equal(before.phase, 'published');
  const where = { id: 'ev-1' };
  await prisma.event.update({ where, data: { title: 'Publication rehearsal' } });
  await page.goto(origin + '/admin');
  const publish = page.getByRole('button', { name: 'Publish', exact: true });
  await publish.click();
  const token = (await (await page.request.get(origin + '/api/v1/auth/csrf-token')).json()).data.csrfToken;
  assert.equal((await page.request.post(path + '/publish', { headers: { 'X-CSRF-Token': token } })).status(), 409);
  let building;
  for (let i = 0; i < 100; i++) {
    building = await status();
    if (building.revision !== null) break;
    await delay(100);
  }
  assert.equal(building.phase, 'building');
  assert.equal(building.revision, building.saved);
  await prisma.event.update({ where, data: { title: 'Saved during build' } });
  await page.waitForFunction(revision => document.querySelector('#publicationStatus').textContent.includes('Published · Public revision ' + revision + ' ·'), building.revision, { timeout: 180000 });
  const built = await status();
  assert.equal(built.active, building.revision);
  assert.equal(built.pending, true);
  assert.equal(built.previous, before.active);
  const publicPage = await browser.newPage();
  await publicPage.goto(origin + '/events/preview-soundcheck');
  await publicPage.getByRole('heading', { name: 'Publication rehearsal', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Roll back', exact: true }).click();
  await page.waitForFunction(active => document.querySelector('#publicationStatus').textContent.includes('Public revision ' + active + ' ·'), before.active);
  const rolled = await status();
  assert.equal(rolled.active, before.active);
  assert.equal(rolled.saved, built.saved);
  assert.equal(rolled.pending, true);
  await publicPage.reload();
  await publicPage.getByRole('heading', {name: 'Preview Soundcheck', exact: true}).waitFor();
});
