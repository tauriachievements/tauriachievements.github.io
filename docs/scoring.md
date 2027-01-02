# Scoring and ranking rules

Every number the site ranks by follows a rule the owner chose. Some deliberately reproduce
another site's numbers, and players compare them. **Changing any rule here is an architectural
decision: ask first.** When a rule does change, change its tests first and see them fail
([testing.md](testing.md)), then its code and the page that explains it, in the same PR.

## Shared places

The owner's rule of 22 December 2026 (issue #390): **on every player and guild leaderboard,
everyone who shows the same number has the same rank, and the places they take are skipped**
(1, 1, 3), as in sports.

- **Code:** `sharedPlaces` and `samePlaceBy` in `spa/src/app/shared/places.ts`; for the build's
  ladder files, `sharedPlaces` and `rankPlaces` in `spa/scripts/player-ranking.js`.
- **The number** is the one the leaderboard ranks by, as its row shows it:
  - the achievement ladder: the ranking's own value (points, honorable kills, achievements,
    played time to the minute, appearances, item level or mounts);
  - Played Since Legion: the time played to the minute;
  - Guild Rankings: the members counted;
  - the raid leaderboard: the score, which the row shows rounded down;
  - Arena: the column sorted by (the rating by default; the win rate to the tenth of a percent
    the row shows), and only inside one group: an active player never shares a place with one
    under the minimum games;
  - rated battlegrounds: the picked metric, damage and healing in full (the row shortens them
    to "1.2M"), the others to the whole number shown;
  - Mythic+ players: the score; Mythic+ guilds: the order's number (the score, the highest
    key's level or the runs).
- **The rows keep their order.** What used to break a tie (honorable kills, a raid score's
  hidden decimals, the Mythic+ total time, more games) still decides who is listed first among
  the players who share a place, but no longer their rank.
- **Everywhere the rank shows again** uses the same places: the changes since the last scan
  (both rankings are numbered this way, so two players who share a place in both scans don't
  move), the character overview, the Mythic+ profile's rank tiles, the raid character page's
  score tile, the arena character page and the ladder's Compare page.
