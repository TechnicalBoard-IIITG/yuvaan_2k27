import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { prisma } from '../../src/lib/prisma.ts';

test('a lost receipt keeps the draft and retry confirms exactly one stored inquiry', async t => {
  const origin = process.env.FRONTEND_URL;
  const publicRevision = () => prisma.publicContentRevision.findUniqueOrThrow({ where: { singleton: true } });
  const savedBefore = await publicRevision();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const email = 'contact-test-' + randomUUID() + '@example.test';
  t.after(async () => {
    await browser.close();
    await prisma.contactInquiry.deleteMany({ where: { email } });
    await prisma.$disconnect();
  });
  const page = await browser.newPage();
  const endpoint = origin + '/api/v1/contact-inquiries';
  const message = 'Please share the registration desk hours.';
  await page.goto(origin + '/contact');
  await page.getByPlaceholder('Your full name').fill('Local Test');
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('College or organization name').fill('Festival Club');
  await page.getByRole('button', { name: /Inquiry type:/ }).click();
  await page.getByRole('option', { name: 'Event Participation & Registration' }).click();
  const draft = page.getByPlaceholder('Tell us how we can help...');
  await draft.fill(message);

  let receipt;
  await page.route(endpoint, async route => {
    const response = await route.fetch();
    receipt = { status: response.status(), body: await response.json() };
    await route.abort();
  }, { times: 1 });
  const send = page.getByRole('button', { name: 'SEND MESSAGE' });
  await send.click();
  await page.locator('form').getByRole('alert').waitFor();
  assert.equal(receipt.status, 201);
  assert.equal(await draft.inputValue(), message);
  assert.equal(await page.getByPlaceholder('you@example.com').inputValue(), email);
  assert.equal(await page.getByText('MESSAGE RECEIVED', { exact: true }).count(), 0);

  const replay = page.waitForResponse(endpoint);
  await send.click();
  const response = await replay;
  assert.equal(response.status(), 200);
  assert.equal((await response.json()).data.id, receipt.body.data.id);
  await page.getByText('MESSAGE RECEIVED', { exact: true }).waitFor();
  const rows = await prisma.contactInquiry.findMany({ where: { email } });
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].id, rows[0].name, rows[0].college, rows[0].categoryId, rows[0].message],
    [receipt.body.data.id, 'Local Test', 'Festival Club', 'EVENTS', message]);

  const token = await page.request.get(origin + '/api/v1/auth/csrf-token');
  const { data: { csrfToken } } = await token.json();
  const headers = { 'X-CSRF-Token': csrfToken, 'Idempotency-Key': rows[0].id };
  const data = { name: 'Local Test', email, college: 'Festival Club', category: 'EVENTS', message: 'Different message' };
  assert.equal((await page.request.post(endpoint, { headers, data })).status(), 409);
  headers['Idempotency-Key'] = randomUUID();
  assert.equal((await page.request.post(endpoint, { headers, data: { ...data, category: 'UNKNOWN' } })).status(), 400);
  assert.equal((await page.request.post(endpoint, { headers, data: { ...data, message: '  ' } })).status(), 400);
  assert.equal((await page.request.post(endpoint, { data })).status(), 403);

  // Identical requests arriving at the same time must share the database insert.
  const concurrent = await Promise.all([page.request.post(endpoint, { data, headers }), page.request.post(endpoint, { data, headers })]);
  assert.deepEqual(concurrent.map(r => r.status()).sort(), [200, 201]);
  assert.equal(await prisma.contactInquiry.count({ where: { email } }), 2);
  assert.deepEqual(await publicRevision(), savedBefore);
});
