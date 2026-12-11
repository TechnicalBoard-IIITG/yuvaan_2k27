import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import { chromium } from "playwright-core";
import { prisma } from "../../src/lib/prisma.ts";

async function firstFrame(url, cookie, cursor) {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 10000);
  try {
    const headers = { cookie };
    if (cursor !== undefined) headers["Last-Event-ID"] = cursor;
    const response = await fetch(url, { headers, signal: abort.signal });
    assert.equal(response.status, 200);
    let buffer = "";
    const decoder = new TextDecoder();
    for await (const bytes of response.body) {
      buffer += decoder.decode(bytes, { stream: true });
      if (buffer.includes("\n\n")) {
        const frame = Object.fromEntries(
          buffer
            .split("\n\n")[0]
            .split("\n")
            .map((line) => {
              const i = line.indexOf(": ");
              return [line.slice(0, i), line.slice(i + 2)];
            }),
        );
        return { ...frame, data: JSON.parse(frame.data) };
      }
    }
    throw new Error("Stream closed before the first event");
  } finally {
    clearTimeout(timeout);
    abort.abort();
  }
}

test("two staff tabs see a committed registration, replay a gap and lose access on demotion", async (t) => {
  const origin = process.env.FRONTEND_URL;
  const url = origin + "/api/v1/admin/dashboard/stream";
  const id = randomUUID();
  const email = "live-" + id + "@example.test";
  const password = randomUUID();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  const context = await browser.newContext();
  t.after(async () => {
    await browser.close();
    await prisma.eventRegistration.deleteMany({ where: { eventId: id } });
    await prisma.event.deleteMany({ where: { id } });
    await prisma.eventCategory.deleteMany({ where: { id } });
    await prisma.factionMembership.deleteMany({ where: { userId: id } });
    await prisma.user.deleteMany({ where: { id } });
    await prisma.$disconnect();
  });
  assert.equal((await context.request.get(url)).status(), 401);
  await prisma.user.create({
    data: {
      id,
      name: "Live test",
      email,
      role: "ADMIN",
      emailVerifiedAt: new Date(),
      passwordHash: await argon2.hash(password),
    },
  });
  await prisma.eventCategory.create({ data: { id, name: id, slug: id } });
  await prisma.event.create({
    data: {
      id,
      categoryId: id,
      title: id,
      description: "Live registration test",
      slug: id,
      status: "PUBLISHED",
      startTime: new Date(Date.now() + 86400000),
      endTime: new Date(Date.now() + 90000000),
    },
  });
  assert.equal(
    (
      await context.request.post(origin + "/api/v1/auth/login", {
        data: { email, password },
      })
    ).status(),
    200,
  );
  const cookie = (await context.cookies(origin))
    .map((c) => c.name + "=" + c.value)
    .join("; ");
  const initial = await firstFrame(url, cookie);
  assert.equal(initial.event, "snapshot");
  const tabs = await Promise.all([context.newPage(), context.newPage()]);
  for (const page of tabs) {
    await page.goto(origin + "/admin#registrations");
    await page.getByText("Live", { exact: true }).waitFor();
    await page.getByLabel("Search records").fill(id);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("No matching records.").waitFor();
  }
  const {
    data: { csrfToken },
  } = await (
    await context.request.get(origin + "/api/v1/auth/csrf-token")
  ).json();
  const countBefore = Number(
    await tabs[0].locator("#registrations").textContent(),
  );
  const publicRevision = () => prisma.publicContentRevision.findUniqueOrThrow({ where: { singleton: true } });
  const savedBefore = await publicRevision();
  const registration = await context.request.post(
    origin + "/api/v1/events/" + id + "/registrations",
    {
      headers: { "X-CSRF-Token": csrfToken },
    },
  );
  assert.ok(registration.ok());
  assert.deepEqual(await publicRevision(), savedBefore);
  const stored = await prisma.eventRegistration.findFirstOrThrow({
    where: { eventId: id, userId: id },
  });
  for (const page of tabs) {
    await page
      .getByRole("row")
      .filter({ hasText: id })
      .getByText("Open")
      .waitFor();
    assert.equal(await page.getByLabel("Search records").inputValue(), id);
    await page.waitForFunction(
      (count) =>
        Number(document.getElementById("registrations").textContent) === count,
      countBefore + 1,
    );
  }
  const replay = await firstFrame(url, cookie, initial.id);
  assert.equal(replay.event, "changes");
  assert.ok(
    replay.data.some(
      (c) => c.resource === "registrations" && c.recordId === stored.id,
    ),
  );
  assert.ok(
    replay.data.every(
      (c) => Object.keys(c).sort().join(",") === "recordId,resource",
    ),
  );
  assert.equal(
    (await firstFrame(url, cookie, "9999999999999999999")).event,
    "snapshot",
  );
  if (process.env.TEST_STREAM_RETENTION === "1") {
    // Exercise real pruning only against the disposable verification database.
    assert.match(
      new URL(process.env.DATABASE_URL).pathname,
      /^\/yuvaan_import_test(?:_\d+)?$/,
    );
    const prefix = "retention-" + id;
    try {
      await prisma.inquiryCategory.createMany({
        data: Array.from({ length: 4100 }, (_, i) => ({
          id: prefix + i,
          label: "Retention probe",
          icon: "general",
          color: "amber",
          sortOrder: i,
        })),
      });
      assert.ok((await prisma.dashboardChange.count()) <= 4096);
      const reset = await firstFrame(url, cookie, initial.id);
      assert.equal(reset.event, "snapshot");
      assert.ok(BigInt(reset.id) > BigInt(replay.id));
    } finally {
      await prisma.inquiryCategory.deleteMany({
        where: { id: { startsWith: prefix } },
      });
    }
  }
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      await tx.game.create({ data: { id, name: id, slug: id } });
      throw new Error("rollback probe");
    }),
    /rollback probe/,
  );
  assert.equal(
    await prisma.dashboardChange.count({
      where: { resource: "games", recordId: id },
    }),
    0,
  );
  await prisma.user.update({ where: { id }, data: { role: "USER" } });
  await Promise.all(
    tabs.map((page) => page.waitForURL(origin + "/admin/login")),
  );
  assert.equal((await context.request.get(url)).status(), 403);
  await prisma.user.update({ where: { id }, data: { role: "ADMIN" } });
  await tabs[0].goto(origin + "/admin");
  await tabs[0].getByText("Live", { exact: true }).waitFor();
  assert.ok(
    (
      await context.request.post(origin + "/api/v1/auth/logout", {
        headers: { "X-CSRF-Token": csrfToken },
      })
    ).ok(),
  );
  await tabs[0].waitForURL(origin + "/admin/login");
  assert.equal((await context.request.get(url)).status(), 401);
});
