import { prisma } from '../../src/lib/prisma.ts';

const orderBy = [{ sortOrder: 'asc' }, { id: 'asc' }];
const active = { where: { isActive: true }, orderBy };
const published = { where: { isPublished: true }, orderBy };
const shared = 'lib/data/festivalData.ts';

export async function snapshot() {
  const [events, slots, factions, sponsors, gallery, teams, merch, channels, inquiries, version] =
    await prisma.$transaction([
      prisma.event.findMany({ where: { status: 'PUBLISHED', category: { isActive: true } }, include: { category: true }, orderBy }),
      prisma.programmeSlot.findMany({ orderBy }), prisma.faction.findMany(active),
      prisma.sponsor.findMany({ where: { OR: [{ isActive: true }, { placeholderView: { not: null } }] }, orderBy }),
      prisma.galleryImage.findMany(published), prisma.team.findMany({ ...active, include: { members: active } }),
      prisma.merchandise.findMany(published), prisma.contactChannel.findMany({ orderBy }), prisma.inquiryCategory.findMany({ orderBy }),
      prisma.publicContentRevision.findUniqueOrThrow({ where: { singleton: true } }),
    ], { isolationLevel: 'RepeatableRead' });

  const sponsorItem = s => ({ id: s.id, name: s.name, tier: s.tier, category: s.category ?? '', description: s.description ?? '' });
  const slotsFor = view => slots.filter(s => s.view === view).map(s => ({
    id: s.id.replace(new RegExp('^' + view + '-'), ''), title: s.title, category: s.category, day: s.day,
    venue: s.venue, time: s.timeLabel, description: s.description,
  }));
  const race = slotsFor('race');
  const schedule = Object.fromEntries([1, 2, 3].map(day => {
    const rows = race.filter(s => s.day === day);
    if (!rows.length) throw new Error('Race schedule needs at least one slot for day ' + day);
    return [day, rows.map(({ day, id, ...s }, i) => ({ ...s, id: /^\d+$/.test(id) ? Number(id) : i + 1 }))];
  }));
  const files = {
    [shared]: {
      EVENTS_DATA: events.map(e => ({
        id: e.id, slug: e.slug, title: e.title, category: e.category.name, day: 'Day ' + e.festivalDay,
        time: e.timeLabel, venue: e.venue ?? '', shortDescription: e.shortDescription ?? e.description,
        description: e.description, rules: e.rules, teamSize: e.teamSize ?? '', registrationStatus: e.registrationLabel,
      })),
      SCHEDULE_DATA: slotsFor('home'),
      FACTIONS_DATA: factions.map(f => ({ name: f.name, element: f.element ?? '', accentBorder: f.color,
        tagline: f.tagline ?? '', lore: f.description ?? '', pointsHighlight: f.pointsHighlight ?? '' })),
      SPONSORS_DATA: sponsors.filter(s => s.isActive || s.placeholderView === 'home').map(sponsorItem),
      GALLERY_DATA: gallery.map(g => ({ id: g.id, title: g.title, caption: g.description ?? '', category: g.category,
        year: 'Yuvaan ' + g.eventYear, imageSrc: g.imageUrl ?? undefined, imageAlt: g.altText })),
    },
    'app/schedule/page.tsx': { schedule },
    'app/sponsors/page.tsx': {
      hiddenPlaceholderNames: new Set(sponsors.filter(s => !s.isActive && s.placeholderView === 'home').map(s => s.name)),
      sponsorPlaceholders: sponsors.filter(s => !s.isActive && s.placeholderView === 'directory').map(sponsorItem),
    },
    'app/merchandise/page.tsx': { MERCH_ITEMS: merch.map(m => ({ id: m.id, title: m.name, tag: m.tag ?? '',
      price: m.price == null ? '' : '₹' + Number(m.price).toLocaleString('en-IN', { maximumFractionDigits: 2 }), image: m.imageUrl ?? '' })) },
    'app/team/page.tsx': { TEAMS: teams.map(t => ({ id: t.id, name: t.name, faction: t.factionLabel ?? '',
      description: t.description ?? '', color: t.color ?? '', accent: t.accent ?? '', symbol: t.symbol ?? '',
      members: t.members.map((m, i) => ({ id: /^\d+$/.test(m.id.slice(t.id.length + 1)) ? Number(m.id.slice(t.id.length + 1)) : i + 1,
        name: m.name, alias: m.alias ?? '', character: m.character ?? '', role: m.designation, threat: m.threat ?? '',
        ability: m.ability ?? '', status: m.statusLabel ?? '', photo: m.photoUrl ?? undefined })) })) },
    'app/contact/page.tsx': {
      CONTACT_CHANNELS: channels.map(c => ({ code: c.id, role: c.role, title: c.title, email: c.email,
        phone: c.phone, location: c.location, badgeColor: c.color })),
      INQUIRY_TYPES: inquiries.map(c => ({ value: c.id, label: c.label, icon: c.icon, color: c.color })),
    },
  };
  return { files, revision: String(version.revision) };
}
