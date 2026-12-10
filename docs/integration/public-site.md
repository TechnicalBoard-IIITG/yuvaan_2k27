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
