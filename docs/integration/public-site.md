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
