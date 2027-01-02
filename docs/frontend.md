# Frontend (spa/)

Angular 21 with standalone components, signals and `OnPush`. The app is zoneless: `zone.js`
isn't installed, and there are no polyfills. It builds to static files that GitHub Pages
serves.

## Where things go

`spa/src/app/` holds the shell (`app.component.ts`, `app.config.ts`, `app.routes.ts`) and these
folders:

| Folder | Holds |
|---|---|
| `core/` | what the whole app runs on: the header (`update-bar`, `nav-sections.ts`, `page-header.ts`), the back-to-top button, the Christmas theme (`christmas.ts`, `app-snowfall`; [below](#the-christmas-theme)), `url-state.ts`, `page-links.ts` (links into one feature's pages from another's), `DataFileService`, `ObservableCache`, `time-zone-label.ts`, `image-placeholders.ts` |
| `shared/` | building blocks any page may use: the filter dropdown, the role filter, the mobile filter toggle, `app-load-state`, `app-skeleton` with `skeleton.ts` and `_skeleton.scss`, `app-pager` and `pager.ts`, `app-search-suggestions` and `search-suggestions.ts`, `appRowImages` and `row-images.ts`, `app-guild-badge` and `guild-badge.ts`, `fnv1a.ts` (`fnv1a`, `characterHash`: the hash that names a character's file), `app-icon-tips`, `appTapTooltip`, `compact-viewport.ts`, `time-format.ts`, `missing-value.ts`, `score-quality.ts`, `scan-change.ts`, `places.ts`, `_tokens.scss` ([below](#shared-values)), `_mythic-plus-shared.scss`, `explainer-page.scss` |
| `shared/spec-charts/` | the spec and race charts the Mythic+, Raids and Arena statistics share: `spec-popularity.ts`, `spec-performance.ts`, `race-popularity.ts`, `app-race-by-spec`, `app-spec-popularity-chart` (a popularity chart's bars, axis, tooltips and class labels), and `spec-chart.scss`, the chart card's look (frame, header, switches, Reset, the base tooltip) every spec chart lists first in its `styleUrls`. The bars' look is `spec-popularity-chart.component.scss`. The Mythic+ and Raids charts still draw their own bars, so they list it second |
| `shared/tier-list/` | the spec tier lists the Raids and Mythic+ Tier List pages share: `tier-list.ts` (the tiers and how a role's list is built, [scoring.md](scoring.md#spec-tier-lists)), `app-spec-tier-list` (the tables), `app-tier-list-download` and `tier-list-image.ts` (the PNG) |
| `shared/motion/` | the motion directives and their helpers (`motion.ts`, `count-up.ts`, `decode-text.ts`) |
| `game/` | the game's own tables and links: `wow.ts`, `wow-specs.ts`, `class-colors.ts`, `armory.ts`, the class and race icon helpers, and the asset paths in `classIconHelper.ts` (class icons, class crests, spec art) |
| `players/` | the ladder's data, `Players.csv` and `RareAchievements.json`: the `Character` model, `DataSyncService`, `LadderLastUpdatedService`, the rare-achievement service, groups and summaries, the realm, faction and class filter options, and the player test fixture. The Ladder, Achievements and Realm Stats pages read it |
| `features/<area>/` | one folder per menu section (`ladder`, `achievements`, `pvp`, `raids`, `mythic-plus`, `realm-stats`, `hall-of-fame`), plus `character` (a character's overview, [below](#character-profiles)), `guild-analysis` (the unlisted guild pages) and `support`. A feature holds its pages, their pure logic and specs, its child components, its data service and its SCSS partial |

Imports point down, never across:

- A feature never imports from another feature. When a second feature needs something, move
  it down into `shared/`, `game/`, `core/` or `players/`, with its tests.
- Only features import from `players/`.
- `core/`, `shared/` and `game/` never import from `players/` or a feature, and only the shell
  files import the features.

`scripts/app-boundaries.test.js` (part of `npm test`) checks every TypeScript import, lazy
route, `templateUrl`, `styleUrls` entry and SCSS `@use` against these rules.

A file's name says what it is:

| Name | Holds |
|---|---|
| `<name>-page.component.{ts,html,scss}` | a routed page |
| `<name>.component.*` | a child or shared component |
| `<feature>.ts` + `<feature>.spec.ts` | pure logic: types, parsing, ranking, formatting (e.g. `mythic-plus.ts`, `raid-scores.ts`, `arena-games.ts`). A big area splits it by job: the Raids keep the file formats in `raid-logs.types.ts`, decoding in `raid-logs.ts`, scores in `raid-scores.ts`, guild progression in `raid-progression.ts`, a character's kills of a boss over time in `raid-kill-history.ts`, what Talent and Trinket Analytics share in `raid-analytics.ts` (each character's best kill per boss and spec, the top players, the notable-pick and edge thresholds, the spec order and the share formats), talents in `raid-talents.ts`, trinkets in `raid-trinkets.ts` and the log page's member ranking, overhealing and interrupt and dispel counts in `raid-log-members.ts` and display helpers in `raid-display.ts`, with their test fixtures in `raid-logs.fixture.ts` |
| `<feature>-views.ts` | pure functions that turn the logic's results into what a page shows: rows, tiles, labels, insight text (`mythic-plus-views.ts`, `raid-talents-views.ts`) |
| `<name>.directive.ts` | an attribute directive (`app` prefix: `[appReveal]`) |
| `<name>.service.ts` | data loading shared by several pages |
| `<page>.store.ts` | one page's loading and data state: an `@Injectable()` in the page's own `providers` (`LadderPageStore`, `MythicPlusPageStore`). The component re-exposes the signals its template reads (`readonly index = this.store.index;`) |
| `_<area>-shared.scss` | SCSS mixins shared by an area's pages |
| `<page>.motion.scss` | a page's motion, as a second `styleUrls` entry |
| `<component>.phone.scss` | a component's phone and touch rules, moved whole from the end of its stylesheet into the next `styleUrls` entry (before any `.motion.scss`), so the cascade order stays the same |
| `<component>.christmas.scss` | a component's Christmas decorations, as the last `styleUrls` entry ([The Christmas theme](#the-christmas-theme)) |

Outside `app/`: `src/scss/` (`styles.scss`, `_motion.scss`) and `src/assets/`. In the assets,
`spec-art/<class>-<spec>.webp` (`hunter-beast-mastery.webp`, `death-knight-blood.webp`: the names
in lower case, spaces as hyphens, built by `getSpecArtPath`) is the art the raid and Mythic+ Tier List pages show,
one per Legion spec: the images of
TierMaker's [All Class Specs](https://tiermaker.com/create/all-class-specs---world-of-warcraft-17396518-2)
template, resized to 160 px (sharp on high-density screens at the 60 px they show at) and
saved as WebP. `rogue-outlaw` is
the exception, at the owner's request: it's Legion's own Outlaw icon, `inv_sword_30` (the one
`wow-specs.ts` lists), from Blizzard's 56 px copy
(`https://render.worldofwarcraft.com/us/icons/56/inv_sword_30.jpg`). To match the others'
style it was upscaled 4× with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN)'s
`realesrgan-x4plus-anime` model, given 10% more contrast and 25% more colour, then resized like
the rest.

`ap-chest-looters/maw-of-souls.webp` and `eye-of-azshara.webp` are the AP Chest Looters page's
backdrops: the two dungeons' art at 1672 × 941, saved as WebP at quality 85 (about 110 and
130 kB). A CSS background in a lazy page only starts downloading once the page renders, so the
backdrop is as late as its file is large; keep it small. At the page's 3 px blur under its dark
shade, the visual check finds no difference between quality 85 and a lossless copy.

`race-icons/<race>-<gender>.webp` (built by `getRaceIconPath`) are the race portraits, 72 × 72
(sharp on high-density screens at the 16 to 20 px they show at). They are the site's old
18 × 18 GIFs upscaled 4× with UpscalerJS's ESRGAN Thick model (`@upscalerjs/esrgan-thick`),
which kept the faces sharper than bicubic or xBR scaling did, then given the GIFs' rounded
corners back (their transparency, scaled up smoothly) and saved as WebP at quality 90 (2 to
2.6 kB each). No larger copy of these portraits was at hand: the game's icon servers refuse
requests from outside a browser. Real higher-resolution portraits would look better still.
A neutral Pandaren (race 24) has no portrait of its own: `getRaceIconPath` gives it the Alliance
Pandaren's (25), the same face.

`trial-of-valor-the-race-to.webp` is the Race to Trial of Valor banner: 1920 × 552, saved as
WebP at quality 85 (69 kB; the Emerald Nightmare banner is still a 1.2 MB PNG). The company
logos on the Emerald Nightmare banner are a joke the owner wants to keep, not sponsors: leave
them in. The race pages'
boss icons are the game's 36 px icons from `https://legion-static.tauri.hu/images/icons/medium/`
(the Emerald Nightmare Xavius is `achievement_emeraldnightmare_xavius.png` there):
`trial-of-valor/01-odyn.png` and `02-guarm.png` are `achievement_boss_odyn` and
`achievement_boss_guarm`. The server has no Helya icon, so `03-helya.png` is a copy of the
Realm First History page's `realm-first-guild-achievements/helya.png`.

"Download Tier List Image", at the end of each Tier List page's controls row
(`app-tier-list-download`), saves the three lists as one PNG, laid out like the page: DPS across
the top, Heal and Tank side by side below. The PNG is drawn on a `<canvas>` from the lists' data
(`shared/tier-list/tier-list-image.ts`: `imageLayout` places the tables, `renderTierListImage`
draws them), at twice its layout size. It's not a picture of the page, so what is only on the
page (the button, the character count in each list's corner) never shows in it, and the image
has its own header, a heading and character count over each list, and a footer. The page hands
over the header and footer in a `TierListImageInfo`: the kicker, the scope and a coloured tag
(the raid and its difficulty, `raidImageInfo` in `raid-tier-list-image.ts`; the season and its
keys, `mythicPlusImageInfo` in `mythic-plus-tier-list.ts`), the footer's first sentence and the
file name's stem. Every image it draws must be served from the site itself: a picture from
another origin (the `legion-static` icons) taints the canvas, and the export then fails.

Keep components thin. A ranking, filter, count or empty-state message goes into the pure
`<feature>.ts`, where a spec, written first ([testing.md](testing.md)), can pin it down without
a TestBed. When a page's loading has more
to it than one request (several files, retries, recovering from a newer export), it goes into
the page's store. The component keeps the URL, the filters and the event handlers.

## Routing

- Each feature lists its routes in `features/<area>/<area>.routes.ts` (`LADDER_ROUTES`,
  `RAIDS_ROUTES`, …), and `app.routes.ts` spreads them in menu order, then the guild pages,
  then the final `'**'` redirect to the ladder.
- Every page loads lazily through `loadComponent`, except the ladder: it's the home page,
  so it ships in the initial bundle and the first visit needs no extra request. New pages are
  lazy too ([guides/howto-add-page.md](guides/howto-add-page.md)). Importing a page from an
  eager file pulls it, and everything it imports, back into the initial bundle.
- A code deploy renames the page chunks and Pages deletes the old ones, so a tab left open
  across it can't load a page it hasn't opened yet. `reloadOnNewDeploy`
  (`core/new-deploy-reload.ts`, the router's navigation error handler) turns that failed
  navigation into a full load of the same address, which brings in the new deploy. It reloads
  at most once in 30 seconds, so a deploy still going out can't loop it. Data-only deploys
  keep every chunk name.
- `app.config.ts` turns on `withViewTransitions()` and `scrollPositionRestoration: 'enabled'`,
  so **every router navigation, even one that only changes query parameters, runs a full-page
  view transition and scrolls to the top.** Back and Forward return to where the reader was.
  The first navigation is the exception (`skipInitialTransition`): it replaces the
  [boot skeleton](#the-boot-skeleton), and a transition there would fade through an empty page.
- Shared URLs never break. A renamed page keeps a `redirectTo` from its old path (as with
  `guild-realm-firsts` and `50-games-played-arenas`), and a removed page redirects to the page
  it lived under (`mythic-plus/compare` goes to `mythic-plus`). Guild pages are the exception: the GUID
  in the address is the guild's access key, so a new GUID replaces the old address with no
  redirect, and the owner sends the guild its new link.
- Character profiles have their own addresses ([below](#character-profiles)). The old ones,
  `/raid-logs/character/:realm/:name`, `/mythic-plus/character/:realm/:name` and
  `/arena/character/:realm/:name`, redirect to the matching section with their query and
  fragment (`legacyCharacterRedirect`).
- Unlisted routes are unlisted on purpose: a raid's exact full run (`/raid-logs/run/:realm/:id`,
  linked from its final boss log), the guild pages (`<key>-<guid>`), the Rare Items page and its
  New findings page (`<rare items path>/new-findings`, linked only from the Rare Items page), the
  Rare mounts page (`/a1e0d70a-aab3-42da-8aac-d2c3a755d459`, linked from nowhere), and
  the Rated BG Picker (`/rated-bg-picker`, one group's team picker), its How the shuffle works
  page (`/rated-bg-picker/info`) and its Statistics page (`/rated-bg-picker/statistics`), both
  linked only from the picker. Don't add them to the nav; link them only from the flow they
  belong to.
### Character profiles

Every character has one address, `/<name>-<realm>` in lower case (`/xyhop-evermoon`): the
overview. Its sections hang under it: `/xyhop-evermoon/raids`, `/xyhop-evermoon/mythic-plus` and
`/xyhop-evermoon/pvp` (the raid, Mythic+ and arena character pages, which stay in their own
features). `core/page-links.ts` builds and reads them:

- `characterLink(character, section?)` builds the link; `raidCharacterLink`,
  `mythicPlusProfileLink` and `arenaCharacterLink` are its three sections. A name in a table
  links to its own section (a raid table to Raids), never to the overview.
- `characterMatcher(section?)` is the route matcher each feature's route file uses. It matches
  only a first segment whose part after its one hyphen is a known realm slug, so it can't take
  `/stats`, a guild page's `<key>-<guid>` or any other route. Character names can't hold a
  hyphen or a dot. It hands the page `name` (the first letter capitalized, the way the game
  spells names), `realm` (the slug) and `character` (the segment as typed). Capitalizing keeps
  a first letter whose capital isn't one letter: JavaScript makes `ß` into `SS`, and 14
  Mythic+ names start with `ß`. Every lookup ignores case anyway.
- The Mythic+ and arena sections rewrite a segment typed in another case to the lower-case one
  (`characterSegment(member) !== params.get('character')`).
- The nav lights up a section's page for its character section through `characterSection` on
  the page's entry (`raids` on Character Rankings, `mythic-plus` on the Mythic+ Leaderboard,
  `pvp` on Arena). The overview lights up nothing.
- The overview opens with its tabs (Overview, Raids, Mythic+, PvP, the overview's own
  `app-character-tabs` in `features/character/`), which link every section even for a
  character with no records in it. The three section pages have no tabs.
- The overview loads one file: the character's bucket in `assets/data/characters/`
  (`characterSummaryFile(realm, name)`), which `prepare-app.js` writes
  ([data-pipeline.md](data-pipeline.md#what-prepare-appjs-builds)). A 404, or a bucket without
  the character, means no records, not an error. What its cards show:
  [scoring.md](scoring.md#character-overview).

- Pages hosting: GitHub Pages serves `src/404.html` for any unknown path. It redirects to
  `/?p=<path>`, and `index.html` restores the path before Angular starts. Paths that contain a
  dot aren't redirected, so route parameters can't hold dots.
- Google Analytics (gtag.js, no Tag Manager) starts from one inline script in `index.html`. It
  adds the gtag.js tag itself, and only when the browser doesn't report automation
  (`navigator.webdriver`) or headless Chrome (`HeadlessChrome` in the user agent), so scripted
  visits stay out of the reports. Playwright runs count as automated, so the visual and layout
  checks send nothing. `scripts/analytics-tag.test.js` runs that script against a fake browser.
  A bot that hides both signals, or one that posts hits straight to Google, still shows up:
  filter it in the GA reports.

## URL state

The URL holds whatever a shared link should reproduce: filters, the selected tab or
difficulty, the page number. Defaults are left out of it.

- **In-page controls** (filters, switches, tabs, pagers) write the URL without navigating, so
  the reader keeps their scroll position:

  ```ts
  private readonly replaceUrl = injectReplaceUrl();

  private writeUrl(): void {
    this.replaceUrl({ period: this.period() === 'week' ? 'week' : null, … });
  }
  ```

  `injectReplaceUrl()` (`url-state.ts`) writes the page's query parameters with
  `Location.replaceState`; a `null` leaves a parameter out. Pass `{ path }` to also write the
  canonical address (a profile found by a lowercased name), or `{ merge: true }` to keep the
  parameters the page doesn't name. Each page keeps one `writeUrl()` that names every
  parameter it owns. Read parameters with the shared parsers: `parseInteger`, `parsePage`
  (`url-state.ts`), `parseRoleFilter`, `parseClassId` (`wow.ts`), `parseSpecName` (`wow-specs.ts`).
- The ladder's dropdowns, page size and Reset, the Compare and Rare Achievements pages, and the
  Arena page's bracket switch, still write their filters with `router.navigate`, so some
  changes add a history entry and every change scrolls to the top. The ladder's search box
  uses `replaceState` ([below](#the-ladders-search-box)).
- **Real navigation** is only for a change the Back button should undo. For example, on the
  Talent Analytics page, opening a spec's card navigates, while difficulty, boss, role and class
  use `replaceState`. On a spec's page, picking a role or a class, or pressing Reset, navigates
  back to the overview. Trinket Analytics works the same way, with a Spec dropdown beside its
  card: picking a spec there navigates too, and "All specs" goes back to the class's overview.
- The router never sees parameters written with `replaceState`. When you build a link or
  navigation from the current state, spell out every parameter you want kept.
- For the same reason `route.queryParamMap` stays silent when the reader opens the address the
  router last opened, such as the page's own header link after a switch changed the URL. A page
  that its own link should reset reads its parameters through `injectQueryParamMap()`
  (`url-state.ts`), which hands over the route's parameters after every navigation. The ladder,
  Raid Statistics, Tier List, Damage & Healing, Talent Analytics, Trinket Analytics, Trait Analytics, Loot Analytics, Realm Stats, Arena, Arena
  Statistics, Played Since Legion, Season Champions, the Mythic+ Tier List, Fastest Keys and Slowest Keys do this.

The query parameters each page reads:

| Page | Parameters |
|---|---|
| `/` (ladder) | `sort`, `realm`, `faction`, `class`, `pageSize`, `search` |
| `/played-since-legion` | `realm` (`evermoon`, `tauri`, `wod`), `class` (a class id), `q` (a name or guild search), `page` |
| `/compare` | `a`, `b`: `Realm:Name` |
| `/rare-achievements` | `achievement`, `realm`, `class`, `search` |
| Rare Items (unlisted) | `class`, `season` (a season key from `elite-pvp-items.json`: `malevolent`), `item` (a rare item's id) or `weapons` (a season key), `realm` (`evermoon`, `tauri`, `wod`), `page`. `item` and `weapons` replace `season`; a season the class has no pieces in, or an unknown item, is dropped |
| `/arena` | `bracket`: `2v2` (default) or `3v3`; `games`: the minimum rated games for an active player, `50` (default), `45`, `40`, `35` or `30` ([scoring.md](scoring.md#arena-titles)); `class` (a class id); `spec` (a spec name, only with `class`); `page` |
| `/arena/stats` | `bracket`: `2v2` (default) or `3v3`; `rating`: a current-rating floor, `1500`, `1750`, `2000`, `2200` or `2500` (every character by default; [scoring.md](scoring.md#spec-and-race-popularity)); `role` |
| `/<name>-<realm>/pvp` | `bracket`: the bracket that isn't the character's default (the one with more recorded games, [scoring.md](scoring.md#arena-character-page)); `page` (the match history). A name in any case opens the page and is rewritten in lower case |
| `/rated-battleground` | `view`: `players` (default) or `matches`; `page` (the players view); `match` (the matches view: the open match's `matchid`). The matches view always writes `match`, the latest match's too: the latest changes with every sync, so it isn't a default, and a copied address keeps opening the same match. A link that names a match scrolls down to the matches and brings that match's card into view in the strip; an id the archive doesn't have opens the latest match |
| `/rated-bg-picker` (unlisted) | `t`: the whole page in one value (`pickerLink` and `openPickerLink` in `rated-bg-picker-link.ts`), rewritten on every tick, FC mark, dropdown, Ignore role counts toggle, crown, shuffle, Change players and Clear, and left out on a fresh page. It starts with `1` normally or `2` while Ignore role counts is on, then `T` while the teams show or `P` while players are being picked, the Each team melee, ranged and healers as three digits, then 5 characters per player: the player's code (`playerCode`: 4 base64url characters from an FNV-1a hash of their key, `Name-Realm` or `Name-Realm-Spec`, so a code never changes when the list does) and one character whose bits say ticked (1), place (2 and 4 together: first team, second team or bench; while picking, first team marks a person who played the last match), FC (8), back from the bench (16) and has sat out (32). Sat out adds two characters: matches sat out so far and in a row. The players go first team, second team, bench, the rest ticked, then anyone who has sat out and isn't ticked; each team's first is its leader. A value that can't be read says so and is dropped from the address. Older links with `a`, `b` (each team's 10 keys joined by commas) and `leaders` still open, and the address turns them into `t` ([scoring.md](scoring.md#rated-bg-picker-teams)) |
| `/rated-bg-picker/statistics` (unlisted) | `session`: an id from `rated-bg-sessions.json`; absent for the Every session view, which adds up all the sessions. The session buttons use `replaceState`, so switching keeps the scroll position. An unknown id is dropped. |
| `/mythic-plus` | `season` (a season that hasn't started, `legion-s2`: its waiting room; [below](#mythic-seasons)), `view` (`runs`, `players`, `guilds`), `sort` (`best`, `latest` on Runs; `key`, `runs` on Guilds), `affix` (`fortified`, `tyrannical`: the Runs view's week-type switch, left out for All; [scoring.md](scoring.md#mythic)), `period` (`season`, `week`), `dungeon`, `realm`, `class`, `spec`, `role` (the players view's role dropdown: `tank`, `healer`, `dps`, `melee`, `ranged`), `chart` (`performance`; popularity by default), `chartRole` (the spec chart's role), `page`, `character` (`Name-Realm`: the runs view shows only theirs, the players view picks out their row) |
| `/stats` | `realm` (`evermoon`, `tauri`, `wod`; all realms by default), `level` (`100`, `90`, `80`, `all`; 110 by default) |
| `/hall-of-fame` | `season`: a sealed season's id (`legion-s1`); the newest season by default, which the season dropdown leaves out of the URL. An unknown id opens the newest |
| `/mythic-plus/stats` | `season`, `period` |
| `/mythic-plus/tier-list` | `season`, `level` (the minimum key level: `5`, `10` or `15`; every key by default, and any other value reads as every key; [scoring.md](scoring.md#mythic-spec-tier-list)) |
| `/mythic-plus/records` | `dungeon` (the server firsts' filter) |
| `/mythic-plus/fastest`, `/mythic-plus/slowest` | `level` (one key level; every level by default, and a level nobody has finished reads as every level; [scoring.md](scoring.md#fastest-mythic-keys)) |
| `/<name>-<realm>/mythic-plus` | `spec`, `dungeon` (a dungeon id: the Runs dropdown's dungeon, which only filters the run history; an unknown id is dropped), `affixes` (the Runs list's two affix dropdowns: the picked affix names in lower case, first dropdown first, `sanguine,volcanic`; an unknown name is dropped, and so is a second affix that never appeared with the first; [scoring.md](scoring.md#mythic)), `page` (the run history) |
| `/mythic-plus/guild/:realm/:guild` | `season`, `period`, `dungeon`, `class`, `spec`, `role`, `character` |
| a guild page (unlisted) | `role` |
| every `/raid-logs` page | `difficulty`, plus: Guilds `faction`, `realm`, `period` (`week`: the Weekly view, last raid week beside this one), `groups` (`all`: pickup groups too; both in [scoring.md](scoring.md#raid-guild-progression-and-kill-speed)), `page`; Fastest Clears `faction`, `realm`, `groups` (`all`: pickup clears too; [scoring.md](scoring.md#raid-fastest-full-clears)), `page`; Statistics `view`, `role`; Talents `boss`, `role`, `class`, `spec`; Trinkets `boss`, `class`, `spec` (a spec id); Traits `role` (`tank`, `healer`; DPS by default), `spec` (a spec id of that role), and a `difficulty` that defaults to every difficulty rather than the last one picked; Loot `boss`, `type` (a kind of gear: `cloth`, `leather`, `mail`, `plate`, `back`, `neck`, `ring`, `trinket`, `relic`), and a `difficulty` that defaults the same way; Rankings `metric`, `class`, `spec`, `realm`, `q`, `page`; a guild `page` (its kill history); a boss `tab` (`hps`, `fastest`, `latest`; Damage is the default, and the old `ranged` and `melee` open Damage with that role), `role` (on Damage: `tank`, `dps`, `melee`, `ranged`), `class`, `spec`, `realm`, `q`, `page` |
| `/<name>-<realm>/raids` | `difficulty`, `metric`, `compare=class`, `spec` (with `compare=class`: a spec of the character's class the metric ranks), `class` (an earlier character with the name, by class id; [data-pipeline.md](data-pipeline.md#raid-log-files)), `page` (its kill history) |

On the Mythic+ leaderboard and guild ladder, a `spec` counts only when it belongs to the
`class` in the same URL. A `Name-Realm` value splits on its last hyphen: character names can't
hold one. Name searches ignore case and accents (`foldName` in `shared/search-suggestions.ts`,
which `nameMatches` and `memberNameMatches` use: `sosa` finds Sósa), while a picked character
matches name and realm exactly.

Every box that suggests names as you type orders them with `searchByName`
(`shared/search-suggestions.ts`): names that start with the query come first, then names that
contain it, each group in list order, up to a limit.

- On the Mythic+ pages, `searchCharacters` (`mythic-plus-profile.ts`) wraps it. It serves the
  character page's header search (8 suggestions that open the character's page) and its
  search on the "No Mythic+ runs this season" page (20).
- On the Raids Guilds page, `searchGuilds` (`raid-progression.ts`) searches the list as it's
  shown: the difficulty, the period, Guilds or All groups, and the faction and realm filters.
  It leaves the pickup groups out (they have no name) and keeps each guild's rank in that list.
  It suggests 8, and each opens the guild's page on the difficulty shown.

The two searches that open a page, the Mythic+ header search and the Guilds search, are one
shared component, `app-search-suggestions` ([Shared building blocks](#shared-building-blocks)).
The leaderboard, guild ladder, Raids Rankings and boss page searches filter their tables
instead. So does an unlisted guild page's search, which stays out of the URL like its rank and
class filters, and on phones stays visible while the other filters are folded.

### Mythic+ seasons

The Mythic+ leaderboard, Stats, Tier List and guild pages pick their season from a dropdown, with
This week as a separate toggle beside it (`app-mythic-plus-season-switch`; the Tier List has no
This week). `MYTHIC_PLUS_SEASONS`
(`mythic-plus-seasons.ts`) lists every season the site knows, oldest first, by id with the name
it shows ("Season 1 - Patch 7.0.3"). `seasonChoices` lists the exported season, `index.json`'s
`season`, first, then the seasons after it in that list, which haven't started ("Season 2 - Patch
7.1.0"). `seasonName` gives a season the name the list holds for its id, or the exported `name`
when the list doesn't hold it; the dropdown and every Mythic+ heading that names the season
(Stats, Records, Fastest keys, Slowest keys, a character's score, a guild ladder, the leaderboard's spec chart) show that
name, so a rename shows as soon as the site deploys. The exporter's `MythicPlusCatalog.Season`
carries the same name. The exported season is the default and is never written to the URL;
picking an upcoming one writes `?season=legion-s2`, turns This week off and shows
`app-mythic-plus-season-waiting` in place of the page's data. While it shows, the page has
loaded `index.json` only: the dungeon files load when a season with data is picked.

## Loading data

- Every data file loads through `DataFileService` ([data-pipeline.md](data-pipeline.md)):
  - `getJson()` memoizes per session;
  - `fetchJson()` is for large files the caller converts into its own structures;
  - `getText()` loads text files.
- Never add `?v=Date.now()`: that defeats the manifest's caching. A file in a generated folder
  (`assets/data/arena-characters/`) takes its folder's version from the manifest
  ([data-pipeline.md](data-pipeline.md#caching-the-data-manifest)).
- The arena character page loads the character's own file
  (`arenaCharacterFile(realm, name)`), then only the ladder of the bracket it shows. A 404 for
  the character's file means no recorded games, not an error. The Arena table's names link to
  the page (`arenaCharacterLink`, with `?bracket=3v3` from the 3v3 table), and so do the
  partners, opponents and match history on it; the armory link moved to the profile's header.
- Decode large files lazily. The M+ leaderboard's `createRunDecoder` builds views only for the
  visible page, and the ladder starts on the 25,000-row head snapshot.
- An area with several pages loads its files through one service, which decodes each file
  once per session, so moving between its pages reads nothing twice. Services memoize with
  `ObservableCache` (`core/observable-cache.ts`), which forgets a failed load so a retry
  fetches again.
- `MythicPlusDataService` loads the Mythic+ files: `season()` (the index and every dungeon's
  runs) for the stats, records, fastest keys, slowest keys, profile and guild pages; `index()` and
  `dungeonRuns()` for the leaderboard (through `MythicPlusPageStore`), which loads only the
  dungeons its scope shows. The leaderboard, stats and guild pages load the index first and
  no dungeon file while a season that hasn't started is picked ([Mythic+ seasons](#mythic-seasons)). Both leave the invalid runs out
  ([data-pipeline.md](data-pipeline.md#invalid-mythic-runs)), so every ranking and statistic
  skips them without asking; `season()` hands them over apart as `invalidRuns`, for the profile's
  run history and `/mythic-plus/invalid`. Its errors go through `mythicPlusLoadError()` for the message.
  `hasScanChanges()` (`mythic-plus.ts`) says whether an index carries the previous scan's
  changes for every player, and `standingChanges()` turns them into each character's score
  change, rank change and previous rank, worked out once per index, for the movement arrows on
  the leaderboard, guild and profile pages. `index.players` also keeps the rows of characters
  who aren't in this export ([data-pipeline.md](data-pipeline.md#mythic-files)): list
  characters, realms or guilds from `currentPlayers()`.
- `RaidLogsDataService` loads the raid files. `bossKills()` and `difficultyKills()` leave the
  invalid logs out ([data-pipeline.md](data-pipeline.md#invalid-raid-logs)); a list of kills
  that shows them also asks for `invalidBossKills()`. It keeps `lastDifficulty`, so the Raids tabs
  remember the difficulty within a session. A tab opened without `?difficulty=` starts on it,
  else on `defaultDifficulty`, the hardest one with a kill. The header's Raid Statistics, Tier
  List, Damage & Healing, Talent Analytics and Trinket Analytics links carry `?difficulty=mythic`, so those five
  always open on Mythic, unless Mythic has no kill yet.
- Files only some icons or names depend on (raid genders, talent tables and tooltips) fail
  soft: a file that won't load is an empty table, not an error. So does the battleground
  collector's state on Rated Battlegrounds: without it the page shows no changes. A kill the raid index doesn't
  list may be newer than the index this tab loaded, so it's loaded fresh once before the page
  gives up.
- A page that shows results from several areas doesn't load their data: a feature can't import
  another feature's scoring, and the files run to megabytes. The build works the results out with
  the areas' own functions and the page reads one small file, as the Season Champions page does
  ([data-pipeline.md](data-pipeline.md#hall-of-fame)).
- When a control switches which file a page shows (the arena bracket, a boss), drop a response
  for a choice that's no longer current: a quick switch back and forth mustn't let the slower
  file land last.

### The ladder's two stages

The ladder (`LadderPageStore`, `DataSyncService`) starts on the head snapshot, the first 25,000
rows of the achievement-point order, and loads every player only when a view needs them:

- `requiresCompleteLadderDataset` (`ladder-filter-state.ts`): another sort orders players the
  head never selected on, and a realm, faction or class filter re-ranks within its cohort, so
  both need every player. The page size never does: 1,000 rows sit far inside the head.
- `isHeadFirstSearch`: a search on the default ladder shows the head's matches at once. They
  are the first rows of the full answer, so when they fill the page nothing more is loaded.
  Otherwise the page keeps them on screen (`isSearchingAllPlayers`) while the rest loads.
- Until the head can answer a view, the page shows its loading state instead of results that
  would look right and be wrong.
- A deep link straight to a sort or search loads every player in its first request, not the
  head and then the rest.
- A failed full load is retried from "Try again" only, not on every keystroke. It leaves the
  head's rows on screen; only a failure with nothing to show is an error page.
- `DataSyncService` shares one in-flight request between the components that ask on the same
  navigation, and a head response that arrives late never replaces the full set.

### The ladder's search box

One search scans up to the whole ladder and redraws the table, which blocks a phone for
hundreds of milliseconds, so the box ("Name or guild", `AchievementLadderComponent`) doesn't
search on every key:

- It searches `SEARCH_DEBOUNCE_MS` (400 ms) after the last key, longer than the gap between
  keys of someone typing on a phone (about 300 ms), so a name typed at that pace searches once.
  Enter searches at once, and so does emptying the box, which shows the whole ladder again.
  Picking a dropdown, a page size or Reset applies what the box holds at that moment.
- The box keeps its own text (`searchText`); the applied search is `filterState().search`,
  trimmed. A search never writes back into the box, so a space typed before a pause stays, and
  only the address bar, Back, Forward and Reset replace its text.
- The search writes the address with `replaceState`, not `router.navigate`: no history entry,
  no view transition, no jump to the top. A navigation's echo, re-applying the search it carried,
  would overwrite the keys typed while it ran.

## Loading skeletons

Until the data arrives, the reader sees the page's shape, not a blank screen or a spinner. There
are three layers: the boot skeleton until the app starts, the page's skeleton until its data
loads, and a placeholder in each image until it downloads.

### The boot skeleton

- `index.html` holds a static skeleton inside `<app-root>`: a header laid out on the real
  header's grid, at its 1499, 1339, 1023, 960 and 640 px breakpoints, and one of three page shapes. A
  script after the 404 path restore picks the shape from the address and sets `data-boot` on
  `<html>`:
  - `mythic-plus`: a switch, dungeon tiles and a chart, then a toolbar and table above 900 px,
    or cards below;
  - `raids`: the difficulty switch and boss cards;
  - `table`: a toolbar and a table, on every other page.

  CSS shows the sections whose `boot-in-<layout>` class matches.
- It paints with the first chunk of HTML, before any script or stylesheet, so its CSS is
  inline and doesn't rely on `styles.css` (it sets its own `box-sizing`).
- Angular replaces it; nothing removes it by hand. `withEnabledBlockingInitialNavigation()`
  renders the app only once the first page's chunk has loaded, and rendering the root
  component clears `<app-root>`. The first navigation skips its view transition, so the header
  and the page, with its own skeleton, take over in one frame.
- A page whose route resolves its data before it renders (the guild pages) keeps the boot
  skeleton until that data arrives.
- Its colours, sweep, header height, header background, breakpoints and page width copy the app's.
  `scripts/boot-skeleton.test.js` fails when they drift, so change both together.
- It never names an unlisted page's path, since `index.html` is public. The Rare Items and Rare
  mounts pages, which have no header, show the boot header until they render.

### Page skeletons

- `app-load-state` takes `[skeleton]`, a list of blocks, and shows `app-skeleton` instead of the
  spinner while loading. `loadingText` becomes the skeleton's screen-reader status; the shapes
  are `aria-hidden`. Without `[skeleton]` it still shows the spinner.
- A page with its own loading markup uses `<app-skeleton [blocks]="…" label="…" />` directly
  and keeps its own error and empty states.
- The blocks (`SkeletonBlock`, `skeleton.ts`) take a count after a colon, else a default, and
  the compiler checks their names:

  | Block | Draws |
  |---|---|
  | `hero` | a header card: icon, eyebrow, title and a switch |
  | `intro` | a heading and two lines of text |
  | `switch:n` | a row of pills |
  | `tiles:n` | stat tiles, two columns on phones |
  | `icons:n` | picker tiles: one phone row up to 7, two rows above that |
  | `toolbar:n` | filters and a search field |
  | `rows:n` | a table, with two number columns on phones |
  | `cards:n` | cards with an icon, a title and two lines |
  | `chart` | bars falling like a popularity chart, horizontal on phones |

- Static chrome never becomes a skeleton. The back link, the title and the switches that don't
  need data render at once; the skeleton stands in only for what the data fills. When part of
  the page appears before the rest (the boss picker, once the raid index is in), the page
  passes a shorter list from a `computed`, as the boss page and both leaderboards do.
- `bare` drops the frames, for a skeleton inside a card that is already on screen (the spec and
  race charts, the AP chest looters' list).
- A skeleton fills its page, and the page is as wide while it loads as after
  ([page widths](#page-widths)). When its cards would wrap into another number of columns than
  the page has, the page sets `--skeleton-card-width` on `app-skeleton`, as Top gainers does.
- There's no delay before a skeleton shows and no minimum time on screen. Data this session has
  already loaded arrives synchronously (`shareReplay`), so `isLoading` turns back off before
  Angular renders, and a revisit never flashes a skeleton.
- The content replaces the skeleton in one frame, with no fade: there's no entrance animation
  on table rows.

### Image placeholders

- `markSettledImages()` (`core/image-placeholders.ts`, called once by the shell) listens for
  `load` and `error` on the document, in the capture phase, and marks each image that settles
  `data-loaded`. It also watches the document for added images: the `load` event of one the browser
  still has in memory comes a frame too late, so a tab switch would flash the placeholder under
  every icon. Those are marked before the page is drawn. An image that gets another `src` loses the
  mark until the new picture is there.
- A picture shows only once it has downloaded completely. The browser paints it from the top down as
  its bytes arrive, so until `data-loaded` the rule in `styles.scss` moves it out of its box with
  `object-position`, and only the placeholder shows.
- `styles.scss` gives every image without `data-loaded` the skeleton's bone, so an icon still
  downloading shows a shimmering box instead of a hole. Its background is `!important`, so it
  covers the image's own background until the image has loaded. An animation of the image's own
  still wins, because the rule sits in `:where()`.
- A page can still hide the bone, so three things are up to it:
  - No dark box right behind an image. The bone is translucent, and on `$surface-page` it comes
    out as dark as the card around the box. If the box belongs to the loaded look, clear it until
    then: `&:has(> img:not([data-loaded])) { background: none; }`.
  - An image that is faded on purpose (a locked artifact, a spec nobody plays) fades only once it
    has loaded: `img.empty[data-loaded] { opacity: .35; }`.
  - An image has its size before it loads: both sides in CSS, or `width` and `height` attributes
    with the file's own size when CSS leaves the height `auto`. Without them there's no box to
    show, and the page jumps when the image arrives.

  The [layout check](#phone-layout-check) finds all three.
- Only `<img>` gets a placeholder. CSS background images and the images inside the guild badges'
  SVGs don't.

### Icons row by row

The talents and trinkets of a raid log's players and of the boss rankings load from the top row
down. A row's icons appear together, once all of them have downloaded, and never before the row
above. `appRowImages` (`shared/row-images.directive.ts`) goes on the `<tbody>`, and its value
finds the images of a row: `<tbody appRowImages=".icon img">`. The element right around each image
needs the `waiting-image` mixin of `_skeleton.scss`, which `raid-icons` already includes. The
order is worked out in `row-images.ts`.

- An image that waits for its turn has `data-held="waiting"`. It is `display: none`, so the
  browser doesn't download it, and its frame shows the bone. When its turn comes it gets
  `data-held="loading"` and `loading="eager"`, and it keeps its own bone until its row is shown.
- Six images download at once. The icon server speaks HTTP/1.1, so a browser opens six connections
  to it at most, and Chrome picks its own order among the images it has to queue.
- An image starts only when its frame is on the screen or within 600 px below it. A frame in a
  column the page hides never is, so a phone doesn't download the icons of a hidden column and no
  row waits for them.
- An image that hasn't arrived after 10 seconds no longer holds its row back.
- An image the reader has seen since opening the site isn't queued again, so a tab, a filter or a
  page change doesn't put the bones back over icons the browser already has.
- The spec and race icons beside a name load on their own.

### The look

- `_skeleton.scss` holds the colours and the `skeleton-bone` and `skeleton-frame` mixins. The
  bone and its shine are translucent, so bones show on the page background and on cards alike.
- One light band sweeps across every bone at once: the gradient is sized to the viewport,
  `background-attachment: fixed`, and moved by the global `mp-skeleton-sweep` keyframe. Under
  reduced motion the bones stand still.

## Shared building blocks

Reuse these before you build anything new. Making a new shared piece is an architectural
decision (ask first).

| Building block | Use it for |
|---|---|
| `app-update-bar` (`update-bar.component`) | the site header, rendered once by the shell ([below](#the-app-shell-and-the-header-height-contract)). A page sets the timestamp on the right with `setPageHeader()` |
| `nav-sections.ts` | the header's sections and pages, a page's fixed link parameters (`queryParams`), and route matching for deep routes (`includes`, and `characterSection` for a character profile's section, [above](#character-profiles)). A long section is built with `groupedSection()`: its `groups` (Raids has Logs & Rankings, Analytics and Realm First Race) hold the pages, and `pages` stays the flat list in group order, so route matching and page counts read it as before. `findNavLocation` also returns the page's `group` |
| `app-filter-dropdown` + `filter-dropdown.types.ts` | every dropdown filter. The page must list `FilterDropdownCoordinatorService` in its own `providers`, or it fails with NG0201. Pass `widthLabels` (every label it can ever show) to keep the trigger as wide as the longest one, so picking never cuts a name short or moves the toolbar; its container must then size to its content. It has one look: 40 px tall, regular weight, a grey chevron, and a menu that scrolls inside itself past 520 px or the height of the screen. `showIcons` draws each option's `icon` (an image URL) in a small square frame; `roundIcons` makes that frame the round dark badge the role icons sit in |
| `wow.ts` | the game's tables: `CLASS_NAMES`, `CLASSES_BY_NAME` (A–Z), `RACE_NAMES` (the three Pandaren ids all read "Pandaren"), `raceFaction` (0 Alliance, 1 Horde, none for the neutral Pandaren), `REALMS`, `realmSlug` (a realm as it appears in URLs), `realmFromSlug` (the realm a slug names, in any case), `realmName` (the site's name for a realm however the API writes it: `[HU] Tauri WoW Server` reads "Tauri"; show no raw API realm name on a page), the `Realm`, `Role` and `RoleFilter` types, and the role filters' `ROLE_FILTERS`, `ROLE_FILTER_LABELS`, `ROLE_FILTER_ICONS` (the blue shield, green cross and red sword as SVG data URLs; Melee and Ranged DPS use the sword), `parseRoleFilter` (`?role=`), `matchesRoleFilter` and `roleFiltersFor` ([scoring.md](scoring.md#role-filters)). Never copy one of them into a page |
| `FEMALE_COLOR`, `MALE_COLOR`, `majorityGender` (`wow.ts`) | the two gender colours and the gender most of a group has (female on a tie), for a race icon that stands for a group. Realm Stats and the guild pages use them. The colours are close for some colour-blind readers, so keep a gap between the two parts of a bar and write the numbers out |
| `CLASS_FILTER_OPTIONS` (`wow.ts`) | a class dropdown's options: "All classes", then every class A–Z with its icon and colour. Filter it when a page offers fewer classes (the raid leaderboard on Tank or Healer) |
| `REALM_FILTER_OPTIONS`, `parseRealmSlug` (`wow.ts`) | a realm dropdown's options: "All realms", then each realm with its `realmSlug` as the value; `parseRealmSlug` reads `?realm=` back (any case, else `undefined`). The Raids pages and Rare Items use them |
| `wow-specs.ts` | every Legion spec in the game's order with its id, class, role, icon and, for a damage spec, `range` (`melee` or `ranged`) (`LEGION_SPECS`), and `specFor`, `specById`, `specIconFor`, `specRoleFor`, and `specFilterOptions(classId, role?)`, a spec dropdown's options ("All specs", then the class's specs by name with icons, only the role's when one is given) for Mythic+, its guild pages and Arena. `specsForRole`, `classOptionsFor` and `fitClassAndSpecTo` fit a class dropdown and a picked class and spec to a role ([scoring.md](scoring.md#role-filters)). It's apart from `wow.ts` so the ladder, which loads up front, doesn't carry it |
| `app-role-filter` (`role-filter.component`) | every role filter: a dropdown of "All roles", Tank, Healer, DPS, Melee DPS and Ranged DPS, each role with its icon from `ROLE_FILTER_ICONS` (`<app-role-filter dropdownId="raidBossRole" [roles]="damageRoles" [selected]="role()" (selectedChange)="setRole($event)" />`). `roles` narrows the list (a boss's Damage tab, Talent Analytics with a class picked), and `[includeAll]="false"` drops "All roles" where a role is required (the Mythic+ guild page's Roles view). It emits the picked `RoleFilter`, or `undefined` for "All roles"; the page writes it to `?role=` (the Mythic+ spec chart's to `?chartRole=`, since the leaderboard already has a `role`). The page lists `FilterDropdownCoordinatorService` in its `providers`, as for any dropdown. Its trigger is as wide as "Ranged DPS"; on phones give it a row of its own when the dropdowns beside it already share one (the boss page, the Mythic+ leaderboard), and a slot of at least 200 px where it can end a row (the spec charts) |
| `app-mobile-filter-toggle` | folds a page's filters behind one button on phones |
| `injectCompactViewport()` (`compact-viewport.ts`) | a signal that's true on phone-sized screens (`(max-width: 640px)`, or a wider query you pass) |
| `appTapTooltip` | makes a hover tooltip open on tap on touch screens |
| `app-icon-tips` | one fixed tooltip for every talent, trinket or item inside it ([below](#app-icon-tips)) |
| `app-raid-difficulty-switch` | the Raids pages' difficulty switch |
| `app-raid-kill-week` | one raid week of a kill history: its heading (This week / Last week and the dates), its kills and bosses, the fastest full clear linked to its log, and the page's own rows for the week inside it. `@for (week of history().weeks; track week.start) { <app-raid-kill-week [week]="week" [bossCount]="bossCount()">…rows…</app-raid-kill-week> }`, then an `app-pager` on `history().page` and `history().pages`, where `history` is `killWeekPage(killWeeks(rows, row => kill, clears), page, now)` (`raid-kill-weeks.ts`). The page keeps its own row layout: the guild page's kill history lists cards, the character page's a table per week |
| `app-guild-badge` + `guildBadge` (`guild-badge.ts`) | a guild's own little animated badge: deeznuts' hanging nuts, Punishers' skull, Outlaws' hooded rogue, Endless' silver infinity logo, Miracle's green demon head, The Echoes' brushed white E. The first three are drawn as SVG; a badge made from a guild's own logo keeps the image, and any copies of it the badge animates, in `assets/guild-badges/` and shows them with SVG `<image>`s. `@if (guildBadge(guild); as badge) { <app-guild-badge [badge]="badge" /> }`, with `size="heading"` beside a page heading. `guildBadge` takes a guild's name and realm and returns the badge, or `null`. `GUILD_BADGES` lists which guild gets which; a new badge is a new `@case` in the component's template, and every page that shows badges picks it up. Where they show and how they move: [motion-and-rendering.md](motion-and-rendering.md) |
| `app-raid-pickup-icon` | the group icon a pickup group shows in place of a faction square (Guilds and Fastest Clears) |
| `app-raid-spec-output-chart` | one role's horizontal bars on the Damage & Healing page, one per spec ([scoring.md](scoring.md#raid-damage-and-healing-by-spec)). The name and figure sit on the bar in dark or white text, whichever reads on the class colour; on phones they sit above a thin bar |
| `injectDifficultyKills()` | (`raid-difficulty-kills.ts`) the raid index, the picked difficulty with its `?difficulty=` parameter, and that difficulty's kills, with their loading and error states, for a page about one whole difficulty (Tier List, Damage & Healing). The page calls `load()` once |
| `app-raid-talent-icons` | a character's talents as a row of icons, one per tier, from `memberTalents`: `<app-raid-talent-icons [talents]="row.talents" />`. Each icon links to TauriShoot and carries the `data-tip` and `data-tip-spell` an `app-icon-tips` around it reads; a tier with no pick is a dashed empty square, and no talents at all is a grey "-". The icons are 22 px; a page shrinks them with `--raid-icon-size` and their gap with `gap` on the element (the boss rankings on narrow phones, Talent Analytics on phones). The log page's players, the boss rankings and Talent Analytics' builds use it |
| `app-raid-trinket-icons` | a character's trinkets as icons: `<app-raid-trinket-icons [trinkets]="row.member.trinkets" />`. Each icon is framed in its item quality colour, links to the item on TauriShoot, and carries the `data-tip` (the name, in the quality colour) and `data-tip-note` (the item level) an `app-icon-tips` around it reads; no trinkets is a grey "-". It shares its size, `--raid-icon-size`, and its look with `app-raid-talent-icons` (the `raid-icons` mixin). The log page's players and the boss rankings use it |
| `spec-charts/` | `app-race-by-spec` (the most-popular-race boxes); `app-spec-popularity-chart`, which draws a `specPopularity` result: `<app-spec-popularity-chart [popularity]="popularity()" unit="characters" />`. The page around it owns the card, its header, the filters and the empty, loading and error states (Arena Statistics). `specPopularity`, `shareTicks`, `formatShare` and `compareSpecLists` work out a spec popularity chart's numbers and order, and `popularityChart` turns them into gridlines and bars. `spec-performance.ts` does the same for a Performance view: `summarizeSpecScores` averages each spec's best `SPEC_TOP_SCORES` scores and orders the classes, `performanceChart` draws them, and `CHART_VIEWS` / `ChartView` are the Popularity / Performance switch. Both charts return one `SpecChart` shape (gridlines with a `label`, groups and bars with a `valueLabel`), so a chart with both views draws them with one template |
| `tier-list/` | `roleTierList(summary, { role, title, scoreName, rankingsQuery })` turns a role's `summarizeSpecScores` result into its tier list, and `TIER_LIST_ROLES` names the three lists. `<app-spec-tier-list [lists]="tierLists()" link="/mythic-plus" [scope]="scope()" />` draws them: `link` is where a spec's icon goes, with its `rankingsQuery`, and `scope` ends "Not played …" and "No DPS scores were logged …" ("on Mythic", "on keys +10 and higher"). `<app-tier-list-download [lists]="tierLists()" [info]="imageInfo()" [disabled]="…" />` is the "Download Tier List Image" button; its host is `display: contents`, so the button is an item of the page's controls row (the image itself: [Where things go](#where-things-go)) |
| `app-mythic-plus-week-affixes` | this week's affixes with their descriptions (leaderboard and stats page). On phones it shows icons only and its tooltips position against the row around it, which needs `position: relative` |
| `app-mythic-plus-season-switch` | the season dropdown and the This week toggle of the Mythic+ leaderboard, Stats and guild pages ([Mythic+ seasons](#mythic-seasons)): `<app-mythic-plus-season-switch [seasons]="seasons()" [selected]="season()" [week]="period() === 'week'" [weekReady]="!!affixWeek()" (seasonChange)="pickSeason($event)" (weekChange)="setPeriod($event ? 'week' : 'season')" />`. Its host is `display: contents`, so the dropdown and the toggle are items of the page's period bar and wrap with the affixes and links on phones. The toggle is disabled until there is an affix week, and off and disabled for a season that hasn't started; `[weekToggle]="false"` leaves it out (the Tier List). The page lists `FilterDropdownCoordinatorService` in its `providers` |
| `app-mythic-plus-member-links`, `app-mythic-plus-affix-icons`, `app-mythic-plus-role-icon`, `injectRunAge()` (`mythic-plus-run-age.ts`) | the cells of a Mythic+ runs table, shared by the leaderboard's runs list, Fastest keys and Slowest keys: players in class colour, linked, with a spec tooltip (`stacked` puts several tanks or healers under each other); a run's affixes with name tooltips; the tank, healer or DPS sign; "38 d ago", kept up to date every minute. The tooltips' look is the `name-tooltip` mixin |
| `app-mythic-plus-timer-bar` | how much of the timer a Mythic+ run used, green in time and red over it, with marks at the +3 and +2 cutoffs: `<app-mythic-plus-timer-bar [run]="run" />` (a run's details, Fastest keys and Slowest keys). It's `aria-hidden`, so write the time beside it |
| `app-mythic-plus-season-waiting` | what those pages show for a season that hasn't started, in place of their data: the season's name, a queue card whose time in queue counts up every second, and Leave queue, which emits the exported season's id: `<app-mythic-plus-season-waiting [season]="upcoming" [current]="seasons()[0]" (leave)="pickSeason($event)" />` |
| `app-back-to-top-button` | the floating back-to-top button |
| `app-pager` (`pager.component`) | every list split into pages: « First, ‹ Prev, Next ›, Last ». `<app-pager [page]="currentPage()" [pages]="pages()" [count]="(total() \| number) + ' characters'" [scrollTarget]="listSection" (pageChange)="goToPage($event)" />`. With `count`, it shows "Page 3 of 41 · 2,034 characters" after the buttons, and anything inside it (the M+ dungeon timer) sits there too. It emits only a page in range that differs from the current one, and the page writes it to `?page=`. Given a `scrollTarget`, the pager under a list scrolls back to the list's top after a change; give that element a `scroll-margin-top` that clears the header. `pageCount` and `pageSlice` (`pager.ts`) do the page maths. The Mythic+ leaderboard, a Mythic+ character page's runs (25 a page), the Raids Rankings, Guilds and boss pages, a Raids guild or character page's kill history, Arena, Rated Battlegrounds, Played Since Legion and Rare Items use it. The Rare mounts page pages the owners of its one open mount, 50 a page, under the mount's row: which mount is open isn't in the URL (like an opened Mythic+ run's details), so its page isn't either, and opening a mount starts on page 1. On Arena a page that opens inside a title's players repeats that title's heading (`arenaGroupHeadings`). The kill history's pages hold whole raid weeks, so they differ in length: `killWeekPage` (`raid-kill-weeks.ts`) cuts them, not `pageSlice` ([scoring.md](scoring.md#raid-guild-progression-and-kill-speed)). A list that grows in place ("Show 50 more") isn't a pager |
| `app-search-suggestions` (`search-suggestions.component`) | a search box that suggests as you type and opens the page you pick: the Mythic+ character page's header search (inside `app-mythic-plus-character-search`) and the Raids Guilds page's guild search. `<app-search-suggestions label="Find a guild" listLabel="Matching guilds" noMatchText="No guild by that name in this list." [suggestions]="guildSuggestions()" [ready]="pickupsReady()" [(query)]="guildQuery" />`. The page works out the suggestions from `query`, each a `SearchSuggestion` (`search-suggestions.ts`): its link and query parameters, then the row's cells, which are an `icon` image or a `mark` colour square, the `name` (in `color`), a grey `detail`, an optional `#rank`, and the `value` (in `valueColor`). A missing value is `NO_VALUE` with a `noValueLabel` that is read out in its place. Enter opens the top suggestion, Escape empties the box, and so does a pick. It shows `noMatchText` only while `ready` is true, so a list still loading never reads as "no match". The page sizes its host: 300 px in the Mythic+ header; on Guilds, whatever the toolbar row leaves after Weekly (about 170 px at full page width), or the next line when less than 160 px is left; the full row on phones. The list is as wide as the box, or as wide as `--search-suggestions-width` when that's wider, and then grows leftward from the box's right edge: Guilds sets 360 px above the phone breakpoint, so long guild names fit, and 0 on phones |
| `appRowImages` (`row-images.directive`) | shows a table's icons row by row from the top, each row once all its icons have downloaded: `<tbody appRowImages=".icon img">` ([below](#icons-row-by-row)). The log page's players and the boss rankings use it |
| `appBottomBar` (`core/bottom-bar.directive.ts`) | a bar fixed to the bottom of the screen. It publishes its height as `--bottom-bar-height`, so on phones the page end and the back-to-top button stay above it ([below](#the-app-shell-and-the-header-height-contract)) |
| `app-load-state` | a page's loading skeleton and its error box with "Try again": `<app-load-state [loading]="isLoading()" [error]="loadError()" [skeleton]="['tiles:5', 'rows:10']" loadingText="Reading the logs..." (retry)="loadData()" />`. It renders nothing once loaded; content inside it shows in the error box (the character page's difficulty switch). Without `[skeleton]` it shows a spinner. The Mythic+ and Raids pages use it; the older pages and the themed Arena, raid race and Rare Items pages keep their own error boxes and use `app-skeleton` directly |
| `app-skeleton` | the shape of a page while its data loads: `<app-skeleton [blocks]="['rows:12']" label="Loading guild rankings..." />`, `bare` inside a card that is already on screen ([Loading skeletons](#loading-skeletons)) |
| `class-colors.ts` | the one class-colour table: `getClassColor()` in code, `var(--class-<id>)` in SCSS |
| `game/armory.ts` | `getArmoryUrl()` for every armory link |
| `core/time-zone-label.ts` | the "GMT+2"-style label beside local times |
| `mythicPlusProfileLink()`, `raidCharacterLink()`, `raidGuildLink()`, `raidLogLink()`, `raidRunLink()` (`core/page-links.ts`) | the router link to a character's Mythic+ profile or raid character page, a raid guild page, a raid log or a full run, from any page |
| `dateLabel()` (`shared/date-format.ts`), `dateLabel` pipe (`shared/date-label.pipe.ts`) | every date and time on the site ([the format](#one-look)): `{{ kill.killedAt \| dateLabel:'dayTime' }}`, `dateLabel(date, 'date')`. A third argument is the time zone, a name or an offset, instead of the reader's own; `SERVER_TIME_ZONE` (`shared/time-format.ts`) is the server's. `date-format.ts` imports Angular, so a file the build scripts load ([data-pipeline.md](data-pipeline.md#hall-of-fame)) can't import it |
| `NO_VALUE` (`shared/missing-value.ts`), `.no-value` (`scss/styles.scss`) | the sign for a missing value and how it looks ([the rule](#titles-tables-and-controls)) |
| `formatClock()`, `formatDuration()` (`shared/time-format.ts`) | seconds as `29:07` / `1:02:05`, or the fixed-width `00:29:07` |
| `scoreQuality()` (`shared/score-quality.ts`) | a score's item-quality tier against the best score (`artifact` down to `uncommon`), for the `quality-colors` mixin |
| `scoreTiers()`, `evenScoreTiers()`, `scoreColor()` (`shared/score-quality.ts`) | the Mythic+ and raid leaderboard score colours: `scoreTiers(scores)` gives the stops of a list of scores, `evenScoreTiers(scores)` spreads them evenly over a list of any length, from its worst to its best (a guild page's raid scores), `scoreColor(score, tiers)` the blended colour for `[style.color]` ([scoring.md](scoring.md#mythic)) |
| `shared/places.ts` | a leaderboard's rank numbers: `sharedPlaces(ordered, same)` numbers an ordered list from 1, giving an entry that is the `same` as the one above it that entry's place and skipping the places they take (1, 1, 3); `samePlaceBy(value)` makes `same` from the number the leaderboard shows ([scoring.md](scoring.md#shared-places)). Every player and guild leaderboard numbers its rows with it; the build's ladder scripts use `sharedPlaces` and `rankPlaces` in `scripts/player-ranking.js` |
| `shared/scan-change.ts` | changes since the last scan on a leaderboard: `scanChanges(current, previous, key, value, same?)` compares two rankings (each entry's rank is its shared place in its list, by `value` unless `same` says otherwise) and gives each changed entry its ranks climbed, its value change and whether it's new; `signedChange` (`+24`, `−12`), `rankChangeLabel` and `valueChangeLabel` for the marks' titles. The raid leaderboard, Arena and Rated Battlegrounds use it, with the `scan-change-marks` mixin |
| Raids helpers | in `raid-display.ts`: `nameMatches` for name search, `parseBossView` for a boss page's `?tab=` and `?role=`, `FACTION_FILTERS` for a faction dropdown and `?faction=` (`horde`, `alliance`), the links, icon URLs and number formats, `DIFFICULTY_COLORS` and `FACTION_COLORS` for code that draws (the same colours as `$difficulty-colors` and the `faction-marks` mixin in `_raid-logs-shared.scss`, so change both), `guildSuggestion`, a guild's row in the Guilds search, and `characterGuildLink`, the guild page of a character's Players.csv guild, or nothing when that guild has no guild kill on its realm (`guildsWithKills`, matched in any case as the guild page matches), so a pickup raider's guild never opens "This guild has no kills", and `raidRaceIcon`, a raid character's race icon with the gender from `raid-genders.json` when it lists the character (the leaderboard, the log page and the boss page's rankings); in `raid-logs.ts`: `bossesInKillOrder`, the bosses in the order raiders kill them (the Emerald Nightmare race page's order) rather than the Dungeon Journal order of the data files, for any list, picker or row of bosses, numbered by that position ("Boss 2" is Ursoc), and `compareKillOrder`, the same order as a sort comparator, for kills or rows that each carry a boss (the gear twins' kills on Trait analytics). `boss.index` stays the key into the kills (`bossKills[boss.index]`), so reorder what is on screen, never `index.bosses`; `bossShortName` (a boss's `shortName`) for tiles, table cells and other tight spots: the name up to its first comma, or a shorter name from `BOSS_SHORT_NAMES` ("Elerethe", "Dragons"). A long boss name in a new raid gets an entry there |
| Raid races | one page for each raid's race to realm first: `raid-race-page.component` reads its `RaidRace` from the route's `data.race` (colour theme, banner, optional backdrop picture, bosses and their icons, data file, timeline hours, guilds left off the timeline). The settings are in `raid-races.ts`, the timeline and boss-card logic in `raid-race.ts`. The `theme` puts `theme-<name>` on the page's host: `nightmare` is the red of `raid-race-page.component.scss`, and `valor` the gold of Odyn's hall in `raid-race-page.valor.scss`, which only overrides colours under `:host(.theme-valor)` (with its own Replay glow keyframes). A selector there outranks the base file's `:hover`, `.killed` and `.empty` variants, so it restates them too. A new race is an entry in `raid-races.ts`, a route in `raids.routes.ts`, a nav entry, its data file in `angular.json`'s assets and a `visual-pages.ts` entry ([data-pipeline.md](data-pipeline.md#raid-race-files)) |
| `.page-title`, `.page-name` (global, `styles.scss`) | the two kinds of `h1`: the visible name of a character, guild, boss or log, 24 px bold, and a page's own name, hidden from the eye ([Titles, tables and controls](#titles-tables-and-controls)) |
| `.section-title` (global, `styles.scss`) | every section heading (`h2`), 16 px bold |
| `_tables.scss` (forwarded by `_mythic-plus-shared.scss`) | the look every table shares ([Titles, tables and controls](#titles-tables-and-controls)): `data-table($row-height)`, `table-head` (the header cell alone), `table-frame` (the scrolling box with its border), the card mixins `card`, `card-tile` and `class-card` ([Cards](#titles-tables-and-controls)), `$table-head-height`, `$table-row-height`, `$table-row-height-dense`; and the phone rules: `table-scroll`, `phone-columns` (`phone-hidden`, `narrow-phone-hidden`, `phone-only`), `phone-detail-rows`, `fluid-cell`, `fluid-identity`, `truncate`, and `$phone-breakpoint` / `$narrow-phone-breakpoint` ([Tables on phones](#tables-on-phones)) |
| `_mythic-plus-shared.scss` | mixins such as `tooltip-box`, `chart-tooltip` (the spec charts' tooltip, beside its bar), `quality-colors`, `visually-hidden` (and `hidden-visually`, its declarations alone), `motion-safe`, `glide-pill`, `week-bands` (a chart's affix-week bands: the affix icons only, no names, shrinking from 14 to 10 px so a narrow week still fits all three; the Mythic+ score and Runs per day charts), `details-reveal` ([motion](motion-and-rendering.md)), `filter-reset` (every toolbar's `.filter-reset` button, greyed out while there's nothing to reset), `segmented-switch` (every switch of two or more buttons; include it in the switch's own class, and mark the picked button `active`) and `filter-input` (every search and date field in a toolbar). `spotlight-card` takes the card's `::before` and `::after`. `back-link` styles a page's `.back-link` ("‹ Back to …"). `help-link` is the small dark link to a page's rules ("How scores work" on the Mythic+ leaderboard and guild page, "How the shuffle works" in the Rated BG Picker's action bar), and `help-link-icon` the gold "?" disc inside it. `invalid-tag` is the red "Invalid" on a raid kill or Mythic+ run that doesn't count. The Mythic+ Players and Guilds lists share their table and phone cards through `table-frame`, `leaderboard-table($min-width)` (a dense `data-table` with centred cells; the Runs table uses it too), `leaderboard-row`, `leaderboard-cards` (the list), `leaderboard-card` (one card's grid), `leaderboard-card-text` (`.card-body`, `.card-line`, `.card-name`, `.card-realm`), `leaderboard-card-bests` (`.card-bests`, `.card-time`), `best-chip` and `empty-cards`. `week-keys` styles a dungeon cell's Fortified and Tyrannical keys (`.week-pair`, `.week-key`) in both tables. `scan-change-marks($drop-color)` styles the since-the-last-scan marks: `.rank-move` (with `.move-arrow`) beside a rank, `.value-change` beside a value, both green with `.up` and `$drop-color` without, and `.rank-new` (the `new-tag` mixin's gold "new"). The raid leaderboard's drops are grey, the PvP pages' red ([scoring.md](scoring.md#arena-changes-since-the-last-scan)) |
| `_raid-logs-shared.scss` | forwards the M+ mixins, and adds `raid-table($row-height)` (dense by default, `$table-row-height` for two-line rows; with the phone column rules, `phone-fluid` cells and `center` cells, for the leaderboard's columns and the log page's Per second and Item level), `boss-picker($count)` (with `.all-mark`, the number on its All bosses button), `show-more` (the button under a list that opens the rest), `ranking-toolbar`, `difficulty-switch`, `summary-tiles` (a card per number; `summary-tiles-in-card` where they sit inside a header card) and `summary-rows` (the stat tiles as one list, a row per tile with the label left and the value and note right, for phones: the boss and character pages include it inside their phone media query), `clear-links` (the exact-run pill and its separate full-clear leaderboard link), and `change-pill` (a guild's progress change, with `.positive` / `.negative`); `raid-icons`, the talent and trinket icons' look, for a component that draws a row of them; and the look Talent Analytics and Trinket Analytics share: `analytics-controls` (the switch and filters row), `spec-cards` (the overview's spec cards), `spec-header`, `insights` ("What stands out"), `meter`, `meter-share` (a share with its bar, and the Best showing cell), `share-legend`, `share-bars`, `edge-chip` (the green or red top players' difference), `heatmap` (the boss by boss table), `method-note` and `analytics-motion`. `analytics-controls-phone`, `spec-header-phone` and `heatmap-phone` are their phone rules, without a media query, for the page's `.phone.scss` to include inside its own |
| `explainer-page.scss` | the look of a page that explains another page's rules in plain words: How scores work (`/mythic-plus/scoring`) and How the shuffle works (`/rated-bg-picker/info`). The page lists it first in `styleUrls` and its own stylesheet after it, for anything only it draws. It styles the `.explainer-page` main, the `.page-header` (h1 and intro), `.columns` (two from 901 px, one below), each `.panel` (an h2 with a gold `.panel-tag`, gold h3 subheadings), `.lead`, `.facts` (gold-dot bullets, or a `.swatch` colour square in its place), `.example` boxes with `.calc`, `.result`, `.compare` and `.note`, and the `.mini-table` |
| `.tap-area` (global) | an empty span inside a small link that grows its tap target |

`app-filter-bar` and `app-leaderboard-table` belong to the ladder page.

### `app-icon-tips`

- It shows one tooltip for whichever `data-tip` element inside it the mouse is over, or
  keyboard focus is on:
  - the name (`data-tip`), in `data-tip-color` if set;
  - a `data-tip-note` line;
  - for a talent, the element's `data-tip-spell` looked up in the `[spells]` input: its details
    line and description, from `talent-tooltips.json`
    ([data-pipeline.md](data-pipeline.md#talent-tooltips));
  - for an item, its `data-tip-item` looked up in the `[items]` input the same way, with its
    stats in white and its secondary stats in green, from
    `item-tooltips.json` ([data-pipeline.md](data-pipeline.md#item-tooltips)). Loot Analytics
    describes every item it names this way: in the tables, the drop chance grid and What stands
    out.
- Every talent icon on the Raids pages carries `data-tip-spell` (`app-raid-talent-icons` sets
  it on its icons). A page passes its
  `talentTooltips()` signal to `[spells]`; until the file loads, tooltips show the name only.
- A `data-tip-note` with line breaks shows one line each. `[instant]="true"` drops the fade, so the
  tooltip appears at once: the names on Rare Achievements and New rare characters list their
  achievements that way, like the ladder's own name tooltip. They have no `title`, which the
  browser shows only after a delay.
- One element serves every icon, so a table of 25 rows doesn't carry hundreds of hidden
  tooltips.
- It opens under its icon, or over it when there is no room. An element with `data-tip-beside`
  gets it to the right instead when it fits there: a name in a list, so the names under it stay
  readable. `tipPosition` (`icon-tips.ts`) works the place out.
- The tooltip is fixed to the viewport, at z-index 2001 over the header, because the tables it
  sits in scroll sideways and would clip it.
- Touch screens get no tooltip: the icons link to TauriShoot, which describes them in full.
  Screen readers read the links' own labels; the tooltip is hidden from them.
- Its listeners run outside Angular and only touch the tooltip's DOM, so moving the mouse
  across a table runs no change detection.
- A scroll (the page's or the table's own sideways one) closes a mouse tooltip. A keyboard
  focus tooltip follows its icon instead, since focusing the icon is often what scrolled it.

## The app shell and the header-height contract

- `AppComponent` is the shell: the header (`app-update-bar`), the `router-outlet`, the
  back-to-top button and, in the Christmas season, the snow (`app-snowfall`). Pages don't render
  any of them; the header's and the button's hosts are `display: contents`.
- A page shows its timestamp with `setPageHeader()` (`page-header.ts`), called in its
  constructor:

  ```ts
  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited(), label: 'Latest match:' }));
  }
  ```

  `label` defaults to "Last updated:", and the time zone label to the reader's own
  (`getLocalTimeZoneLabel`). Pass `timeZone` and `timeZoneLabel` only for a time that isn't
  local (the guild pages show the scan's own zone). The header shows a timestamp only while
  `lastEdited` is set, and it clears when the page is destroyed.
- Route `data` can switch the shell off for one page: `header: false` (the Rare Items and Rare
  mounts pages have no header) and `backToTop: false` (the guild pages and the AP Chest Looters).
- The header persists across navigation, so it closes its dropdown and drawer on every
  `NavigationStart`.
- The header names the current page from the router's URL, which is `/` until the first
  navigation ends. Before that it reads the browser's address (`Location.path()`), so a deep
  link never shows "Players" for a moment.
- The header is fixed. Its height is `--update-bar-height` (44 px, in `styles.scss`).
- Pages were designed for a 36 px header (30 px at ≤640 px). A `::before` on the routed page's
  host (`app-root > router-outlet + *::before` in `styles.scss`) takes the difference as its
  height, which pushes every page down by the right amount inside its own host, so a page's
  background still starts at the top.
- Sticky elements and `scroll-margin-top` use `var(--update-bar-height)`, never a hardcoded
  pixel value.
- The bottom of the screen has a contract too. On phones an `::after` on the routed page's host
  (`app-root > router-outlet + *::after` in `styles.scss`) ends every page with 72 px plus
  `--bottom-bar-height`, so the last row clears the back-to-top button and any bottom bar.
- A bar fixed to the bottom of the screen takes `appBottomBar`. It sets `--bottom-bar-height` on
  the document to its height plus the gap below it, and removes it when the bar goes. On phones
  the back-to-top button sits that much higher. No page has a bottom bar at the moment; on
  desktop a page with one adds its own bottom padding.
- `.update-bar` has a `view-transition-name`, which makes it a backdrop root: a
  `backdrop-filter` inside the header never blurs the page. Use opaque backgrounds there.
- The bar fits every section's label beside the timestamp, Support and Discord from 961 px up.
  Below 1340 px the timestamp drops "Last updated:", the year and the time zone (`16 Dec, 20:20`),
  and below 1024 px the section links narrow from 14 to 12 px a side. A section's `label` is what
  the bar shows, so a long page name gets a short section label, while the menu button and the
  drawer show the page's own label. Check 961, 1024 and 1339 px after adding a section: the nav
  is centred, so every label added takes half its width from each side.
- At ≤960 px the sections give way to a menu button that opens a `<dialog>` drawer. Support and
  Discord stay in the header at every width, Discord as just its logo from 1499 px down, so a
  phone's bar reads: menu button and page name, the timestamp, Support, the Discord logo. The
  drawer's foot repeats both. The drawer opens with `showModal()`, so it sits in
  the top layer: nothing a page draws covers it, and no ancestor's transform or overflow clips
  it. The page behind it doesn't scroll while it's open.
- A mouse opens a section's dropdown by pointing at it (the click that usually follows keeps it
  open); touch and keyboard toggle it. Tabbing out of a section closes it, and a click
  elsewhere closes it through a document listener.
- A grouped section's dropdown lists its groups, and each group opens its pages in a flyout to
  the right, its first page level with the group. Groups follow the same rules: pointing opens one,
  the click after keeps it, and a tap or Enter toggles it. Only one group is open, and the open
  group closes with the dropdown. When a group is already open, pointing at another switches
  only after the pointer rests there 150 ms (`GROUP_SWITCH_DELAY_MS`), so a diagonal move to
  the flyout's lower pages can cross the other groups without switching. The flyout sits inside
  the section's `<li>`, so moving onto it doesn't count as leaving the section. The group
  holding the current page is gold. The drawer shows the groups as small sub-headings.

## The Christmas theme

From 1 December to 6 January, by the reader's own date, the site dresses for Christmas. It turns
on and off by itself, every year, with no deploy.

- `isChristmasSeason(date)` (`core/christmas.ts`) says whether a date is in the season. Each
  component that decorates reads it once, when it's created, into a `christmas` field, so a tab
  left open across 6 January keeps the theme until it reloads.
- What shows:
  - **Snow** on every page, with or without the header: the shell renders `app-snowfall`. It holds
    `SNOWFLAKE_COUNT` (40) flakes, the first 20 on phones. `snowflakes(count)` places them the
    same way on every visit (a seeded random, and golden-ratio steps across the width, so even the
    first few spread out), and nearer flakes are bigger, brighter and faster. The layer sits at
    z-index 590: over the page, under the header (600), and it never takes a click.
  - **Lights** along the header's bottom edge (`.xmas-lights`), under the header's own content, so
    an open menu covers them.
  - **A tree** with a gold star before "Last updated" above 960 px, and beside the page name in the
    menu button from 960 px down to 360 px. Below 360 px the page name needs the room.
  - **A Santa hat** on both Support buttons, the header's and the drawer's.
  - **The back-to-top button** turns into a red bauble with a gold cap (`.is-bauble`).
- Every decoration is SVG or CSS, never an emoji (the owner finds emoji unprofessional), and is
  `aria-hidden`, so no button's name changes.
- A decoration is an `@if (christmas)` in the component's template, with its styles in
  `<component>.christmas.scss`, so the component's own stylesheet stays under its budget.
- How the snow and the lights move, and what reduced motion does to them:
  [motion-and-rendering.md](motion-and-rendering.md).
- The visual and phone layout checks fix the clock on 22 October, outside the season. The
  `state-christmas-*` entries in `e2e/visual-pages.ts` open pages on Christmas Eve (`date`)
  instead.

## Mobile

Phones come first (see the product rules in [AGENTS.md](../AGENTS.md)).

- Breakpoints in use: 359 px (narrow phones, `$narrow-phone-breakpoint`), 640 px (phones,
  `COMPACT_VIEWPORT_QUERY` / `$phone-breakpoint`), 900 px (M+ lists switch to cards,
  `MYTHIC_PLUS_CARDS_QUERY` / `$cards-breakpoint`, which must stay in step), 960 px (the
  header).
- A global `@media (pointer: coarse)` rule makes form fields 16 px, so iOS doesn't zoom in on
  focus. Don't override it.
- Wrap tooltip `:hover` rules in `@media (hover: hover)`, and add `appTapTooltip` for touch.
  Touch emulation keeps `:hover` on the last tapped element, so a plain `:hover` tooltip
  sticks.
- Tap targets: the dropdown, `filter-reset`, `filter-input` and `segmented-switch` are 40 px
  tall, and on touch screens (`@media (pointer: coarse)`) so is each button of a switch. The
  Mythic+ pages make every other link and button at least 40 px tall there too. A small inline link grows its tap area with
  vertical padding and an equal negative margin, or with a `.tap-area` span, so the line it sits
  on doesn't move. A thin bar (14 px) gets an invisible strip that makes it about 34 px tall.
- A tooltip inside a sideways-scrolling container is clipped by it. Open it beside the bar
  rather than above, or place it against the viewport (`position: fixed`), as the stats page's
  affix-week table and `app-icon-tips` do. Near the middle of a phone-wide chart a tooltip opens
  centred over its column, since beside it would run past the edge.
- Long lists show fewer rows on phones, through `injectCompactViewport()`. The guild page's
  roster and the Top Gainers lists do this, and the M+ lists show 25 cards per page.
- Checking overflow: `npm run test:layout` ([below](#phone-layout-check)). By hand,
  `html, body { overflow-x: clip }` hides page overflow, so measure element rects, not
  `document.scrollWidth`. Some overflow only reproduces with mobile emulation (`isMobile`).
  Look at 768 px too: the check covers 320 to 412, and 641, 768 and 1280 only for entries
  marked `wide`.
- Known traps:
  - An absolutely positioned `.visually-hidden` inside a non-positioned `overflow-x: auto`
    table escapes the clip and widens the mobile layout viewport. Give the scroller
    `position: relative`.
  - A `visibility: hidden` tooltip still widens its scroll area. Use `display: none` on
    phones.
  - A grid column that should shrink needs `minmax(0, 1fr)`, not `1fr`.
  - `text-align: center` doesn't centre text wider than its box: the line starts at the left and
    runs out to the right. An x-axis date label wider than its day column centres with
    `display: flex; justify-content: center`, and the chart keeps room on its right for half a
    label (`$day-label-overhang` on the Runs per day chart), or the last label widens the
    scroll area.
  - A grid with no `fr` column left (an optional item missing, like a teammate's guild)
    stretches its `auto` columns to fill the spare width, pushing icons apart. Give it
    `justify-content: start`.
  - A scrolling container becomes the sticky reference of what's inside it: a table header
    that sticks to the page stops sticking once its table sits in an `overflow-x: auto` box.
  - A card's rank column sized for the top ranks overflows once ranks grow: Mythic+ run ranks
    reach six digits in the newest-first lists. The runs list's cards size the column for the
    widest rank on the page, its commas included (`rankWidth` in `mythic-plus-views.ts`, set as `--rank-width` on
    the list), so every card lines up, and shrink a rank of five or more digits down to the
    roster's .8rem, so the top line's video icon still fits at 320 px. The layout check doesn't
    catch text running into a neighbouring grid cell that doesn't clip, so check a new rank
    column with the largest rank the data has.
    The guild page wraps its roster in one only when the table is wider than its column
    (`isTableOverflowing`).
  - A dropdown in a wrapping row of filters needs a column at least as wide as its menu
    (200 px), or an open menu reaches past its trigger and off the edge (the guild page's
    filters).


### Tables on phones

A table fits the screen at 320–412 px. It never scrolls sideways. The table rules live in
`shared/_tables.scss`; every page reaches them through `_mythic-plus-shared.scss`. Take these
steps in order, and stop when the table fits:

1. **The name gives way.** The cell that names the row (a character, guild or boss) takes the
   width the numbers leave and shortens with an ellipsis: `phone-fluid` on raid tables (the
   `raid-table` mixin), or `@include fluid-cell` in a page's own table. `fluid-identity` adds the
   icon-and-text layout those cells share. The ladder's names carry glow effects an ellipsis
   would clip, so below 360 px the ladder and Rare Achievements shrink their padding and icon
   gaps instead.
2. **Hide what another column already says.** Use `phone-hidden` (≤640 px) or
   `narrow-phone-hidden` (≤359 px) on the `th` and every `td` of the column. Losses go before
   wins and games; item level goes before DPS.
3. **Move the rest under the name.** A `tr.phone-detail-row` after each row
   (`phone-detail-rows` mixin, `colspan` over every column) carries the moved values on one
   line, as the boss rankings do with talents and trinkets. Render the values from one
   `ng-template` or component in both places instead of copying them. When the whole row is a
   button (Rated Battlegrounds), put the line inside the name cell instead. The rows show from
   640 px down; `phone-detail-rows(900px)` shows them from a wider breakpoint, for a table that
   needs them above the phone breakpoint too (below).
4. **Shorten labels.** Pair `<span class="phone-hidden">Shortest</span>` with
   `<span class="phone-only">Min</span>`, or the dungeon's `shortName` in an `<abbr>`. A dense grid
   drops the unit instead: Trait Analytics' grid has nine columns of 27 px at 320 px, too narrow
   for "100%" at 12 px, so phones show "100" and the legend says the numbers are % of the median
   (owner's decision). The Talent and Trinket heatmaps have seven columns and keep their %.

The ladder keeps all twelve columns on a desktop and fits them from 1280 px, with 1,000 rows
shown and room for a scrollbar: cells have 16 px a side from 1680 px, 8 px from 1500 px and 6 px
below that, where the text is also a little smaller and a guild name ends in an ellipsis at
140 px. Every total is centred under its header (owner's decision). The daily change sits
to its right and the rank change, which only the sorted column shows, to its left, both
absolutely positioned, so neither moves the total. They take no width of their own: the
`min-width` of each `th` leaves the room, so raise it when a column's changes grow into the next
one. The sorted column's cells have `is-sorted`: gold marks that column alone, and it is the one
metric phones keep.
Between 641 px and about 1240 px it still scrolls sideways.

Past the phone breakpoint a table still has to fit its box. Most pages cap their column's
width, so a table can scroll sideways on a tablet or a desktop too. The Arena table takes steps 1
and 3 up to 1031 px (the name gives way, the realm and guild move under it, cells keep 8 px a
side) and fits all nine columns with 12 px a side from 1032 px, in the 968 px a narrow page
leaves them. Its entries in `e2e/visual-pages.ts` are marked `wide`, so the layout check covers
those widths ([below](#phone-layout-check)). The raid log page's players table takes steps 1
and 3 up to 1160 px: the name cell gives way (38% of the width from 641 px, so the damage bar
grows with it) and the Talents and Trinkets columns move under the name. The Item level and
Traits columns hide on phones, and so does the Healing tab's Overhealing column, whose number
moves under the healing per second ("36% overheal"). A guild name sets the name cell's width, and
with the longest one in the data (WoD log 295450) the Healing tab, which has one column more than
the others, needs about 1060 px once its bar has shrunk to its 160 px minimum. The
`state-raid-log-long-guild` and `state-raid-log-healing` entries open that log. Its interrupts
and dispels are two small tables side by side, one above the other on phones, that list only the
characters who did some: on most bosses a column for them would be mostly zeros. On narrow phones (≤359 px) the
`character-cell` mixin hides the race icon, so the name keeps room; that covers the log page and
the boss page's rankings. Its `raid-log` entry is marked `wide`. The boss page's kills table
hides its View log column up to 900 px, since the time already links to the log, so its Avg
ilvl and Avg traits columns fit from 641 px. The character page's Kill history table hides its
Traits column below 768 px, where its fixed column widths would push it past the page. Its rankings show the spec icon, race icon, name and realm on one
line and the kill's guild in a Guild column after the kill time. Up to 900 px they hide the Item
level and Guild columns and the name cell gives way (the realm shortens first, then the name),
so Talents and Trinkets still fit beside it from 641 px. Its `raid-logs-boss-fastest` and `raid-logs-boss` (the
damage ranking) entries are marked `wide`.

An unlisted guild page's roster has eleven columns. Its cells have 6 px a side
(`--cell-padding`), and 4 px from 641 to 1000 px, where the "Mythic raid score" header takes two
lines, so the widest roster (953 px, set by the rank
names) fits the 968 px left beside the 220 px class breakdown, and every width from 900 px. Below
that it scrolls inside its box, down to the phone cards. The two widest rosters, Skill Issue and Highly Regarded,
are checked at `DESKTOP_WIDTHS`.

Beside the roster, its breakdown panel has two cards: the members by class, and the women and men
of the whole guild with the members by race under them (`genderSplit`, `countRaces`). A race's bar
is as long as its share of the largest race, split by gender. The filters don't change either card.
The panel is usually taller than the screen, so it scrolls with the page until its bottom shows and
sticks there: its `top` is the smaller of the place under the header and the screen's height minus
`--panel-height`, which the page measures. Up to 1260 px the cards sit side by side under the
roster, and phones fold both behind one button.

The Rated Battlegrounds match scoreboard fits its nine columns from 1280 px and scrolls inside its
own box between 641 px and there. A page whose content holds a wide strip or table sets
`width: 100%; min-width: 0` on its `:host`: `app-root` is a flex row, so without it the strip of
match cards widens the whole page past the screen and cuts off both sides.

A few things scroll sideways by design: charts over time that open at the latest point
(`appScrollToEnd`), a strip of cards you swipe through, and the raid race
timelines. Each one is listed, with its reason, in `SIDEWAYS_BY_DESIGN` (`e2e/visual-pages.ts`).
Adding to that list is a product decision: ask first. An entry marked `phonesOnly` scrolls only
at the phone widths: the Mythic+ stats page's Runs per day chart is a swipe chart on phones (9 px
a day) and fits its card from 641 px, however long the season, with fewer date labels up to
900 px.

Charts follow the same rule. A bar chart with more bars than fit turns into horizontal bars on
phones: the bar's length is the `--bar` custom property, which is the height on desktop and
the width on phones (`spec-charts/spec-popularity-chart.component.scss`, and the Realm Stats distributions in
`stats-column-chart.component.scss`, which on phones also write each count beside its bar
instead of in a tooltip).

Every chart is HTML and CSS; the app carries no chart library. A grid too dense for numbers on
a phone, like the Realm Stats race and class grid, shows only its shading there, and a readout
under it gives the numbers of the square last pointed at or tapped, so it needs no tooltips.

A line chart gives each point an equal grid column and draws only the line in an inline SVG:
a `polyline` in a `0 0 <points> 100` viewBox, stretched with `preserveAspectRatio="none"` and
kept 2 px wide with `vector-effect="non-scaling-stroke"`. The points, labels and tooltips are
HTML placed at the same percentages, so they keep their size. The raid character page's kill
chart (`app-raid-kill-chart`) works this way. The Mythic+ profile's score chart (`scoreChart`)
is simpler still: one line and its shaded area across the card's whole width, a few round
gridlines and dates, and no points, tooltips or sideways scroll. In the kill chart each
column is the link to its kill's log. A mouse gets a tooltip, while a tap opens the log, as the
talent icons do. The same component, with `compact`, draws the small progress line in each boss
row, without links. With `predict`, `killChart` adds one more column for the predicted next kill
([scoring.md](scoring.md)): a hollow dot, a dashed line from the latest kill and a "Next" tick,
with the grid sized by `columns`, not by the number of kills. On phones the tick is just "Next",
without "prediction" under it, which would run into the tick before it. A point's `edge` lines its date
tick up with the chart's first or last column; its `labelEdge` does the same for its value and
PR labels, and with a prediction it is `end` on the latest kill too, so its "under PR" label
grows leftwards instead of running past the chart on a phone. When not every kill gets a date
tick (`PHONE_LABELS` on phones), `labelledColumns` spreads the ticks evenly from the first
kill to the last; with a prediction the "Next" tick takes the last of those slots, so the
latest kill's tick is left out instead of running into it. The full chart also draws the
dotted trend line the prediction sits on; the compact one leaves it out, as 30 px is too short
for two lines. A click anywhere on a boss row opens its chart, as on the Mythic+ runs list:
the `tr` toggles, and the links and the toggle button inside it stop the click from reaching it.

## Styles

- `styles.scss` holds the few global rules: the tokens, the iOS zoom rule, `.tap-area`, the
  class colours, and the styles of item tooltips injected as HTML from TauriShoot
  (`.legendary-tooltip-content`), which component styles can't reach.
- Plain SCSS per component, with no CSS framework.
- A page with another page's whole look lists that page's stylesheet first in its `styleUrls`
  and its own rules after, as the spec charts do with `spec-chart.scss`: Rare Items' New
  findings page lists `rare-items-page.component.scss` first, for the same cards and table.
- Text on a coloured cell keeps 4.5:1 contrast: the talents heatmap's gold and the Realm Stats
  grid's gold stop at about half strength under their white figures.
- Body text is Arial, and no web fonts are loaded.
- Colours, text sizes, spacing and corner radii come from `_tokens.scss`
  ([below](#shared-values)). The other shared values are the motion variables (`_motion.scss`),
  `--update-bar-height`, `--class-<id>` and the skeleton colours (`_skeleton.scss`).
- Budgets (`angular.json`, production): the initial bundle warns at 700 kB and errors at 1 MB;
  a component stylesheet warns at 16 kB and errors at 24 kB. Several page stylesheets are
  close to theirs (`npm run build` lists any over it). Don't add to either. Move a page's
  motion into `<page>.motion.scss`, its phone rules into `<component>.phone.scss` (the ladder
  table, Talent Analytics, Trinket Analytics, the Mythic+ profile and Rated Battlegrounds do), shared rules into a mixin, and anything
  a first visit doesn't need into a lazy route.

### Shared values

`app/shared/_tokens.scss` holds the owner-approved values. They are SCSS variables, so they cost
nothing in the browser. Adding or changing one is an architectural decision.

| Group | Variables | Use |
|---|---|---|
| Surfaces | `$surface-page`, `$surface-card`, `$surface-raised`, `$surface-hover`, `$hairline` | each step sits on the one before it; `$hairline` is every border and divider |
| Text | `$text-primary`, `$text-secondary`, `$text-muted` | names and numbers; labels and notes; realms, times and captions |
| Accent | `$gold`, `$gold-surface` | the selection and the key number; the fill behind a selected item |
| Meaning | `$good`, `$bad`, `$alliance`, `$horde` | gains and losses; the faction colours are fills, not text: they fall under 4.5:1 |
| Type | `$size-xs` 12 px, `$size-sm` 13, `$size-md` 14, `$size-lg` 16, `$size-xl` 20, `$size-2xl` 24, `$size-3xl` 32 | labels and tags; buttons and captions; dropdowns and table rows; body, card names and section headings; figures in a tile or header; page titles and key figures; large figures |
| Weight | `$weight-regular`, `$weight-bold` | Arial has no 500 or 600, and 800 or more draws as Arial Black on Windows. A figure that should stand out more gets a bigger size, not more weight |
| Spacing | `$space-4`, `-8`, `-12`, `-16`, `-20`, `-24`, `-32`, `-48` | padding, margin and gap; a nudge of 1 or 2 px stays a literal |
| Page width | `$page-narrow` 1000 px, `$page-standard` 1240, `$page-wide` 1800 | reading and short tables; every other page; the ladder ([below](#page-widths)) |
| Radius | `$radius-control` 4 px, `$radius-card` 8, `$radius-panel` 12 | buttons, inputs, tags and icons; cards, tables, menus and tooltips; large panels and dialogs |

- A stylesheet that uses `_mythic-plus-shared.scss` or `_raid-logs-shared.scss` already has them;
  any other starts with `@use '../../shared/tokens' as *;`.
- A translucent gold is `rgba($gold, .4)`, not a new colour.
- Class, item quality and faction colours keep their own values, because they carry meaning. A
  colour that isn't in the tokens gets a named variable at the top of its stylesheet.
- `core/`, `shared/` and every page use the tokens, and `scripts/style-tokens.test.js` keeps it
  that way. It skips the drawings (the guild badges and the Christmas theme) and the pages in
  `OWN_LOOK`, and also pins the 4.5:1 contrast of every text colour on every surface.
- A page takes its text sizes, weights, corners and colours from the tokens, and holds no grey of
  its own, not even a named one. Its spacing may still be literal; in `core/` and `shared/` it
  may not. A size that follows its text, such as a symbol's, is in `em`.
- `OWN_LOOK` lists the pages with a look of their own: AP Chest Looters and the raid race pages.
- No page, those included, has grey text darker than `$text-muted`, or text in a translucent
  colour: it falls under 4.5:1. Text that should look quieter than its neighbours gets
  `$weight-regular` or a smaller size. The style test checks each `color`, and leaves out only the
  dungeon names in AP Chest Looters' backdrop. It doesn't see text dimmed with `opacity`.
- Nothing outside `OWN_LOOK` and the guild badges is heavier than `$weight-bold`; the style test
  checks each weight, named ones included. A `<b>` or `<strong>` is `$weight-bold` through a rule
  in `scss/styles.scss`, because the browser's own `bolder` makes one inside bold text 900, which
  Windows draws in Arial Black.
- To replace a literal, pick the token by its role, not by the closest value: a dark grey is a
  surface as a fill, `$hairline` as a border and `$text-muted` as text. A line inside a chart is
  `rgba($text-primary, .25)`, because `$hairline` is too faint there. A green or red that marks
  a gain, a timed key or their opposite is `$good` or `$bad`.
- `_mythic-plus-shared.scss` also names the colours that carry meaning on several pages: item
  quality (`$quality-*`), the week types (`$week-*`) and the roles (`$role-tank`, `$role-healer`,
  `$role-dps`, the same as `ROLE_GLYPHS` in `game/wow.ts`).
- The boot skeleton in `index.html` can't read SCSS, so it repeats the values it needs
  ([above](#the-boot-skeleton)).
- A local `$gold: …` in a stylesheet that uses a shared partial with `as *` reassigns the shared
  variable, the partial's mixins included. Give a page's own colour a name the tokens don't use.

### Page widths

A page is as wide as one of three tokens, so the left edge of the content stays put from page to
page:

| Width | Pages |
|---|---|
| `$page-narrow`, 1000 px | Arena, the arena character page, the character overview, Played since Legion, Damage & healing, Compare, Rare items, New findings, Rare mounts, Addon |
| `$page-standard`, 1240 px | every other page |
| `$page-wide`, 1800 px | the ladder, whose twelve columns need more than 1400 px at their full padding |

- The page's outer element has `width: min($page-standard, 100%)`, `margin: 0 auto` and 16 px of
  padding on each side. The padding is inside the width, so a standard page has 1208 px for its
  content and a narrow one 968. A phone rule may set a smaller side padding, never a width.
- Its `:host` has `width: 100%`. `app-root` is a centred flex row above 768 px, so without it the
  page shrinks to its table, and its edge moves with the data.
- A new page starts as `$page-standard`. Take `$page-narrow` when its widest table has few columns
  and would only gain empty space.
- `scripts/style-tokens.test.js` fails on a width over 800 px that isn't a token and on a page with
  other side padding. It skips `OWN_LOOK` (AP Chest Looters is 820 px, the raid race pages 1800)
  and the Rated Battlegrounds player history, which is a dialog.

### Titles, tables and controls

Every page draws these the same way. `scripts/style-tokens.test.js` fails when a page's `h1`
has neither `page-title` nor `page-name`, when a visible title names the page, when a table header is in capitals, when a page gives a dropdown, Reset
button or switch its own colours, border, text or height, or when a card has a gradient, a fill
that isn't a token, or corners rounder than the shared card's.

- **Title.** No page shows its own name (owner's decision): the menu and the phone top bar already
  do. The name is still an `<h1 class="page-name">`, hidden from the eye, for screen readers and
  search engines. The name of a character, guild, boss or log is the page's content, so it shows:
  `<h1 class="page-title">`, 24 px, in the page's header card. A character's name keeps its class
  colour. The heading that repeats the filters on Talent, Trinket, Trait and Loot Analytics is a hidden
  `page-name` too, and so is the guild's name on the unlisted guild pages (owner's decision). A raid page's hidden name includes the raid (`Raid logs · The Emerald Nightmare`).
- **Section.** A section heading is `<h2 class="section-title">`, 16 px (owner's decision), drawn by
  one rule in `scss/styles.scss`. A page may lay it out (a margin, a tag beside it) but not give it
  a size or colour. A heading inside a section (`h3`) is never larger. The addon page keeps its
  larger headings, because it is a promo page. An `h2` that names a spec or a player, in its
  header card or in a dialog, is a `page-title`.
  On Rated Battlegrounds, Battlegrounds and Rated BG statistics a section has one `h2`, in
  sentence case, with no second label. The match count opens Rated Battlegrounds and doesn't
  come back in a tile, the switch or a heading.
- **Table.** `@include data-table` in the table's rule: a 40 px header in sentence case and 48 px
  rows. Use `data-table($table-row-height-dense)`, 40 px, for one-line rows full of icons or
  numbers. Rows that need more grow: these are lowest heights. Set only `padding-inline` on
  cells, or the heights drift apart again. A page that needs a header cell alone (a sticky header, a
  grid with `role="table"`) uses `table-head`.
- **Column alignment.** The same column is aligned the same way on every page, and a header like
  its cells:

  | Content | Alignment |
  | --- | --- |
  | Names and text: character, guild, realm, spec, boss, dungeon | left |
  | Dates | left |
  | Rows of icons: talents, trinkets, affixes, legendaries | left |
  | Bars, pips and small charts | left |
  | Numbers, ranks and times included | centred (owner's decision) |

  `data-table` does this: cells start on the left, and `num` (or `rank`) on the `th` and every
  `td` centres the column. A page sets no `text-align` of its own for it. The Mythic+
  `leaderboard-table` centres by default, so there the text columns are the ones named. The
  heatmaps, the raid history grid and the Realm Stats race and class grid centre their squares.
  `npm run test:layout` fails on a column that breaks the rule ([below](#phone-layout-check)).
- **Card.** Every card, header, filter bar and panel is `@include card`: `$surface-card`, a
  `$hairline` border and `$radius-card`, with no gradient, wash or shadow. A box inside a card is
  `@include card-tile` (`$surface-raised`, `$radius-control`). A character's or spec's header, and
  a spec's card, is `@include class-card`: the same card with a 2 px line on top in
  `--class-color`, and no glow (owner's decision). Colour on a card says something: a class, a
  role, a win or loss, a warning, the selected item (`$gold-surface`). Hall of Fame, AP Chest
  Looters and the raid race pages keep their own cards. A gradient that
  draws something else (a timer, a chart's grid) is listed in `DRAWN_WITH_A_GRADIENT` in the
  style test.
- **Difficulty dots and legendary icons.** Flat, with no glow: the dot's colour names the
  difficulty, and the legendary icon has an orange border that turns brighter on hover and
  keyboard focus. The style test (`FLAT_ELEMENTS`) fails when a glow comes back.
- **Faction.** `@include faction-rows` in the table's rule, with the faction (`Alliance`, `Horde`)
  as the row's class: neutral rows with a 3 px faction-coloured edge on the left. No row is tinted
  by faction; the style test fails when a page adds a tint.
- **Special names.** On the ladder and Rare Achievements a player with a rare achievement has a
  glowing name, brighter on hover (owner's decision): `@include special-names` draws it, from the
  colours in `$name-tones` (`_tables.scss`). `nameHighlightClasses` (`players/name-highlight.ts`)
  picks the text tone, line and halo when several apply. A new kind goes in those two places, not
  in a selector of its own. Every other name on the ladder has its class colour, without a glow
  (`plainNameColor`, same file).
- **Controls.** `app-filter-dropdown`, `filter-reset`, `segmented-switch`, `filter-input` and
  `app-pager`. A page sets their width and order, nothing else.
- **Labels.** Sentence case for every label, button, table header, menu entry and heading: "Raid
  logs", "All classes". Names keep their capitals (Hall of Fame, Mythic+, Rated BG, an item or a
  boss). No `text-transform: uppercase`.
- **Smallest text.** No text under 12 px (`$size-xs`), chart axes, heatmaps and tooltips
  included. Where 12 px doesn't fit on a phone, show less: a shorter label, fewer columns, or no
  unit. Only symbols may be smaller: stars, sort and movement arrows, the ▲ mark and a name's
  sigil. `scripts/style-tokens.test.js` finds them by the end of their selector (`SYMBOL`), and
  fails on any other size under 12 px and on a font size set in a template. AP Chest Looters and the
  raid race pages are left out.
- **Wording.** A filter that is off reads "All …" ("All realms"), and the same filter has the same
  words on every page. A search box says what it finds, without dots: "Find a character", "Find a
  guild", or "Name or guild" where it searches both, because the longer wording is cut off beside
  the ladder's filters. The layout check doesn't measure placeholders.
- **Numbers.** A thousands separator everywhere, ranks, ratings and page numbers included: the
  `number` pipe in a template, `toLocaleString('en-US')` in code. Without the locale the visitor's
  browser picks the format, and one page shows two. Only IDs, such as a log's number, have none.
  The pipe throws on a value that's already text ("122 characters").
- **Missing value.** One sign, an en dash (`–`), in `$text-muted` and never bold or faded, drawn by
  `.no-value` in `scss/styles.scss`. A template writes `<span class="no-value">–</span>`, and code
  `NO_VALUE` (`shared/missing-value.ts`), which the template marks with
  `[class.no-value]="tile.value === noValue"`. The class goes on a `<span>` of its own inside the
  cell or tile, because the page's rule for the cell itself beats the shared one. Where no column
  header or label says what is missing, the dash is `aria-hidden` behind a `visually-hidden`
  phrase: "No kills", "Not ranked". A key level that may be missing goes through
  `formatKeyLevel()` (`mythic-plus.ts`), so no dash gets a plus. A data file leaves the value empty
  (`null`) and never holds the sign. A minus sign, a range (`2:57–20:03`) and a record (`280–66`)
  aren't missing values. The style test fails on any other sign and on a dash without `no-value`.
- **Dates and times.** Day first, a three-letter month and 24-hour time: `25 Dec`, `25 Dec 2026`,
  `25 Dec, 21:41`, `25 Dec 2026, 21:41`, with `Fri` in front where the weekday matters. Always the
  `dateLabel` pipe in a template and `dateLabel()` in code, with one of the styles in
  `shared/date-format.ts`; `iso` is for a `datetime` attribute. Angular's `date` pipe,
  `toLocaleDateString` and a `DateTimeFormat` of your own are out: without a locale the visitor's
  browser picks the format, and `en-GB` writes "Sept". Leave the year out only for days of the
  live season.

`scripts/style-tokens.test.js` also fails on capitals outside the pages named below, and on a
number formatted without a locale, and on a date written any other way. A file that only reads the
clock with `DateTimeFormat` is in its `READS_THE_CLOCK`.

Hall of Fame, Support and the addon page show a headline, a solid gold `h1` of 32 px (24 on
phones), and Compare a hidden `page-name`. All four are drawn with the shared values:

- no gradient, glow, capitals, wide letter spacing or badge above a title;
- one highlight each: the class-coloured spec cards on Hall of Fame, with a flat gold crown above
  the title (owner's decision), the numbers in gold on Compare, the screenshot on the addon page;
- a gold or class-coloured line on top of a card marks an award or a spec, and a faction-coloured
  one a character's faction;
- the currency icons on Support are the SVG paths in `CURRENCY_ICON_PATHS` (`support.ts`).

`scripts/style-tokens.test.js` fails when decoration comes back to these four, or when any
template holds an emoji. Players' quotes on Support keep theirs, because they live in `support.ts`.

AP Chest Looters keeps its joke look. The raid race pages have no `h1`, because their banner names the race. The
small `.mini-table` on the explainer pages is an example in running text, so its rows stay low.

## Template and test gotchas

- In a template, `x()?.id` evaluates to `null`, not `undefined`. Passed to
  `app-filter-dropdown [selectedValue]`, a `null` leaves the label empty and turns on the
  selected highlight. Bind a `computed` that returns `undefined` instead.
- An "All …" dropdown option has `value: undefined`, so `options.find(o => o.value === filter)`
  matches it while no filter is set. Check for `undefined` first.
- In a TestBed, `location.back()` reaches the router only after
  `router.setUpLocationChangeListener()` and with `provideLocationMocks()`.
- RxJS's `debounceTime` reschedules itself against `Date.now()`, so a spec that drives it with
  fake timers fakes `Date` too (`vi.useFakeTimers({ toFake: [..., 'Date'] })`), or the debounce
  never fires. See `ladder.component.spec.ts`.
- A spec that renders counting numbers (`appCountUp`) stubs `matchMedia` to report reduced
  motion, so the numbers show their final values at once. See
  `mythic-plus-profile-page.component.spec.ts`.
- A link can't hold another link, so a row that opens a character and also links its guild
  isn't one `<a>`. The row is a box whose `(click)` navigates to the character; the name and
  the guild are links that stop the click's propagation; and the row draws the name link's
  focus ring with `:has(.name:focus-visible)`. The M+ records page's "Most runs" list and the
  profile's "Frequent teammates" work this way.

## Checking a change in a real browser

1. `npm run build`.
2. Serve `spa/dist/tauri-achievements/browser` with a static server that serves real files
   first and falls back to `404.html`, as Pages does: `node e2e/serve-dist.mjs` (port 4300).
   `ng serve` resolves app routes first and hides routing problems.
3. Drive it with Playwright. The app is zoneless, so wait a tick (about 150 ms) after a click
   before reading the DOM.

## Visual check

`npm run test:visual` screenshots every page in `e2e/visual-pages.ts` at 360 px (as a phone,
with touch) and at 1280 px, and compares them with your local baseline. Use it for any change
that should look the same: a refactor, a migration, moved styles.

1. On the commit you start from: `npm run build`, then `npm run test:visual:baseline`.
2. After your change: `npm run build`, then `npm run test:visual`. A failure leaves the
   expected, actual and diff images in `e2e/.results/`, and `npx playwright show-report
   e2e/.report` shows them side by side.

To take a baseline from another commit without leaving your branch, build that commit in a
worktree (`git worktree add <dir> main`, then `npm ci` and `npm run build` in `<dir>/spa`)
and point the server at its output: `DIST_DIR=<dir>/spa/dist/tauri-achievements/browser
npm run test:visual:baseline`. Add `-- -g <name>` to capture only some pages.

An entry in `e2e/visual-pages.ts` is a URL, optionally with `clicks` (selectors clicked in
order before the screenshots, for menus, dropdowns and dialogs), `fill` (a selector and the text
typed into it after the clicks, for a search box's suggestions), `only` (one viewport),
`fail` or `hold` (regular expressions for data paths that answer 500, or never answer), which
show a page's error and loading states, `wide` (the layout check also opens it wider than a
phone, [below](#phone-layout-check)), and `date` (an ISO time the clock is fixed at instead of
22 October, for the [Christmas theme](#the-christmas-theme)).

How it stays deterministic:

- The baselines (`e2e/__screenshots__/`) are local and git-ignored: font rendering differs
  between machines, so they're never committed and CI doesn't run the check.
- The data is whatever `spa/src` holds. A data sync between the baseline and the check
  changes the pages, so take both on the same data.
- The clock is fixed (22 Oct 2026, 12:00 UTC, unless the entry gives a `date`), the time zone
  is Europe/Budapest, and the browser reports reduced motion, so counters and reveals show their
  end state, and the snow doesn't fall.
- External images are cached in `e2e/.cache/` on first use, and analytics are blocked.
- Each page is compared in viewport-sized slices, not as one full-page image. Chromium
  sometimes leaves images unpainted in a very tall full-page capture.

To cover a new page or a new URL state, add it to `e2e/visual-pages.ts`.

## Phone layout check

`npm run test:layout` (`e2e/phone.layout.ts`) opens every page in `e2e/visual-pages.ts`, except
the desktop-only states and the error states, as a phone at 320, 360, 390 and 412 px. The
loading states are in, because their skeletons have to fit a phone like any page. It fails on:

- a box that scrolls sideways, unless `SIDEWAYS_BY_DESIGN` lists it (an entry marked
  `phonesOnly` only at 320 to 412 px);
- an element that runs past a box that clips it (cropped icons and text ending in an ellipsis
  pass). For text it measures where the text ends, not the element's own box: a table header
  wider than its fixed-width cell spills past the cell while the cell stays inside the table;
- text cut off without an ellipsis, also when it shares its box with an icon or a dot. Text
  directly inside a flex box never gets an ellipsis, so give it an element of its own;
- a link or button that sits under a bar fixed to the bottom of the screen at the end of the
  page.

Entries marked `wide` are also opened at 641, 768 and 1280 px (`WIDE_WIDTHS`), as a desktop
browser without touch: the first width past the phone breakpoint, a tablet, and the visual
check's desktop. Many pages still scroll sideways at 768 px, so a page is marked `wide` once it
fits there. A page that only fits a desktop lists its widths instead: the ladder and Raids use
`wide: DESKTOP_WIDTHS` (1280, 1366, 1440, 1600 and 1920 px). The check's browser draws no
scrollbar, which takes about 17 px on Windows, so leave that much to spare.

It also opens every menu and flyout of the desktop header at 1280 px and fails on a label cut
short. The menus are `max-content` wide and never narrower than their trigger, so a
longer page name widens its menu without a number to update.

It opens every page with a table at 1280 px as well, and fails when a header and its cells are
aligned differently, or when a column named in `LEFT_COLUMNS` or `CENTRED_COLUMNS`
(`e2e/visual-pages.ts`) isn't aligned that way. Add a new column's header to one of the two, unless
the same word heads a different kind of column on another page (DPS is a number in raids and a
list of players in Mythic+). To run only this: `npm run test:layout -- -g "table columns"`.

It opens every page once more at 360 and 1280 px, apart from the loading and error states, with
every image held back. It fails on an [image placeholder](#image-placeholders) that can't be seen:
less than 8 levels (of 255) brighter than what surrounds the image, or without a size. It also fails
on an image that would show its picture while it downloads. An icon that
[waits for its row](#icons-row-by-row) is measured by its frame. To run only this:
`npm run test:layout -- -g "image placeholders"`.

It needs no baseline, so it gives the same answer on every machine. Run it against
`npm run build`, like the visual check, which shares its page setup (`e2e/page-setup.ts`).