- **Not shared:** lists of kills and runs keep their own tie rule (the boss rankings, fastest
  kills and clears, Mythic+ runs and dungeon ranks: the earlier or faster first), and so does
  guild raid progression (who got there first). The Rare Achievements count lists ("Most Rank 1
  titles", "Most Gladiator mounts") and the Mythic+ records' Most runs number their
  rows by position.
- **Tests:** `places.spec.ts`, `scan-change.spec.ts`, `scripts/player-ranking.test.js`, and the
  tie cases in the specs of each leaderboard below.

## Achievement ladder

- **Code:** `spa/scripts/player-ranking.js` (`RANKINGS`). It is the one definition. The build
  ranks with it and ships it inside the player snapshot (`k`), so the browser sorts by the same
  rules.
- Each ranking compares numeric fields from highest to lowest: achievement points, then
  honorable kills; or honorable kills, then achievement points; or achievements, played time,
  appearances, item level or mounts, then achievement points and honorable kills.
- A character whose scan has no mount count (-1, shown as a dash) sorts after every character
  with one under Mounts, and has no mounts rank to move from or to.
- What's still tied falls back to the achievement-point order, which ends on the player key
  (`realm::name`). That's only correct because every ranking also compares achievement points
  and honorable kills, and the module asserts this when it loads.
- **The `#` column** (`collectRanked` in `spa/src/app/features/ladder/ladder.service.ts`) is a
  row's place on the ladder being shown: the whole server, or inside the realm, faction or
  class filter when one is on. That's the same group the movement arrows measure
  (`buildCohortRankDeltas`).
  **A search only hides rows. It never renumbers them**, so a character looked up keeps their
  real place, as on the Mythic+ leaderboard. Characters with the same value of the ranking share
  a place ([Shared places](#shared-places)), the tie-breakers above only ordering them; the
  movement arrows and the build's rank changes (`buildRankMap`) compare those places.
- **Tests:** `scripts/player-ranking.test.js`, `ladder.service.spec.ts`.

## Ladder changes and new characters

- **Code:** `spa/scripts/generate-player-snapshot.js`, `spa/scripts/generate-player-history.js`,
  and `buildPreviousCharacterLookup` in `spa/scripts/player-data-utils.js`.
- Changes compare with the most recent earlier scan from another day
  ([data-pipeline.md](data-pipeline.md#what-prepare-appjs-builds)).
- **A row compares only with the same character.** The earlier row with the same realm and
  name counts only when the class is the same and the Level 10 dates agree: the same date, or
  no date earlier and now none or one no older than the day before that scan's commit. The
  ladder scan starts the evening before its commit, so a character can reach level 10 on that
  day after being read. Otherwise the name has changed hands (a rename onto a freed name, or a
  deleted and recreated character), and the row gets no value or rank change and no place on
  Top Gainers. Race, gender and faction can be bought, so they don't count. An earlier scan
  without the Level10Date column compares the class only.
- Played time ranks on whole minutes, in the build and in the browser, so players in the same
  minute tie in both places and the rank changes agree with the ladder.
- An earlier scan that lacks a column (appearances, account-wide achievements, played time,
  mounts) gives no value or rank change for that ranking.
- Top Gainers on appearances skips a character whose earlier count was 0: the data may have
  been missing in that scan, so the first positive count is a baseline, not a one-day gain.
- **A new character** is one whose name and class no earlier scan had (the name ignoring case).
  Realm, race and faction are left out on purpose: transfers and faction changes aren't new.
- **Tests:** `scripts/generate-player-snapshot.test.js`, `scripts/generate-player-history.test.js`,
  `scripts/player-data-utils.test.js`.

## Played Since Legion

- **Code:** `spa/scripts/generate-played-since-legion.js` ranks; `features/ladder/played-since-legion.ts`
  filters and averages for the page.
- A character's played time since launch is its PlayedTime now minus its PlayedTime in the last
  scan committed before the Legion launch (2026-07-15 09:00 server time). That scan is from the
  evening before, so time played on Jul 14 after it counts too.
- The launch scan's row counts only for the same character, by the Top Gainers rule
  ([above](#ladder-changes-and-new-characters)). That scan has no Level10Date column, so it
  compares the class only: a name now on another class is another character.
- A character the launch scan doesn't have counts in full only when it reached level 10 on or
  after that scan's day (UTC). Any other is left out: the ladder found it after launch, so its
  time at launch is unknown (12,720 characters on 2026-11-13), and counting its whole /played
  would put it at the top.
- A character is left out when its time since launch is 0 or less (the name changed hands) or
  more than the time between the two scans.
- A name can pass to an older character of the same class (a rename or a transfer onto it), whose
  whole /played would then count. So the build also reads about one scan a week since launch
  (`selectWeeklyScans`) and leaves a character out (`withoutChangedNames`) when, between two of
  its scans, its played time grew more than the time between their commits plus two days (a scan is
  read before its commit), or when a scan has a Level 10 date more than a day from the current one.
  One day off is the same character: the API's date moves by a day at times. A scan with the name
  on another class, or with less played time than an earlier scan, is someone who held the name for
  a while, and is skipped. A character without a launch row needs no check: it was made after
  launch. On 2026-12-26 this left out 11 of the top 1,000, six of them in the top seven.
- What the check can't see: a new holder whose extra time fits in the time between two scans and
  whose Level 10 date no scan contradicts. The old name isn't looked up, so a left-out character
  isn't listed with its real time.
- Most time first, then the player key (`realm::name`). The same time to the minute, as the page
  shows it, shares a place ([Shared places](#shared-places)). The file keeps the top 1,000.
- A realm or class filter numbers the characters again inside it; a name or guild search only
  hides rows (case and accents ignored), as on the ladder.
- Per day is the played time over the days from the launch to the current scan, fractions of a
  day included, for every character, those made after launch too.
- Each character counts on its own: the API doesn't link characters to accounts. /played counts
  time logged in, AFK included.
- **Tests:** `scripts/generate-played-since-legion.test.js`, `scripts/load-player-snapshots.test.js`
  (`selectLastScanBefore`, `selectWeeklyScans`), `scripts/player-data-utils.test.js`
  (`parsePlayersNamed`), `played-since-legion.spec.ts`.

## Realm Stats

- **Code:** `spa/scripts/compute-server-stats.js` counts; `features/realm-stats/realm-stats-views.ts`
  turns the counts into what the page shows.
- Every number counts only the characters the realm and level filters pick. A guild's size is how
  many of those characters it holds (guild and realm together name a guild).
- A value falls in the highest bucket whose lower bound it reaches (bounds inclusive).
- Factions list Horde, Alliance and Neutral in that order, then anything else. A class's faction
  balance leaves Neutral out.
- Gender 1 is female. A race's icon shows the gender at least half of its characters play,
  female on a tie.
- An item level of 0 means unknown and is left out of the item level average, median and chart.
  The item level buckets adapt to the filter: they start at the round step below the lowest
  tenth of the characters, the step is the smallest of 1, 2, 5, 10, 20, 25, 50 and 100 that
  fits the rest of the spread into about twelve bars, and everyone under the first step shares
  one "<" bucket.
- The character age chart counts the year (UTC) of the Level 10 achievement. A character
  without one is left out; the years between the first and the last are all shown, empty or not.
- A distribution's gold bar is the bucket where the running count reaches half the characters.
- Most played pairings: count, then race id, then class id. Rarest pairings: the fewest
  characters first, leaving out any pair already in the most played ten.
- The race and class grid shades each square by the square root of its value over the
  strongest square of the mode (count, share of the class, share of the race), so small pairs
  still show.
- The item level class averages draw their bars from a baseline below the lowest class, the
  lowest average minus the spread (at least 10), rounded down to a multiple of 10, and the page
  says where it starts. Played time and points start at zero.
- Split bars (faction, female share) show whole percentages, the second being 100 minus the
  first, so the two always add up.
- **Tests:** `scripts/compute-server-stats.test.js`, `realm-stats-views.spec.ts`.

## Rare Achievements

- **Code:** `rankMatchingCharacters` in
  `spa/src/app/features/achievements/rare-achievement-matches.ts`.
- Heroic: Nefarian and Heroic: Maloriak count as rare only for a character who earned both on
  3 May 2015. The character scan applies this (`RareScanCatalog.RareAchievementDateRequirements`,
  through `CharacterScanner`).
- One achievement: newest first. A group ("All Gladiator titles", "All Gladiator mounts", "All
  Rated BG titles") lists each character once, dated by their latest achievement in
  the group.
- "Most Rank 1 titles" and "Most Gladiator mounts" rank by the count in the rare
  achievement summary, then newest first. A character without a count isn't listed.
- An achievement without a date comes after every dated one; ties go to realm, then name.
- The side comes from the race: Alliance races are Alliance, everything else reads Horde.
- The search matches the name or the guild, ignoring case (not accents).
- **Tests:** `rare-achievement-matches.spec.ts`.

## Rare Items

- **Code:** `findOwners`, `eliteSeasonOptions` and `otherItemOptions` in
  `spa/src/app/features/achievements/rare-items.ts`; the items come from `elite-pvp-items.json`
  and `rare-items.txt` ([data-pipeline.md](data-pipeline.md#elite-pvp-items)).
- An elite piece in an armour slot (head, shoulders, chest, hands, legs, waist, feet, wrists,
  back) is a set piece; every other elite piece (weapons, shields, off-hands) is a season's
  elite weapons, whatever classes it names.
- The class and realm filters pick characters by their own class and realm, for every list.
  Owners of a class's elite pieces have always been that class (observed, [tauri-api.md](tauri-api.md#characters-and-guilds)).
- The set pieces list everyone with at least one piece of the picked season (any season by
  default). The season list offers only the seasons with a set piece for the picked class:
  Season 9 to Legion Season 7, Legion only for Demon Hunters.
- "Other items" lists the rare items of `RareItems.json` that aren't elite pieces, in the
  file's order, then each season's elite weapons (Seasons 6 to Warlords Season 3). Picking one
  replaces the season.
- A piece counts once, however many of its item ids a character has (Legion's two per piece).
  Two different pieces in one slot (Cata and MoP boots of two stat kinds) count as two.
- Order: most pieces first, then name, then realm. The detail line under a name gives the
  seasons and their counts when no season is picked, the slots in a season, the weapons for
  elite weapons, and nothing for a single rare item, whose list has no Pieces column.
- **Tests:** `rare-items.spec.ts`.

## Rare item findings

- **Code:** `findingScans` in `spa/src/app/features/achievements/rare-item-findings.ts`. What
  counts as a finding is AchievementLadder's `RareItemFindings`
  ([data-pipeline.md](data-pipeline.md#rare-item-findings)).
- The page shows the last 7 scans, newest first, each with what it found. In a scan, new
  characters ("New") come first, then owners who collected more ("Known"); then the most items
  found, then name, then realm.
- Found counts a piece once however many of its item ids were found (as on Rare Items), and
  each other rare item once. The detail line gives the elite pieces per season, set pieces and
  weapons together, oldest season first, then the other items by name.
- **Tests:** `rare-item-findings.spec.ts`; `RareItemFindingsTests` and
  `RareItemFindingsFileTests` for what counts as found and the file.

## Guild Rankings

- **Code:** `spa/scripts/generate-guild-rankings.js`. For each limit N, it counts which guilds
  have the most members among the top N players by achievement points, and among the top N by
  honorable kills.
- Most members first, then the higher total of the metric, then the best member's. Guilds with
  the same number of members share a place ([Shared places](#shared-places)).
- The limits must match `GUILD_SOURCE_LIMIT_OPTIONS` in `guild-presence-options.ts`.

## Role filters

- **Code:** `ROLE_FILTERS`, `matchesRoleFilter` and `roleFiltersFor` in
  `spa/src/app/game/wow.ts`; each damage spec's `range` in `spa/src/app/game/wow-specs.ts`.
  Every role dropdown is `app-role-filter` ([frontend.md](frontend.md#shared-building-blocks)).
- Five roles, in this order: Tank, Healer and DPS are the spec's role; Melee DPS and Ranged DPS
  split the damage specs by their `range`. Ranged: Beast Mastery and Marksmanship Hunters,
  Shadow Priests, Elemental Shamans, Mages, Warlocks and Balance Druids. Every other damage spec
  is melee, Survival Hunters included. Tanks and healers are in neither.
- A role matches by the spec played in that run, kill or roster entry, so a character who
  played a melee and a ranged spec shows under both, each time with what they did as that kind
  of spec.
- Where a page offers fewer roles, it lists only those: a boss's Damage tab has no Healer
  (healers rank under Healing), and Talent Analytics with a class picked lists only the roles
  that class can fill. The Mythic+ guild page's Roles view needs a role, so it has no "All
  roles". The Mythic+ leaderboard has no Roles view: its role dropdown sits on Players beside
  realm, class and spec, and starts on "All roles".
- Where class and spec dropdowns sit beside the role, they fit it: they list only the classes
  and specs of that role, a picked class without one is cleared, and a class with only one
  gets that spec picked (a Paladin on Tank gets Protection). `fitClassAndSpecTo`,
  `classOptionsFor` and `specFilterOptions(classId, role)` in `wow-specs.ts` do this; the raid
  leaderboard and boss tabs call them through `fitClassAndSpec`
  ([Raid leaderboard](#raid-leaderboard)), the Mythic+ leaderboard through `fitFiltersToRole`.
- **Tests:** `wow.spec.ts`, `wow-specs.spec.ts`, `role-filter.component.spec.ts`,
  `mythic-plus-leaderboard.spec.ts`.

## Mythic+

- **Run score** (`api/MythicPlusExporter/MythicPlusScore.cs`), modelled on Raider.IO:
  - timed: `50 + 7.5 × level + 12.5 × (1 − time / timer)`;
  - over time: `50 + 7.5 × (level − 1) − 20 × (time / timer − 1)`;
  - more than 40% over the timer: 0 (exactly 40% still scores);
  - rounded to one decimal.

  So a depleted key sits just below a barely timed key one level lower.
- **Keystone upgrades** (the stars, `keystoneUpgrades` in `mythic-plus.ts`), Legion's rule:
  +3 within 60% of the timer, +2 within 80%, +1 within the timer. The comparison is in whole
  numbers, so the 60% and 80% boundaries are exact.
- **Player score** (`rankPlayers` and `splitScore` in `mythic-plus.ts`; `MythicPlusStandings`
  in MythicPlusExporter, the owner's rule of 28 November 2026, issue #324): every dungeon counts
  the character's best Fortified key and their best Tyrannical key, each for half its run score.
  The score is the sum over every dungeon. So the same key timed in both week types earns its
  whole score, and a character who only ever played one week type gets half of what they would
  have scored before. Only one key per dungeon and week type counts, the higher score, then the
  faster clear.
  - **Points:** a key adds half its run score rounded half up to a tenth (`keyPoints`,
    `MythicPlusScore.PointTenths`), and the score is the sum of those points. Both sides add
    whole tenths, so the site and the exporter agree to the last decimal, and the points the
    profile shows always add up to the score. A score with an odd tenth gains 0.05 per key from
    the rounding (150.3 in both weeks makes 150.4). Every runs list (`app-mythic-plus-runs-list`:
    the leaderboard's Runs tab, "This week" included, and the profile's run history) shows each
    run's points too (`points` on `toRunView`), with the run score on hover. The run score still
    ranks and colours runs. The invalid runs page shows "Invalid" in place of either.
  - **Shown** with one decimal only when it has one (94, not 94.0; `'1.0-1'`), centred in its
    column. That goes for every Mythic+ score and points value, score changes included.
  - **A key's week** (`run.week`, set by `createRunDecoder`; `MythicPlusWeeks` in the exporter):
    the key's own Fortified (10) or Tyrannical (9) affix, else the week it was played in, found
    from the runs of its own dungeon by the **Weeks** rule below. It never depends on
    which other dungeons are loaded, so every page and the exporter agree on it. While a dungeon
    has no key of +10 or higher at all (a new season's first hours, a newly opened dungeon), its
    keys count as Fortified; they all share one week then, so the score is the same either way.
  - A spec, role or class filter scores a character only on the runs played that way; Melee DPS
    and Ranged DPS count the runs played as a damage spec of that range
    ([Role filters](#role-filters)). With a dungeon picked, the score is that dungeon's points.
    "This week" holds only one week type, so it shows the points that week's keys earn.
  - The profile's "Best run per dungeon" (`app-mythic-plus-dungeon-bests`) shows each dungeon's
    best Fortified and best Tyrannical key with the points each adds, and the dungeon's points.
    The leaderboard's dungeon columns still show one key, the dungeon's best of either week
    (`bestOfWeeks`); its tooltip lists both.
- **Ties** (`playerRanks`, `samePlace`): players with the same score share a place, in
  competition ranking (1, 1, 1, 4) ([Shared places](#shared-places)). Among them, the lower total
  time, the summed clear time of the keys that count (up to two per dungeon), is listed first
  (`comparePlaces`).
- **Colours:**
  - Player scores (`scoreTiers` and `scoreColor` in `shared/score-quality.ts`, which the raid
    leaderboard uses too): Raider.IO-style stops at the score that the top 60%, 25%, 10%, 1%
    and 0.1% of players reach, from white through green, blue, purple and orange to gold, blended
    in between. Fewer than 20 scores give no stops, and everything is grey.
  - Most runs on the records page (`scoreQuality`, `shared/score-quality.ts`): the share of the
    most runs; at least 90% is legendary, 84% epic, 76% rare.
  - Which scale a score uses depends on the scope: one dungeon's score is a single run, which
    `runScoreColor` colours on the season's stops as if every dungeon had that run (score ×
    dungeons); "This week" places scores among this week's players; everything else uses the
    season's tiers.
- **"Top X%"** beside a rank is the share of players at or above it, rounded up so it never
  flatters: to a tenth of a percent below 10%, to whole percents above (`mythic-plus-profile.ts`).
- **Frequent teammates** (profile): most shared runs first, then the better best run
  together, then the name.
- **Spec pills** (profile): "All" first, then each spec played, most runs first, then the
  spec's name (`specsPlayed` in `mythic-plus-profile.ts`).
- **"Timed"** is `isTimed` (`mythic-plus-activity.ts`) everywhere: the leaderboard, the stats
  page and the records agree on it.
- **Weeks** (`currentAffixWeek` in `mythic-plus.ts`, `affixWeeks` in
  `mythic-plus-activity.ts`): "This week" means the runs with the current week's affixes. The
  data has no calendar of weeks, so a week is a stretch in which every run with all three
  affixes shares one set. It starts just after the last earlier run whose affixes contradict
  it, so +2/+3 keys (no affixes) and +4 to +9 keys (one or two) still land in the right week;
  the first week covers everything before. Keys below +10 don't carry Fortified or Tyrannical,
  so they take it from their week, worked out per dungeon (`run.week`, above); the stats page's
  Fortified and Tyrannical counts read `run.week` too. The stats page puts a day in the week
  it's in at midday, because resets happen in the morning.
- **Leaderboard ranks** are counted per dungeon filter, as on Raider.IO. The player search
  hides rows and never renumbers them, and "Latest" order keeps each run's score rank.
  Runs are ordered by `compareRuns` (`mythic-plus.ts`): higher score, then the faster time,
  then the run id, so no two runs share a place.
- **Fortified and Tyrannical runs** (the Runs view's All / Fortified / Tyrannical switch,
  `?affix=`, issue #332, `rankRunsOfWeek` in `mythic-plus-leaderboard.ts`): picking a week type
  ranks only its runs, from 1, in the same order, for all dungeons or the one picked. A run's
  week type is `run.week`, so keys below +10 count in their week's type. The switch filters
  runs only; Players and Guilds keep scoring both week types, and the spec chart keeps every run.
- **Affix filters** (profile, the Runs list's two dropdowns, `?affixes=`, issue #469, `affixPairs`,
  `pairedAffixes` and `runsWithAffixes` in `mythic-plus-profile.ts`): the first offers every affix
  of the season, and the second only those that appeared in a run together with the first, whichever
  of the two is picked first. The pairs come from every counted run of the season, so a new week's
  combination appears with its first run. A run is listed when it had every picked affix itself, so
  picking two without Fortified or Tyrannical lists both week types, and a key below +10 doesn't
  match Fortified or Tyrannical (unlike the Runs view's switch above, which goes by the week).
  The dungeon and affix filters change the run list only: ranks, scores, bests and teammates keep
  every run. Reset clears those filters and keeps the spec.
- **Run order** (profile, the Runs list, `sortRuns` in `mythic-plus-profile.ts`): newest first by
  default. Rank, Level, Time, Score and Completed sort, best first (highest key, shortest clear
  time, highest score, newest), and a second click reverses. Time compares the clear times as
  shown, across dungeons with different timers. Equal keys or times go by `compareRuns`. Invalid
  runs stay last in every order except by date.
- **Dungeon rank** (profile, "Best run per dungeon", `dungeonRanks` in
  `mythic-plus-profile.ts`): the best run's place among every run of that dungeon this season,
  in `compareRuns` order. It is the number the runs leaderboard shows with that dungeon picked.
  A spec pill changes which run is the best, not the runs it is ranked against.
- **Changes since the last scan** (rank and score arrows) describe the overall season ranking.
  They show only in that scope (season, all dungeons, no role, class or spec) and hide in any
  other, where they would compare different things. The page works them out
  (`standingChanges` in `mythic-plus.ts`) from the index's `scores` and `departed`
  ([data-pipeline.md](data-pipeline.md#mythic-files)): it ranks this export and the previous one
  with `playerRanks`, so the ties above hold for both. The previous ranking counts the
  characters who have left since then, as the leaderboard did when it showed them. A character
  new since the previous export has no change.
- **Keys that raised the score:** on a row whose score went up, each best key finished after
  the previous scan (`previousGeneratedAt`) shows green and bold (`bestRunCells` in
  `mythic-plus-views.ts`). A row without a score gain, a new character's included, marks none.
  The key's tooltip names the best key it replaced: the character's best key of the same week
  type in that dungeon finished by the previous scan, or "first Fortified (Tyrannical) key in
  this dungeon". `scoreGains` finds those runs only for the gaining rows the page shows, in one
  pass over the season's runs.
  A filtered view (realm, role, class, spec or This week, on the leaderboard and on a guild's
  ladder) marks the keys that raised that view's own score: on the row of any character of the
  previous scan, overall gain or not, each best key of the view finished after the previous
  scan is green, and its tooltip names the best key the view counted before (a Restoration view
  names the earlier Restoration key). The row's score turns green with the view's own gain
  (`viewScoreGain`): its score now minus the score its best keys from before the previous scan
  give, shown only when it went up. A filtered view shows no rank arrows. A character new since
  the previous scan marks none there either. Picking one dungeon shows no marks.
  `scoreGainMembers` in `mythic-plus-views.ts` picks the rows for each scope.
  The players table shows each dungeon's best Fortified key, then its best Tyrannical key, and
  marks each one that raised the score, so a raised key under a higher key of the other week is
  green too. A card on a phone has room for one chip per
  dungeon, the best key of either week, which is green only when that key raised the score; the
  card's other week key can raise the score without a green chip.
  The exporter stamps a scan when it has finished reading, so a key finished during the previous
  scan, after its dungeon was read, raises the score without being marked.
- An invalid run counts nowhere ([below](#invalid-mythic-runs)).
- A renamed character whose old name is listed in `MythicPlusRenames` scores the runs from
  before the rename under the old name, and only the later ones under the new name
  ([data-pipeline.md](data-pipeline.md#renamed-mythic-characters)). Tests:
  `MythicPlusRenamesTests`, `MythicPlusExportServiceTests` (`ExportAsync_ScoresARenamed…`).
- A transferred character listed in `MythicPlusTransfers` scores its runs from the old realm on
  its new realm, together with the runs played there
  ([data-pipeline.md](data-pipeline.md#transferred-mythic-characters)). Tests:
  `MythicPlusTransfersTests`, `MythicPlusExportServiceTests` (`ExportAsync_ScoresATransferred…`).
- A character listed in `MythicPlusRestoredRuns` scores the listed runs the leaderboards no
  longer name it in, together with its other runs
  ([data-pipeline.md](data-pipeline.md#restored-mythic-runs)). Tests:
  `MythicPlusRestoredRunsTests`, `MythicPlusExportServiceTests` (`ExportAsync_ScoresARestored…`).
- A player's spec in a run listed in `MythicPlusSpecCorrections` is the listed one, whatever
  the leaderboards say, for every spec filter, statistic and invalid-run rule
  ([data-pipeline.md](data-pipeline.md#corrected-mythic-specs)). Tests:
  `MythicPlusSpecCorrectionsTests`, `MythicPlusExportServiceTests`
  (`ExportAsync_WritesACorrectedSpec…`).
- **The scoring page** `/mythic-plus/scoring` explains all this with worked examples.
  `Score_MatchesTheScoringPageExamples` and `PointTenths_AreHalfTheScoreRoundedHalfUp` in
  `api/tests/AchievementLadder.Tests/MythicPlusExportServiceTests.cs` pin its run scores and
  points, and `rankPlayers` "scores the scoring page example" in `mythic-plus.spec.ts` pins its
  player score (568.8), so change the page and the tests together.
- **Tests:** `MythicPlusExportServiceTests`, `MythicPlusWeeksTests`, `mythic-plus.spec.ts`,
  `mythic-plus-activity.spec.ts`, `mythic-plus-profile.spec.ts`, `mythic-plus-views.spec.ts`,
  `mythic-plus-profile-page.component.spec.ts`, `score-quality.spec.ts`,
  `mythic-plus-leaderboard.spec.ts` and `mythic-plus-page.component.spec.ts` (Fortified and
  Tyrannical runs).

## Mythic+ guild ladder

- **Code:** `mythic-plus-guild.ts`.
- A guild is its name on its realm: two guilds of the same name on two realms are two guilds.
  A URL's guild is matched by realm, then by exact name, then by name ignoring case, so a typed
  `/evermoon/skill issue` still finds Skill Issue.
- Scores are the leaderboard's, every run a member played counting, with guildmates or not.
  Only the ranks are counted again inside the guild; each row also shows the overall rank.
- **Rank changes inside the guild:** the previous guild ranks come from ordering the members by
  their previous overall ranks (`standingChanges`, shared on a tie).
  Members new since the last scan have no change and are left out of that order. The guild is
  today's roster: someone who joined since the last scan counts as if they were in it then.
- The header counts members in the leaderboard's top 100 (`TOP_OVERALL`).
- **Tests:** `mythic-plus-guild.spec.ts`, `mythic-plus-guild-page.component.spec.ts`.

## Mythic+ guild leaderboard

The Guilds view of `/mythic-plus` (`?view=guilds`, issue #337), the owner's choices of
7 December 2026.

- **Code:** `rankGuilds`, `guildRanks` and `guildsWithMembers` in `mythic-plus-guild.ts`,
  `toGuildRow` in `mythic-plus-views.ts`, `parseGuildOrder` in `mythic-plus-leaderboard.ts`.
- **Which runs count:** each run counts for the guild the armory credits it to (the run's
  `guild`, [data-pipeline.md](data-pipeline.md#mythic-files)), and only for it. The credit is
  fixed when the run ends ([tauri-api.md](tauri-api.md#mythic-challenge-index-challenge-leaderboard)),
  so a player who leaves takes nothing with them. A run without a credit counts for no guild,
  and an invalid run counts nowhere.
- **Guild score:** the player score's rule over the guild's runs: in every dungeon, half the best
  Fortified and half the best Tyrannical guild key, in the same points (`keyPoints`). It shares
  `addWeekBest` and `weekBestTotals` with `rankPlayers`.
- **Orders** (`?sort=`): **Score**, the default; **Highest key** (`key`), the highest key the
  guild timed, the better run at the same level (`isBetterRun`), with guilds that never timed one
  last; **Most runs** (`runs`), every guild run, timed or not. Equal values fall back to the
  score, then the shorter total time.
- **Ties:** two guilds share a place when the order's number matches: the score, the highest
  key's level or the runs, in competition ranking (1, 1, 3) ([Shared places](#shared-places)).
  The fallbacks above still order them.
- **Scope:** a dungeon tile scores the guilds on that dungeon's runs and "This week" on this
  week's. The realm filter keeps the guilds of that realm and counts the ranks again. The search
  hides rows and never renumbers them.
- **Colours:** `scoreTiers` over the guild scores in the scope, every realm included: the
  players' stops, taken among guilds. Fewer than 20 guilds give no stops, and everything is grey.
- **Guild page link:** a row opens `/mythic-plus/guild/:realm/:name` only while a character on
  the leaderboard is in that guild on that realm (`guildsWithMembers`). That page lists a
  guild's members by their guild today, so a guild without any would open empty.
- **Dungeon columns:** like the players table, each dungeon shows the guild's best Fortified key,
  then its best Tyrannical key, the two keys its score counts. A card on a phone has room for one
  chip per dungeon, the better key of the two.
- No rank or score changes since the last scan, so no key is marked as having raised the score.
- **Tests:** `mythic-plus-guild.spec.ts`, `mythic-plus-views.spec.ts` (`toGuildRow`),
  `mythic-plus-leaderboard.spec.ts`, `mythic-plus-lists.spec.ts` (`MythicPlusGuildsListComponent`),
  `mythic-plus-page.component.spec.ts` (guilds), and `MythicPlusExportServiceTests`
  (`ExportAsync_WritesEachRunsCreditedGuildIntoAGuildTable`).

## Mythic+ records

- **Code:** `mythic-plus-records.ts`. Every realm shares one records board.
- **Record:** a dungeon's highest timed key; at the same key the faster clear, then the
  earlier one. Dungeons are listed by their record, the one that used less of its timer first
  at the same key; untimed dungeons come last.
- **Server firsts** start at +10 (`FIRSTS_FROM_LEVEL`): every level below fell on the season's
  first evening. Of two firsts finished in the same second, the faster clear wins.
- **Bounties:** the level one above a dungeon's highest timed key, with the attempt that came
  closest (the smallest overtime; then the higher key; then the earlier run). A claimed bounty
  stays on the page for a week (`CLAIM_SHOWN_FOR_MS`).
- **Most runs:** every finished run counts, timed or not; ties go to more timed runs, then the
  name. A character shows in their most-played spec.
- **Tests:** `mythic-plus-records.spec.ts`.

## Fastest Mythic+ keys

`/mythic-plus/fastest` (issue #466): the fastest clear of each dungeon at each key level, highest
level first. `/mythic-plus/slowest` (issue #470) is the same page with the slowest clear of each
([below](#slowest-mythic-keys)).

- **Code:** `keyTimesByLevel` in `mythic-plus-key-times.ts`. Every realm shares one list.
- **Fastest:** the shortest time at that exact level; at the same time, the group that set it first
  (`compareFinish`, as on the [records](#mythic-records)).
- **Over the timer counts too**, with a red bar: at the highest levels it is often the only clear.
- **Levels:** every level somebody has finished, so the list grows by itself when a higher key falls.
- **Dungeons:** all of the season's under each level, in the season's order, with the ones nobody
  has finished at that level last.
- **Columns:** affixes, tank, healer, DPS, score and completed, as on the leaderboard's runs list:
  the score is the run's halved points ([above](#mythic)), with the full run score on hover. Below
  1200 px, where the table doesn't fit, each dungeon is a card with the same values.
- **Timer bar** (`app-mythic-plus-timer-bar`, also in a run's details): the share of the timer used,
  full once it ran out, with marks at the +3 and +2 cutoffs.
- **Tests:** `mythic-plus-key-times.spec.ts`, `mythic-plus-key-times-page.component.spec.ts`,
  `mythic-plus-run-age.spec.ts`.

### Slowest Mythic+ keys

- **Code:** both pages are `MythicPlusKeyTimesPageComponent`. The route's `data` picks the list
  (`FASTEST_KEYS` or `SLOWEST_KEYS` in `mythic-plus-key-lists.ts`).
- **Slowest:** the longest time at that exact level, with no upper limit; at the same time, the
  group that set it first.
- Everything else, invalid runs included, follows the fastest list. A dungeon finished once at a
  level shows that run on both pages.

## Invalid Mythic+ runs

- **Code:** `MythicPlusInvalidRuns` in MythicPlusExporter
  ([data-pipeline.md](data-pipeline.md#invalid-mythic-runs)); `splitInvalidRuns`
  (`mythic-plus.ts`) and `MythicPlusDataService` on the site.
- The owner's rules (9 November 2026) cover keys of +17 and higher finished before the server
  fixes went live, 9 November 2026 14:35 Budapest time (13:35 UTC), by the run's finish time. Such
  a run is invalid when:
  1. it's Black Rook Hold with a Death Knight in the group;
  2. it's Vault of the Wardens, Court of Stars or Darkheart Thicket with a Warlock;
  3. a Brewmaster Monk is in the group, in any dungeon;
  4. it's Court of Stars.

  A run that breaks several rules shows the reason of the first one. Eye of Azshara has no rule
  of its own (the owner dropped it on 10 November 2026), so its pre-fix +17 runs are invalid only
  with a Brewmaster Monk in the group.
- An invalid run counts nowhere, for any of its players: not in the scores, the leaderboard's
  runs and players, the guild ladder, the records, bounties, server firsts and most runs, the
  fastest and slowest keys, the stats page, the dungeons' run counts and best scores, the dungeon ranks on the profile, or the
  rank and score changes since the last scan. The whole run is out, not only the players who
  abused something.
- The profile's run history still lists it, tagged "Invalid" in place of its score with the
  reason on hover, a dash in place of its rank, and the reason in its details. Best rank first
  puts it last. It's left out of the profile's score, best runs, spec pills, teammates and
  chart.
- `/mythic-plus/invalid` lists every invalid run, latest first, under a count of the runs
  each reason set aside. It has no menu entry: the "List of invalid runs" button left of "How
  scores work" on the leaderboard, shown only while there are any, leads to it.
- **Tests:** `MythicPlusInvalidRunsTests`, `MythicPlusExportServiceTests`
  (`ExportAsync_MarksInvalidRuns…`), `mythic-plus.spec.ts`, `mythic-plus-data.service.spec.ts`,
  `mythic-plus-invalid.spec.ts`, `mythic-plus-invalid-page.component.spec.ts`,
  `mythic-plus-profile-page.component.spec.ts`, `mythic-plus-page.component.spec.ts`.

## Spec and race popularity

- **Spec charts** (`specPopularity` in `shared/spec-charts/spec-popularity.ts`): classes are
  ordered by their most-seen spec, then the next one, so one dominant spec outranks a class
  whose total is spread out. On the Mythic+ chart, a minimum key level keeps that level and
  everything above it. Only each class's most-seen spec carries a value on its bar. A role
  ([Role filters](#role-filters)) limits both the counted slots and the listed specs to it.
- **Raid spec popularity** counts player slots: a character who killed several bosses counts
  once per kill.
- **Arena spec popularity** (`arenaSpecSamples` in `features/pvp/arena-stats.ts`, on
  `/arena/stats`) counts characters: each character on the bracket's ladder once, by the spec
  of their latest rated game there (the ladder's `spec`). A character with no spec, or a spec
  of another class, is left out. The rating switch (`?rating=`: 1500, 1750, 2000, 2200 or
  2500) keeps the characters whose current rating is at the floor or above; the season best
  doesn't count. The race-by-spec boxes follow the bracket and the rating floor but not the
  role filter, and they're hidden when nobody holds the floor.
- **Race by spec** (`shared/spec-charts/race-popularity.ts`): a character counts once per
  spec, however many runs or kills they played it in. The three Pandaren race ids (24, and
  25 / 26 for the factions) are one race. Every spec of the role is listed in the game's order,
  also one nobody played, and a tie between races goes to the name.
- **Tests:** `spec-popularity.spec.ts`, `race-popularity.spec.ts`, `arena-stats.spec.ts`,
  `arena-stats-page.component.spec.ts`.

## Mythic+ spec performance

- **Code:** `rankPlayersBySpec` in `spa/src/app/features/mythic-plus/mythic-plus.ts`;
  `summarizeSpecScores` and `topAverage` in `spa/src/app/shared/spec-charts/spec-performance.ts`.
- The Performance switch on the leaderboard's spec chart (`/mythic-plus`) ranks specs by the
  leaderboard score. Every character gets the [player score](#mythic) for each spec they
  played, worked out as if that class and spec were picked on the leaderboard: the
  [player score](#mythic) over the runs played as that spec. `rankPlayersBySpec` shares `rankPlayers`' tally, so the
  two can't disagree. A spec's performance is the average of its best `SPEC_TOP_SCORES` (10)
  scores, rounded to a whole number, or of all of them when it has fewer, and 0 when nobody
  played it, the same rule as the [raids](#raid-spec-performance). A class shows the same
  average over each of its characters' best spec.
- It follows the chart's scope: the season or This week, all dungeons or the one picked, the
  role and the minimum key level. A minimum key level scores only the keys at or above it. The
  count switch (All runs / Unique characters) is popularity's alone, so Performance hides it,
  and Reset ignores it while hidden.
- Clicking a bar opens the leaderboard's players with that class and spec picked, ranked by
  the same scores the bar averages.
- The Tier List page sorts it into tiers ([below](#mythic-spec-tier-list)).
- The switch isn't kept in the URL, like the chart's key level and count switches.
- **Tests:** `mythic-plus.spec.ts` (`rankPlayersBySpec`), `spec-performance.spec.ts`,
  `mythic-plus-spec-chart.component.spec.ts`.

## Raid leaderboard

- **Code:** `scoreCharacters` / `rankScores` in `spa/src/app/features/raids/raid-scores.ts`.
- On each boss, the character's best counted kill is divided by the best on the same list
  there. The average of those shares, times `MAX_SCORE` (6969), floored, is the score. A boss
  the character hasn't killed counts as 0; a boss nobody on the list has killed is left out of
  the average.
- **The formula reproduces tauriprogress's character score exactly.** Don't "fix" it. The three
  lists below are this site's own, and so is the boss left out below.
- **Elerethe Renferal doesn't count for any score**, on every difficulty (`UNSCORED_BOSSES` and
  `countsForScore` in `raid-scores.ts`). The owner chose this in Dec 2026: the fight is bugged
  and gives impossible damage logs (the best on Normal is 2.98M DPS, measured Dec 19). It
  is left out of the average for the leaderboard, the character page's score tile, the
  played-role scores (the character profile) and the spec scores
  (`scoresBySpec`: Spec Performance, the Tier List, Talent and Trinket Analytics, the Hall of
  Fame's spec champions). Its kills still count everywhere else: the leaderboard's Bosses
  column, item level and spec, the boss page and its rankings, the character page's boss rows,
  progression, kill history and clears. A character whose only kill is Elerethe has no score.
  The leaderboard's explanation shows "Little spiders hehe" (the owner's wording) in place of
  the boss's best, and its note says a bugged fight is left out. To leave out another boss,
  add its slug to `UNSCORED_BOSSES`.
- **Three lists, by the role of the spec played** (`scoreCharacters` takes the role, and
  `roleMetric` gives what it's measured on). The tabs are DPS, Tank and Healer, in that order,
  and `?role=tank` or `?role=healer` keeps the tab in the URL. An old `?metric=hps` link opens
  Healer.
  - DPS: the damage specs, on DPS.
  - Tank: the tank specs, on DPS.
  - Healer: the healer specs, on HPS (healing plus absorbs).

  A kill counts only on its spec's list, and only that list's kills set a boss's best. So a tank
  is measured against the best tank. A Brewmaster who heals more than every healer on a boss
  sets nothing on Healer, and a tank's damage never sets the best on DPS. The owner chose
  separate lists over ranking tanks on both DPS and HPS against everyone.
- A character is its realm and name (`characterKey`), and the name belongs to the class of its
  latest kill on any boss and difficulty. Kills logged on another class belong to a former
  character with that name ([data-pipeline.md](data-pipeline.md#raid-log-files)): they're left
  out of the scores, boss rankings, spec performance, Talent Analytics and Trinket Analytics, but each still sets
  the boss's best that every score is measured against, and still counts on the spec popularity
  and race charts. A former character's own view on the character page shows each boss's share
  of that best, but no score or rank.
- An invalid log counts nowhere, not even for a boss's best ([below](#invalid-raid-logs)).
- A spec filter scores characters only on the kills they played as that spec. The best on each
  boss is still the best anyone on the list did there.
- Filters (class, faction, realm) only hide rows and re-rank the rest. Each score is still
  measured against the whole list.
- **Ties** (`rankScores`): characters with the same score shown share a place
  ([Shared places](#shared-places)). The higher unrounded share, then more bosses killed, then
  the name list first.
- A class or spec the tab doesn't rank (a Mage on Healer) is cleared rather than leaving an
  empty list. A class with one spec the tab ranks gets that spec picked: on Tank, every tank
  class; on Healer, Paladins, Monks, Druids and Shamans (Priests have two healers); on DPS,
  Paladins, Monks and Demon Hunters. The class dropdown lists only the classes the tab ranks.
  `fitClassAndSpec` and `rankedClassOptions` do this, here and on a boss's ranking tabs
  ([below](#raid-boss-rankings)).
- **Changes since the last scan:** the same ranking (list, spec, class, realm) worked out
  again without the kills that scan didn't have (`newLogs`), compared with today's. A new best
  on a boss lowers everyone else's share of it, so a score can drop. That's why the table
  shows gains in green and drops in grey, as small text: the rank change beside the rank, the
  score change beside the score.
- **Colours on the leaderboard** are Mythic+'s player-score colours ([above](#mythic)): the
  rank and the score both take the colour of where the score stands. The stops come from every
  character the tab ranks on the difficulty, before any filter, so the class, spec and realm
  filters and the search never change a colour: a score has the same colour whatever is picked.
- **Colours on the character page** ("Of best", `performanceQuality` in `raid-scores.ts`) follow
  Warcraft Logs' parse colours, on the share of the best in view: artifact for the best,
  legendary from 95%, epic from 75%, rare from 50%, uncommon from 25%.
- The search hides rows without renumbering them, as on every leaderboard.
- **Character page, per boss** (`bossStanding`): Damage and Healing count kills the way a
  boss's ranking tabs do (`countsFor`, [below](#raid-boss-rankings)), so a tank is on both.
  "Of best" and Rank put the character's best
  kill of the boss among every character's best, and the "Compare with" dropdown narrows that
  to the tanks (All Tanks), the character's class (All Death Knights) or one of its specs
  (Blood). With a spec, only kills played as that spec count, the character's own included, so
  a boss they never killed as that spec has no rank. All Tanks works the same way on the tank
  specs, so a tank is measured against the best tank, as on the leaderboard's Tank list
  (`?compare=tank`). It is offered on Damage only, and only to a class with a tank spec: Healing
  ranks the tanks with the healers, and the boss page's Tank role is on Damage too. The dropdown
  lists the specs the metric ranks, and a picked spec or All Tanks that the other metric doesn't
  offer is dropped on switching. The score tile always compares with all players.
- **Character page, score tile** (`leaderboardRole`): the character's score and rank on one of
  the leaderboard's lists. Healing shows Healer. Damage shows Tank or DPS, whichever the
  character has more kills as among their tank and damage specs, the latest on a tie. So a
  Protection Paladin who also plays Holy sees their Tank score on Damage, and their Healer
  score on Healing.
- **Character page, best rank tile** (`bestStanding`): the boss where the character's Rank is
  the lowest number, so a #1 on any boss beats a #2 on a boss with more players ranked. On a
  tied rank, the boss with more players ranked wins. Bosses without a rank are skipped.
- **Character page, kills over time** (`killHistory`, `killChart` and `recordChange` in
  `raid-kill-history.ts`): each boss row lists the character's kills of the boss that count for
  the metric, oldest first, and with a spec picked to compare with, only the kills as that spec.
  The best kill is the highest, the earlier on a tie, as on the boss rankings.
  - **Latest vs PR** compares the latest kill with the best kill before it, so a new PR shows
    how far it beat the old one instead of 0%. The change is rounded to a whole percent; under
    half a percent keeps its arrow ("▲ <1%"). The column shows the change and the latest kill's
    date, without a "New PR" tag. With one kill there is nothing to compare yet ("First kill").
  - The character page leaves invalid kills out entirely, as if the character hadn't killed the
    boss that day: they're not in the boss rows, the charts, Latest vs PR or the kill history.
  - Every kill gets an equal column, whatever the time between kills. The chart's top line is the
    best anyone did on the boss (with a comparison picked, the best of that class or spec), and
    each dot is coloured like "Of best".
  - Every boss row starts closed; a click anywhere on a row opens its chart, except on the boss's
    name, which links to the boss page. One boss opens at a time, and which one isn't in the URL.
  - **Prediction** (`?predict=1`, off by default) adds one column after the latest kill to every
    chart: the next kill on the least-squares line through the last 6 kills (all of them when
    fewer), floored at 0. It needs 3 kills, and uses the same kills as the chart, so it follows
    Damage/Healing and the spec compared with. An open boss's chart also draws that line, from
    the first kill it fits to the prediction, and its note gives the predicted kill. The other
    columns, Latest vs PR included, stay as they are, so the toggle never moves them. The owner
    chose the trend line over polynomial interpolation after a backtest on the mythic data (Oct
    2026, 1,055 player-boss histories, the latest kill predicted from the earlier ones): the trend
    line missed by 16% at the median and went below 0 or past twice the last kill 2% of the time;
    a polynomial through every kill missed by 54% and went wild 28% of the time. Simply repeating
    the last kill missed by 13%, so week-to-week noise is that large and the page shows the
    prediction as "≈".
- **Tests:** `raid-scores.spec.ts`, `raid-kill-history.spec.ts`,
  `raid-logs-character-page.component.spec.ts`, `raid-logs-leaderboard-page.component.spec.ts`.

## Raid boss rankings

- **Code:** `rankCharacters`, `rankedSpecs`, `rankedClassOptions` and `fitClassAndSpec` in
  `spa/src/app/features/raids/raid-scores.ts`; `parseBossView` and `BOSS_DAMAGE_ROLES` in
  `raid-display.ts`.
- A boss's ranking tabs list each character's best counted kill of the boss on the difficulty;
  the earlier kill wins a tie. Damage ranks every spec but the healers, tanks included, on DPS.
  Healing ranks the healers and the tanks on HPS.
- **Damage's role dropdown** narrows it, on DPS: Tank ranks the tanks only, DPS the damage
  specs without the tanks, Melee DPS and Ranged DPS the damage specs of that range
  ([Role filters](#role-filters)). "All roles" is the plain Damage ranking. Links to the old
  Ranged and Melee tabs (`?tab=ranged`, `?tab=melee`) open Damage with that role.
- Filters (class, spec, realm) re-rank the rest; the search hides rows without renumbering
  them. Class and spec fit the tab and role as on the leaderboard (above): Ranged DPS lists no
  Rogue, a Shaman on Ranged DPS gets Elemental picked, and a Paladin on Tank gets Protection.
- The guild pages' role dropdown reads the same `range`.
- **Tests:** `raid-scores.spec.ts`, `raid-display.spec.ts`, `wow-specs.spec.ts`,
  `guild-roster.spec.ts`.

## Raid log page

- **Code:** `rankMembers`, `overhealingShare` and `memberCounts` in
  `spa/src/app/features/raids/raid-log-members.ts`.
- The players are ordered by the tab's total (damage, healing and absorbs, or damage taken), then
  by name. The share is out of the whole raid's total, and the bar is measured against the top
  player.
- **Overhealing** is overhealing ÷ (healing + absorbs + overhealing), as a whole percent. The
  game's healing number already leaves overhealing out: over 68 logs read from the API, the
  healing done came to 94% of the healing taken. A character with no healing, absorbs or
  overhealing gets the missing-value dash. It doesn't change the order or any score.
- **Interrupts and dispels** list the characters with at least one, the most first, then by name.
  A list nobody is on is left out, and so is the section when both are empty.
- **Tests:** `raid-log-members.spec.ts`, `raid-log-page.component.spec.ts`.

## Raid guild progression and kill speed

- **Code:** `guildProgression`, `weeklyProgression`, `pickupGroups`, `filterProgression`, `progressionChanges`,
  `fastestKills` and `speedRank` in `spa/src/app/features/raids/raid-progression.ts`.
- Guilds rank by most bosses down on the difficulty, then by who got there first (their latest
  first kill). A guild is its name on its realm, so one recreated under the same name keeps its
  row. Only kills the API credits to a guild count for it, so a guild run with several outsiders
  usually counts for no guild
  ([tauri-api.md](tauri-api.md#raid-logs-raid-rank-encounter-raid-log)). A faction or realm
  filter ranks the remaining rows among themselves.
- **Guilds and All groups** (`?groups=all`): by default only guilds take part. All groups adds
  every pickup group, ranked among the guilds by the same rule: a kill with no guild, or with a
  guild the API couldn't name, is a pickup kill. A pickup group is the pickup kills of one raid
  week (the This week reset below) that share at least half the players of the smaller raid,
  chained: a kill that shares half its players with any kill of the group joins it. So the same
  people raiding again the next week are a new row, and a pickup group never takes a guild's
  name, even when most of its players are in one guild. A group is named after its first kill,
  plays on the realm most of its players play on, and has the faction of most of its kills;
  those two are what the realm and faction filters read. It shows as "Pickup group" in plain
  silver, never bold or gold, with a group icon in place of the faction square, so it stands
  apart from the guilds; its 7/7 shows in the progress column. Its link opens the kill that reached its progress, where its players are
  listed. The page reads the members from the difficulty's boss files, so it loads them only
  when All groups is on. Reset goes back to Guilds.
- **Weekly** (`?period=week`, `weeklyProgression` in `raid-progression.ts`, `raidWeekStart` in
  `raid-logs.ts`) shows the last two raid weeks side by side, Last week then This week, so a
  guild that raids later in the week still shows up before its raid night. This week is the
  kills since the latest weekly raid reset: Wednesday 09:00 on the server clock,
  Europe/Budapest, so 07:00 UTC in summer time and 08:00 UTC in winter time; Last week is the
  week before it. The weeks are the reader's, from their clock, not the last scan's, so right
  after a reset This week stays empty until the next scan. The reset time matches the logs: on
  every Wednesday since the season started the kills stop by about 08:00 server time and start
  again after 09:40. Each week's progress is worked out on that week's kills alone, by the
  ranking rules above, so 4 bosses last week and 3 others this week are two rows of progress,
  never a 7/7. Rows rank by this week's progress, then by last week's: a guild with no kill yet
  this week ranks after every guild that has one, by its last week. A week with no kill shows
  "—", and so does the guild search's progress. A pickup group belongs to one raid week, so it
  has progress in one of the two columns. Faction, realm and All groups work the same, the
  Reached and Kills columns show only on the season, and Reset goes back to the season.
  Changes since the last scan show only on the season: Weekly shows no "new" tags, "+N" or
  outlined squares, as on the Mythic+ pages.
- The progress squares show the bosses in the order raiders kill them, not the Dungeon
  Journal's order the files use.
- **Changes since the last scan:** the difficulty's progression worked out again without the
  kills that scan didn't have (`newLogs`), compared with today's. A guild that wasn't on the list
  then is tagged "new"; one that was gets "+N" for the bosses it has down now and didn't then.
  Either way, the squares of those bosses are outlined. Guilds only: a pickup group never shows
  "new", "+N" or outlined squares. Another kill of a boss the guild already
  had changes nothing, and filters don't change what counts. Both sides use today's guild names,
  so a guild the exporter has only just named isn't new because of that.
- Fastest kills: the shortest fight first; the earlier kill wins a tie. A log's speed rank is
  its place among the boss's kills on that difficulty.
- **Avg ilvl** on the boss page's Fastest kills and Latest kills (`averageItemLevel` in
  `raid-logs.ts`) is the mean item level of everyone in the log, shown to one decimal. Every
  player counts the same, a low-level character included. It doesn't change the order.
- **A kill history** (the Raids guild and character pages, `killWeeks` and `killWeekPage` in
  `raid-kill-weeks.ts`) lists a guild's kills of the difficulty, invalid ones included, or a
  character's, without its invalid ones ([below](#invalid-raid-logs)), by raid week: from one
  Wednesday reset to the next (`raidWeekStart` to `raidWeekEnd`), the latest week and the
  latest kill first. A week without kills isn't listed. The reader's current week is "This
  week" and the one before it "Last week"; older weeks show only their dates. A week's heading
  counts its valid kills and the bosses they killed, and shows the fastest full clear that
  ended in the week ([below](#raid-fastest-full-clears)), the earlier on a tie: on a guild page
  the guild's own clears (`guildClears`), on a character page every clear the character was in
  all the kills of, whichever group it was with (`characterClears`). A page holds as many whole
  weeks as fit in 25 kills, and a bigger week has a page of its own, so a week is never split
  across pages. Changing the difficulty, or switching to an earlier character with the name,
  goes back to the first page; Damage/Healing and the comparison keep it.
- **Tests:** `raid-progression.spec.ts`, `raidWeekStart`, `raidWeekEnd` and `averageItemLevel`
  in `raid-logs.spec.ts`, `raid-kill-weeks.spec.ts`, `characterClears` in
  `raid-clears.spec.ts`, the Weekly, All groups and pages cases in
  `raid-logs-progression-page.component.spec.ts`, `raid-logs-guild-page.component.spec.ts`,
  and the kill history cases in `raid-logs-character-page.component.spec.ts`.

## Raid fastest full clears

- **Code:** `RaidLogDatasetBuilder.Clears` in RaidLogExporter finds the clears; `clearRun`,
  `rankClears`, `clearSplits`, `clearEndedBy` and `guildClears` in
  `spa/src/app/features/raids/raid-clears.ts` time and rank them; `/raid-logs/clears` shows
  them, and the kill history on a guild or character page shows its fastest clear of each raid
  week. The Hall of Fame shows the fastest guild clear on Mythic (`guildSpeedRecords`,
  [below](#hall-of-fame)).
- **A full clear** is one raid instance (the API's `instance_uid`,
  [tauri-api.md](tauri-api.md#raid-logs-raid-rank-encounter-raid-log)) with a kill of every boss
  on one difficulty. A raid finished in a second instance doesn't count. An instance kept open
  over several nights does, with all the time in between.
- **Clear time** runs from the pull of the first boss killed (its kill time minus its fight time)
  to the last boss's kill. Wipes before the first kill aren't in it: the API gives no time for a
  wipe. The wipes column adds up each kill's wipes.
- **A guild's clear** is one where the API credits the same named guild with every kill, as
  guild progression counts only credited kills. Otherwise it's a pickup clear, even when some
  kills are the guild's. Checked 2026-10-30: 26 Normal, 45 Heroic and 2 Mythic clears were
  credited to a guild on some kills only, and no clear mixed two guilds.
- **Guilds** ranks each guild once, by its fastest clear; **All groups** (`?groups=all`) adds
  every pickup clear as its own row. The faster clear ranks first, then the one that ended
  earlier. Faction and realm filters rank the rows left again. A guild's realm and faction are
  the guild's; a pickup clear plays on the realm most of its players play on (worked out by the
  exporter) and has the faction of most of its kills.
- A clear with an invalid log ([below](#invalid-raid-logs)) doesn't count.
- The clear time links to the last boss's log, and each block of the bosses strip, placed by
  its pull and its fight time, links to that boss's log. A log that finished a clear shows
  "View full run", linking to that clear's summary and every boss log. The full-run page links
  separately to the clears of its difficulty (with All groups for a pickup clear). A week's
  "Full clear" on a guild page links to its last boss's log.
- **Tests:** `raid-clears.spec.ts`, the clears case in `raid-logs.spec.ts`, and
  `ExportAsync_ListsEachInstanceWithEveryBossDownAsAClear` and
  `ParseLog_ReadsTheInstanceTheKillWasIn` in `RaidLogExportServiceTests`.

## Invalid raid logs

- **Code:** the hand-kept list `api/AchievementLadder/Data/invalid-raid-logs.txt`, read by
  `InvalidRaidLogs` in RaidLogExporter ([data-pipeline.md](data-pipeline.md#invalid-raid-logs));
  `decodeIndex` (`raid-logs.ts`) and `RaidLogsDataService` on the site.
- A listed log counts nowhere, for any of its players: not in the leaderboard scores or the best
  on a boss they're measured against, the boss rankings, the fastest kills and speed ranks, the
  fastest full clears, the overview's best DPS and HPS, guild progression, the kill counts, spec performance, the tier
  list, Talent Analytics, Trinket Analytics, Loot Analytics, or the spec and race charts. The whole kill is out, not only the
  players who abused something.
- It's still listed, tagged "Invalid" with the reason on hover, in the lists of latest kills:
  the overview's, a boss's Latest tab (without a number) and a guild's kill history. The
  character page leaves it out altogether, its kill history and kill charts included. Its log
  page opens with the reason, and the fight time says "Not ranked".
- `/raid-logs/invalid` lists every invalid log of every difficulty, latest first, with its
  reason. It has no menu entry: the "List of invalid logs" button on `/raid-logs`, shown only
  while there are any, links to it.


- It still decides which class a name belongs to, like any kill
  ([data-pipeline.md](data-pipeline.md#raid-log-files)): that's who played, not how well.
- **Tests:** `RaidLogExportServiceTests` (`ExportAsync_ListsInvalidLogs…`, `InvalidRaidLogs_*`),
  `raid-logs.spec.ts`, `raid-logs-data.service.spec.ts`,
  `raid-logs-character-page.component.spec.ts`.

## Raid spec performance


- **Code:** `scoresBySpec` (`scoresBySpecForKills` takes one difficulty's kills) and
  `specPerformance` in `spa/src/app/features/raids/raid-scores.ts`; `sortByPerformance` in
  `spa/src/app/features/raids/raid-analytics.ts`. The averaging and the class order are
  `topAverage`, `SPEC_TOP_SCORES` and `summarizeSpecScores` in
  `spa/src/app/shared/spec-charts/spec-performance.ts`, which the
  [Mythic+ chart](#mythic-spec-performance) shares.
- Every character gets the raid leaderboard score for each spec they played, as if that spec
  were picked on its role's list of the leaderboard ([above](#raid-leaderboard)): a damage spec
  on DPS, a tank on Tank (DPS, against the best tank), a healer on Healer (HPS, against the
  best healer). So in the all-roles chart each spec stands against the best of its own role.
  The chart and its tooltips name the scores after the list: DPS, Tank or Healer score. A
  spec's performance is the average of its best
  `SPEC_TOP_SCORES` (10) character scores, or of all of them when it has fewer, and 0 when
  nobody played it. Only the best ten count, so attendance doesn't drag a spec down.
- Each difficulty is scored on its own, over every boss of the raid.
- Where it shows:
  - Raid Stats → Performance draws it as bars, all specs or one role's
    ([Role filters](#role-filters)).
  - The Tier List page sorts it into tiers ([below](#raid-spec-tier-list)).
  - Talent Analytics and Trinket Analytics list each role's specs by it, best first. A tie keeps
    the game's order, the order is the same whichever boss is picked, and a picked class shows
    its specs in the game's order instead.
- **Tests:** `raid-scores.spec.ts`, `raid-analytics.spec.ts`, `spec-performance.spec.ts`,
  `raid-spec-popularity-chart.component.spec.ts`.

## Spec tier lists

The rules both tier lists share, the raid one ([below](#raid-spec-tier-list)) and the Mythic+ one
([below](#mythic-spec-tier-list)).

- **Code:** `roleTierList`, `percentOfBest`, `tierFor` and `tierListOrder` in
  `spa/src/app/shared/tier-list/tier-list.ts`. Each takes a role's spec performance
  (`summarizeSpecScores`), so a page only says which scores, which score name and which link.
- Three lists, DPS, Heal and Tank (`TIER_LIST_ROLES`).
- A spec's share is its performance against the best spec in its role, as a whole percent
  rounded down, so 94.8% shows and counts as 94%. The tier is the highest it reaches
  (`SPEC_TIERS`): S from 95%, A from 85%, B from 75%, C from 60%, F below. Every tier is
  listed, even an empty one.
- Inside a tier, the higher share comes first; a tie keeps the game's order.
- A spec fewer than `FEW_PLAYERS` (10, the same as `SPEC_TOP_SCORES`) characters played keeps
  its tier, with its character count on the icon. A spec nobody played gets no tier and is
  listed by name under the role's list.
- `tierListOrder` gives a list's specs in the order it reads, then the specs nobody played in
  the game's order.
- **Tests:** `tier-list.spec.ts`, `spec-tier-list.component.spec.ts`.

## Raid spec tier list

- **Code:** `raidTierList` and `raidTierListOrder` (for the [Hall of Fame](#hall-of-fame)) in
  `spa/src/app/features/raids/raid-tier-list.ts`, on the [shared rules](#spec-tier-lists); the
  page is `/raid-logs/tier-list`.
- Each list is the spec performance above on the picked difficulty: HPS for healers, DPS for
  tanks and damage dealers. A spec's icon links to its role's tab of the leaderboard with the
  spec picked, and its tooltip names the score after that tab (DPS, Tank or Healer score).
- **Tests:** `raid-tier-list.spec.ts`.

## Raid damage and healing by spec

- **Code:** `specOutputCharts` in `spa/src/app/features/raids/raid-spec-output.ts`; the page is
  Damage & Healing, `/raid-logs/damage-healing`, and follows the picked difficulty.
- Three charts: DPS (the damage specs), Healing (the healer specs, on HPS: healing plus absorbs)
  and Tank DPS (the tank specs, on DPS). Each bar is measured against the best spec of its chart,
  and the specs are numbered with [shared places](#shared-places) on a tie.
- The figures are real DPS and HPS, not the leaderboard's score. On each boss a spec's figure is
  the average of its `SPEC_TOP_SCORES` (10) best characters there, each counted once with their
  best kill, or of all of them when it has fewer. The spec's figure is the average of those bosses.
- A boss the spec has no kill on is left out of its average instead of counting as 0, and the
  tooltip then says how many bosses count ("4 of 6 bosses"). The order can therefore differ a
  little from the tier list's, where a missing boss counts as 0 and every boss weighs the same.
- Elerethe Renferal (`UNSCORED_BOSSES`), invalid logs and former characters are left out, as in
  the scores. A spec nobody played isn't listed, and one with fewer than `FEW_PLAYERS` (10)
  characters shows its count on the icon.
- **Tests:** `raid-spec-output.spec.ts`, `raid-logs-output-page.component.spec.ts`.

## Mythic+ spec tier list

The owner's choices of 22 December 2026 (issue #392).

- **Code:** `mythicPlusTierLists` in `spa/src/app/features/mythic-plus/mythic-plus-tier-list.ts`,
  on the [shared rules](#spec-tier-lists); the page is `/mythic-plus/tier-list`.
- Each list is the [Mythic+ spec performance](#mythic-spec-performance) of its role: a spec's
  top 10 [player scores](#mythic), each character scored on their runs as that spec, averaged.
  The tooltip names it "Mythic+ score". A spec's icon opens the leaderboard's players with that
  class and spec picked.
- The season dropdown picks the season; there is no This week switch. The key level switch
  (`KEY_LEVEL_FLOORS`: All keys, +5, +10, +15) scores only the keys at or above it, as the
  spec chart's does. A level the switch doesn't offer reads as All keys (`parseKeyLevel`).
- **Tests:** `mythic-plus-tier-list.spec.ts`, `mythic-plus-tier-list-page.component.spec.ts`.

## Talent Analytics

- **Code:** `spa/src/app/features/raids/raid-talents.ts`, on the rules both analytics pages
  share in `raid-analytics.ts`.
- Each character counts once per boss and spec, with the talents of their best kill there by the
  spec's metric (the earlier kill on a tie), so a guild farming a boss every week doesn't
  outweigh everyone else (`pickSamples`). Members without a spec or talents are left out.
- **Top players** are the best tenth (`TOP_SHARE`) of the spec's ranking on that boss, the boss
  page's ranking filtered to the spec. The best player always counts.
- A talent is marked as picked for a boss when it's picked `NOTABLE_DIFFERENCE` (10 points)
  more there than on the other bosses, and only with at least `NOTABLE_MIN_PICKS` (10) picks on
  both sides.
- **Agreement** is how often players take each tier's most picked talent, averaged over the
  tiers. It reads, on the whole percent shown: 80% and up "Settled", 65% and up "Mixed", below
  that "Wide open".
- **The top players' edge:** the talent the top players pick furthest above (or below)
  everyone else, shown only with at least `EDGE_MIN_TOP_PICKS` (5) top picks and a difference
  of `EDGE_POINTS` (5 points).
- **Talent changes between bosses:** without a boss, the characters with picks on two or more
  bosses who picked more than one talent on a tier; with a boss, those whose pick there isn't
  the one they made most often on the other bosses.
- **Tests:** `raid-talents.spec.ts`, `raid-analytics.spec.ts`.

## Trinket Analytics

- **Code:** `spa/src/app/features/raids/raid-trinkets.ts` and `raid-trinkets-views.ts`, on the
  rules in `raid-analytics.ts`; the page is `/raid-logs/trinkets`.
- Each character counts once per boss and spec, with the trinkets of their best kill there, and
  the top players are the best tenth of that boss's ranking, as on Talent Analytics. Members
  who wore no trinket are left out and take no place in the ranking.
- A trinket is its name: the Alliance and Horde versions of a PvP trinket count as one, and
  item levels don't matter. Its icon and link are those of its most worn item id (the lower id
  on a tie). A character wearing two copies counts once.
- **Worn by** is the share of the counted characters who wore it, so the shares add up to about
  200%. The top 10 are ordered by that, then by the top players' count, then by name. A
  **pair** is the two trinkets a character wore; its share is of every counted character, one
  trinket or two.
- **Beats** is a wearer's place in the spec's ranking on that boss, as the share of the others
  they beat (`(size − rank) / (size − 1)`), averaged over the trinket's wearers. The middle of
  every ranking is 50%, so the average over everyone is 50%. A ranking of one has no Beats.
- **Strongest showing:** the trinket with the highest Beats above 50%, among those at least
  `NOTABLE_MIN_PICKS` (10) different characters wore.
- **The top players' edge and the boss marks** follow the Talent Analytics rules above
  (`EDGE_MIN_TOP_PICKS`, `EDGE_POINTS`, `NOTABLE_DIFFERENCE`, `NOTABLE_MIN_PICKS`). The top
  players' pair is the pair most of them wore, shown with at least five top players and two of
  them wearing it.
- There's no "changed between bosses" figure: a character's best kills on two bosses can be
  weeks apart, so it would mostly count new loot. Measured on the same night instead (the data
  of 8 November 2026), only 2–5% of boss-to-boss steps swapped to a trinket the character
  already had, and what they swapped to was no particular boss's trinket.
- **Tests:** `raid-trinkets.spec.ts`, `raid-trinkets-views.spec.ts`.

## Trait Analytics

- **Code:** `buildTraitSnapshot` in `spa/src/app/features/raids/raid-traits.ts` (at build time,
  [data-pipeline.md](data-pipeline.md#what-prepare-appjs-builds)) and the page's figures in
  `raid-trait-stats.ts`; the page is `/raid-logs/traits`.
- **Who counts:** each character once per boss, difficulty and spec, with their best kill that
  has traits by the spec's metric (`pickSamples`, as on Talent Analytics): DPS, HPS for healers,
  DPS for tanks. Invalid logs and former characters are left out.
- **Against the median:** a kill is its DPS (or HPS) divided by the median of every character's
  best kill in that spec on that boss and difficulty, traits or not. A spec with fewer than
  `MIN_BASELINE_CHARACTERS` (5) characters there has no median, and its kills are left out. A
  kill under `MIN_RELATIVE` (a quarter) of the median is taken for an early death and left out.
- **The filters:** role DPS, Tanks or Healers (DPS by default), one difficulty or all of them
  (the default, as each difficulty alone is thin while traits are new), and one spec of the role.
- **The exchange rate** is a least-squares fit of the share of the median on item level and
  traits together, inside each spec, boss and difficulty (each group's own averages taken off
  first), so it compares only players who fought the same fight. It needs `MIN_RATE_SAMPLES`
  (60) kills. "1 trait ≈ N item levels" is the gain per trait over the gain per item level, shown
  only when both gains are positive and more than twice their standard error; otherwise the page
  says there is no clear gain yet. Players with more traits also tend to raid more, so the page
  says it measures what comes with traits, not traits alone.
- **Same item level, more traits:** the kills in each trait band (`TRAIT_BANDS`: under 20, then
  every 5, then 50+), each kill's item level evened out to its group's average with the fitted
  gain per item level.
- **Item level against traits:** the plain share of the median in each item level band
  (`ITEM_LEVEL_BANDS`: under 850, then every 5, then 885+) and trait band. A square with fewer
  than `MIN_CELL_SAMPLES` (3) kills is faded. Gold is above the median, blue below, grey within
  2.5% of it, at most half strength so the white figures keep 4.5:1.
- **Gear twins:** two characters of one spec in the same kill, item levels at most
  `TWIN_ITEM_LEVEL_GAP` (2) apart and traits at least `TWIN_TRAIT_GAP` (10) apart. A pair is
  listed once, widest trait gap first, with all its shared kills by difficulty and then in the
  order raiders kill the bosses. The verdict counts the shared kills the one with more traits won,
  and the middle gain over them.
- **Specs by traits** and **Most traits** take each character's kill with the most traits (then
  the higher item level): the median traits and item level per spec, and the top 10 characters.
- **Tests:** `raid-traits.spec.ts`, `raid-trait-stats.spec.ts`,
  `raid-logs-traits-page.component.spec.ts`, `scripts/generate-raid-traits.test.js`.

## Loot Analytics

- **Code:** `buildLootSnapshot` in `spa/src/app/features/raids/raid-loot.ts` (at build time,
  [data-pipeline.md](data-pipeline.md#what-prepare-appjs-builds)), the figures in
  `raid-loot-stats.ts`, and what counts as gear in `raid-loot-items.ts`; the page is
  `/raid-logs/loot`.
- **What counts:** every kill except the [invalid ones](#invalid-raid-logs), pickup groups
  included, and every copy of every item in its log. A kill whose log has no loot still counts as
  a kill.
- **Gear or other drops:** an item listed in `raid-loot-items.ts` is gear, with its slot and
  armor type, or cloak, necklace, ring, trinket or relic. Everything else (recipes, books,
  artifact appearances, sacks) is an other drop. The logs don't say what an item is, so a new
  raid's gear has to be added there; until then it shows under Other drops.
- **No item levels or sockets:** the logs name an item without them
  ([tauri-api.md](tauri-api.md#raid-logs-raid-rank-encounter-raid-log)), so a Mythic item that
  dropped 15 item levels higher counts the same as any other copy. The owner chose drop counts
  only over scanning what raiders wear.
- **Drop chance** is the share of kills with at least one copy, so two copies in one kill count
  once; Dropped counts both. **Odds** is the same number as "1 in N kills". Over several bosses
  or difficulties, the kills are only those of the ones the item has dropped on: The First
  Satyr's Spaulders hasn't dropped on Normal, and its chance leaves the Normal kills out.
- **What stands out:** the most copies dropped, the gear with the lowest drop chance (the fewer
  copies on a tie), the most copies of one item in one kill, and the kill with the most gear. The
  earliest kill keeps a tied record.
- **Drop chance by difficulty** shows every difficulty the boss has kills on, whichever one is
  picked, with a dash where the item hasn't dropped.
- **Vantus rune recipes** drop as two items with the same name; the page adds their rank
  (`itemRank`).
- **Tests:** `raid-loot.spec.ts`, `raid-loot-items.spec.ts`, `raid-loot-stats.spec.ts`,
  `raid-logs-loot-page.component.spec.ts`, `scripts/generate-raid-loot.test.js`.

## Arena titles

- **Code:** `ARENA_TITLES`, `getTitleCutoffs` and `getTitle` in
  `spa/src/app/features/pvp/arena-games.ts`. The page lists every character on the ladder,
  50 to a page (`ARENA_PAGE_SIZE`). The active players, with 50 or more rated games this season
  (`DEFAULT_MIN_GAMES`), come first in every order (`sortArenaRows`) and are the only ones
  titles count; the rest follow under an "Under 50 games" heading, and the `#` column runs on
  through them. A season reward needs 50 wins (`REWARD_MIN_WINS`).
- **The `#` column** (`arenaRanks`) numbers the order shown, in every sort. Phones show the
  number at the start of the realm line instead, so a four-digit rank costs the table no width.
  Players with the same value of the sorted column share a place, the win rate as the row
  shows it, but only inside the active players or inside the rest
  ([Shared places](#shared-places)).
- **A lower bar, to compare:** the games dropdown (`MIN_GAMES_OPTIONS`: 50, 45, 40, 35, 30;
  `?games=`) lowers the minimum. Who counts as active, the title cutoffs, the holders and the
  changes since the last scan all follow it. The 50 wins a reward needs stay as they are.
- **Class and spec filters** (`filterArenaRows`; `?class=`, `?spec=`) hide rows and rank the
  rest among themselves, as on the other leaderboards. The spec is the spec of the player's
  latest game, the only one the ladder gives. Titles stay those of the whole list: a heading
  reads "1 of 65 players" while filtered (`countArenaGroups`, `formatGroupCount`). Reset
  clears the class, the spec and the games minimum.
- Each title covers a cumulative "top X%" of the active players by rating:
  - 2v2: Gladiator 0.6%, Duelist 3%, Rival 10%, Challenger 35%;
  - 3v3: Season Gladiator 0.5%, Gladiator 3%, Duelist 10%, Rival 35%, Challenger 45%.
- **Places round up**, the server's rule: 1.01 places are 2. A title whose rounded places don't
  go beyond the better titles' gets no place of its own.
- **A place is a rating, not a player**: everyone on the same rating shares one place.
- 2v2 has no Season Gladiator, but its table keeps the row so both brackets' tables match.
- Games, wins and rating are the server's own, from the arena ladder
  ([tauri-api.md](tauri-api.md#arena-ladder-arena-ladder)); losses are games minus wins.
- The season start is `ArenaSeason.Start` in `api/Tauri.Core/Shared` (2026-09-16). Edit it
  for a new season, so the first export doesn't compare its games with the old season's file
  ([data-pipeline.md](data-pipeline.md#publishing-safety)), and the arena match archive starts
  the new season ([data-pipeline.md](data-pipeline.md#arena-match-archive)).
- **Tests:** `arena-games.spec.ts`.

## Arena changes since the last scan

- **Code:** `arenaRatingChanges` in `spa/src/app/features/pvp/arena-games.ts`, on
  `scanChanges` in `spa/src/app/shared/scan-change.ts`; the previous values come from the
  exporter ([data-pipeline.md](data-pipeline.md#arena-ladder-files)).
- The previous ranking is the table's own ranking worked out on each player's previous rating
  and games: the players who had the page's minimum games (50 unless lowered) or more then,
  followed by the rest, each part by rating, then more games, then the name, the same rating
  sharing a place inside a part. A player's rank change is their place then minus their place
  now (▲ climbed, ▼ fell), the same places the `#` column shows; the rating change is the rating
  now minus the rating then.
- **New** is an active player who was under the minimum then, or any player who wasn't on the
  ladder at all (also a character the ladder moved to a new GUID). New players show "new"
  and no rating change.
- A character on the previous list that has left the ladder (deleted, or moved to a new GUID)
  isn't in the previous ranking either, so it gives the players below it no climb.
- Rank changes show only in the table's default order, rating from the top, with no class
  picked, where the `#` column is that ranking. Rating changes show in every order and under
  every filter.
- Gains are green and drops red: unlike a raid score, a rating only drops when its player
  loses.
- **Tests:** `arena-games.spec.ts`, `scan-change.spec.ts`, `ArenaLadderExportServiceTests`.

## Arena character page

- **Code:** `arenaStanding` in `spa/src/app/features/pvp/arena-character.ts`; everything else
  in `arena-character-stats.ts`; labels and rows in `arena-character-views.ts`. The page is
  `/<name>-<realm>/pvp`, the PvP section of the [character profile](frontend.md#character-profiles).
- **The header is the ladder's.** Rating, rank, title, season best, record and this week come
  from the bracket's arena ladder file, ranked exactly as the Arena table ranks it with the
  default 50-game minimum (`sortArenaRows`, `getTitleCutoffs`, `arenaRatingChanges`). A
  character not on that ladder shows the rating after their latest recorded game and their
  recorded record instead.
- **Everything below the header counts the recorded games**: the rated games in the arena
  match archive ([data-pipeline.md](data-pipeline.md#arena-match-archive)), of the bracket
  shown. They can be fewer than the ladder's games: the ladder keeps a character's season
  through a GUID change ([tauri-api.md](tauri-api.md#arena-ladder-arena-ladder)), the archive
  doesn't.
- **A win** is a game the character's side won, or, with no winner recorded, one where their
  rating went up (as everywhere on the PvP pages).
- **The default bracket** is the one with more recorded games, 2v2 on a tie; `?bracket=` only
  holds the other one.
- **Partners** are the teammates of the bracket's games, most games together first, then more
  wins, then the name; the page lists 8. A partner's rating is the sum of the character's own
  rating changes in those games, and the spec shown is the one the partner played most with
  them. Nameless players (deleted or moved characters) are left out. **3v3 teams** are the
  two partners together, both named, in the same order; the page lists 5.
- **Opponents** are ordered by games against them, then more losses, then the name; the page
  lists 6 as "Most faced". The **nemesis** is the opponent met at least 3 times
  (`nemesis(opponents, minGames = 3)`) with the most losses against them, then the lower win
  rate, then more games. The **favourite target** is the mirror: the most wins, then the higher
  win rate, then more games.
- **Comps** are the sorted spec ids of one side: the character with their partners ("Your
  team"), or the opponents ("Against"). A game where any of that side's specs is unknown (0)
  is left out of it. Ordered by games, then wins; the page lists 5 of each.
- **Comp vs comp** (`compMatchups`) splits the games by your team's comp, then by the enemy comp
  they met; a game with an unknown spec (0) on either side is left out. Both lists go by games,
  then wins; the page shows 4 of your comps and 6 enemy comps under each, and counts the rest.
  For your comp: the average length of its wins and of its losses, and **killing blows**, each
  of your team's specs' share of the killing blows your team landed (two players of one spec
  count together). For each enemy comp: the record, the average length of wins and losses, and
  each side's damage and healing per game (your team's total against theirs). **Best against**
  is the enemy comp met at least 3 times (`MATCHUP_MIN_GAMES`) with the highest win rate of
  those won at least half the time, then more games; **worst against** is the one with the
  lowest win rate of those won less than half the time, then more games. The page doesn't name a
  kill target: the losing team is almost always all dead at the end (2v2 on 2026-12-18: 15,868
  losses with both dead, 2,349 with one), so deaths don't tell who was killed first.
- **Against each class** counts a game once per enemy class in it, however many players of
  that class there were. **Arenas** count games and wins per map, with the average length.
- **When they play** puts each game in its weekday (Monday first) and hour in the reader's
  own time zone. The busiest day and hour are the day and hour with the most games over the
  week, the earliest on a tie.
- **Performance** averages per game; "Games without dying" is the share with 0 deaths. The
  spec list leaves out games with spec 0 and shows only for more than one spec.
- **Streaks** run over the recorded games oldest first: the longest run of wins, the longest
  of losses, and the run still going.
- **Highlights**: peak rating (the highest rating after a game), the biggest rating gain and
  drop, the biggest upset (the win with the largest positive gap between the opponents'
  average MMR and the character's team's average MMR, both as they went into the game), the
  longest game, the quickest win of at least 60 seconds (`QUICKEST_WIN_MIN_SECONDS`: shorter
  wins are teams leaving at the start), and the most damage and healing in one game. A tie
  keeps the earlier game.
- **Tests:** `arena-character.spec.ts`, `arena-character-stats.spec.ts`,
  `arena-character-views.spec.ts`, `arena-character-page.component.spec.ts`,
  `scripts/generate-arena-characters.test.js`.

## Character overview

- **Code:** `spa/scripts/generate-character-summaries.js` works the numbers out at build time
  with the app's own functions; `character-summary.ts` (`raidCard`, `mythicPlusCard`,
  `arenaRows`) turns them into the cards on `/<name>-<realm>`.
- **Who has one:** every character with a counted raid kill (not a former character's, not an
  invalid log's), a valid Mythic+ run this season or a row on a rated arena ladder. A
  character with only an achievement ladder row has none, and the page says it found no
  records.
- **Identity:** the achievement ladder's row (Players.csv) when there is one, else the first
  section that has the character: raids, then Mythic+, then arena.
- **Ladder:** achievement points and the rank in the ladder's default order
  (`sortByAchievementPoints`, `rankPlaces`: the same points share a rank), out of every ladder
  row.
- **Raids:** per difficulty, the bosses the character has a counted kill of. The score and rank
  are on the hardest difficulty with a kill, on the list of the role the character played most
  there (`scoresInPlayedRole`), ranked as the [raid leaderboard](#raid-leaderboard) ranks that
  list (`scoreCharacters`, `rankScores`), out of everyone on that list. The role played most is
  the role of the specs with the most counted kills there, across every boss, and the role of
  the latest kill on a tie (`playedRole`; `leaderboardRole` uses the same count over the tank and
  damage specs). The card shows only the difficulties with a kill, hardest first.
- **Mythic+:** the season score and rank as the leaderboard has them (`rankPlayers`; tied
  players share a rank, `playerRanks`), out of every ranked player, and the rank among the
  character's realm. The best key is the highest timed key; a character with no timed key
  shows their highest key, marked over time.
- **PvP:** each bracket's rating, wins and games from the arena ladder file. The rank is the
  character's place on the Arena table with the default 50-game minimum (active players first,
  then rating: `sortArenaRows`; the same rating shares a rank, `arenaRanks`), out of every row,
  as on the [arena character page](#arena-character-page). A bracket the character has no ladder row in is left out.
- **Tests:** `generate-character-summaries.test.js`, `character-summary.spec.ts`,
  `character-overview-page.component.spec.ts`, `raid-scores.spec.ts` (`scoresInPlayedRole`,
  `playedRole`).

## Guild page scores

- **Code:** `spa/scripts/generate-guild-scores.js` picks the scores at build time
  ([data-pipeline.md](data-pipeline.md)); `guild-scores.ts` colours and compares them, and
  `rosterRows` (`guild-roster.ts`) sorts and searches the roster.
- **The scores** are the [character overview](#character-overview)'s: first the Mythic raid score,
  in the role the character played most on Mythic (its tooltip names the role), then the Mythic+
  season score. Only Mythic counts (owner's decision): a member whose score is on Heroic or Normal
  has none here, and the column's name says "Mythic raid score".
- **Colours:** the Mythic+ score has the Mythic+ leaderboard's. The raid score is coloured within
  the guild (owner's decision), because each role's leaderboard has its own scale and mixing them
  made the colours jump up and down the sorted column: `evenScoreTiers`
  (`shared/score-quality.ts`) spreads the same colours evenly over all the guild's raid scores,
  whatever the role, from gold for the best through orange, purple, blue and green to white for
  the lowest. Filters and the search don't change a score's colour.
- **Sorting** puts members without a score last in both directions, as in every column.
- **Who a score belongs to:** the character with the member's name on the guild's realm. Their
  guild at the time of a run or kill doesn't matter.
- **Tests:** `generate-guild-scores.test.js`, `guild-scores.spec.ts`, `guild-roster.spec.ts`,
  `score-quality.spec.ts` (`evenScoreTiers`), `guild-analysis-page.component.spec.ts`.

## Rated battleground leaderboard

- **Code:** `buildRatedBattlegroundAnalytics`, `rankRatedPlayers` and `ratedPlayerChanges` in
  `spa/src/app/features/pvp/rated-battleground-stats.ts`.
- Players rank by the picked metric over the games in view (all battlegrounds, or one), most
  first, then more wins, then the name. "Net rating change" adds up every game's
  `personal_rating_change`.
- **Ties** (`ratedPlayerRanks`): the same value of the metric shares a place, damage and healing
  in full, the others to the whole number shown ([Shared places](#shared-places)).
- **Changes:** the same ranking (metric and battleground) worked out again without the games
  the latest scan that found rated games added (`newRatedMatchIds`,
  [data-pipeline.md](data-pipeline.md#rated-battleground-changes)), compared with today's. The
  rank change sits beside the rank, and beside the metric what those games added to it.
  Players those games brought onto the list are "new".
- The changes stay until a scan finds more rated games, and the note above the table says
  since which scan and how many games in view that is. A battleground the new games weren't
  played on shows no changes.
- Gains are green and drops red, as on the Arena page.
- **Tests:** `rated-battleground-stats.spec.ts`, `BattlegroundCollectorServiceTests`.

## Rated BG Picker teams

The unlisted `/rated-bg-picker` page splits the players who turned up into two teams of 10 and
puts everyone else on the bench, taking turns from match to match.

- **Code:** `rosterGroups`, `shuffleWarning`, `groupShortfalls`, `canShuffle`, `benchSize`, `playMatch`, `shuffleTeams`,
  `linkedMatch`, `compositionOf`, `togglePick`, `toggleFlagCarrier`, `tickedFlagCarriers`,
  `withLeader`, `parseLeaders`, `parseTeams`, `teamsOf`, `teamGroups`, `averageItemLevel` and
  `inviteCommands` in
  `spa/src/app/features/pvp/rated-bg-picker.ts`; the shared link's `playerCode`, `pickerLink`,
  `openPickerLink`, `openLegacyLink` and `linkNote` in `rated-bg-picker-link.ts`.
- The list shows three groups, side by side from 1000 px and one under the other below that:
  Melee, Ranged, then Healers. Ranged holds the ranged damage specs (`range` in `LEGION_SPECS`),
  Healers the healer specs, and Melee everyone else: the melee damage specs, tanks, and characters
  without a known spec or that the armory doesn't know. All three always show, and an empty one
  says "Nobody on the list". Each group lists its players class by class, the classes in
  alphabetical order (`CLASSES_BY_NAME`) with a gap before each new one and no heading, and
  characters the armory doesn't know last. Within a class, players go by spec in alphabetical
  order (no known spec last), then by traits, highest first, then by name, with those whose traits
  aren't known last. Each group's heading counts its ticked players ("Melee · 1 ticked"), and the
  bar above the list counts all the ticked players.
- **Any number of players can be ticked.** Three dropdowns under "Each team" in the action bar set
  how many melee (1 to 5), ranged (1 to 5) and healers (1 to 4) each team gets, in that order as
  in the list's columns, 4, 3 and 3 at first (`COMPOSITION_CHOICES`, `DEFAULT_COMPOSITION`).
  Melee, ranged and healers are the list's three groups. Clear and a reload keep the dropdowns;
  the page opened without a link starts at 4, 3 and 3. An Ignore role counts toggle after the
  dropdowns disables all three while it is on. The dropdowns, toggle, ticked count, Shuffle and
  Clear actions and the link to How the shuffle works (below) share one
  card, on one row from 1000 px, where the link is a square "?" button at the row's end. Below
  that, where the page is at most 760 px wide and the row with Shuffle again and Change players
  needs about 907 px, the dropdowns take a row of their own and the toggle follows them above the
  count and buttons. The link, a small "? How the shuffle works", sits at the right end of the
  Each team line, before and after the shuffle alike, so the bar keeps its height.
- **Shuffle needs the three to add up to 10, and enough ticked players in each group for both
  teams.** Until then Shuffle stays off. A wrong total shows in the bar after the count, on the
  same line: "11 per team, a team is 10". A group with too few shows it in its own heading, after
  its count: "Ranged · 4 ticked need 2 more" (`groupShortfalls`). The bar keeps only the count,
  so ticking a player never widens the bar or the page; a heading too narrow for one line puts
  "need 2 more" on a second line inside the heading's height, so the list doesn't move. With
  nobody ticked only the 10 is checked. Once Shuffle is on, the bar says how many will sit out:
  "24 ticked · 4 on the bench".
- **Ignore role counts needs 20 different people ticked and does not use the three dropdowns.**
  Shuffle then picks any 20 of them, and `shuffleTeams` splits melee, ranged and healers as evenly
  as it can between the two teams. Two characters of one person still count once. With fewer than
  20 people the bar says how many more players to tick; with more, it says how many sit out. The
  toggle stays on through Shuffle again, Change players, Clear and a reload, and is part of the
  shared link. Links written before the toggle existed open with it off.
- **Each team gets exactly the healers, ranged and melee the dropdowns ask for, and the rest of the
  ticked players sit out while Ignore role counts is off.** In each group, the bench is the one
  that does best on these, in this order. While Ignore role counts is on, the same priorities pick
  20 from the whole list instead; class balance is still measured inside each player's melee,
  ranged or healer group:
  1. at least two marked flag carriers play, counted over healers, ranged and melee together,
     and every marked one plays when fewer than two are ticked; beyond that, flag carriers sit
     out like anyone else;
  2. the fewest matches sat out in a row, added up over the bench: a player who played the last
     match counts 0, one who sat it out counts how many matches in a row they have sat out;
  3. each class with a second ticked player in the group plays an even number, so both teams get
     the same count of it: rather than split 3 Hunters 2–1, the third sits out. Where that can't
     hold for every class, as few classes as possible split 2–1 (or 3–2 and so on), then as few
     as possible 1–0;
  4. the fewest matches sat out so far, added up over the bench;
  5. the most players on the bench who played the last match (not ticked after it);
  6. the rest is random.

  So the last match's bench plays the next one whenever its group has enough others to sit out.
  The even class split comes before taking turns fairly: with 3 Hunters and one ranged player to
  bench, a Hunter sits out every match and the other ranged never do. A class with one player in
  its group still plays, and when that leaves the other classes an odd number of seats (a lone
  Restoration Shaman among 10 healers, 6 of them playing), one class splits 1–0 or, now and then,
  2–1. When more than half of a group sits out, some sit out two matches in a row; those who have
  sat out the most in a row play first, and the class split only chooses between equal runs. The
  counts are in the page's link (below), so Change players, a reload and anyone opening the link
  keep them; Clear starts them again.
- The bench shows under the two teams, in the teams' order: healers, ranged, then melee, each
  class by class, with a grey bench icon after each name and in its heading. After the next
  shuffle, each player back from the bench has a green stripe beside their row and a green return
  arrow after their name, and their team's heading counts them with the same arrow: "2 back from
  the bench", on one line just left of the average item level, with no separator between them, at
  every width. The icons are `app-rated-bg-mark`, inline SVGs, not emoji.
- **Each group is split evenly between the teams, then each class within the group, then each
  spec within its class.** Healers, ranged and melee are split separately, each class by class. So
  4 Death Knights split 2 and 2, and an Arms and a Fury Warrior one each; 3 Unholy and 1 Frost
  Death Knight become Unholy + Frost against 2 Unholy. A tank counts with its class among the
  melee. The bench (above) leaves an odd number of a class playing only where it has to. Which team
  gets the extra player of an odd-sized group, class or spec, and who plays on which side, is
  random. This also applies when Ignore role counts leaves an odd total such as 3 ranged: one team
  gets 2 and the other 1 while both stay at 10 players. A character without a known spec is split with its class; one the armory
  doesn't know stays random. Item level is not balanced, and neither is a class across groups: a
  Restoration and a Feral Druid, or an Elemental and an Enhancement Shaman, can land on the same
  team.
- A player's role is the role of the spec the roster file gives them
  ([data-pipeline.md](data-pipeline.md#rated-bg-roster)): the main spec the hand list names for
  them, else the spec of their artifact with the most traits, as on the guild pages, else their
  active spec. A character the armory doesn't know has no role and counts as melee.
- **A character the list names for more than one spec has a row per spec, and one of them at a
  time can be ticked.** Each row sits in its spec's group: Keilalt as Vengeance and as Havoc both
  under Melee, Solaureus as Retribution under Melee and as Holy under Healers. Ticking another of
  a character's specs unticks the one ticked before, and drops its flag-carrier mark. The bench
  counts above follow the person (below), not the row, so a player who sat out as Havoc plays the
  next match first when ticked as Vengeance instead.
- **One person's characters can all be ticked, and at most one of them plays.** The hand list
  links them ([data-pipeline.md](data-pipeline.md#rated-bg-roster)): Zerololq and Zerolul,
  Keilalt (both specs) and Nimphel, Ticho and Zbafromtemu. A person counts once: in the bench
  counts above, in "N on the bench" (the bar's "ticked" still counts ticks), and in the check that
  each group has enough ticked players, where they count in whichever group leaves the fewest
  missing. Ignore role counts checks only the number of people instead. Before the bench, the
  shuffle picks one character per person: it tries every
  combination of the people's ticked characters that fills both teams and keeps the one whose
  bench does best on the rules above, the most flag carriers kept playing (up to two) first. Equal
  ones are random. The person then plays or sits out as that character; their other characters
  show nowhere in the match, so a person who sits out is on the bench once. Two marked characters
  of one person count as one flag carrier.

  Because bench turns go per person, a person with characters in two groups mostly plays the one
  in the group with fewer players waiting, about as often as that group's players. On the 26 Nov
  2026 list with everyone ticked and 2, 4 and 4 per team, over 1,200 matches: Zerolul (Shadow,
  ranged) played 63% of matches and Zerololq (Frost Death Knight, melee) none, Nimphel 62% and
  Keilalt none, Zbafromtemu 10% and Ticho 33%, against 61% for the other ranged, 43% for melee and
  35% for healers. Each linked person doubles the combinations tried: a shuffle took 2.6 ms with
  the list's three, 41 ms with five more pairs and 319 ms with eight more.
- **The address is the whole page, so anyone opening it sees and can carry on with exactly what
  its sender had.** It holds the ticks, the Each team numbers, the Ignore role counts choice, the
  FC marks, both teams and their leaders, the bench, the back-from-the-bench marks and every
  person's sit-out counts, so a
  Shuffle again on the link benches the same way the sender's would. Each player is a 4-character
  code made from their key, `Name-Realm` or `Name-Realm-Spec` for a character with more than one
  row (format: [frontend.md](frontend.md#url-state)). With 30 ticked and 10 on the bench after one
  shuffle the whole address is 230 characters; the names aren't readable in it.
- A link opens on the teams it records, even when a respec since has left their groups uneven.
  A player the list no longer has is left out, and the page says how many: the rest opens as it
  was, and the teams too while all 20 of their players are still on the list. When one isn't, the
  teams don't open and the page asks for a new shuffle; the ticks, marks, numbers and counts
  still open, and the teams' players count as having played the last match. A code two rows of
  the list share counts as a player the list no longer has, so a link never opens the wrong
  player. A value the page can't read opens nothing and says so.
- Links from before the short format (`a`, `b`, `leaders`: each player as their key) still open,
  on their teams, with nobody on the bench and no FC marks, which they didn't record. When both
  teams have the same number of melee, ranged and healers, and each number is on its dropdown, the
  dropdowns take those numbers (`compositionOf`); otherwise they stay at 4, 3 and 3. The link's
  players count as having played the last match, so after Change players, a player ticked again
  plays the next match before them. When the teams no longer match the list, the players still on
  it are ticked, as with a short link.
- A team lists its players in the list's groups, but Healers first, then Ranged, then Melee, each
  class by class, then by spec and traits, as above. A gap with no heading separates the groups,
  and a group the team has nobody in is left out. The team's heading shows the average of the
  item levels it knows, without a healer count: the Each team dropdowns already say how many
  healers each team has.
- **Each team has one group leader, who sends the invites.** The shuffle crowns the first of
  Zerololq, Majä, Xyhop, Zowy and Wxz, in that order, that plays on the team
  (`PREFERRED_LEADERS` in `rated-bg-picker.ts`, `Name-Realm` of each person). The list goes by
  person, so Zerolul leads for Zerololq, and Wazweaver or Íllìðäñgøðx for Wxz. A team with none
  of them gets the first healer it lists, so the first in its Healers group, or the first player
  listed when it has no healer. The list doesn't change who plays or which team they join: the
  five can sit out, and land on one team, like anyone else. The How the shuffle works page names
  them too, so change both. The leader's row has a gold crown after the name and a gold tint
  between two thin gold lines, all three fading out at both ends of the row. Clicking any other
  player of the team, anywhere from the class icon to the item level, moves the crown to them;
  the FC button doesn't. Every shuffle, Shuffle again included, crowns by the list again, and a
  player who sits out can't lead. The leaders are in the link; an old link without `leaders`, or
  naming nobody on a team, crowns that team's leader as a shuffle does.
- **Copy invites copies the leader's invites.** The button right after each team's heading puts
  one `/inv Name-Realm` line per player on the team on the clipboard, in the order the team lists
  them, leaving out the leader, who sends them (`inviteCommands`): 9 lines, joined by line
  breaks, with no line break after the last. The name is the character's, without the spec a
  two-spec character's key carries. It copies the team as it shows at that moment, so after a
  shuffle or a crown move it copies the new players without the new leader. The button says
  "Copied" in green, or "Copy failed" in orange when the browser refuses, for 2 seconds or until
  the team or its leader changes. All three labels share one spot, so the button never changes
  width, and a hidden status line says the same to screen readers. On the 27 Nov 2026 list, the
  ten longest names come to 247 characters, under the 255 a WoW macro holds.
- **Flag carriers are optional, any number can be marked, and they take turns on the bench while
  two of them play.** The `FC` button on a ticked player marks or unmarks them, in the list before
  the shuffle and in the teams after it. The bench never leaves fewer than two marked players
  playing (rule 1 above), so one or two marked play every match, and from three on they sit out in
  turn like everyone else. Because all but two at most can sit out, a few flag carriers in a group
  that benches most of its players still sit out less often than the rest of it; the more are
  marked, the closer they come to everyone else. The shuffle splits the playing flag carriers as
  evenly as it can, one each with two and 2–1 with three, drawing again until they are (at most
  1,000 tries), so every split above holds exactly as without them. One mark changes nothing about
  the shuffle. The marks stay through Shuffle again and Change players, also on a player who sat
  out, go when their player is unticked or on Clear, and are in the link.
- Traits are the count of that spec's artifact: the guild pages' count (the artifact with the
  most traits) unless the list names a main spec. The item level is the API's `avgitemlevel`,
  the ladder's figure, not the guild pages' own average of the equipped items
  ([tauri-api.md](tauri-api.md#characters-and-guilds)).
- **How the shuffle works** (`/rated-bg-picker/info`, `rated-bg-picker-info-page.component`)
  explains these rules to the players in plain words, with an example of the bench and one of
  the split. It has no link back to the picker, at the owner's choice: the browser's Back returns
  to the picker as it was, since its address holds everything. A change to a rule above changes
  that page in the same PR.
- **Tests:** `rated-bg-picker.spec.ts`, `rated-bg-picker-link.spec.ts`,
  `rated-bg-picker-page.component.spec.ts`, `RatedBgRosterExportServiceTests`,
  `CharacterArtifactReaderTests`.

## Hall of Fame

The Season Champions page, `/hall-of-fame` (issue #293): each season's best player of every
spec, its arena Gladiators, and the fastest guilds in its raid.

- **Code:** `specChampions` in `mythic-plus.ts` and in `raid-scores.ts`, `raidTierListOrder` in
  `raid-tier-list.ts`, `guildSpeedRecords` in `raid-clears.ts`, `topTitleHolders` in
  `arena-games.ts`. The build writes their results
  ([data-pipeline.md](data-pipeline.md#hall-of-fame)) and `hall-of-fame.ts` lays them out.
- **Mythic+:** each spec's first place on the leaderboard with that class and spec picked: the
  [player score](#mythic) over the runs played as that spec (`rankPlayersBySpec`), for the whole
  season and every realm. Invalid runs count nowhere. Everyone who shares the first place, with
  the same score, is named.
- **Raid:** each spec's highest score on the [raid leaderboard](#raid-leaderboard) on Mythic with
  that spec picked (`scoresBySpec`): the kills played as that spec, each boss measured against
  the best of the spec's role list. Former characters and invalid logs are left out, as on the
  leaderboard. Everyone on the same highest score is named.
- **Arena:** each bracket's best title, Gladiator in 2v2 and Season Gladiator in 3v3, under the
  [arena titles](#arena-titles) rules with the default 50-game minimum. A holder also needs the 50
  wins a season reward needs; a holder short of them is left out, and the place doesn't pass to
  the next player.
- **Fastest Guilds**, after the specs: the raid on Mythic. The fastest full clear is the first
  row of the [fastest full clears](#raid-fastest-full-clears)' Guilds list, so a pickup clear
  never holds it. A boss's record is its fastest kill credited to a named guild, the kills guild
  progression counts ([above](#raid-guild-progression-and-kill-speed)): the shortest fight, the
  earlier kill on a tie. A pickup kill never holds it, even a faster one, and invalid logs count
  for neither. The bosses come in the order raiders kill them. A record nobody holds reads
  "Unclaimed".
- A spec nobody played reads "Unclaimed". Below the Gladiators the specs are grouped Damage,
  Healers and Tanks, the order of the [tier list](#raid-spec-tier-list)'s DPS, Heal and Tank
  lists. Inside each group they follow that list on Mythic: as it reads, best first, then the
  specs nobody played in the game's order (`raidTierListOrder`). The build keeps the order with the
  season, so a sealed season keeps the order it ended with. A season without a Mythic raid shows
  the game's spec order.
- A live season's names link to the Mythic+ profile and the raid character page, a guild to its
  raid guild page on Mythic, and a record's time to its log or, for the full clear, its full
  run. A sealed season's names and guilds link to the armory and its times link nowhere, since
  the site's pages have moved on to a later season. Arena names always link to the armory.
- **Tests:** `mythic-plus.spec.ts` and `raid-scores.spec.ts` (`specChampions`),
  `raid-clears.spec.ts` (`guildSpeedRecords`),
  `raid-tier-list.spec.ts` (`raidTierListOrder`), `arena-games.spec.ts` (`topTitleHolders`),
  `hall-of-fame.spec.ts`,
  `hall-of-fame-page.component.spec.ts`, `scripts/generate-hall-of-fame.test.js`.

## Rated BG Picker statistics

The unlisted `/rated-bg-picker/statistics` page has an Every session view and one view per
window in `rated-bg-sessions.json`.

- **Code:** `readRatedBgSessions`, `matchesInSession`, `matchesInSessions` and
  `buildRatedBgStatistics` in `rated-bg-statistics.ts`.
- It lists every unique `Name-Realm` character in the picker roster, including characters with
  no games. Two roster specs for one character make one row. Linked alternate characters remain
  separate because the API rates characters, not people.
- Games, wins, losses and win rate count only archived matches whose `starttime` is inside a
  session's inclusive start/end window: the selected session's, or every session's in the Every
  session view. Rated BGs played outside the sessions never count, so the ladder's season games
  and wins aren't used. A win means the member's side is the match's winning side, as on Rated
  Battlegrounds; every match has a winning side, so losses are games minus wins.
- Current rating comes from the `ts=10` ladder, or the latest archived appearance's personal
  rating when the ladder lacks the character.
- Current MMR is the latest archived Rated BG appearance's `mmr_rating` plus
  `mmr_rating_change`, even in a past session view; the column is explicitly current, not the
  MMR at the end of that session. A missing value is shown as a dash.
- Rows start sorted by games, then wins, both descending, then name. Games, wins, losses, win
  rate, MMR and rating headers switch between descending and ascending; selecting another header starts it
  descending. Missing MMR or rating stays below real values in either direction. Session match
  totals count a match once; overlapping session windows are rejected rather than double-counted.
- **Tests:** `rated-bg-statistics.spec.ts`, `ArenaLadderExportServiceTests`.
