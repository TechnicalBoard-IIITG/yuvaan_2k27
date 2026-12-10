import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { prisma } from '../../src/lib/prisma.ts';

test('fresh import preserves content and a second import respects editorial changes', async t => {
  t.after(() => prisma.$disconnect());
  // The caller provisions a dedicated migrated database for this mutating check.
  assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/yuvaan_import_test(?:_\d+)?$/);
  const counts = {
    eventCategory: 5, event: 10, programmeSlot: 25, faction: 4, sponsor: 9, team: 6,
    teamMember: 16, merchandise: 3, galleryImage: 8, contactChannel: 3, inquiryCategory: 5,
  };
  async function checkCounts(expected) {
    for (const [model, count] of Object.entries(expected)) {
      assert.equal(await prisma[model].count(), count, model);
    }
  }
  function runImport() {
    execFileSync(process.execPath, ['--import', 'tsx', 'scripts/import-festival.mjs'], {
      env: { ...process.env, FESTIVAL_DAY_ONE: '2027-02-01' },
    });
  }

  await checkCounts(Object.fromEntries(Object.keys(counts).map(model => [model, 0])));
  runImport();
  await checkCounts(counts);
  const band = await prisma.event.findUniqueOrThrow({ where: { slug: 'battle-of-bands' } });
  assert.equal(band.status, 'DRAFT');
  assert.equal(band.startTime.toISOString(), '2027-02-02T13:00:00.000Z');
  assert.equal((await prisma.programmeSlot.findUniqueOrThrow({ where: { id: 'home-sch-9' } })).eventId, band.id);
  assert.equal((await prisma.programmeSlot.findUniqueOrThrow({ where: { id: 'race-4' } })).eventId, band.id);
  assert.equal((await prisma.teamMember.findUniqueOrThrow({ where: { id: 'technical-1' } })).teamId, 'technical');
  assert.equal((await prisma.merchandise.findUniqueOrThrow({ where: { id: 'yuvaan-hoodie' } })).imageUrl, '/tshirt-1.png');
  assert.equal(await prisma.sponsor.count({ where: { isActive: true } }), 0);

  await prisma.event.update({ where: { id: band.id }, data: { title: 'Edited title', slug: 'edited-slug' } });
  runImport();
  await checkCounts(counts);
  assert.equal((await prisma.event.findUniqueOrThrow({ where: { slug: 'edited-slug' } })).title, 'Edited title');
  await prisma.merchandise.delete({ where: { id: 'yuvaan-hoodie' } });
  runImport();
  await checkCounts({ ...counts, merchandise: counts.merchandise - 1 });
});
