# Tauri API

Every job in `api/` reads the Tauri armory API. It is undocumented and inconsistent, so this
page collects what the code relies on. Each fact names its source: **code** means the
exporters encode it (see the file named); **observed** means it was seen in real responses
on that date and could change. When a fact matters to a change, check it against a live
response first.

## Requests

- One endpoint: a POST to `BaseUrl?apikey=<key>` with a JSON body
  `{ "secret": "…", "url": "<method>", "params": { … } }`. Code: `TauriApiClient`.
- Only ever call it through `ITauriApiClient`. It handles bounded concurrency, timeouts,
  retries with backoff, and reading the API's error codes. Settings come from
  `AchievementLadder/appsettings.json` or the `TAURI_API_*` environment variables.
- **Realms:** `[EN] Evermoon` (short name Evermoon), `[HU] Tauri WoW Server` (Tauri),
  `[HU] Warriors of Darkness` (WoD). Code: `CharacterHelpers` in `Tauri.Core`. The numeric
  realm ids in raid responses (`rid`, `guildrid`) are 9 = Evermoon, 11 = WoD and 12 = Tauri.
  Code: `RaidCatalog`.
- Methods in use: `character-sheet`, `character-achievements`, `character-itemappearances`,
  `character-mounts`, `character-artifact`, `character-minimal-data`, `guild-info`, `achievement-firsts`,
  `challenge-index`, `challenge-leaderboard`, `raid-rank-encounter`, `raid-log`, `pvp-match`,
  `arena-ladder`.

## Errors

- An error is HTTP 400 with a body like
  `{"success":false,"errorcode":13,"errorstring":"guild not found"}`.
  `TauriApiResponseResult.ApiErrorCode` exposes the code. Code: `TauriApiClient`.
- `TauriApiClient` prints a "Skipping …" line for every request that fails. A caller for which one
  error code is a normal answer passes it as `expectedErrorCode`: the result is the same, but that
  error prints nothing.
- `13` (`GuildNotFoundErrorCode`): the guild doesn't exist on that realm.
  GuildCharacterExporter removes such guilds, at most 5% of the guilds per run.
