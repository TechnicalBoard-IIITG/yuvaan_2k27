import { publicationApi } from "./publication.js";
import { streamDashboardChanges } from "./stream.js";
import express, { Router, type RequestHandler } from "express";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { Prisma } from "../../generated/client.js";
import { prisma } from "../../lib/prisma.js";
import { csrfProtection } from "../../middleware/csrf.middleware.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireRole } from "../auth/authorization.middleware.js";
import { resolveGameChallenge } from "../games/game-challenges.service.js";
import { GameServiceError } from "../games/games.service.js";
import { listRecords, findDashboardRecord } from "./records.js";

const staff = requireRole("ADMIN", "SUPERADMIN");
const files = fileURLToPath(new URL("../../../admin/", import.meta.url));
export const dashboardPages = Router();
dashboardPages.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
dashboardPages.use("/assets", express.static(files + "assets"));
dashboardPages.get("/login", (_req, res) => res.sendFile(files + "login.html"));
dashboardPages.get(
  "/",
  (req, res, next) => {
    if (!req.session.userId) {
      res.redirect("/admin/login");
      return;
    }
    next();
  },
  requireAuth,
  staff,
  (_req, res) => res.sendFile(files + "index.html"),
);

export const dashboardApi = Router();
dashboardApi.use(requireAuth, staff, csrfProtection);
dashboardApi.use("/publication", publicationApi);
dashboardApi.get("/stream", streamDashboardChanges);
dashboardApi.get("/records/:resource/:id", async (req, res) => {
  const row = await findDashboardRecord(req.params.resource, req.params.id);
  res.json({ success: true, data: row });
});
dashboardApi.get("/records/:resource", async (req, res) => {
  const query = z
    .object({
      q: z.string().max(200).default(""),
      page: z.coerce.number().int().min(1).max(100000).default(1),
    })
    .safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: { message: "Invalid search or page." } });
    return;
  }
  const data = await listRecords(
    req.params.resource,
    query.data.q,
    query.data.page,
  );
  if (!data) {
    res.sendStatus(404);
    return;
  }
  res.json({ success: true, data });
});

