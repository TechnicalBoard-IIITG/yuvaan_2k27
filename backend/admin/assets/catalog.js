const staff = "/admin/dashboard";
const change = (label, method, path, fields = "", options = {}) => ({
  label,
  method,
  path,
  fields: fields.split(" ").filter(Boolean),
  ...options,
});
const create = (path, fields) =>
  change("Create", "POST", path, fields, { collection: true });
const edit = (path, fields, partial = true) =>
  change("Edit details", "PATCH", path, fields, { partial });
const details = (key, fields) =>
  change(
    "Edit public copy",
    "PATCH",
    staff + "/" + key + "/:id/editorial",
    fields,
  );
const toggle = (path, field) => change("Change status", "PATCH", path, field);
const resource = (label, group, columns, ...actions) => ({
  label,
  group,
  columns: columns.split(" "),
  actions,
});
const eventFields =
  "title slug categoryId description venue startTime endTime registrationDeadline maxParticipants coverImageUrl";
const slot =
  "title view day timeLabel category venue description sortOrder eventId";
const agenda = "title description venue startTime endTime sortOrder";
const directory = "name slug description";
const sponsor = directory + " tier logoUrl websiteUrl sortOrder";
const team = directory + " logoUrl sortOrder isActive";
const member = "name designation bio photoUrl sortOrder isActive";
const gallery =
  "title description imageUrl altText category eventYear sortOrder";
const product =
  "name slug description imageUrl price orderFormUrl availability sortOrder";
const news = "title slug summary content category publishedAt expiresAt";
const game = "name slug description status individualPoints factionPoints";
export const catalog = {
  inquiries: resource(
    "Inquiries",
    "Festival desk",
    "name email status createdAt",
    toggle(staff + "/inquiries/:id", "status"),
  ),
  registrations: resource(
    "Registrations",
    "Festival desk",
    "eventId userId registeredAt participatedAt",
    change(
      "Record attendance",
      "PATCH",
      "/event-registrations/:id/attendance",
      "attended",
    ),
  ),
  users: resource(
    "Users",
    "Festival desk",
    "name email role",
    change("Change role", "PATCH", "/admin/users/:id/role", "role", {
      superadmin: true,
    }),
  ),
  events: resource(
    "Events",
    "Programme",
    "title status venue",
    create("/events", eventFields),
    edit("/events/:id", eventFields),
    details(
      "events",
      "shortDescription festivalDay timeLabel rules teamSize registrationLabel sortOrder",
    ),
    toggle("/events/:id/status", "status"),
  ),
  categories: resource(
    "Event categories",
    "Programme",
    "name slug isActive",
    create("/event-categories", directory),
    edit("/event-categories/:id", directory),
    toggle("/event-categories/:id/status", "isActive"),
  ),
  schedules: resource(
    "Event schedules",
    "Programme",
    "title eventId startTime",
    create("/events/:eventId/schedule", "eventId " + agenda),
    edit("/event-schedules/:id", agenda),
  ),
  programme: resource(
    "Public schedule",
    "Programme",
    "title view day timeLabel",
    create(staff + "/programme", slot),
    edit(staff + "/programme/:id", slot, false),
  ),
  sponsors: resource(
    "Sponsors",
    "Directory",
    "name tier isActive",
    create("/sponsors", sponsor),
    edit("/sponsors/:id", sponsor),
    toggle("/sponsors/:id/status", "isActive"),
    details("sponsors", "category placeholderView"),
  ),
  teams: resource(
    "Teams",
    "Directory",
    "name slug isActive",
    create("/teams", team),
    edit("/teams/:id", team),
    details("teams", "factionLabel color accent symbol"),
  ),
  members: resource(
    "Team members",
    "Directory",
    "name designation teamId",
    create("/teams/:teamId/members", "teamId " + member),
    edit("/teams/members/:id", member),
    details("members", "alias character threat ability statusLabel"),
  ),
  gallery: resource(
    "Gallery",
    "Directory",
    "title eventYear isPublished",
    create("/gallery", gallery),
    edit("/gallery/:id", gallery),
    toggle("/gallery/:id/visibility", "isPublished"),
  ),
  merchandise: resource(
    "Merchandise",
    "Directory",
    "name price availability",
    create("/merchandise", product),
    edit("/merchandise/:id", product),
    toggle("/merchandise/:id/visibility", "isPublished"),
    details("merchandise", "tag"),
  ),
  announcements: resource(
    "Announcements",
    "Directory",
    "title category isPublished",
    create("/announcements", news),
    edit("/announcements/:id", news),
    toggle("/announcements/:id/publication", "isPublished"),
  ),
  channels: resource(
    "Contact channels",
    "Directory",
    "title email phone",
    edit(
      staff + "/channels/:id",
      "title role email phone location color sortOrder",
      false,
    ),
  ),
  topics: resource(
    "Inquiry types",
    "Directory",
    "label id sortOrder",
    edit(staff + "/topics/:id", "label icon color sortOrder", false),
  ),
  factions: resource(
    "Factions",
    "Competition",
    "name slug isActive",
    create("/factions", directory + " color emblemUrl"),
    edit("/factions/:id", directory + " color emblemUrl"),
    toggle("/factions/:id/status", "isActive"),
    details("factions", "element tagline pointsHighlight sortOrder"),
  ),
  games: resource(
    "Games",
    "Competition",
    "name slug status",
    create(staff + "/games", game),
    edit(staff + "/games/:id", game, false),
  ),
  codes: resource(
    "Game access codes",
    "Competition",
    "publicId gameId isActive",
    create(staff + "/codes", "gameId"),
    toggle(staff + "/codes/:id", "isActive"),
  ),
  challenges: resource(
    "Challenges",
    "Competition",
    "gameId status result",
    change("Resolve challenge", "POST", staff + "/challenges/:id/resolve"),
  ),
  sessions: resource(
    "Game sessions",
    "Competition",
    "gameId userId status score",
    change(
      "Reject open session",
      "POST",
      staff + "/sessions/:id/reject",
      "rejectionReason",
    ),
  ),
  points: resource(
    "Points ledger",
    "Competition",
    "ledgerType transactionType amount reason",
    change(
      "Adjust points",
      "POST",
      staff + "/points",
      "ledgerType recipientId amount reason",
      { collection: true },
    ),
  ),
  individuals: resource(
    "Individual standings",
    "Competition",
    "rank name points",
  ),
  standings: resource("Faction standings", "Competition", "rank name points"),
};

