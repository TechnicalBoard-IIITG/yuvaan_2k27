import { Prisma } from "../../generated/client.js";
import { prisma } from "../../lib/prisma.js";

// The projection is also the search boundary. Never search or return other user columns.
const tables = {
  events: [
    "events",
    "title slug status categoryId description venue startTime endTime registrationDeadline maxParticipants coverImageUrl shortDescription festivalDay timeLabel rules teamSize registrationLabel sortOrder",
  ],
  categories: ["event_categories", "name slug isActive description"],
  schedules: [
    "event_schedules",
    "title eventId startTime endTime description venue sortOrder",
  ],
  programme: [
    "programme_slots",
    "title view day timeLabel category venue description sortOrder eventId",
  ],
  registrations: [
    "event_registrations",
    "eventId userId registeredAt participatedAt",
  ],
  factions: [
    "factions",
    "name slug isActive description color emblemUrl element tagline pointsHighlight sortOrder",
  ],
  sponsors: [
    "sponsors",
    "name tier isActive description slug category logoUrl websiteUrl sortOrder placeholderView",
  ],
  teams: [
    "teams",
    "name slug isActive description logoUrl sortOrder factionLabel color accent symbol",
  ],
  members: [
    "team_members",
    "name designation teamId isActive bio photoUrl sortOrder alias character threat ability statusLabel",
  ],
  gallery: [
    "gallery_images",
    "title category eventYear isPublished description imageUrl altText sortOrder",
  ],
  merchandise: [
    "merchandise",
    "name price availability isPublished slug imageUrl description orderFormUrl sortOrder tag",
  ],
  announcements: [
    "announcements",
    "title category isPublished slug summary content publishedAt expiresAt",
  ],
  inquiries: [
    "contact_inquiries",
    "name email status createdAt college categoryId message",
  ],
  channels: [
    "contact_channels",
    "title email role phone location color sortOrder",
  ],
  topics: ["inquiry_categories", "label icon color sortOrder"],
  users: ["users", "name email role emailVerifiedAt createdAt"],
  games: [
    "games",
    "name slug status individualPoints factionPoints description coverImageUrl",
  ],
  challenges: [
    "game_challenges",
    "gameId status result challengerId opponentId expiresAt",
  ],
  sessions: [
    "game_sessions",
    "gameId status score userId challengeId startedAt expiresAt rejectionReason",
  ],
  points: [
    "point_transactions",
    "ledgerType transactionType amount reason userId factionId sourceType sourceId createdAt",
  ],
  codes: ["game_access_qrs", "publicId gameId isActive expiresAt"],
} as const;

function recordSource(resource: string) {
  if (!Object.hasOwn(tables, resource)) return null;
  const [table, fields] = tables[resource as keyof typeof tables];
  const columns = Prisma.raw(
    ["id", ...fields.split(" ")].map((f) => '"' + f + '"').join(", "),
  );
  return Prisma.sql`(SELECT ${columns} FROM ${Prisma.raw(table)}) AS r`;
}

export async function findDashboardRecord(resource: string, id: string) {
  const source = recordSource(resource);
  if (!source) return null;
  const rows = await prisma.$queryRaw<Record<string, unknown>[]>(
    Prisma.sql`SELECT * FROM ${source} WHERE id::text = ${id}`,
  );
  return rows[0] ?? null;
}

export async function listRecords(
  resource: string,
  search: string,
  page: number,
) {
  const source = recordSource(resource);
  if (!source) return null;
  const condition = search
    ? Prisma.sql`WHERE strpos(lower(to_jsonb(r)::text), lower(${search})) > 0`
    : Prisma.empty;
  const order =
    resource === "inquiries" || resource === "points"
      ? Prisma.sql`"createdAt" DESC, id`
      : Prisma.sql`id`;
  const [rows, counts] = await prisma.$transaction(
    [
      prisma.$queryRaw<Record<string, unknown>[]>(
        Prisma.sql`SELECT * FROM ${source} ${condition} ORDER BY ${order} LIMIT 25 OFFSET ${(page - 1) * 25}`,
      ),
      prisma.$queryRaw<{ total: number }[]>(
        Prisma.sql`SELECT count(*)::int AS total FROM ${source} ${condition}`,
      ),
    ],
    { isolationLevel: "RepeatableRead" },
  );
  return { rows, total: counts[0]?.total ?? 0, page, limit: 25 };
}
