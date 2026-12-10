# Public festival site inventory

Paths below are relative to `frontend/`. Each public route comes from `app/<route>/page.tsx`. The homepage lives in `app/page.tsx`.

| Route | Rendered content | Source used by the screen |
| --- | --- | --- |
| `/` | Hero, about, featured events, three days of schedule highlights, game entry, factions, sponsors, gallery | Mounted components in `components/home/`. Hero, about and game entry use component copy. The five collection sections import `lib/data/festivalData.ts`. |
| `/events` | Interactive comic event canvas | `EVENTS_DATA` via `lib/data/index.ts`, passed to SpiderWebEventsCanvas. |
| `/events/[slug]` | Event description, rules, team size, time, venue and registration information | The same event list supplies static route parameters and the slug lookup. Unknown slugs invoke notFound. |
| `/schedule` | Three day tabs and a race circuit with selectable agenda slots | Page-local `schedule` and `tracks` maps. The homepage uses a different schedule. |
| `/merchandise` | Product cards, item dialog and size selection | Page-local `MERCH_ITEMS`. |
| `/sponsors` | Title, powered-by and partner sections | Shared `SPONSORS_DATA`, then a name filter and page-local fallback entries. |
| `/gallery` | Category filters, photos, captions and lightbox | Shared `GALLERY_DATA`. |
| `/team` | Organizing teams and member dossiers | Page-local `TEAMS`, with nested member profiles. |
| `/contact` | Contact channels, location and inquiry form | Page-local `CONTACT_CHANNELS`, `INQUIRY_TYPES`, form state and location markup. |

The shared Navbar and Footer provide navigation and fixed copy. The homepage mounts neither HighlightsSection nor QuestSection. The shared TEAM_DATA and MERCHANDISE_DATA exports are not the collections rendered by the team and merchandise routes.

## Identity, ordering and assets

| Collection | Identity and fields to carry through publication | Ordering and asset behavior |
| --- | --- | --- |
| Events | Preserve fixture ID and unique public slug, title, category, day, time, venue, short and long descriptions, ordered rules, team size and registration label. | Array order selects the first three homepage cards and the first ten comic issues in layoutGenerator.ts. Issue art/themes follow position. The detail poster is an ArtworkPlaceholder. |
| Schedule | Shared entries have string IDs, numeric day, time, title, category, venue and description. The race page groups numeric IDs under day keys. Neither fixture declares an event foreign key. | Keep the two ordered views until slots have explicit reviewed event mappings. Home picks the first Cultural item on days 1 and 2 and Pro-Nite on day 3, with positional fallbacks 0, 5 and 10. RaceTrack loads /tracks/<trackFile>.svg from the day map. |
| Factions | The preview has a name, element, accentBorder, tagline, lore and pointsHighlight. Assign a persistent faction slug before allowing renames. | Array order drives cards. Component styling looks up the display name with a fallback. Points highlight is editorial text. |
| Sponsors | ID, name, tier, description and category. Retain source ID independently of name. | Home takes the first four. The directory suppresses specific placeholder names, falls back when the filtered list is empty and groups by exact tier strings. Its Death Star and R2D2 are page artwork. |
| Gallery | ID, title, category, year, caption, optional imageSrc and imageAlt. | Home takes the first three as text cards. The gallery derives filter buttons from first category occurrence, keeps item order and uses the optional photo in the grid and viewer. |
| Merchandise | String ID, title, tag, formatted price and image. Map decimal price to the displayed rupee string. | Keep MERCH_ITEMS order. All three products currently reference /tshirt-1.png. The Luffy/Zoro illustrations are page decoration. |
| Teams | Team ID, name, faction label, description, color, accent and symbol. Members have numeric ID, name, alias, character, role, threat, ability, status and optional photo. | Preserve team and member array order. Team previews take the first three members. Scope source member IDs to the team and retain photo/initials behavior. |
| Contact | Use channel code and inquiry type value as keys. Channels carry role, title, email, phone, location and badge color. Types have label, icon and color. | Source order drives cards and dropdown options. Persist a type value independently of its label. |

## User actions and their current effects

| Entry point | What happens today | Integration implication |
| --- | --- | --- |
| Contact form on /contact | Submit prevents navigation, shows success for 4.5 seconds and clears name, email, college, category and message. | This is the public write to implement. Store an inquiry and acknowledge its ID before clearing. Preserve the draft on failure. The separate ContactInquiryForm component is outside this route. |
| Event card and detail | Featured links open slug pages. The canvas opens a comic viewer. The detail CTA goes to /contact. | Opening either view or contacting organizers creates no EventRegistration. Keep registration and attendance as distinct backend actions. |
| Merchandise | Choose a product and size. Done closes the dialog and the page gives desk pickup information. | Selection generates no order or payment. Treat this route as a catalog. |
| Schedule | Day and event selectors update local state. Home links include a day query and fragment, while the schedule page initializes on day 1. | Preserve day keys and slot order. Capture the existing deep-link behavior in preview comparisons. |
| Gallery and teams | Filtering, lightbox navigation, opening a team or selecting a member update local UI state. | These actions need published records and stable identities. They require no write endpoint. |
| Game entry | Navbar and home open an informational modal with an unconfigured destination. | Opening it starts no game session and joins no faction. |
| Contact links and sponsor inquiry | Email and telephone links invoke device handlers, location opens Maps, and the sponsor inquiry links to /contact. | Keep these destinations distinct from a submitted inquiry. |

## Admin editing scope

Use Event, EventCategory and EventSchedule for the program. Preserve the public slugs and add mappings for rules, team size, registration labels, day labels and preview ordering. Agree on festival dates and timezone before converting display times into timestamps. Review the two schedule lists side by side before linking slots to events.

Use Faction, Sponsor, Team, TeamMember, GalleryImage and Merchandise for directory content. Map each field above and explicitly model missing editorial fields such as faction lore, team aliases and merchandise tags. Contact channels, inquiry categories and submitted inquiries need storage if staff will manage them. Keep placeholder sponsor entries out of confirmed listings. Gallery captions and photo descriptions can share a value where the imported copy agrees.

Staff can manage registrations and attendance, users and roles, games and challenges, point transactions and announcements as operational records. None of the mapped screens currently renders live standings or announces a recorded attendance. Keep derived rankings under the ledger service. Expose role changes only through the existing superadmin operation.

Keep comic issue themes, track geometry, character illustrations, color classes, motion, placeholders, navigation and fixed section copy in the presentation layer. Store content image references separately. Recheck the catalog against the route tree whenever a public page is added.
