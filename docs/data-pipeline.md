# Data pipeline

The site has no server. Console apps in `api/` call the Tauri API and write data files into
`spa/src/`. Scripts commit those files to `main`, and every push to `main` rebuilds and deploys
the site.

```
Tauri API ──► api/ console apps ──► spa/src/ data files ──► commit on main ──► Pages deploy
                                            │
                            spa/scripts/prepare-app.js (npm start / npm run build)
                                            ▼
                         spa/src/assets/data/ (generated, git-ignored)
                                            ▼
                         DataFileService in the browser (file?v=<content hash>)
```

## Who writes what

| File or folder in `spa/src/` | Written by | Commit message | Read by |
|---|---|---|---|
| `Players.csv`, `lastUpdated.txt`, `RareAchievements.json` | `AchievementLadder`, `MissingPlayerFinder` | `sync data` | `prepare-app.js`, the ladder pages |
| `RareItems.json` | `AchievementLadder` | `sync data` | Rare Items page |
| `RareItemFindings.json` | `AchievementLadder` ([below](#rare-item-findings)) | `sync data` | Rare Items' New findings page |
| `RareMounts.json` | `AchievementLadder` ([below](#rare-mounts)) | `sync data` | the unlisted Rare mounts page |
| `elite-pvp-items.json` | built once from TauriShoot, then kept by hand ([below](#elite-pvp-items)) | `feat:` / `chore:` | Rare Items page, `AchievementLadder` |
| `battlegrounds.json`, `battleground-collector-state.json`, `rated-battlegrounds.json` | `BattlegroundCollector` | `sync data`, `sync arena data` from `Run-Arena.cmd`, the `Run-QuickUpdate.cmd` commit, or `sync rated bg statistics data` | Battleground and Rated Battleground pages |
| `rated-bg-roster.json` | `RatedBgRosterExporter`, from `Run-RatedBgRoster.cmd` only ([below](#rated-bg-roster)) | `sync rated bg roster data` | the unlisted Rated BG Picker |
| `rated-bg-ladder.json` | `ArenaLadderExporter --include-rated-bg`, from `Run-RatedBgStatistics.cmd` only ([below](#rated-bg-statistics)) | `sync rated bg statistics data` | Rated BG Picker Statistics |
| `rated-bg-sessions.json` | kept by hand ([below](#rated-bg-statistics)) | feature commits, or `sync rated bg statistics data` | Rated BG Picker Statistics |
| `arena-ladder-2v2.json`, `arena-ladder-3v3.json` | `ArenaLadderExporter` | `sync data`, `sync arena data` from `Run-Arena.cmd`, or the `Run-QuickUpdate.cmd` commit ([below](#the-daily-update)) | Arena, Arena Statistics and arena character pages |
| `arena-matches.json` (not deployed) | `BattlegroundCollector` ([below](#arena-match-archive)) | as the battleground files | `prepare-app.js`, which splits it into the arena character files |
| `mythic-plus-data/` | `MythicPlusExporter` | `sync data`, `sync mythic plus data` from `Run-MythicPlus.cmd`, or the `Run-QuickUpdate.cmd` commit | `/mythic-plus/*` |
| `raid-log-data/` | `RaidLogExporter` | `sync data`, `sync raid logs data` from `Run-RaidLogs.cmd`, or the `Run-QuickUpdate.cmd` commit | `/raid-logs/*` |
| `guild-analysis/<key>.json` | `GuildAnalysisExporter`, once per guild in the daily update | `sync data` | the hidden guild pages |
| `EmeraldNightmare.json`, `TrialOfValor.json`, `RealmFirstAchievements.json`, `ap-chest-looters.json` | edited by hand ([below](#raid-race-files) for the race files) | `chore:` / `feat:` | Race to Emerald Nightmare, Race to Trial of Valor, Realm First History, AP Chest Looters |
| `hall-of-fame-seasons/<season>.json` | `npm run hall-of-fame:seal`, once a season is over ([below](#hall-of-fame)) | `chore:` | `prepare-app.js`, for the Season Champions page |

The scan inputs live under `api/AchievementLadder/Data/`. `BattlegroundCollector` (from the
members of every match it reads, arenas included) and the two `*GuildAndCharScan` jobs append
new guilds and guildless characters to the realm lists;
`GuildCharacterExporter` removes guilds that no longer exist; `RealmFirstAchievements` rewrites
`valid-realm-first-characters.txt`. `sync data` commits these lists too. The scans only append,
and skip a name already listed, ignoring case. `guildless-characters.txt` holds one
`Name-[EN] Evermoon` line per character, always with the API realm name, whatever spelling the
source used (`GuildListFiles`). Four files there are kept
by hand: `invalid-raid-logs.txt`, the raid kills that don't count ([below](#invalid-raid-logs)),
`rated-bg-players.txt`, the Rated BG Picker's players ([below](#rated-bg-roster)),
`rare-items.txt`, the rare items that aren't elite PvP pieces, as `Name - ID` lines, and
`rare-mounts.txt`, the mounts of the Rare mounts page ([below](#rare-mounts)).
AchievementLadder looks for those items and every piece in `spa/src/elite-pvp-items.json` in each
character's appearance collection, and writes the owners to `RareItems.json` and what's new
since the last scan to `RareItemFindings.json` ([below](#rare-item-findings)). It reads each
character's mount collection too, for the `MountCount` column of Players.csv and the owners in
`RareMounts.json`.

## The daily update

`api/Run-DailyUpdate.cmd` runs `Run-DailyUpdate.ps1`, which builds once and then runs these
steps in order. The step names are the values `-From` accepts.

1. `MythicPlus`: MythicPlusExporter
2. `RaidLogs`: RaidLogExporter
3. `MythicPlusNames`: MythicPlusGuildAndCharScan
4. `RaidLogNames`: RaidLogGuildAndCharScan
5. `RealmFirst`: RealmFirstAchievements
6. `Battlegrounds`: BattlegroundCollector
7. `ArenaLadder`: ArenaLadderExporter
8. `GuildCharacters`: GuildCharacterExporter
9. `Ladder`: AchievementLadder
10. `MissingPlayers`: MissingPlayerFinder
11. `RaidLogGuilds`: RaidLogExporter again, now with the new Players.csv
12. `GuildAnalysis`: GuildAnalysisExporter, once for each guild in `$guildAnalysisGuilds`
13. `Publish`: one `sync data` commit of the paths in `$publishPaths`, then a push

So a night's run is one commit and one Pages deploy, the guild pages included.

- Before the build it checks that you're on `main` and, unless `-NoPush` is given, level with
  `origin/main`, so a push that would be rejected fails in the first minute, not after the
  scan.
- `-From <Step>` resumes after a failure, `-NoPush` commits without pushing, and
  `-MaxShrinkPercent` (default 2) sets the shrink gate.
- The commit message must stay exactly `sync data`: `discord-on-push.yml` matches on it. The
  commit uses `git commit --only` on the publish paths, so unrelated staged work never rides
  along.
- The raid log files take every player's guild, and the name of an Evermoon guild the API
  doesn't name, from Players.csv ([tauri-api.md](tauri-api.md#raid-logs-raid-rank-encounter-raid-log)),
  and every export works them out again for all its logs, old ones included. `RaidLogs` has
  to run early, because `RaidLogNames` reads its kills for the night's scan, but at that point
  Players.csv is still the last night's. `RaidLogGuilds` exports again after `Ladder` and
  `MissingPlayers` (a normal run, never `--full`), so the night's commit has the guilds the
  scan just read. Without it a guild merged or renamed that day shows its kills as a pickup
  group and its players under the old guild until the next raid log export. A run that
  finds no new kill keeps the `newLogs` of the first one. When it fails, the files from
  `RaidLogs` go out as they are, and the log names `Run-RaidLogs.cmd`.
- `MythicPlus`, `RaidLogGuilds` and `GuildAnalysis` are the steps that don't stop the run.
- When MythicPlus fails
  for any reason (a leaderboard that never answered, the shrink check, a crash), the log says
  so in yellow, `spa/src/mythic-plus-data` is left out of the night's commit so the site keeps
  the last export, and the run goes on with `RaidLogs`. The end of the log repeats it and
  names `Run-MythicPlus.cmd` to refresh Mythic+ on its own. A step that should behave the same
  gets an `OnFailure` entry in `$steps`: the path to leave out and the script that refreshes it.
  An entry with no path to leave out (`RaidLogGuilds`) only warns: the step's files go out as
  they were before it ran.
- A guild whose scan fails is named in the log and keeps its last file (the exporter writes
  through `AtomicFile`), and the rest of the night's data still goes out. `-From GuildAnalysis`
  scans every guild again and publishes, as `sync data` like any run.
- The script turns off the console's QuickEdit mode: in a classic console window a stray click
  starts a text selection that freezes every program writing to the window until Esc is
  pressed.
- The Players.csv baseline for the shrink gate comes from `git show` redirected by `cmd`, so
  the file is written as raw bytes, not re-encoded by PowerShell.
- Retry queues (`MissingGuildsToScan.txt`, `MissingPlayersToScan.txt`) and run logs live in the
  git-ignored `api/.work/`.
- `MythicPlusNames` and `RaidLogNames` don't fail over a leaderboard or character sheet that
  didn't load. They only add names, so they warn, and the next run catches up. MythicPlusNames
  reads each leaderboard once, without the export's retry rounds ([below](#publishing-safety)):
  right after an export that gave up on a leaderboard, more rounds would only wait on it again.
- `MissingPlayers` works in rounds and stops once a round resolves nobody: characters gone from
  the realm fail every time. A character already in Players.csv only gets its rare achievements
  refreshed, which needs `character-achievements` alone.
- `Run-MythicPlus.cmd`, `Run-RaidLogs.cmd` and `Run-Arena.cmd` refresh one dataset on its
  own. Their arguments go to the exporter (`Run-MythicPlus.cmd --allow-shrink` at a season
  reset). `Run-RaidLogs.cmd` runs the raid log export through QuickUpdate
  (`QuickUpdate --raid-logs`, followed by RaidLogExporter's `--realm`, `--full` or
  `--allow-shrink`), so it prints the quick update's raid lines rather than the exporter's
  full table.
- `Run-RatedBgRoster.cmd` refreshes the Rated BG Picker's players ([below](#rated-bg-roster)).
  It isn't a step of the daily update, so the roster changes only when you run it.
- `Run-RatedBgStatistics.cmd` refreshes the Rated BG match archive, `ts=10` ladder and roster,
  then commits those files, the arena match archive the collector also writes, and
  `rated-bg-sessions.json` as `sync rated bg statistics data`.
  It isn't a step of the daily update.
- `Run-QuickUpdate.cmd` is the refresh to run during the day. It runs the `QuickUpdate` console
  app, which runs the Mythic+ export, the raid log export, then BattlegroundCollector and the
  arena ladder export, in that order, in one process, and publishes what changed in one commit. The message names the changed datasets in the same
  order: `sync mythic plus, raid logs and arena data`, `sync raid logs and arena data`,
  `sync arena data`, and so on. It passes no arguments: `--allow-shrink` and `--full` go
  through the single scripts.
- The arena dataset of `Run-QuickUpdate.cmd` and `Run-Arena.cmd` is everything the two arena
  jobs write: the ladders, and the collector's files (`arena-matches.json`, the battleground
  files and its state, and the guild and guildless-character lists it appends to), so the
  arena character pages follow the ladder during the day. Both run the collector first; when
  it fails, the ladder isn't read and no arena file is committed. `Run-Arena.cmd`'s arguments
  go to ArenaLadderExporter. QuickUpdate passes the collector a `TextWriter.Null`, so its
  per-match lines don't show; a day's new matches take a few seconds to read.
- QuickUpdate prints only a heading per export, each dungeon's leaderboard as it is read (and
  each retry round, [below](#publishing-safety)), and
  at the end how long the three took and what each added (`QuickUpdateReport`): new Mythic+ runs
  (the change in the run count), new raid logs (kills missing from the last export's boss files,
  split by difficulty), how many characters it made a `character-artifact` request for
  ([below](#raid-log-traits)), with how many of them still failed after the retry rounds, how
  many rated arena matches the collector added to the archive, and per arena bracket the change in games played (each listed player's
  season games, summed, so one 2v2 match counts up to 4). With `--raid-logs` it prints the
  raid heading and the raid lines only. A third raid line says how many raiders' realms couldn't
  be checked ([below](#raid-log-realms)), when there are any. `Run-MythicPlus.cmd`, `Run-Arena.cmd` and the
  daily update run the exporters' own programs, with their full tables. QuickUpdate leaves
  out the raid exporter's progress lines and warnings (a skipped log, a listed invalid log it
  doesn't have, a talent tooltip TauriShoot couldn't give, the characters whose traits failed);
  the daily update shows them.
- QuickUpdate's exit code has a bit per failed export: 2 for Mythic+, 4 for raid logs, 8 for
  the arena. A failed export's data is left out of the commit and the others' still goes out;
  the script then names the failed export and exits with 1. Exit code 1 is left for `dotnet run`
  failing to build or arguments QuickUpdate doesn't take: on 1, or a code outside 0 to 14 (a
  crash), the script commits nothing. `Run-RaidLogs.cmd` commits nothing on any code but 0.
- Before the export, each of these scripts checks that the push at the end will be accepted:
  you're on `main` and level with `origin/main`. When you aren't, it asks you to type `1` to
  fix it, by switching to `main` (only when nothing is uncommitted) or by pulling with
  `--ff-only`, and then goes on. `Run-QuickUpdate.cmd` asks only about the pull: off `main` it
  runs in a worktree ([below](#the-quick-update-off-main)). After the switch or pull the script
  starts itself again from the top, because cmd.exe reads a running script from disk by byte
  offset: a checkout or pull that changes the script would otherwise leave it running from the
  middle of a different file. They all commit with `git commit --only` on their data files, so
  unrelated staged work never rides along. Their commit messages aren't `sync data`, so they
  don't post to Discord.

### The quick update off main

`Run-QuickUpdate.cmd` runs from Windows Task Scheduler while the repository may be on a feature
branch. When the branch isn't `main` it asks nothing and leaves that folder alone, uncommitted
work included: it runs in a git worktree next to the repository, named after it with
`-quick-update` at the end.

- The first such run makes the worktree and later ones reuse it, so only the first pays for the
  checkout and a full build. Each run starts by resetting it to `origin/main` and deleting its
  untracked files (git-ignored ones, such as the build output, stay). Don't work in that folder:
  the next run throws the changes away. Deleting it is safe; the next run makes a new one.
- It's on a detached `HEAD`, not on `main`, because git lets only one worktree have a branch
  checked out: with `main` there, `git switch main` in the repository would fail. So the run
  pushes `HEAD:main`.
- The run starts from `origin/main`, so commits on the local `main` that aren't pushed stay out of
  it. After the push it fast-forwards the local `main`, so the next run on `main` isn't behind.
  When that can't be done (`main` has unpushed commits, or was checked out during the run) it
  says so and leaves `main` as it is.
- The worktree's own copy of the script does the run (`--in-worktree`), so switching branches in
  the repository meanwhile doesn't change the running script. The branch you're on only needs a
  `Run-QuickUpdate.cmd` that knows about the worktree: one from before that still asks.
- `appsettings.json` is git-ignored, so each run copies it from the repository. It's the only
  git-ignored file the exports read; one that starts to need another has to have it copied too.
- When the push is rejected, because something was merged during the run, that commit is dropped
  by the next run, which reads the same data again.

## Publishing safety

Each job writes everything or nothing, through `AtomicFile` / `JsonLineWriter` in `Tauri.Core`.
On top of that:

- The daily update won't publish when Players.csv has shrunk by more than `-MaxShrinkPercent`
  compared with the last commit. That usually means the API was unstable.
- MythicPlusExporter and RaidLogExporter refuse to write when the run or kill count shrinks by
  more than 2%. Pass `--allow-shrink` when the drop is real, such as a new season.
- MythicPlusExporter writes nothing unless it read every leaderboard. `ITauriApiClient` already
  tries each request 8 times (about 5½ minutes when every try times out); a leaderboard that
  still fails is read again once the others are done, in up to 3 more rounds a minute apart,
  only the ones still failing each time (`ChallengeLeaderboardReader`,
  `MythicPlusExportService.LeaderboardRetryRounds`). So a dead leaderboard costs the export up
  to about 25 minutes before it gives up. This holds for the daily update, `Run-MythicPlus.cmd`
  and `Run-QuickUpdate.cmd` alike.
- MythicPlusExporter and RaidLogExporter write the dungeon or boss files first and `index.json`
  last: the index is what makes new dungeons and kills visible.
- ArenaLadderExporter writes nothing unless it read both brackets' ladders. It refuses to
  write when a bracket's games played (the season games of everyone listed, summed) fall by
  more than 2% against the file of the same season (`seasonStart`). A deleted character takes
  their games off the ladder, so a big one can trip it; pass `--allow-shrink` when the drop is
  real.
- GuildCharacterExporter removes guilds the API reports as not found (error code 13), but no
  more than 5% of all guilds per run.
- RaidLogExporter is incremental: it re-reads its own boss files and fetches only new logs.
  `--full` refetches everything. A boss file with an older format version makes the next run
  re-read every log. A boss file it can't read, or one of a newer format, makes it start over
  as if there were no earlier export.
- RaidLogExporter looks up each loot item's name and tooltip once, in one request. An item
  TauriShoot can't give is left out and looked up again next run; the page shows its id
  meanwhile. So is an item whose tooltip `item-tooltips.json` lacks ([below](#item-tooltips)):
  the page shows its name alone meanwhile.
- RaidLogExporter looks up each talent's tooltip once and keeps it in `talent-tooltips.json`
  ([below](#talent-tooltips)). A run looks up only the spells the file lacks; `--full`, or a
  file of another `version`, looks them all up again (about 20 s). A tooltip TauriShoot can't
  give is left out and looked up again next run. When TauriShoot's talent trees can't be read,
  `talents.json` and `talent-tooltips.json` both stay as they are.

Keep these guards in any new exporter ([guides/howto-add-exporter.md](guides/howto-add-exporter.md)).

## Mythic+ files

MythicPlusExporter writes `mythic-plus-data/` (format 3) for the `/mythic-plus` pages, which
decode it in `mythic-plus.ts`. Every entry goes on its own line, and the tables only grow, so a
sync adds its new runs and players as new lines and changes the score lines of the characters
whose score changed, not the whole dataset.

- `index.json`: `version`, when the leaderboards were read (`generatedAt`, UTC ISO 8601),
  `previousGeneratedAt` once there is an earlier export, the `tables` fingerprint (below), the
  `season` (`MythicPlusCatalog.Season`: `id`, `name` ("Season 1 - Patch 7.0.3"; the pages show
  the name `MYTHIC_PLUS_SEASONS` gives the id, [frontend.md](frontend.md#mythic-seasons)), `raid`
  and `startDate`), `dungeons` and `affixes`, and the tables the dungeon files point into: `specs` as
  objects, `players` as `[name, realm, guild, class, race, gender]` and `guilds` as
  `[name, realm]`. A dungeon's `runCount`
  and `bestScore` count only the valid runs; `invalidRunCount` is there when it has invalid ones
  ([below](#invalid-mythic-runs)).
- The tables keep the order of the export that started them (specs by class, then name;
  players and guilds by realm, then name) and add each new entry at the end, sorted the same way
  among the export's new ones. A known character's row never moves: a new guild, class, race or
  gender is updated in place, and a character missing from this export keeps their row too (the
  API can leave a character out for a while, or the name was renamed or deleted). A guild's row
  never changes; a renamed guild's runs come back under the new name, which gets a new row.
- `guilds` holds the guilds the armory credits runs to ([tauri-api.md](tauri-api.md#mythic-challenge-index-challenge-leaderboard)).
  The API names the guild but not its realm, so `MythicPlusGuilds` gives it one per leaderboard
  (Evermoon's, which holds Tauri's runs too, and WoD's): the realm most of its credited runs'
  players in a guild of that name play on, else the realm most of those runs' players play on, the
  realm name first in ordinal order on a tie. So two guilds of one name on Evermoon and Tauri
  stay apart as long as their own members ran with them.
- `scores` is aligned with `players`: `[score, timeMs, scoreChange, timeChangeMs]`, the
  character's score ([scoring.md](scoring.md#mythic): half their best Fortified and half their
  best Tyrannical key in each dungeon) and the summed clear time of the keys it counts, each with its change
  since the previous export. A character new since then, and every character on a first export,
  has `[score, timeMs]`. A character not in this export has `[]`, so code that lists characters
  goes through `currentPlayers()`, never `index.players` on its own.
- `departed`, once there is an earlier export: `[player, score, timeMs]` for each character who
  was in the previous export and isn't in this one, with the score and time they had then.
- The site works the ranks and rank changes out from `scores` and `departed`
  ([scoring.md](scoring.md#mythic)), so a score line changes only when that character's score or
  time does, and once more at the next export, when its changes go back to 0. Stored ranks would
  shift for everyone below a single new score.
- `<dungeon>.json`, named by the dungeon's slug: `version`, `dungeon`, `tables` and the
  dungeon's `runs`, best first (the higher score, then the faster clear, then the earlier
  finish), each `[keyLevel, clearTimeMs, completedAtUnix, score, [affixId, ...], [[player, spec], ...], guild, reason]`
  with player, spec and guild as positions in the index's tables. `guild` is there when the
  armory credits the run to a guild, and is `null` when an invalid run has none; `reason` is
  there only on an invalid run ([below](#invalid-mythic-runs)). So a valid run without a guild
  ends at its roster. A dungeon nobody has run yet has no file and no tile.
- `tables` is a short hash of the spec table and the players' realms and names, in order, taken
  when the tables started (`MythicPlusTables.FingerprintOf`). Every export that only adds to them
  keeps it, so an unchanged run stays byte for byte the same, and a dungeon file reads correctly
  against any index with the same `tables` that holds every player, spec and guild it names: an
  older file against a newer index, not the other way round. The guilds don't change `tables`.
  The page checks both (`sharesTables`, [below](#caching-the-data-manifest)).
- The exporter reads the previous export to grow its tables and work out the changes: a format 2
  or 3 index gives the previous scores from `scores`; a format 1 index (players sorted,
  `standings` with ranks) gives them from its dungeon files, and its tables and `tables` carry
  on. A format 2 index has no `guilds`, so the first format 3 export starts that table and adds
  the guild to every guild run's line. A new season, or an index of a newer format, starts new
  tables with a new `tables`.
- `createRunDecoder` reads a run's seventh element by its type: a number or `null` is a format 3
  guild, a string a format 2 reason. A page left open from before format 3 that loads a format 3
  dungeon file reads a guild run's guild as an unknown reason and sets the run apart as invalid,
  until the page reloads.

## Invalid Mythic+ runs

`MythicPlusInvalidRuns` in MythicPlusExporter holds the rules that make a run invalid, such as
a key won by abusing a bug that the server has since fixed. What they are is in
[scoring.md](scoring.md#invalid-mythic-runs).

- The exporter checks every run on every export, so a change to the rules needs no format bump
  and no extra API reads: it shows on the site after the next export (the daily update,
  `Run-MythicPlus.cmd` or `Run-QuickUpdate.cmd`).
- An invalid run stays in its dungeon file, in its place by score, with the first broken rule's
  reason as its last element, after its guild (`null` without one). The exporter leaves it out of `scores`, the dungeon's `runCount`
  and `bestScore`, and counts it in `invalidRunCount`. The summary at the end of an export says
  how many runs were invalid. The shrink check and "New runs since last export" still count every
  run the API listed.
- On the site, `createRunDecoder` puts the reason in `invalid`, and `MythicPlusDataService`
  sets those runs apart (`splitInvalidRuns`) before any page sees them.

## Renamed Mythic+ characters

The leaderboards name a run's players as they are now, so a rename moves the character's whole
history to the new name ([tauri-api.md](tauri-api.md#mythic-challenge-index-challenge-leaderboard)).
When the player asks to keep the old name on the old runs, `MythicPlusRenames` in
MythicPlusExporter lists the rename: the realm, the new name, the old name, the old race and
gender, and when the last run under the old name finished (UTC, that run included).

- Before it scores anything, the exporter gives every run that finished by then back to the old
  name, with the old race and gender. The old name's row in the players table comes back into use
  with that score. The new name scores only the runs after it, so until it plays one it has no
  score (`[]`) and is listed in `departed`.
- The old race and gender are in the old name's row of `index.json`, or in Players.csv.
- As with invalid runs, a change needs no format bump: it shows after the next export.
- The list: Lastguard → Héll (Evermoon), last run as Lastguard 13 November 2026 17:23 Budapest
  time (16:23:51 UTC).

## Transferred Mythic+ characters

After a realm transfer, the leaderboards list the character's runs from the old realm under a
placeholder, `M#<number>` on the old realm, and only the runs played since under the character
on its new realm ([tauri-api.md](tauri-api.md#mythic-challenge-index-challenge-leaderboard)).
`MythicPlusTransfers` in MythicPlusExporter lists the transfer: the old realm, the placeholder,
the new realm and the character's name there.

- Before renames, spec corrections and scoring, the exporter gives every run under the
  placeholder to the character on its new realm, with the guild, race and gender of the
  character's newest run there. Until it plays a run on the new realm, the moved runs keep the
  placeholder's (no guild). The character then scores the whole season on its new realm, and
  the placeholder has no runs, so its row has no score (`[]`) and is listed in `departed`.
- The placeholder is found by comparing the old realm's last export before the move with the
  first one after it: the same runs, with `M#<number>` in the character's place. Git history of
  `mythic-plus-data/index.json` has both.
- As with renames, a change needs no format bump: it shows after the next export.
- The list:
  - M#2497475 (Evermoon) → Mónikanénje (Tauri). The runs moved between the 10 December 2026
    06:12 UTC and 13:00 UTC exports.
  - M#27485672 (Tauri) → Olcsojatek (Evermoon). The runs moved between the 11 December 2026
    13:07 UTC and 17:04 UTC exports.

## Restored Mythic+ runs

After a race change the leaderboards can leave a character out of its older runs: the slot comes
back empty, with no name to tie it to anyone
([tauri-api.md](tauri-api.md#mythic-challenge-index-challenge-leaderboard)), so neither a rename
nor a transfer entry can match it. `MythicPlusRestoredRuns` in MythicPlusExporter names the
character and lists the runs to put it back into: the dungeon's slug, the spec played, and when
each run finished (the run's `completedAtUnix`).

- On every export, after [transfers](#transferred-mythic-characters) and
  [renames](#renamed-mythic-characters) and before [spec corrections](#corrected-mythic-specs),
  the exporter adds the character to each listed run, with the guild, race and gender of the
  character's newest run. The runs then count for its score, rank and statistics as before.
- It adds the character only to a run with fewer than five players that doesn't name it already,
  so the list does nothing once the leaderboards name it again.
- While no run on the leaderboards names the character (deleted, or renamed since), nothing is
  restored. After a rename, the list needs the new name.
- The runs are found by comparing the last export before the change with the first one after it:
  the same runs, one player short. Git history of `mythic-plus-data/` has both.
- As with renames, a change needs no format bump: it shows after the next export.
- The list: Hookers (WoD), Blood Elf → Tauren, 83 runs from 16 September to 1 December 2026. They
  lost him between the 22 December 2026 06:02 UTC and 13:02 UTC exports.

## Corrected Mythic+ specs

A run's players come with the spec the leaderboards give them. When that spec is wrong,
`MythicPlusSpecCorrections` in MythicPlusExporter lists the correction: the dungeon's slug (its
file name in `mythic-plus-data/`), the character's realm and name as the site shows them, when
the run finished (UTC, to the second: the run's `completedAtUnix`), and the spec played, with its
id and role.

- Every export reads every run from the leaderboards again, so the exporter applies the list on
  every export, after [transfers](#transferred-mythic-characters),
  [renames](#renamed-mythic-characters) and [restored runs](#restored-mythic-runs) and before it
  scores or checks anything. The listed spec wins over the leaderboards' every time, and the run
  counts under it everywhere: the spec table, the spec filters and statistics, and the
  [invalid-run rules](#invalid-mythic-runs).
- A correction changes one character in one run: that dungeon, that character, that second.
  The character's other runs keep the leaderboards' spec.
- As with renames, a change needs no format bump: it shows after the next export. The run's line
  in its dungeon file changes only by the character's spec.
- The list: Dnx (Evermoon) played Affliction, not Destruction, in the Vault of the Wardens +15
  finished 15 November 2026 11:59:58 Budapest time (10:59:58 UTC).

## Mythic+ run videos

A video of a run is listed by hand in `RUN_VIDEOS`
(`spa/src/app/features/mythic-plus/mythic-plus-videos.ts`), not in the data files, so adding
one needs no export: it shows after the next deploy. A run with a video gets a camera link in a
column with no heading right of Completed in a runs table, a camera mark on its phone card, and
"Watch the video" in its details. The link opens in a new tab.

- An entry names the run by its dungeon's slug (its file name in `mythic-plus-data/`, such as
  `cos`), one player of its group, and when it finished in UTC, to the minute
  (`2026-11-23T01:15Z`) or to the second (`2026-11-23T01:15:35Z`). A time to the minute
  matches the whole minute, a time to the second only that second.
- The minute is nearly always enough, but the server can stamp two runs of one character in the
  same dungeon within a minute: it stamped two of Nyenyec's Court of Stars runs 13 seconds apart
  on 11 November 2026. Write the time to the second when the character has another run of that
  dungeon in that minute.
- A run's `id` can't name it: it's the run's place in its dungeon file by score, which moves
  whenever a better run lands. Nor can the clear time: a character can clear the same dungeon at
  the same level in the same whole second more than once.
- The run's details show when it finished in the viewer's time zone (Budapest is UTC+1 in winter,
  UTC+2 in summer). Its dungeon file has the exact time, as `completedAtUnix`.
- The leaderboards name players as they are now, so after a rename the entry needs the new name
  or another player of the group.

## Raid log files

RaidLogExporter writes `raid-log-data/` for the `/raid-logs` pages, which decode it in
`raid-logs.ts`. Every entry goes on its own line, and the tables grow in order of first
appearance, so a new kill is a few added lines in git.

- `index.json`: when the rankings were read (`generatedAt`, UTC ISO 8601), the raid, its
  difficulties (with kill counts, invalid logs left out) and bosses, the spec table, and every kill as
  `[realm, logId, boss, difficultyId, killedAtUnix, fightMs, guild, faction, wipes, deaths, members]`
  (boss and guild are positions in `bosses` and `guilds`, guild -1 for a pickup group, members a
  count). Once there is an earlier export to compare with, `previousGeneratedAt` and the kills
  added since it as `newLogs` (`[realm, logId]`), measured against its boss files, so `--full`
  doesn't change them. A run that finds no new kill keeps the last export's `newLogs` and
  `previousGeneratedAt`, so running twice in a row doesn't wipe the day's changes. The invalid logs
  ([below](#invalid-raid-logs)) as `invalidLogs` (`[realm, logId, reason]`). The full clears as
  `clears`: `[logRealm, difficultyId, realm, [logId, step, ...]]`, one per raid instance with a
  kill of every boss, in the order the clears ended. The log ids are the instance's kills in the
  order they died: the first id, then each next one as its difference from the one before, a
  few digits instead of seven, since every raid page loads the index. `realm` is the realm most
  of the clear's players play on, which a pickup clear shows
  ([scoring.md](scoring.md#raid-fastest-full-clears)). `guilds` as
  `[name, realm, faction, guildId]` (an empty name for a guild that couldn't be named), each
  name with a former character (below) as `formerCharacters`
  (`[name, realm, classNow, [earlierClass, ...]]`, latest first), each boss and difficulty's
  best DPS (every spec but the healers) and HPS (the healers and the tanks) as
  `[name, realm, class, spec, perSecond, logRealm, logId]`
  (the earlier kill on a tie, invalid logs left out), and the loot's `items` as
  `[id, name, quality, icon]`.
- `<boss>-<difficulty>.json`: that boss's kills on that difficulty, oldest first, as
  `[realm, logId, killedAtUnix, fightMs, guild, faction, wipes, deaths, resurrects, members, [itemId, ...], instanceId]`,
  each member `[player, spec, ilvl, damage, healing, absorbs, overhealing, damageTaken, interrupts, dispels, talents, [trinket, ...], traits]`.
  `traits` is the artifact trait count of the spec the member killed with, read from the armory
  in the run that first exported the kill ([below](#raid-log-traits)), and is left out when it
  isn't known.
  `instanceId` is the API's `instance_uid`: the kills of one raid instance share it, which is
  how the exporter finds the full clears. `talents` holds a character per tier, top to bottom:
  the column picked (`0` to `2` from the left) or `.` for an empty tier, and is empty when the
  log has none. The file has its own `guilds` (as in the index), `players`
  (`[name, realm, class, race, gender, guild]`, below) and `trinkets`
  (`[id, itemLevel, name, quality, icon]`) tables. A boss file needs nothing from the index, so a page that loaded the index before a deploy can still read a newer boss file. A
  difficulty without kills has no file.
- `talents.json`: each spec's talent choices as `[specId, [[[spellId, name, icon], ...], ...]]`,
  tiers top to bottom and choices left to right (null where TauriShoot has none).
- `talent-tooltips.json`: [below](#talent-tooltips).
- `item-tooltips.json`: [below](#item-tooltips).

A boss file's `players` table holds one row per realm, name and class. A name played by two
classes over the season (a freed name taken by a new character) gets a row for each, and every
kill points at the row of the class it was logged as. Race and gender come from that class's
latest kill. The guild comes from Players.csv, else the latest kill that named one; a former
character (below) never takes the Players.csv guild, which belongs to whoever has the name now.

A name belongs to the class of its latest kill on any boss and difficulty. A row of any other
class is a former character with that name and ends with an extra `1`. The site leaves former
characters out of the leaderboard, boss rankings, spec performance, Talent Analytics and Trinket
Analytics. Their
kills still count as player slots and still set a boss's best
([scoring.md](scoring.md#raid-leaderboard)). The character page shows the current character;
a switch under the name (from `formerCharacters`) opens an earlier one at `?class=<classId>`,
on the first difficulty it has kills on, with its kills but no score or rank. The log page
links a former character's name to that view. Only the exporter sees every kill, so only it can
tell: the site loads one difficulty at a time.

RaidLogExporter rebuilds the logs it already has from the boss files, so whatever a file
doesn't store is lost for those logs until they're read again. Bump
`RaidLogFileWriter.FormatVersion` whenever a boss file's shape or meaning changes: the next run
then reads every log again from the API. A member's `traits` is the exception: the API can't give
it again for an old kill, so adding it bumped nothing, and the reader takes a member with or
without it.

## Raid log realms

A Tauri log doesn't say which realm its Evermoon and WoD raiders play on
([tauri-api.md](tauri-api.md#raid-logs-raid-rank-encounter-raid-log)), so `RaidMemberRealmResolver`
asks the armory before anything else uses the realm (traits, guilds, player rows):

- It makes one `character-artifact` request to WoD per unlinked character of the logs the run
  reads. A character WoD has under that name with the log's `guid` is WoD's; any other is
  Evermoon's. Most aren't on WoD at all, so "character not found" is the expected answer there and
  prints nothing.
- A request that fails is made again in the same retry rounds as the traits (`RaidArmoryRounds`,
  [below](#raid-log-traits)). A character still failing after them counts as Evermoon's, and the
  export still publishes. RaidLogExporter's summary names those characters; QuickUpdate and
  `Run-RaidLogs.cmd` add a line with how many, only when there are any.
- The boss files store the realm, not the guid, so a kill already exported keeps the realm it has
  until a run with `--full` reads its log again. When that moves a raider to the other realm, the
  `traits` stored for them are dropped: they were read from a namesake.
- `--full` changes more than realms: every old log comes back as the API answers today, so a
  raider renamed, transferred or deleted since loses the name, realm or guild the kill had.

## Raid log traits

A raid log doesn't carry artifact traits, so RaidLogExporter (and QuickUpdate, which runs it)
reads them from the armory when it first exports a kill (`RaidTraitReader`):

- It makes one `character-artifact` request per character of the run's new kills, however many
  of them they're in, and stores the trait count of the artifact of each spec the character
  killed with (`CharacterArtifactReader`, as on the guild pages). A day of new kills is a few
  hundred characters (322 to 810 a day over 5 to 14 December 2026).
- A character whose request fails is read again in up to 3 more rounds, 15 s apart, only the
  ones still failing each time, on top of `ITauriApiClient`'s own tries. One still failing after
  that, one the armory doesn't know (error code 6), and one without an artifact of that spec get
  no `traits`; the export still publishes. RaidLogExporter's summary (in the daily update) names
  the ones that failed; QuickUpdate and `Run-RaidLogs.cmd` give only how many.
- The count is the character's when the export ran, not at the kill, so a kill read a day late
  can show a few traits more.
- A kill already exported keeps the `traits` it has, also under `--full` and over files of an
  older format: reading the armory again would give today's count, not the kill's. The kills
  exported before 15 December 2026 have none. The pages show a dash for them: the boss page's
  rankings, the log page (`/raid-logs/log/:realm/:id`), and the character page's Traits tile
  and Kill history. The boss page's Avg traits (Fastest and Latest kills) averages only the
  members that have traits, and the character page's boss details give the traits of that
  boss's first and last kills that have them. The character leaderboard
  (`/raid-logs/leaderboard`) shows, in its last column, the traits of the character's latest kill
  that has them among the kills it scores (the difficulty, role tab and spec shown), and a dash
  when none has them. A run
  with no earlier export to go by (boss files it can't read) takes every kill as new and reads
  the traits of all of them, about 12,000 characters.
- Trait Analytics (`/raid-logs/traits`) reads only the members that have traits, through a
  build-time snapshot ([below](#what-prepare-appjs-builds)), not the boss files.

## Invalid raid logs

`api/AchievementLadder/Data/invalid-raid-logs.txt` lists the raid kills that don't count, such
as a kill won by abusing a bug. It's kept by hand, one log per line: the realm (`Tauri`,
`Evermoon` or `WoD`), the log id from the log page's URL, then the reason the site shows, for
example `Tauri 1704810 Invalid log, bug abusing`.

- RaidLogExporter reads the list on every run (`InvalidRaidLogs`) and writes the listed logs it
  has into `index.json` as `invalidLogs`. It leaves them out of the difficulties' kill counts and
  the best DPS and HPS. The logs themselves stay in the index and the boss files, so a change to
  the list needs no format bump and no API reads. It shows on the site after the next export:
  the daily update, or `Run-RaidLogs.cmd`.
- A line that isn't `<realm> <log id> <reason>` stops the export before anything is read. A
  listed log the export doesn't have is reported and skipped.
- On the site, `decodeIndex` keeps invalid kills out of `kills` and puts them in
  `invalidKills`, and `RaidLogsDataService.bossKills()` leaves them out of a boss file's kills,
  so every ranking and statistic skips them without asking. A list that shows them asks for
  `invalidBossKills()` as well. What counts where is in
  [scoring.md](scoring.md#invalid-raid-logs).


## Talent tooltips

`raid-log-data/talent-tooltips.json` holds a tooltip for every spell in `talents.json`, one per
line: `{"version": 1, "spells": [[spellId, [detail, ...], description], ...]}`, in spell id
order. RaidLogExporter turns TauriShoot's tooltip HTML into plain text (paragraphs kept as
`\n\n`) and drops what TauriShoot gets wrong ([tauri-api.md](tauri-api.md#taurishoot-legion-shoottaurihu)),
so a tooltip never shows a number it knows is wrong:

- The details keep the range, the cast time and a cooldown of 2 sec or more, in TauriShoot's
  order. Costs go, and so do "Unlimited range" and a lone "Instant" (a passive talent).
- The description loses the stand-in amount before "damage" or "healing" ("causing 375
  Physical damage" becomes "causing Physical damage"), a zero heal or rating ("for 0", "by 0
  for"), and the minus of a reduction ("by -25%" becomes "by 25%").
- A description that still holds an unresolved value (`$`, a lone `0`, `sec1`, a `%` without
  a number, a stray minus, `1.5.1`, a four-digit percentage) is written as `""`. The tooltip
  then shows the talent's name and details only. On 2026-10-22 that was 140 of 603 spells.

The rules are in `TauriShootSpellTooltipSource` (the details) and `TauriShootText` (the
description, which item tooltips share). Changing them means bumping
`RaidLogFileWriter.TalentTooltipsFormatVersion`, so the next run looks every tooltip up again
with the new rules. The site decodes the file with `decodeTalentTooltips` (`raid-logs.ts`) and
loads it through `RaidLogsDataService.talentTooltips()` once a page's kills are in, so it never
holds up the page.

## Item tooltips

`raid-log-data/item-tooltips.json` holds a tooltip for every item the raid logs list, one per
line: `{"version": 1, "items": [[itemId, [stat, ...], description], ...]}`, in item id order.
RaidLogExporter reads them from the page it reads an item's name from (`RaidItemTooltipParser`):

- The stats keep the armor, every "+N" line ("+1021 [Strength or Intellect]" loses its
  brackets), "Requires Inscription (1)" and "Classes: Priest". Binding, durability, the level
  and the sell price go.
- The description is the item's Use and Equip effects, then its quote. It never shows a number
  it knows is wrong. TauriShoot writes `0` for amounts that scale with item level, so the amount
  goes and the sentence stays ("dealing 0 Nature damage" becomes "dealing Nature damage", "you
  gain 0 Leech" becomes "you gain Leech"). A sentence that still holds an unresolved value is
  left out, by the talents' rules. On 2026-12-29 that touched 16 of the 18 trinkets.
- The stats are the Normal version's (item level 850), the only one TauriShoot has. The tooltip
  shows no item level (owner's decision): the logs don't say which version dropped.
- The site puts the gear's type above the stats, and splits the stats as the game colours them:
  armor, stamina and the main stats white, the secondary stats (Critical Strike, Haste, Mastery,
  Versatility, Leech, Avoidance, Speed) green. TauriShoot's percentages beside them are left out:
  it gives Versatility as 0%. Relics have no stats on TauriShoot, so theirs
  says "Relic" and nothing else.

Changing the rules means bumping `RaidLogFileWriter.ItemTooltipsFormatVersion` (and the
talents' version too when the rule is in `TauriShootText`). `--full` looks every tooltip up
again. The site decodes the file with `decodeItemTooltips` (`raid-logs.ts`) and loads it through
`RaidLogsDataService.itemTooltips()` once the Loot Analytics page's drops are in.

## Arena ladder files

ArenaLadderExporter writes `arena-ladder-2v2.json` and `arena-ladder-3v3.json` for `/arena`
and `/arena/stats`, which read them through `arena-games.ts` and `arena-stats.ts`. Each file (format version 2) is
`{ version, bracket, seasonStart, generatedAt, previousGeneratedAt, players }`, one player per
line, best rating first (then most games, name, realm and guid). A player is
`{ guid, realm, name, class, race, gender, faction, guild, spec, games, wins, weekGames, weekWins, rating, peakRating, weekPeakRating, previousRating, previousGames }`,
taken straight from the ladder ([tauri-api.md](tauri-api.md#arena-ladder-arena-ladder)):

- `spec` is the spec of the player's latest game, 0 when the ladder has none.
- `rating` is the current personal rating and `peakRating` the season's best. The `week`
  fields are this week's games, wins and best rating as the server counts them; the page
  doesn't show them yet.
- Losses and the win rate are worked out on the page.
- `generatedAt` (UTC) is when the ladder was read, and the page header shows it.
- `seasonStart` is `ArenaSeason.Start` (`Tauri.Core.Shared`), which the arena match archive
  shares.
- `previousGeneratedAt`, `previousRating` and `previousGames` come from the file the export
  replaces: its `generatedAt`, and the same realm and guid's `rating` and `games` there. The
  ladder's own `prev_personal_rating` is always 0 ([tauri-api.md](tauri-api.md#arena-ladder-arena-ladder)),
  so this is the only record of the previous scan. They're left out when that file is from
  another season (`seasonStart`) or has no `generatedAt`, and a player's pair is left out when
  the player wasn't on it. The page turns them into the rank and rating changes
  ([scoring.md](scoring.md#arena-changes-since-the-last-scan)).

The comparison is with the previous export, published or not: running the exporter twice
(the whole daily update again after a failure, instead of `-From`) compares the second run with
the first, and the day's changes shrink to whatever happened in between. `Run-QuickUpdate.cmd`
and `Run-Arena.cmd` do the same: each run's changes, the night's included, cover only the time
since the export before it. Every export writes a new `generatedAt`, so both scripts commit and
deploy on every run, even when no game was played since the last one.

A ladder entry without a name, class, known realm or games is left out, and so is a second
entry for the same realm and guid.

## Arena match archive

BattlegroundCollector reads every PvP match id in order (`pvp-match`), arenas included. It
keeps each rated 2v2 and 3v3 match of the season in `spa/src/arena-matches.json`
(`ArenaMatchArchive`), so keeping them costs no extra API request. The file is the source of the
arena character pages; it isn't deployed (it isn't in `angular.json`'s `assets`), and
`prepare-app.js` turns it into one small file per character ([below](#what-prepare-appjs-builds)).

```
{ "version": 1, "seasonStart": "2026-09-16T00:00:00+02:00", "lastMatchId": 166730,
  "maps":    [[mapId, name], ...],
  "players": [[guid, realm, name, class, race, gender, faction, guild], ...],
  "matches": [[matchId, teamSize, startUnix, lengthMs, mapId, winningSide,
               [[player, side, spec, rating, ratingChange, mmr, mmrChange,
                 damage, healing, damageTaken, healingTaken, killingBlows, deaths], ...]], ...] }
```

- A match is kept when `isranked` is true, `bgtype` is 2 or 3 (that's `teamSize`), and it
  started at or after `ArenaSeason.Start`. `winningSide` is the side that won (the API's
  `winner` holds the loser, [tauri-api.md](tauri-api.md#pvp-matches-pvp-match)), or -1 when no
  winner was recorded. `rating` is the personal rating going into the game.
- One entry per line, written through `AtomicFile`, so a sync adds its new matches and players
  as new lines. The matches are in match id order. `players` grows in order of first
  appearance, keyed by realm and GUID; a later match updates a known player's row in place
  (a rename, a new guild), and a match that blanks a member's character data never does. A
  member the API knows nothing about yet gets a row with an empty name.
- `lastMatchId` is the last match id the collector read while keeping the archive, arena or
  not. When the collector's state is further on (the archive was missing for a while, or a
  daily run on an older collector moved on without it), the next run without a start id reads
  again from `lastMatchId + 1`; the battlegrounds it already has are skipped, so that only
  costs requests. An explicit start id always wins.
- A file of another `seasonStart` is replaced by a new season's archive. A file of another
  `version` stops the collector before any request, with nothing written.
- The season's first rated arena was match 140940. The archive was filled from there once, on
  2026-11-08, with `dotnet run --project BattlegroundCollector -c Release -- 140800`: about
  26,000 requests and 13,524 rated arenas, 3.9 MB. For a new season, run it the same way from
  the season's first match id. On 2026-12-18 a run without a start id caught it up from match
  166731 to 180172 in 4 minutes: 19,492 rated arenas, 5.8 MB.

## Rated battleground changes

`rated-battlegrounds.json` is the archive of every rated battleground the collector has read,
oldest first; the page ranks its players from those games. To show what the latest games
changed, `battleground-collector-state.json` carries two more fields:

- `newRatedMatchIds`: the `matchid`s of the rated games the latest scan that found any added;
- `newRatedMatchesSince`: when the scan before that one ran (its `lastScanUtc`).

A scan that adds no rated game keeps both as they are. Rated battlegrounds are rare (32 games
on 12 days between 17 Sept and 26 Oct 2026), so the page keeps showing the latest games'
changes until new ones arrive. Both are `null` until the first scan after they were added finds
a rated game.

## Rated BG roster

The unlisted `/rated-bg-picker` page lists the players interested in rated battlegrounds, from
`spa/src/rated-bg-roster.json`. The list itself is kept by hand in
`api/AchievementLadder/Data/rated-bg-players.txt`: one `Name-Realm` per line, the realm
`Evermoon`, `Tauri` or `WoD` in any case (`Xyhop-Evermoon`, `Morron-Tauri`). Blank lines are
skipped, and so is a trailing comma.

A player's main spec can follow the realm after another dash, in any case
(`Llýnch-Evermoon-Holy`, `Rexxar-Tauri-Beast Mastery`). Name one when a player plays a spec whose
artifact has fewer traits than another of theirs: without it the roster takes the artifact with
the most traits. A character who plays more than one spec gets a line per spec, each naming its
spec (`Keilalt-Tauri-Vengeance` and `Keilalt-Tauri-Havoc`), and the page shows a row per spec.

One person's characters go on one line, separated by commas, each written as on a line of its
own: `Zerololq-Evermoon-Frost, Zerolul-Evermoon-Shadow`. The page then never plays two of them in
one match ([scoring.md](scoring.md#rated-bg-picker-teams)). A character goes with the person of
every line that names it, so `Keilalt-Tauri-Vengeance, Nimphel-Tauri-Marksmanship` with
`Keilalt-Tauri-Havoc` on a line of its own makes both of Keilalt's specs and Nimphel one person.

To change the list, edit the file and run `api/Run-RatedBgRoster.cmd`. It runs
RatedBgRosterExporter, then commits the list and the roster file together as
`sync rated bg roster data` and pushes, with the same `main` checks as `Run-Arena.cmd`. A name
added to the list shows on the page only after that run.

The page's links name each row by a 4-character code made from its key
([frontend.md](frontend.md#url-state)). `rated-bg-picker-link.spec.ts` reads the roster file and
fails, and so stops the deploy, when two rows share a code: a link naming either would open
neither. The chance is about 1 in 12,000 at today's 52 rows and 1 in 3,000 at 100. If it ever
happens, the link needs a longer code: a new format, `2`, with `1` still read.

- RatedBgRosterExporter reads the list before it calls the API, and stops on a character that
  isn't `Name-Realm` or `Name-Realm-Spec`, on a character listed twice for the same spec (on one
  line or two), on a character listed more than once with a line that names no spec, or on a list
  with nobody on it, naming the lines.
- It makes one `character-artifact` request per character, however many lines name it, all at
  once through `ITauriApiClient`: that response also carries the character sheet's fields
  ([tauri-api.md](tauri-api.md#characters-and-guilds)).
- **All or nothing:** when any character can't be read, or has no artifact of the spec the list
  names for them (a typo, say), it writes nothing, names them, and exits with 1, so the cmd
  commits nothing. A character the armory doesn't know (error code 6) doesn't stop it: it's
  written with `notFound`, the page shows "Not on the armory", and the console names it so the
  list can be checked. There's no shrink guard: the player count is the list's, which you edit.

```
{ "version": 1, "generatedAt": "2026-11-24T12:29:26Z",
  "players": [{ name, realm, person, race, gender, class, spec, traits, itemLevel }, ...] }
```

One player per line, LF, in the list's order (a line's characters left to right), except that a
character's lines are written together where it is first listed. `person` is only on the rows of
a person with more than one character: the `Name-Realm` of their first listed character, as the
armory spells it (as the list does when the armory doesn't know it), the same on each of their rows (`Keilalt-Tauri` on both of Keilalt's rows and on
Nimphel's). A character listed for two specs alone is not a person of two characters and gets no
`person`. A character listed for two specs is two players with the same `name` and
`realm`; one the armory doesn't know is written once, however many lines name it. `name` is the name as the armory spells it
(`bomboclats` in the list becomes `Bomboclats`). `spec` is the main spec the list names, else the
spec of the artifact with the most traits, else the active spec, and `traits` that spec's
artifact's count, spelled as the roster spells specs (`holy` in the list becomes `Holy`). Without
a named spec both are as on the guild pages (`CharacterArtifactReader`). `itemLevel` is the API's
`avgitemlevel`, the ladder's figure. A field the API doesn't give is left out, and a character it
doesn't know is `{ name, realm, notFound: true }`, with `person` after `realm` when it has one.
The page reads the file with `rosterPlayers` (`rated-bg-picker.ts`), which refuses another
`version`; its rules are in [scoring.md](scoring.md#rated-bg-picker-teams).

## Rated BG statistics

The unlisted `/rated-bg-picker/statistics` page joins the picker roster, the full Rated BG
ladder, the rated-match archive and a hand-kept list of session windows:

- `spa/src/rated-bg-roster.json` decides which characters have a row. Two spec rows for the
  same character become one statistics row; linked alternate characters stay separate.
- `spa/src/rated-bg-ladder.json` is the `arena-ladder` endpoint with `ts=10`, exported through
  the existing `ArenaLadderExporter` parser and atomic writer. It supplies each character's
  current rating; its season games and wins aren't shown, because they include Rated BGs played
  outside the sessions.
- `spa/src/rated-battlegrounds.json` supplies each session's matches, wins, losses and the
  latest MMR.
- `spa/src/rated-bg-sessions.json` is edited by hand. Its version 1 shape is:

  ```json
  {
    "version": 1,
    "sessions": [
      {
        "id": "session-1",
        "label": "Session 1",
        "start": "2026-11-26T18:30:00+01:00",
        "end": "2026-11-26T21:00:00+01:00"
      }
    ]
  }
  ```

  Start and end are ISO timestamps with the local UTC offset. Match starts on either boundary
  count. Ids must be unique, every end must be after its start, and windows may not overlap.
  The initial three windows contain 7, 4 and 4 matches, 15 altogether.

Run `api/Run-RatedBgStatistics.cmd` after editing the sessions or after a play night. Like the
other publishing cmd files, it requires `main` level with `origin/main`, writes everything or
commits nothing, pushes the data commit, and leaves GitHub Pages to deploy it. The normal daily
update still exports only the 2v2 and 3v3 ladders.

## Rare item findings

`spa/src/RareItemFindings.json` holds what each of the last 7 AchievementLadder scans found
that the scan before it didn't have, for the unlisted New findings page under Rare Items.
AchievementLadder compares the owners it's about to write to `RareItems.json` with the
`RareItems.json` it replaces (`RareItemFindings` in AchievementLadder):

- A character (name and realm, in any case) missing from the previous file is new, with all
  its items. A character already there is listed with the items it didn't have before; one
  with nothing new isn't listed.
- Only items the previous scan already looked for count. Adding items to `rare-items.txt` or
  `elite-pvp-items.json` doesn't turn every owner of them into a finding; they count from the
  scan after.
- A renamed character is a new character under the new name: the API gives nothing that ties
  the two names together.

```
{ "version": 1,
  "scans":      [{ generatedAt, previousGeneratedAt }, ...],      newest first, at most 7
  "characters": [{ scan, name, realm, race, gender, class, guild, isNew, items: [{ id, name }, ...] }, ...] }
```

One scan or character per line, LF. `scan` is the `generatedAt` of the scan that found the
character, the same value as in `scans` and in that night's `RareItems.json`. A scan that found
nothing stays in `scans`, so the page can say so. Each run adds its scan first and drops the
oldest one past 7 together with its characters.

- The comparison is with the `RareItems.json` on disk, published or not. Running AchievementLadder
  twice adds a second scan holding what changed in between (usually nothing); the first run's
  findings stay.
- Without a readable previous `RareItems.json` a run records no scan and leaves the findings as
  they were. A findings file of another `version`, or one it can't read, starts over empty.
- An owner whose scan failed for any reason other than "character not found" (error code 6,
  [tauri-api.md](tauri-api.md#errors)) keeps their previous entry in `RareItems.json`, minus
  any items no longer looked for. Otherwise a failed scan would drop the owner for a night and
  bring them back as new the night after. A character that isn't found drops out, as before.
- The page decodes the file with `findingScans` (`rare-item-findings.ts`); its order and counts
  are in [scoring.md](scoring.md#rare-item-findings).
- The first file was built on 2026-11-16 from the last 8 `RareItems.json` versions in git, with
  the same code. Git doesn't record which scans failed, so that first build treated an owner
  missing from a night's file as still holding their last known items.

## Rare mounts

AchievementLadder asks `character-mounts` for every character in a full scan
([tauri-api.md](tauri-api.md#characters-and-guilds)). It counts the distinct mounts into
Players.csv's last column, `MountCount`, and writes the owners of the mounts in
`api/AchievementLadder/Data/rare-mounts.txt` to `spa/src/RareMounts.json`, for the unlisted page
at `/a1e0d70a-aab3-42da-8aac-d2c3a755d459`. The page lists the mounts with their owner counts;
picking one opens its owners under its row and closes the mount that was open
([frontend.md](frontend.md#shared-building-blocks), `app-pager`).

`rare-mounts.txt` is kept by hand, one `Name - ItemId - SpellId` line per mount, in the page's
order. The API names a mount by its summon spell and always gives item 0, so the spell id is
what's matched; the item id and name are what the page shows. TauriShoot gives the spell of an
item: its tooltip (`?item=<id>&xml`) links `?spell=<id>`. `RareMountCatalog` refuses a line
that isn't in that shape, has no name, or repeats an item or spell id.

```
{ "version": 1, "generatedAt": "...",
  "items":      [{ id, name }, ...],                                   the list, in its order
  "characters": [{ name, realm, race, gender, class, guild, items: [{ id, name }, ...] }, ...] }
```

One item or character per line, LF, characters by name, then realm. Bump `version` in
`RareMountsFile` (AchievementLadder) and `RARE_MOUNTS_VERSION` (`rare-mounts.ts`) together.

- A failed `character-mounts` call fails the character's scan, as a failed appearances call
  does, so its row keeps last night's values.
- An owner whose scan failed for any reason other than "character not found" keeps their
  previous entry, minus any mounts no longer listed, by the same rule as `RareItems.json`
  ([above](#rare-item-findings)).
- `RareMounts.json` isn't committed until the first daily update that writes it. Until then
  the page gets a 404 and says the mounts appear after the next nightly scan, and the ladder
  shows a dash for every mount count.

## Elite PvP items

`spa/src/elite-pvp-items.json` lists every elite PvP piece a character can collect as an
appearance: 3,046 items over 20 seasons, from Furious (Season 6) to Demonic (Legion Season 7).
It's one file for both sides: the Rare Items page reads it for its class, season and weapon
lists, and AchievementLadder adds its ids to the items it looks for
(`RareItemCatalog.LoadElitePvpItems`), so the page shows every owner after the next scan.

```
{ "version": 1,
  "seasons": [[key, name, label], ...],          oldest first: ["malevolent", "Malevolent", "Season 12"]
  "items":   [[id, season, [classId, ...], slot, name], ...] }
```

One season or item per line. `slot` is TauriShoot's (`Head`, `Back`, `Two-hand`, `Off Hand`, …);
an armour slot makes a set piece, anything else a weapon ([scoring.md](scoring.md#rare-items)).
`classes` is empty for a piece any class can use, and holds two or three classes for some Cata
and MoP boots and belts.

It was built on 2026-10-26 from TauriShoot ([tauri-api.md](tauri-api.md#taurishoot-legion-shoottaurihu)):

- every item whose name starts with a season's "<Season> Gladiator's", found by searching each
  season's name, and that name with each word that follows "Gladiator's" while a search hit the
  300-result cap;
- of those, the epic armour and weapons whose tooltip tag ends in "Elite" ("Season 12 Elite").
  The tag, not the name, gives the season: some Vicious items carry the Season 10 tag. Every
  weapon from Season 1 on and all armour from Season 5 on was checked; the armour of Seasons 1
  to 4 was only sampled (the Plate and Silk pieces), and none of it was elite;
- without necks, rings and trinkets (226 items), which have no appearance, so a scan never sees
  them.

What came out of it:

- Seasons 6 to 8 have elite weapons only. From Season 9 every class has elite armour.
- Legion lists two item ids for each piece, with the same appearance. Both are in the file.
- TauriShoot names no class on six Vindictive cloaks; the file gives them the class the same
  cloak has in the later Legion seasons (Drape of the Tracker: Hunter, Ironskin Cloak: Monk,
  Demonthread Cloak: Demon Hunter).

The seasons are over, so the list doesn't change on its own: edit it by hand, and bump `version`
in the file, `ELITE_PVP_ITEMS_VERSION` (`rare-items.ts`) and `ElitePvpItemsFormatVersion`
(`RareItemCatalog`) together if its shape changes. An id in both this file and `rare-items.txt`
counts once, under the `rare-items.txt` name.

## Raid race files

`spa/src/EmeraldNightmare.json` and `spa/src/TrialOfValor.json` hold one raid's race to realm
first each, for its Race page. They're edited by hand: one list per boss, keyed as in the
race's settings (`raid-races.ts`), with the first five kills in order.

```
{ "odyn": [ { "guild": "Miracle", "realm": "Evermoon", "date": "2026-11-18", "time": "18:21",
              "youtubeUrl": "https://..." }, ... ],
  "guarm": [],
  "helya": [] }
```

- `date` is `YYYY-MM-DD` and `time` is `HH:MM`, on the same clock as the race's hours.
  `realm` and `youtubeUrl` can be left out. A realm in the file shows on the boss card beside
  the date; without one, the guild links to its known realm (`GUILD_REALMS` in `raid-race.ts`:
  Outlaws is on Tauri), else Evermoon.
- The boss card fills the places after the listed kills with "Available".
- The timeline shows the race day only: the date of the earliest kill in the file. Every guild
  with a kill that day gets a lane, except the race's `timelineExcludedGuilds`, and its kills
  sit on a line from `startHour` to `endHour` (18:00 to 22:00 for both raids). A race-day kill
  after the end hour never shows on the timeline, only on its boss card: move `endHour` if the
  race runs late. Before the first kill the timeline shows one "No kills yet" lane, and its
  playback controls are off.
- The older Emerald Nightmare entries hold the date in `realm` and the time in `date`
  (`{ "realm": "23-Sep-2026", "date": "18:13" }`); the page reads both forms.

## What `prepare-app.js` builds

`npm start` and `npm run build` run `spa/scripts/prepare-app.js` first (`prestart` /
`prebuild`). It parses Players.csv once and writes into `spa/src/assets/data/`. Those files are
git-ignored (`spa/.gitignore` names each one, so a new file needs its own line there) and
regenerated on every build:

- `players.snapshot.json`: every player, self-describing (`c` = column names, `k` = the ranking
  rules from `scripts/player-ranking.js`), in achievement-point order, with each player's rank
  and value changes since the previous day's scan. `realm` and `faction` are indexes into the
  file's own lists, played time is in whole minutes (the app works in seconds), and a "Level 10"
  date is days since 1970-01-01 (0 when unknown). `mountCount` is -1 in a scan without the
  `MountCount` column (the ladder shows a dash), and its change and rank change are 0 unless both
  scans have it. `readPlayerSnapshot` reads rows by column
  name, never by position, so a column the build adds, drops or moves can't land in the wrong
  field; a column it expects but the file lacks reads as 0 or `''` and is reported once.
- `players.head.snapshot.json`: exactly the first 25,000 rows of the full snapshot. The ladder
  starts on it and loads the full file only when a search or sort needs it. Both files carry
  the same realm and faction lists, so moving from the head to the full file keeps every row's
  realm and faction.
- `players.history.snapshot.json`, `new-players.snapshot.json`, `stats.snapshot.json`,
  `guilds.snapshot.json`: small precomputed files for Top Gainers, New Rare Characters, Stats
  and Guild Rankings.
- `played-since-legion.snapshot.json`: the Played Since Legion page's top 1,000 characters,
  `{ v, launch, launchScan, generatedAt, players }`, each player
  `{ name, realm, faction, race, gender, class, guild, played }` with `played` in seconds. The
  baseline is the last Players.csv scan committed before the Legion launch (`LEGION_LAUNCH` in
  `load-player-snapshots.js`, 2026-07-15 09:00 server time), read from git history like the
  previous day's scan; that's the Jul 14 2026 19:18 scan, the second one with a PlayedTime
  column. Reading it adds about 1.5 s to the build. The build also reads about one scan a week
  since then, only the rows of the characters it checks, to leave out names that changed hands:
  about 5 s for 21 scans on 2026-12-26. The rules are in
  [scoring.md](scoring.md#played-since-legion). `generate-battleground-snapshot.js` keeps its own
  `LEGION_START` in the collector's server-time form, so a change to the launch moment changes
  both.
- `stats.snapshot.json` (version 3) holds one snapshot per realm and level filter, keyed
  `realm|level` with `*` for all (`*|110`, `Tauri|*`). A snapshot has the totals (characters,
  guilds, female characters, average and median item level, total and median played hours),
  `factions`, `classes` (with each class's female, Horde and Alliance counts and its average
  item level, played hours and achievement points), `races` (with female counts), `combos` (one
  `{ race, class, count, female }` per race and class pair anyone plays), the ten biggest
  `guilds`, `realms`, and `distributions`: `itemLevel`, `achievementPoints`, `honorableKills`,
  `playedDays`, `level10Year` and `guildSize`, each `{ labels, counts }`. Every bucket's label
  says its bounds, since a label means nothing apart from the bounds that produced it, and the
  item level buckets differ per filter. Class and race names and colours stay in the page, so
  restyling a chart or renaming a class needs no new data. The counting rules are in
  [scoring.md](scoring.md#realm-stats).
- `battlegrounds-<era>.json`: one file per era, so the default Legion view never downloads the
  much larger prepatch history. `legion` holds the battlegrounds started from 2026-07-15 09:00
  (`LEGION_START`), `wod-prepatch` everything before. A file is `{ version, era, names, days }`:
  days in date order, each holding its battlegrounds as flat triples (an index into `names`, the
  start minute of the day, the duration in seconds or -1 when unknown), in the collector's
  order. The collector writes `YYYY.MM.DD HH.MM` start times and `HH:MM:SS` durations; a bare
  number is milliseconds. The daily update runs the collector just after midnight, and it stops
  at the first match still in progress, so the newest day can be a game short until the next
  scan (at most one between 18 and 26 Oct 2026). The Battlegrounds page still lets you pick
  that day: its date picker spans every day in the file.
- `raid-genders.json`: gender corrections for raid characters (the raid API reports almost
  everyone as male), taken from Players.csv: for each raid character the ladder knows, the
  ladder's gender where the two disagree. A ladder character of another class is a different
  character with the same name and is left alone. The file is
  `{ v, female: { realm: [names] }, male: { realm: [names] } }`.
- `raid-traits.snapshot.json`: the Trait Analytics page's kills, written by
  `scripts/generate-raid-traits.js` with `buildTraitSnapshot` (`raid-traits.ts`), which it loads
  through `importAppModule` as the Hall of Fame does ([below](#hall-of-fame)). The file is
  `{ version, generatedAt, bosses, difficulties, players, rows }`: boss and difficulty slugs,
  players as `[name, realm, classId]`, and one row per character, boss, difficulty and spec,
  their best kill that has traits, as
  `[player, specId, boss, difficulty, itemLevel, traits, perSecond, median, logRealm, logId, killedAtUnix]`
  (positions in the file's own tables; `perSecond` and `median` are whole DPS, or HPS for a
  healer). `median` is the median of every character's best kill in that spec on that boss and
  difficulty, traits or not. Who counts is in [scoring.md](scoring.md#trait-analytics). The
  page downloads 38 kB gzipped (2,467 rows on 16 December 2026) instead of the boss files, whose
  Heroic files alone are 6.3 MB gzipped.
- `raid-loot.snapshot.json`: the Loot Analytics page's drop counts, written by
  `scripts/generate-raid-loot.js` with `buildLootSnapshot` (`raid-loot.ts`), loaded the same
  way. The file is `{ version, generatedAt, bosses, difficulties, encounters, drops }`: boss and
  difficulty slugs, one encounter per boss and difficulty with kills, as
  `[boss, difficulty, kills, raiders, haul, haulRealm, haulLogId]` (the haul is the most gear in
  one kill), and one drop row per item an encounter dropped, as
  `[encounter, itemId, dropped, killsWith, most, mostRealm, mostLogId, lastRealm, lastLogId, lastKilledAtUnix]`
  (`most` is the most copies in one kill). Item names and icons come from `index.json`. What
  counts is in [scoring.md](scoring.md#loot-analytics). The page downloads 9 kB gzipped (498
  drop rows from 19,854 kills on 29 December 2026) instead of every boss file.
- `hall-of-fame.snapshot.json`: every season's champions for the Season Champions page, worked out
  with the site's own Mythic+, raid and arena code ([below](#hall-of-fame)).
- `arena-characters/<key>.json`: one file per character in `arena-matches.json`, for the
  arena character page (`scripts/generate-arena-characters.js`). `<key>` is the FNV-1a hash
  of `realm/name in lower case` as 8 hex digits (`arenaCharacterKey`, the same in
  `arena-character.ts`), so file names stay ASCII whatever the name, and two names whose hash
  collides share one file. A file is
  `{ v, seasonStart, scannedAt, maps, players, characters }`: `scannedAt` is the collector's
  `lastScanUtc`, `maps` only the arenas its games were on, `players` the character and
  everyone they met (`[name, realm, class, race, gender, faction, guild]`), and `characters`
  `[[player, games], ...]`, each game from that character's side, oldest first:
  `[matchId, teamSize, startUnix, lengthSeconds, mapId, won, spec, rating, ratingChange, mmr, mmrChange, damage, healing, damageTaken, killingBlows, deaths, [slot, ...teammates], [slot, ...opponents]]`,
  where a slot is `[player, spec, mmr, damage, healing, killingBlows]` (version 2; the
  damage, healing and killing blows are for the Comp vs comp section,
  [scoring.md](scoring.md#arena-character-page)).
  A name belongs to the character that played under it last; a nameless player gets no file.
  On 2026-12-18 that was 1,877 files, 6.3 MB gzipped in all: 1.0 kB for the median character,
  9 kB at the 90th percentile and 69 kB for the largest (920 games). The slot's last three
  numbers add 41% (4.4 MB without them); storing damage and healing in thousands would save
  only 11%. The build step takes about 1.2 s.
- `characters/<bucket>.json`: every character's overview
  ([frontend.md](frontend.md#character-profiles), `scripts/generate-character-summaries.js`), in
  256 buckets. `<bucket>` is the low byte of the same hash as the arena files, as 2 hex digits
  (`characterSummaryFile` in `character-summary.ts`), so the page loads one small file. A
  bucket is `{ v, generatedAt, raid, season, dungeons, characters }`: `raid` the raid's name,
  boss count and difficulties with a kill (hardest first), `season` the Mythic+ season's name,
  `dungeons` each dungeon's name by id, and `characters` one summary per character:
  `{ name, realm, classId, race, gender, guild, ladder?, raid?, mythicPlus?, arena? }`.
  `ladder` is `{ points, rank, ranked }`, `raid` `{ kills: { <difficulty>: bosses }, difficulty,
  role, score, rank, ranked }`, `mythicPlus` `{ score, rank, ranked, realmRank, realmRanked,
  key: { level, dungeon, timed } }` and `arena` `{ "2v2"?, "3v3"?: { rating, rank, ranked, wins,
  games } }`. The build reads the raid log, Mythic+ and arena ladder files and works the numbers
  out with the app's own ranking code (`importAppModule`), so they match the leaderboards; the
  rules are in [scoring.md](scoring.md#character-overview). A character is in it when they have
  a counted raid kill, a valid Mythic+ run or an arena ladder row; the ladder only adds its
  identity (class, race, gender, guild, its spelling of the name) and rank to those. On
  2026-12-18 that was 20,713 characters, 7.1 MB in all, 3.8–6.1 kB gzipped per bucket (median
  5.0 kB), in about 3 s of build time.
- `guild-scores/<key>.json`: the Mythic+ and raid scores of one guild page's members
  (`scripts/generate-guild-scores.js`), one file per roster in `guild-analysis/`, with the same
  name. It takes them from the character summaries the step before it built, so the numbers match
  the character overviews and the leaderboards, and follow every deploy, not only the daily guild
  scan. A file is `{ v, mythicPlusTiers?, difficulties, players }`: `mythicPlusTiers` the colour
  stops of the Mythic+ leaderboard (`scoreTiers`), `difficulties` the raid's difficulties with a
  kill, hardest first, each `{ slug, name, shortName, tiers: { <role>: stops } }`, and `players`
  `{ <name>: { mythicPlus?, raid?: { score, difficulty, role } } }`, without the members who have
  neither score. On 2027-01-02 the 12 files were 145 kB in all; the largest, Skill Issue's, was
  8.6 kB gzipped. What the page shows is in [scoring.md](scoring.md#guild-page-scores).
- `data-manifest.json`: a content hash for every data file, generated last.

**The previous scans come from git history.** Every `sync data` commit is one scan.
`readPlayersCsvHistory()` (`scripts/player-data-utils.js`) uses `git log --follow`, so a build
needs the full history: `static1.yml` and `test.yml` check out with `fetch-depth: 0`. In a
shallow clone the deltas, Top Gainers and "new character" flags all come out empty, and nothing
fails.

- The earlier scans are one per calendar day, newest first, never from the current scan's day,
  up to 21 days in all for the history timeline (`load-player-snapshots.js`).
- The current scan's time is the later of `lastUpdated.txt` and the newest `sync data` commit.
  The file's modification time is a last resort only: in CI it's the checkout time, which
  would turn a guild-only deploy into zero deltas.
- `--name-status` records the path each commit had (the file moved from `src/` to `spa/src/`).
  A pure rename (`R100`) isn't a scan: counting it would compare the data with itself.

## Hall of Fame

The Season Champions page (`/hall-of-fame`) reads `assets/data/hall-of-fame.snapshot.json`,
which `scripts/generate-hall-of-fame.js` writes on every build. It is
`{ version: 1, seasons }`, newest season first, each season
`{ id, name, startDate, generatedAt, sealedAt?, mythicPlus, raid?, arena }`:

- `id`, `name` and `startDate` are the Mythic+ export's season (`index.json`'s `season`),
  under the name `MYTHIC_PLUS_SEASONS` gives it ([frontend.md](frontend.md#mythic-seasons)).
  `generatedAt` is the newest of the Mythic+, raid and arena exports the season was worked out from.
- `mythicPlus`: one `{ spec, champions }` per spec someone played, in the game's spec order, with
  `spec` a Legion spec id and each champion `{ name, realm, guild, classId, score }`.
- `raid`: `{ name, difficulty, difficultySlug, fastestClear, bosses, specOrder, champions }` for
  the raid in `raid-log-data/` on Mythic, the champions as above. `fastestClear` is
  `{ guild, clearMs, wipes, endedAt, log }`, left out until a guild clears the raid. `bosses`
  holds `{ name, portrait, fastest }` for each boss in kill order, `fastest` being
  `{ guild, fightMs, killedAt, log }` and left out while no guild has killed the boss. A
  `guild` is `{ name, realm, faction }`, a `log` `{ realm, logId }`. `specOrder` is every spec id in the order of the Mythic tier list's
  DPS, Heal and Tank lists, which the page lists the specs in. The raid is left out while it has
  no Mythic difficulty.
- `arena`: `{ bracket, title, holders }` for 2v2 and 3v3, each holder
  `{ name, realm, guild, classId, spec, rating, wins, games }`.

Who counts is in [scoring.md](scoring.md#hall-of-fame).

**The site's own code works the champions out.** The script loads `mythic-plus.ts`,
`mythic-plus-seasons.ts`, `raid-logs.ts`, `raid-scores.ts`, `shared/tier-list/tier-list.ts`,
`raid-tier-list.ts`, `raid-clears.ts` and `arena-games.ts` through `importAppModule` (`scripts/app-modules.js`), which compiles each
TypeScript file with the installed `typescript` as Node loads it (`app-typescript-hooks.mjs`).
So the page can't disagree with the leaderboards or the tier list, no feature imports another,
and the page downloads 1.7 kB gzipped instead of every Mythic+ dungeon file, every Mythic boss
file and both ladders (5.2 MB gzipped on 10 December 2026). A file the script loads, and
everything it imports, stays free of Angular; an import used only as a type is fine, since
compiling drops it. That's why the raid tier list image's header (`raidImageInfo`, which reads
`raid-display.ts` and through it the router) sits in `raid-tier-list-image.ts`, apart from
`raid-tier-list.ts`. Over the real data the step takes about a second. Reading every Mythic boss
file's counted kills (invalid logs left out) is `readCountedBossKills` in
`scripts/raid-log-files.js`, which the character summaries' script shares. `readAllKills` beside
it reads every boss file of every difficulty, for the Trait and Loot Analytics scripts.

**The live season and sealed seasons.** The season the data files hold is live: its champions
follow every deploy. A sealed season is a committed file, `spa/src/hall-of-fame-seasons/<id>.json`:
the live season as it stood, with `sealedAt`. The build copies it in unchanged, and a sealed
season wins over a live one with the same id. The folder isn't deployed (it has no `angular.json`
asset entry), and its name keeps clear of the `/hall-of-fame` route.

To seal a season, run `npm run hall-of-fame:seal` from `spa/` after the season's last sync and
before the next season's first Mythic+ export, which starts new tables and drops the old season's
runs from `mythic-plus-data/`. It refuses a season that's already sealed. Commit the file
(`chore: seal <season> in the Hall of Fame`). The live season then takes whatever the data files
hold, so check that the raid data and the arena ladders (`ArenaSeason.Start`) have moved on too.

## Caching: the data manifest

`DataFileService` is the only way the app loads a data file. It requests `file?v=<hash>`, with
the hash taken from `data-manifest.json`, so a browser caches each file until a deploy changes
it. The manifest itself is fetched fresh once per session. Its file list comes from the
`assets` entries in `angular.json` plus everything in `assets/data/`. A new data file only
needs adding to `angular.json`.

A folder `prepare-app.js` generates inside `assets/data/` (`arena-characters/`, `characters/`) gets one entry,
`assets/data/<folder>/`, hashed over every file name and content in it (`folderVersions`), and
`DataFileService` versions a file inside it with that hash. Listing each of its 1,452 files
would add about 80 kB to the manifest every visitor fetches; one version for the folder means
any change refetches the whole folder's files, which a reader only asks for one at a time.

GitHub Pages ignores `?v=`, so a tab left open across a deploy can mix old and new files. The
Mythic+ files guard against this: `index.json` and every dungeon file carry a `tables`
fingerprint. When they don't match, or the dungeon file names a player or spec the index
doesn't have yet (`sharesTables`), `MythicPlusDataService` refreshes the session and loads
again, once; a second mismatch means the deploy is still going out, and the page says so
(`NEWER_DATA_MESSAGE`) instead of retrying in a loop.
Any new data split across several files needs the same guard. Raid boss files carry their own
tables, so they don't. The page code has its own guard for a code deploy
([frontend.md](frontend.md#routing)).

## Rules

- **Never name a deployed data folder or file after a route.** On Pages a real folder wins over
  the SPA route: when the M+ data folder was named `mythic-plus/`, `/mythic-plus` served
  `index.json` raw. `ng serve` resolves app routes first and hides this. Test deep links against
  the built `dist/` with a static server that serves real files first and falls back to
  `404.html`.
- **Never hand-edit or hand-merge a generated data file.** After a format change, a merge
  conflicts with the daily data commits on `main`. Take `main`'s side and rerun the job.
- Exporters write one entry per line (`JsonLineWriter`), so the daily git diffs stay small.
  For the same reason a table that other entries point into only grows, in order of first
  appearance, and a file stores what changes for one entry at a time (a score), not what one
  change moves for everyone (a rank). The Mythic+ and raid log tables work this way.
- **Keep the slugs stable.** A Mythic+ dungeon's slug (`MythicPlusCatalog`) is its file name
  and the page's `?dungeon=` value; a raid boss's slug (`RaidCatalog`) is in its file name and
  page URLs.
- MythicPlusExporter and RaidLogExporter write names unescaped (`UnsafeRelaxedJsonEscaping`):
  many character and guild names are Cyrillic or accented.
- GuildAnalysisExporter's `guild-analysis/` file names drop accents ("Témérité" becomes
  "Temerite"), so their URLs never need encoding.
- MythicPlusExporter, RaidLogExporter, ArenaLadderExporter, RatedBgRosterExporter and the arena match archive write LF, and so does
  AchievementLadder for `RareItemFindings.json`. The root
  `.gitattributes` keeps their files LF on checkout, so `core.autocrlf` doesn't warn on every
  commit. A new exporter that writes LF needs a line there too.