function action<S extends z.ZodType>(
  schema: S,
  apply: (data: z.output<S>, id: string, actor: string) => Promise<unknown>,
): RequestHandler {
  return async (req, res, next) => {
    const input = schema.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({
        error: {
          message: input.error.issues
            .map((i) => i.path.join(".") + " " + i.message)
            .join(", "),
        },
      });
      return;
    }
    try {
      const data = await apply(
        input.data,
        String(req.params.id ?? ""),
        req.authUser!.id,
      );
      res.json({ success: true, data });
    } catch (error) {
      if (error instanceof GameServiceError) {
        res
          .status(error.statusCode)
          .json({ error: { message: error.message } });
        return;
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2003", "P2025"].includes(error.code)
      ) {
        res.status(error.code === "P2025" ? 404 : 409).json({
          error: {
            message: "Record missing, duplicate, or linked to another record.",
          },
        });
        return;
      }
      next(error);
    }
  };
}
const text = z.string().trim().min(1).max(200);
const description = z.string().trim().max(5000);
const order = z.number().int().min(0).max(100000);
const day = z.number().int().min(1).max(3);
const slot = z.strictObject({
  title: text,
  view: z.enum(["home", "race"]),
  day,
  timeLabel: text,
  category: text,
  venue: text,
  description,
  sortOrder: order,
  eventId: text.nullable(),
});
dashboardApi.post(
  "/programme",
  action(slot, (data) => prisma.programmeSlot.create({ data })),
);
dashboardApi.patch(
  "/programme/:id",
  action(slot, (data, id) =>
    prisma.programmeSlot.update({ where: { id }, data }),
  ),
);
const game = z.strictObject({
  name: text,
  slug: text.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: description.nullable(),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]),
  individualPoints: order,
  factionPoints: order,
});
dashboardApi.post(
  "/games",
  action(game, (data) => prisma.game.create({ data })),
);
dashboardApi.patch(
  "/games/:id",
  action(game, (data, id) => prisma.game.update({ where: { id }, data })),
);
dashboardApi.patch(
  "/inquiries/:id",
  action(
    z.strictObject({ status: z.enum(["NEW", "IN_PROGRESS", "RESOLVED"]) }),
    (data, id) =>
      prisma.contactInquiry.update({
        where: { id },
        data,
        select: { id: true, status: true },
      }),
  ),
);
dashboardApi.patch(
  "/channels/:id",
  action(
    z.strictObject({
      title: text,
      role: text,
      email: z.email(),
      phone: text,
      location: text,
      color: text,
      sortOrder: order,
    }),
    (data, id) => prisma.contactChannel.update({ where: { id }, data }),
  ),
);
dashboardApi.patch(
  "/topics/:id",
  action(
    z.strictObject({
      label: text,
      icon: z.enum([
        "general",
        "partnership",
        "event",
        "performance",
        "accommodation",
      ]),
      color: text,
      sortOrder: order,
    }),
    (data, id) => prisma.inquiryCategory.update({ where: { id }, data }),
  ),
);
dashboardApi.patch(
  "/events/:id/editorial",
  action(
    z.strictObject({
      shortDescription: description,
      festivalDay: day,
      timeLabel: text,
      rules: z.array(text.max(1000)).max(100),
      teamSize: text,
      registrationLabel: z.enum(["Open", "Closing Soon", "Invite Only"]),
      sortOrder: order,
    }),
    (data, id) => prisma.event.update({ where: { id }, data }),
  ),
);
const nullable = text.nullable();
dashboardApi.patch(
  "/factions/:id/editorial",
  action(
    z.strictObject({
      element: nullable,
      tagline: nullable,
      pointsHighlight: nullable,
      sortOrder: order,
    }),
    (data, id) => prisma.faction.update({ where: { id }, data }),
  ),
);
dashboardApi.patch(
  "/teams/:id/editorial",
  action(
    z.strictObject({
      factionLabel: nullable,
      color: nullable,
      accent: nullable,
      symbol: nullable,
    }),
    (data, id) => prisma.team.update({ where: { id }, data }),
  ),
);
dashboardApi.patch(
  "/members/:id/editorial",
  action(
    z.strictObject({
      alias: nullable,
      character: nullable,
      threat: nullable,
      ability: nullable,
      statusLabel: nullable,
    }),
    (data, id) => prisma.teamMember.update({ where: { id }, data }),
  ),
);
dashboardApi.patch(
  "/sponsors/:id/editorial",
  action(
    z.strictObject({
      category: nullable,
      placeholderView: z.enum(["home", "directory"]).nullable(),
    }),
    (data, id) => prisma.sponsor.update({ where: { id }, data }),
  ),
);
dashboardApi.patch(
  "/merchandise/:id/editorial",
  action(z.strictObject({ tag: nullable }), (data, id) =>
    prisma.merchandise.update({ where: { id }, data }),
  ),
);
dashboardApi.post(
  "/codes",
  action(z.strictObject({ gameId: text }), (data) =>
    prisma.gameAccessQR.create({ data }),
  ),
);
dashboardApi.patch(
  "/codes/:id",
  action(z.strictObject({ isActive: z.boolean() }), (data, id) =>
    prisma.gameAccessQR.update({ where: { id }, data }),
  ),
);
dashboardApi.post(
  "/challenges/:id/resolve",
  action(z.strictObject({}), (_, id) => resolveGameChallenge(id)),
);
dashboardApi.post(
  "/sessions/:id/reject",
  action(z.strictObject({ rejectionReason: text }), async (data, id) => {
    const result = await prisma.gameSession.updateMany({
      where: { id, status: "IN_PROGRESS", challengeId: null },
      data: { ...data, status: "REJECTED" },
    });
    if (!result.count)
      throw new GameServiceError(
        "INVALID_SESSION",
        "Only an open solo session can be rejected.",
        409,
      );
    return result;
  }),
);
dashboardApi.post(
  "/points",
  action(
    z.strictObject({
      ledgerType: z.enum(["INDIVIDUAL", "FACTION"]),
      recipientId: text,
      amount: z
        .number()
        .int()
        .min(-100000)
        .max(100000)
        .refine((n) => n !== 0),
      reason: text,
      key: z.uuid(),
    }),
    async (data, _id, actor) => {
      const recipient =
        data.ledgerType === "INDIVIDUAL"
          ? { userId: data.recipientId }
          : { factionId: data.recipientId };
      const idempotencyKey = "staff:" + actor + ":" + data.key;
      await prisma.pointTransaction.createMany({
        data: [
          {
            ...recipient,
            ledgerType: data.ledgerType,
            transactionType: "ADJUSTMENT",
            amount: data.amount,
            reason: data.reason,
            sourceType: "STAFF_ADJUSTMENT",
            sourceId: actor,
            idempotencyKey,
          },
        ],
        skipDuplicates: true,
      });
      const row = await prisma.pointTransaction.findUniqueOrThrow({
        where: { idempotencyKey },
      });
      if (
        row.amount !== data.amount ||
        row.reason !== data.reason ||
        row.ledgerType !== data.ledgerType ||
        (row.userId ?? row.factionId) !== data.recipientId
      )
        throw new GameServiceError(
          "KEY_REUSED",
          "This reference belongs to another adjustment.",
          409,
        );
      return { id: row.id };
    },
  ),
);
dashboardApi.get("/overview", async (_req, res) => {
  const [openInquiries, publishedEvents, registrations] =
    await prisma.$transaction([
      prisma.contactInquiry.count({ where: { status: { not: "RESOLVED" } } }),
      prisma.event.count({ where: { status: "PUBLISHED" } }),
      prisma.eventRegistration.count(),
    ]);
  res.json({
    success: true,
    data: { openInquiries, publishedEvents, registrations },
  });
});
