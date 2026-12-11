import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import { chromium } from "playwright-core";
import { prisma } from "../../src/lib/prisma.ts";

test("staff desk supports search, triage, game setup and role boundaries", async (t) => {
  const origin = process.env.FRONTEND_URL;
  const id = randomUUID();
  const gameName = "Desk game " + id;
  const topic = "desk-" + id;
  const email = topic + "@example.test";
  const password = randomUUID();
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  t.after(async () => {
    await browser.close();
    await prisma.contactInquiry.deleteMany({ where: { id } });
    await prisma.inquiryCategory.deleteMany({ where: { id: topic } });
    await prisma.game.deleteMany({ where: { slug: topic } });
    await prisma.factionMembership.deleteMany({ where: { user: { email } } });
    await prisma.pointTransaction.deleteMany({ where: { user: { email } } });
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
  });
  await prisma.inquiryCategory.create({
    data: {
      id: topic,
      label: "Desk test",
      icon: "general",
      color: "amber",
      sortOrder: 100,
    },
  });
  await prisma.contactInquiry.create({
    data: {
      id,
      name: "Desk Test",
      email,
      categoryId: topic,
      message: "Confirm event timings.",
    },
  });
  const regular = await prisma.user.create({
    data: {
      name: "Desk Test",
      email,
      emailVerifiedAt: new Date(),
      passwordHash: await argon2.hash(password),
    },
  });
  const page = await browser.newPage();
  const route = "/api/v1/admin/dashboard/records/inquiries";
  assert.equal((await page.request.get(origin + route)).status(), 401);
  await page.goto(origin + "/admin");
  await page
    .getByLabel("Email", { exact: true })
    .fill(process.env.SUPERADMIN_EMAIL);
  await page.getByLabel("Password").fill(process.env.SUPERADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Inquiries" }).waitFor();
  await page.getByLabel("Search records").fill(email);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: email })
    .getByText("Open")
    .click();
  await page.getByText("Confirm event timings.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Change status" }).click();
  await page.getByLabel("Status", { exact: true }).selectOption("RESOLVED");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("cell", { name: "RESOLVED", exact: true }).waitFor();
  assert.equal(
    (await prisma.contactInquiry.findUniqueOrThrow({ where: { id } })).status,
    "RESOLVED",
  );

  await page.goto(origin + "/admin#games");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(gameName);
  await page.getByLabel("Slug").fill(topic);
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    (await prisma.game.findUniqueOrThrow({ where: { slug: topic } })).name,
    gameName,
  );
  const {
    data: { rows },
  } = await (
    await page.request.get(
      origin +
        "/api/v1/admin/dashboard/records/users?q=" +
        encodeURIComponent(email),
    )
  ).json();
  assert.equal(rows[0].id, regular.id);
  assert.ok(!("passwordHash" in rows[0]));
  assert.equal(
    (
      await page.request.patch(
        origin + "/api/v1/admin/dashboard/inquiries/" + id,
        { data: { status: "NEW" } },
      )
    ).status(),
    403,
  );

  for (const section of [
    "events",
    "categories",
    "schedules",
    "programme",
    "registrations",
    "factions",
    "sponsors",
    "teams",
    "members",
    "gallery",
    "merchandise",
    "announcements",
    "channels",
    "topics",
    "games",
    "codes",
    "challenges",
    "sessions",
    "points",
  ]) {
    assert.equal(
      (
        await page.request.get(
          origin + "/api/v1/admin/dashboard/records/" + section,
        )
      ).status(),
      200,
      section,
    );
  }
  // A retried adjustment is a single signed ledger entry and appears in calculated standings.
  const { data: staffToken } = await (
    await page.request.get(origin + "/api/v1/auth/csrf-token")
  ).json();
  const adjustment = {
    headers: { "X-CSRF-Token": staffToken.csrfToken },
    data: {
      ledgerType: "INDIVIDUAL",
      recipientId: regular.id,
      amount: 7,
      reason: "Desk test",
      key: randomUUID(),
    },
  };
  for (let i = 0; i < 2; i++) {
    assert.equal(
      (
        await page.request.post(
          origin + "/api/v1/admin/dashboard/points",
          adjustment,
        )
      ).status(),
      200,
    );
  }
  const entries = await prisma.pointTransaction.findMany({
    where: { userId: regular.id },
  });
  assert.equal(entries.length, 1);
  const standings = await (
    await page.request.get(
      origin + "/api/v1/leaderboard/individual/" + regular.id,
    )
  ).json();
  assert.equal(standings.data.points, 7);
  const other = await browser.newContext();
  const api = other.request;
  assert.equal(
    (
      await api.post(origin + "/api/v1/auth/login", {
        data: { email, password },
      })
    ).status(),
    200,
  );
  assert.equal((await api.get(origin + "/admin")).status(), 403);
  assert.equal((await api.get(origin + route)).status(), 403);
  await prisma.user.update({
    where: { id: regular.id },
    data: { role: "ADMIN" },
  });
  assert.equal((await api.get(origin + route)).status(), 200);
  const {
    data: { csrfToken },
  } = await (await api.get(origin + "/api/v1/auth/csrf-token")).json();
  assert.equal(
    (
      await api.patch(origin + "/api/v1/admin/users/" + regular.id + "/role", {
        headers: { "X-CSRF-Token": csrfToken },
        data: { role: "USER" },
      })
    ).status(),
    403,
  );
});