export function optionsFor(resource, field) {
  const fixed = {
    role: ["USER", "ADMIN"],
    view: ["home", "race"],
    ledgerType: ["INDIVIDUAL", "FACTION"],
    registrationLabel: ["Open", "Closing Soon", "Invite Only"],
    availability: ["AVAILABLE", "SOLD_OUT", "COMING_SOON"],
    placeholderView: ["", "home", "directory"],
    icon: ["general", "event", "performance", "accommodation", "partnership"],
    tier: [
      "Title Sponsor",
      "Powered By",
      "Associate Partner",
      "Media & Beverage Partner",
    ],
  };
  if (field === "status")
    return {
      inquiries: ["NEW", "IN_PROGRESS", "RESOLVED"],
      games: ["DRAFT", "ACTIVE", "INACTIVE"],
      events: ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"],
    }[resource];
  if (field === "category" && resource === "announcements")
    return ["GENERAL", "EVENT", "REGISTRATION", "SCHEDULE", "IMPORTANT"];
  if (field === "category" && resource === "gallery")
    return [
      "Pro-Nites & Concerts",
      "Competitions",
      "Campus Life",
      "Exhibitions",
    ];
  return fixed[field];
}

for (const [key, path] of Object.entries({
  schedules: "/event-schedules/:id",
  sponsors: "/sponsors/:id",
  teams: "/teams/:id",
  members: "/teams/members/:id",
  gallery: "/gallery/:id",
  merchandise: "/merchandise/:id",
  announcements: "/announcements/:id",
}))
  catalog[key].actions.push(change("Delete", "DELETE", path));