- `6` (`CharacterNotFoundErrorCode`): the character doesn't exist on that realm (renamed,
  transferred or deleted). `CharacterScanner` reports it as `CharacterNotFound`, so
  AchievementLadder can drop such a rare item owner but keep one whose scan only failed
  ([data-pipeline.md](data-pipeline.md#rare-item-findings)).
- Treat a failed lookup as "unknown", never as an answer. For example, a failed or incomplete
  `character-sheet` never makes a character guildless.

## Characters and guilds

- `character-sheet`: a guildless character has `guildName: ""`. Code:
  `RaidLogGuildAndCharScanService`.
- `character-sheet` `level` is the character's level. GuildAnalysisExporter keeps only level 110
  characters, and leaves out one whose sheet doesn't load in that run. Code:
  `GuildAnalysisExporter/GuildMemberExportService`.
- `avgitemlevel` is the item level the ladder shows: `CharacterScanner` reads it from
  `character-achievements` (`CharacterResponseMapper.ReadItemLevel`). Observed 2026-11-24:
  `character-sheet` and `character-artifact` carry it too, with the same value.
  GuildAnalysisExporter works out its own average from the equipped items instead
  (`CharacterItemLevelCalculator`).
- `character-artifact` returns every artifact the character owns (main-hand piece only, one per
  spec). Code: `CharacterArtifactReader` in `Tauri.Core`, used by GuildAnalysisExporter,
  RatedBgRosterExporter and RaidLogExporter (`RaidTraitReader`, the traits of a raid kill's
  members). Observed 2026-11-24: its response also carries the `character-sheet`
  fields (`guid`, `name` as the armory spells it, `race`, `gender`, `class`, `level`, `avgitemlevel`,
  `activeSpec`, `talents_legion_<n>`), so RatedBgRosterExporter makes this one request per
  character.
  - **Traits** = the sum of `purchasedrank` over `artifacts[].artifact.artifactpowers`, for the
    artifact with the highest sum. The free first trait (`isfirstbonus`) and relic ranks don't
    count.
  - `artifact_knowledge` is the Artifact Knowledge level.
  - The fishing artifact, Underlight Angler (133755), comes back with the weapons but belongs to
    no spec.
  - Observed 2026-10-14: `artifacts[].artifact.xp` is that weapon's unspent artifact power, not
    a lifetime total.
- Observed 2026-10-17: deleted or transferred characters come back from
  `character-minimal-data` with no name and class 0.
- `character-itemappearances` lists the owned appearances by item id, in groups
  (`itemappearances.owned`, an array of arrays). Code: `ItemAppearanceCounter`. Observed
  2026-10-26: all 85 owners of a tracked elite piece in `RareItems.json` were the piece's own
  class, which suggests the list is the character's, not the account's (not checked further).
- `character-mounts` gives the character-sheet fields plus `mounts`, an array of
  `{ spellid, spellname, spellicon, itementry, quality, creatureid, modelid, model_url }`. A
  mount is its summon spell: observed 2026-12-04, `itementry` was 0 on every mount read, so
  `rare-mounts.txt` lists each mount's spell id next to its item id
  ([data-pipeline.md](data-pipeline.md#rare-mounts)). Code: `MountCollectionReader`, which
  counts distinct spell ids above 0 and treats a response without a `mounts` array as a failed
  scan.

## Mythic+ (`challenge-index`, `challenge-leaderboard`)

- Evermoon's leaderboard also holds every Tauri run, so asking Tauri only returns it a second
  time. WoD has its own for its runs up to the night of 1 December 2026: read on 2026-12-25, the
  newest run on any of its nine finished 2 December 00:48 UTC, and Hookers' later runs, with
  other WoD players' in Court of Stars, were on Evermoon's. The exporter asks Evermoon and WoD. Code:
  `MythicPlusExporterOptions`.
- Empty affix slots come back as id `0`. Affix slots unlock at +4, +7 and +10, in that order.
  Characters the API no longer knows come back with `playerinfo: {}`. Both are dropped. Code:
  `ChallengeResponseParser`.
- A list comes either as an array or as an object keyed by id (`{"197": {...}}`); the parser
  reads both. Code: `ChallengeResponseParser`.
- A run names its players as they are now: after a rename, every past run comes back under the
  new name, race and gender. Checked 2026-11-13 with Lastguard → Héll on Evermoon: the 13:11
  UTC read listed his runs without him, and the 15:38 UTC read listed all of them under Héll.
  `MythicPlusRenames` gives runs back to an old name
  ([data-pipeline.md](data-pipeline.md#renamed-mythic-characters)).
- After a realm transfer, the character's runs from the old realm come back under a placeholder
  name `M#<number>` on the old realm, with the class, race and gender but no guild. The
  character on its new realm only has the runs played there. Checked 2026-12-10 with
  Mónikanénje, Evermoon → Tauri: the 06:12 UTC read listed his 289 runs under Mónikanénje
  (Evermoon), and the 13:00 UTC read listed the same runs under M#2497475 (Evermoon). The other
  way round, checked 2026-12-11 with Olcsojatek, Tauri → Evermoon: the 13:07 UTC read listed
  his 23 runs under Olcsojatek (Tauri), and the 17:04 UTC read listed the same runs under
  M#27485672 (Tauri). `MythicPlusTransfers` gives them to the character on its new realm
  ([data-pipeline.md](data-pipeline.md#transferred-mythic-characters)). On 2026-12-11 the
  players table held 133 `M#<number>` rows; which of them are transfers wasn't checked.
- After a race change, a character can vanish from its older runs: its slot in `players` comes
  back as `{}`, without a name, a spec or an id. Observed 2026-12-22 with Hookers (WoD), Blood
  Elf → Tauren: between the 06:02 and 13:02 UTC reads, 83 of his 124 runs lost him, all from
  before 2 December 2026, and the 41 later ones kept him. All 83 are on WoD's own leaderboards.
  That the race change broke his link to those is an inference. `MythicPlusRestoredRuns` puts
  him back
  ([data-pipeline.md](data-pipeline.md#restored-mythic-runs)).
- The guild on a run is the character's guild now, too. Between the 13:07 and 16:51 UTC reads
  on 2026-12-11, 10 characters' guilds changed on their old runs, Vandire's included, whose
  newest run was from 23 November. Players.csv, from the previous night's scan, still had the
  old guilds.
- Icons are names without a host. `dataUrlPrefix` (`legion-`) picks the expansion's static
  server: `https://legion-static.tauri.hu/images/icons/large/<icon>.png`. Code:
  `MythicPlusCatalog.IconUrl`.
- Some dungeons are listed but not open yet. `MythicPlusCatalog.UnreleasedChallengeIds` skips
  them (227, 233, 234, 239). Remove an id when that dungeon opens.
- The season's name and start date are constants in `MythicPlusCatalog`. Edit them for a new
  season, and run the exporter with `--allow-shrink`.
- Observed 2026-10-05: `medal` matches the timer cutoffs exactly (a bronze time equals the
  timer).
- A single dungeon's `challenge-leaderboard` can stop answering for a while while the others
  answer. On 2026-11-18 at 08:03 Evermoon's Eye of Azshara and Darkheart Thicket timed out on
  all 8 tries (5m 38s each), and Halls of Valor took 5m 24s; the 00:01 daily update had failed
  on the same step. The exporter reads failed leaderboards again in later rounds
  ([data-pipeline.md](data-pipeline.md#publishing-safety)).
- `challenge-leaderboard` sends the dungeon's whole season, uncompressed: the server ignores
  `Accept-Encoding: gzip`. Measured 2026-12-20: Evermoon's Court of Stars (about 10,850 runs)
  was 25.3 MB, about 2.3 KB per run, so the season's 136,000 runs are about 320 MB a read;
  WoD's was 0.1 MB. The 30-second request timeout covers the whole download, so on a
  19 Mbit/s line four leaderboards read at once took 31–44 s each and timed out over and over,
  filling the line for minutes. `ChallengeLeaderboardReader` reads one leaderboard at a time:
  alone, a dungeon took 11.5 s (#385).
- A run's `guildrank` and `guildinfo` name the guild the armory credits it to: `guildinfo.name`
  when `guildrank` is above 0. A run that isn't a guild run has `guildrank` 0 and
  `guildinfo: {}`. Observed 2026-12-07: about 400 credited runs of the season have an empty
  `guildinfo` (the guild is gone); the exporter counts them as runs without a guild. Code:
  `ChallengeResponseParser`.
- The credit is set when the run ends and doesn't follow the members. Observed 2026-12-07 over
  the last 3 days of runs: 93 credited runs had only one or two members in the credited guild
  by then, and 15 runs with three of five members in one guild had no credit, so the rule isn't
  "three of the five members now". The guild's name does follow a rename (WARSONG's runs from
  before it was renamed from Voidlords come back as WARSONG).
- `guildinfo` has no realm. The response's `realm` names the leaderboard: `[HU] Tauri WoW Server`
  on Evermoon's (which holds Tauri's runs too), `[HU] Warriors of Darkness` on WoD's. The
  exporter puts a guild on a realm from the realms of its runs' players
  ([data-pipeline.md](data-pipeline.md#mythic-files)).
- `challenge-leaderboard-guild` (`{r, id}`) returns exactly the runs of `challenge-leaderboard`
  whose `guildrank` is above 0, with the same fields (observed 2026-12-07 on every dungeon of
  both leaderboards). It adds nothing, so the exporter doesn't call it: reading it for every
  dungeon took 51 s and 120 MB.

## Raid logs (`raid-rank-encounter`, `raid-log`)

- Only The Emerald Nightmare is tracked (map 1520). Difficulties: 14 Normal, 15 Heroic,
  16 Mythic, 17 LFR. Code: `RaidCatalog`.
- Legion raids of Evermoon and Tauri characters are all logged under `[HU] Tauri WoW Server`.
  WoD logged its own until 29 November 2026; the raids WoD characters have joined since
  2 December are under Tauri too, and WoD's list has no newer kill (checked 2026-12-29). Log ids
  are per realm. Code: `RaidLogExporterOptions` (checked 2026-10-12). Evermoon lists none, but the exporter still asks it: that costs little, and it
  could change.
- `raid-rank-encounter` takes a realm, boss and difficulty and lists every kill of that boss.
  Checked 2026-10-12: all 540 Emerald Nightmare kills in the realm's last 20,000 `raid-last`
  logs were in the rankings. `raid-log` gives one kill's details; the exporter skips a log
  whose details describe another raid, boss or difficulty, or nobody. Code: `RaidLogReader`,
  `RaidLogResponseParser`.
- **A member's realm.** A member with an armory link (`link`, HTML-escaped:
  `r=[HU] Tauri WoW Server&amp;n=Name`) plays on the realm it names. On Tauri's logs the
  Evermoon and WoD characters come without one (`valid_player: false`), and nothing else in the
  log names their realm. Their `guid` tells: it's the one the armory gives the character on its
  own realm (`guid` in `character-artifact`). A name can't tell, since the same name, class, race
  and gender can exist on both realms (Melchîor does). Checked 2026-12-29 on 3,121 unlinked
  characters of 415 Tauri logs: 2,952 guids matched on Evermoon, 37 on WoD (the first in a kill
  of 2 December 2026), none on Tauri and none on two realms. The other 132 matched nowhere: the
  character was renamed, transferred or deleted since. So an unlinked member of a Tauri log is
  WoD's when WoD has that name with that guid, else Evermoon's
  ([data-pipeline.md](data-pipeline.md#raid-log-realms)); on another realm's log it's the log's
  realm. Code: `RaidLogResponseParser.MemberRealm`, `RaidMemberRealmResolver`.
- A log names only the guild of members with an armory link, so Evermoon and WoD
  raiders look guildless in it. The exporter takes each character's current guild from Players.csv
  (`PlayerGuildDirectory`).
- Observed 2026-10-12: LFR has no logs on any realm. LFR-only raiders therefore never appear.
- **Loot has no item level.** `raid-log` lists each item as
  `{ itemid, count, random_prop, random_suffix }` with a count of 1 and both random fields 0: no
  item level, bonus ids or sockets. Checked 2026-12-29 on 1,134 items of 286 logs, every boss on
  Normal, Heroic and Mythic, WoD's logs included. Only gear someone wears has them, in
  `character-sheet` (`ilevel`, `bonus_list_ids`): bonus 1807 is Normal (from 850), 1805 Heroic
  (from 865), 1806 Mythic (from 880), and 1808 a socket. That shows what raiders kept, not what
  dropped: of 3,314 Emerald Nightmare items worn by 1,586 raiders that day, none had a socket.
- A `raid-log` member has no artifact traits. The exporter reads them from `character-artifact`
  when it first exports the kill ([data-pipeline.md](data-pipeline.md#raid-log-traits)).
- **One raid run, one instance.** `raid-log` has an `instance_uid`; every kill made in the same
  raid instance carries the same one, and a different run has a different one. Checked
  2026-10-30: all 10,495 Emerald Nightmare logs have one, no instance has the same boss twice,
  and 1,247 of 1,738 instances have all seven bosses down. A Mythic instance can stay open the
  whole lockout week, so the kills of one instance can be days apart. Code:
  `RaidLogResponseParser`, `RaidLogDatasetBuilder.Clears`.
- **`killtime` is the moment of the kill**, so a fight was pulled at `killtime` minus
  `fight_time`. Checked 2026-10-30 on the 7,482 pairs of back-to-back kills inside full clears:
  none starts before the kill before it ended, while one would if `killtime` were the pull.
- The API's `encounter_order` is not the Encounter Journal order (it puts Ursoc second).
  `RaidCatalog.Bosses` holds the real order. Code: `RaidCatalog`.
- **Guild names are wrong for Evermoon guilds.** On a Tauri log, an Evermoon guild
  (`guildrid` 9) comes back with the name and faction of the *Tauri* guild that has the same
  id, or with no name at all. `RaidGuildResolver` takes the most common Players.csv guild among
  that guild's raiders, and accepts it only when `guild-info` on Evermoon returns the same
  guild id. Confirmed names are cached in the boss files; a guild no candidate confirms stays
  unnamed and is tried again next run. A pickup group has `guildid` 0. Code:
  `RaidGuildResolver`.
- **A guild run with outsiders gets no guild.** The rule isn't documented. Observed 2026-10-29,
  counting each player's guild in Players.csv (so their guild today):

  | Difficulty | Kills | With no guild | of them, half or more of one guild | of them, 80% or more | Credited kills: median share of the guild |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | Normal | 4,870 | 2,856 | 667 | 7 | 86% |
  | Heroic | 4,775 | 2,077 | 837 | 18 | 86% |
  | Mythic | 623 | 142 | 109 | 7 | 95% |

  The site keeps the API's credit ([scoring.md](scoring.md#raid-guild-progression-and-kill-speed)).
- **Genders are wrong.** The raid API reports almost everyone as male. The build corrects the
  race icons on the leaderboard, the log page and the boss page from Players.csv
  (`scripts/generate-raid-genders.js` writes `raid-genders.json`; `raidRaceIcon` in
  `raid-display.ts` applies it).
- A few logs pair a class with another class's spec. Those members get spec 0 and are left out
  of the spec rankings. Code: `RaidCatalog.ValidSpecId`.
- Talents come as one string per member, for example `"Za!1212212"`: class and spec letters,
  then one 0-based column per tier, with `.` for none. The talent trees, their tooltips and
  the item names come from TauriShoot (below).
- Trinkets are `trinket_0` and `trinket_1`; an empty slot has no item id.

## TauriShoot (`legion-shoot.tauri.hu`)

The Legion database site. RaidLogExporter reads three of its endpoints, with no key:

- `?talent-frag&c=<classId>`: a class's talent tiers, each talent's spell id, name and icon.
  Each tier lists its choices left to right; a choice is one talent for the whole class (spec
  `"0"`) or one per spec, as an array or an object keyed by spec id. Numbers come as strings.
  If any class can't be read, the last `talents.json` and `talent-tooltips.json` stay. Code:
  `TauriShootTalentSource`. Checked 2026-10-15 against tauriprogress, which decodes the same
  raid logs: all 756 talents of the 36 specs matched.
- `?item=<id>&xml`: an item's name, quality, icon and tooltip, the tooltip as HTML in
  `<htmlTooltip>`. Code: `TauriShootItemSource`, and `RaidItemTooltipParser` for the tooltip.
  Observed 2026-12-29 over the 148 Emerald Nightmare items:
  - It's always the item's base version. Bonus ids change nothing (`&bonus=1805`, tried on the
    tooltip request below), so there is no Heroic or Mythic tooltip.
  - Amounts that scale with item level come out as `0` on 16 of the 18 trinkets ("dealing 0
    Nature damage"), and some intervals stay unresolved ("every ${10 sec1}.2 sec", "every 0.5.1
    sec"). [data-pipeline.md](data-pipeline.md#item-tooltips) says how the exporter cleans them.
  - A relic's tooltip has no relic type and no trait.
- `ajax/ajax.php?spell=<id>&power2`: a spell's tooltip, the request TauriShoot's own
  `power.js` embed makes. It answers JavaScript,
  `$TauriPower.registerSpell(<id>, 0,{icon: '…',tooltip_enus: '…'}, "legion");`, with the
  tooltip as HTML in a single-quoted string. A spell it doesn't know comes back as `{}`. About
  1 kB and 0.2 s per spell. Code: `TauriShootSpellTooltipSource`.
- `?spell=<id>` is the page for people: about 15 kB of HTML, and no CORS headers, so the site
  can't read it from the browser.

What building the elite PvP list ([data-pipeline.md](data-pipeline.md#elite-pvp-items)) found,
observed 2026-10-26:

- `?search=<words>` is the only way to list items: the words must all appear in the name, and
  the results are capped at 300 per kind (items, NPCs, quests…), as `new Listview({ template:
  'item', … data: [...] })` blocks in the HTML. Each item there has `id`, `name` (with its quality
  digit in front), `quality`, `level`, `classs`, `subclass` and `reqclass`, but no name
  description. The `?items=…&filter=…` listings ignore their filters and return the first 300
  items, and `?itemsets` holds only some sets (one Death Knight PvP set).
- `?item=<id>&xml` carries a tooltip's name description as `<b class="dsc q2">Season 12
  Elite</b>`: "Season N", "Warlords Season N" or "Legion Season N", with " Elite" on an elite
  piece. The usable classes are `<span class="c<classId>">` spans after "Classes:"; six
  Vindictive cloaks have none.

Tooltip quirks, observed 2026-10-22 over the 603 talent spells. The exporter cleans them up as
[data-pipeline.md](data-pipeline.md#talent-tooltips) describes.

- Amounts that scale with attack or spell power come out as `0` ("dealing 0 Nature damage")
  or as a stand-in number ("dealing 1 Frost damage", once even a spell id).
- Some formulas stay unresolved: `${15 sec-1.5}`, `$192082s%`, "every 0 sec1 sec", "by %".
- Reductions carry a minus: "cost -10% less Rage", "by -25%".
- Rage, Runic Power and Pain costs read ten times too high (Focused Rage: "200 Rage"). Not
  checked in game.
- A spell with charges shows its short per-use cooldown (Shimmer 0.5 sec, Rune Tap 1.5 sec), not
  its recharge. Disengage, Ranger's Net and Hungering Rune Weapon show "1 sec cooldown".
- A self-cast spell shows "Unlimited range", and a passive talent "Instant".

## Arena ladder (`arena-ladder`)

Code: `ArenaLadderReader` and `ArenaLadderParser` in `Tauri.Core`, used by `ArenaLadderExporter`.

- `params`: a realm `r` and the team size `ts`: 2 or 3 for arenas, 10 for Rated BGs. Without
  `ts` the API answers errorcode 1, "invalid request". Observed 2026-10-25: `ts` 5 returns an
  empty ladder. Checked 2026-12-02: `ts` 10 returns the Rated BG ladder.
- **One ladder for all three realms.** Asking Evermoon, Tauri or WoD returns the same list,
  holding every realm's players (`realmName`, `RealmId` 9, 11 or 12). The exporter asks
  Evermoon. Observed 2026-10-25.
- One response holds the whole ladder, sorted by `personal_rating`: there is no paging
  (`resultcountperpage` is 0). On 2026-10-25 that was 773 players in 2v2 and 162 in 3v3.
- Each entry has `Guid`, `realmName`, `character-minimal-data` (name, class, race, gender,
  guild, faction), `played_season` and `wons_season`, `played_week` and `wons_week`,
  `personal_rating`, `rating_best_season`, `rating_best_weekly`, `lastspecid` (0 for a few) and
  `Slot` (0 = 2v2, 1 = 3v3; the `ts=10` entries use 3).
- The `ts=10` ladder has the same season fields and current personal rating, but no MMR.
  Rated BG Statistics takes current MMR from the character's latest `pvp-match` appearance.
  Checked 2026-12-02.
- `prev_personal_rating` is always 0, so the ladder alone can't show rating movement.
  Observed 2026-10-25.
- The ladder keeps a character's season through a transfer or restore that gives it a new
  GUID: the new GUID carries the whole record. Observed 2026-10-25 for four characters whose
  matches were split across GUIDs.
- Only characters with a rating are listed. Observed 2026-10-25: of the 1,204 characters the
  2v2 match data had seen, the 436 on 0 rating were missing (all under 50 games), and so were
  two with a rating, probably deleted (not checked).

## PvP matches (`pvp-match`)

Code: `BattlegroundCollector`, `ArenaMatchArchive`. The Arena page reads the ladder above; the
arena character page reads the rated arena matches the collector keeps
([data-pipeline.md](data-pipeline.md#arena-match-archive)).

- Match ids are shared by all three realms: the same id returns the same match whatever `r`
  is.
- `bgtype`: 0 = battleground, 2 = rated 2v2, 3 = rated 3v3 **and** every skirmish. Only
  `isranked` matches count.
- **`winner` holds the losing side.** A player won when `side != winner`. `winner == 2` means
  no winner was recorded; such a game counts as a win only for players whose rating went up.
- Observed 2026-10-17: `personal_rating` is the rating going into the game, so the current
  rating is the latest game's rating plus its `personal_rating_change`. Ids are assigned when
  a match ends, so `starttime` isn't in id order.
- Observed 2026-10-17: the armory's `character-sheet` arena data (`characterArenaTeamInfo`)
  is all zeros. Arena ratings come from `arena-ladder`.
- A match has `mapid`, `mapname`, `starttime` (Unix seconds), `length` (ms), the two teams'
  `winnermmravg` and `losermmravg`, and per member `guid`, `realmName`, `side`, `specid`,
  `personal_rating` and `personal_rating_change`, `mmr_rating` and `mmr_rating_change`,
  `damage_done`, `healing_done`, `damage_taken`, `healing_taken`, `killing_blows`, `deaths`
  and `character-minimal-data` (name, class, race, gender, faction, guild). Observed
  2026-11-08: rated 2v2 has 4 members and rated 3v3 6; a few members come with `specid` 0; a
  character's first rated games start from `personal_rating` 0; some rated wins last a few
  seconds (the other team left).
- Observed 2026-11-08: 18 of the 40 matches from 166630 to 166669 were rated arenas, on seven
  maps (Black Rook Hold Arena, Ruins of Lordaeron, Dalaran Sewers, Tol'Viron Arena, Nagrand
  Arena, The Tiger's Peak, Ashamane's Fall). A request took 87 ms at the median, read one at a
  time.
