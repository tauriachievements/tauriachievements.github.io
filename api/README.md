# Tauri Achievement Ladder

[![API CI](https://github.com/tauriachievements/tauriachievements.github.io/actions/workflows/api-ci.yml/badge.svg)](https://github.com/tauriachievements/tauriachievements.github.io/actions/workflows/api-ci.yml)

A .NET 10 batch-processing toolkit that builds achievement leaderboards and guild reports
from the Tauri WoW API. It collects characters from multiple sources, enriches them through
concurrent API calls, normalizes inconsistent responses, and publishes deterministic CSV,
JSON, text, and Excel outputs for a companion frontend.

This is a suite of one-shot ETL-style console applications—not an HTTP API. The project
focuses on external API integration, resilient high-volume processing, data consistency,
and durable file-based publishing.

## Engineering highlights

- Bounded parallelism with configurable request concurrency
- Per-request timeouts and exponential retry backoff with jitter
- Graceful cancellation using `CancellationToken`
- Retry queues and persistent resume state for interrupted jobs
- Atomic output replacement to prevent partially published files
- Defensive parsing of inconsistent third-party JSON
- Deterministic normalization, deduplication, and ordering
- xUnit unit and service tests with fake API responses and Coverlet coverage
- .NET 10 CI builds

## Architecture

```mermaid
flowchart LR
    Input[Character and guild sources] --> Jobs[Console jobs]
    Jobs --> Core[Tauri.Core]
    Core <--> API[Tauri WoW API]
    Jobs --> Output[CSV / JSON / TXT / XLSX]
    Output --> Frontend[Achievement ladder frontend]
```

`Tauri.Core` contains shared configuration, HTTP transport, response mapping, realm
normalization, achievement extraction, and item-appearance logic. Each executable owns one
workflow and its output contract.

| Project | Purpose |
| --- | --- |
| `AchievementLadder` | Builds the player leaderboard (with each character's mount count) and the rare-achievement and rare-item exports (the items in `Data/rare-items.txt` and every elite PvP piece in `spa/src/elite-pvp-items.json`), the last 7 scans' new rare-item finds (`spa/src/RareItemFindings.json`), and the owners of the mounts in `Data/rare-mounts.txt` (`spa/src/RareMounts.json`). |
| `GuildCharacterExporter` | Expands configured guilds into character sources. |
| `MissingPlayerFinder` | Backfills characters absent from an existing export. |
| `RealmFirstAchievements` | Rebuilds and validates realm-first character sources. |
| `BattlegroundCollector` | Collects sequential PvP matches with resumable state and appends complete ranked responses to the frontend archive, and keeps the season's rated 2v2 and 3v3 matches in `spa/src/arena-matches.json` for the arena character pages. |
| `ArenaLadderExporter` | Exports the rated 2v2 and 3v3 arena ladders, and with `--include-rated-bg` the 10v10 ladder, using one shared parser and writer. |
| `MythicPlusExporter` | Merges every realm's Mythic+ leaderboards into scored, ranked per-dungeon files for the `/mythic-plus` page. |
| `MythicPlusGuildAndCharScan` | Adds the guilds and guildless characters seen on the Mythic+ leaderboards to the scan inputs. |
| `RaidLogExporter` | Exports every Emerald Nightmare boss kill with per-player damage, healing, talents, trinkets and loot for the `/raid-logs` pages, reading only kills the last export lacks, plus every spec's talent tiers and each talent's tooltip from TauriShoot. |
| `RaidLogGuildAndCharScan` | Looks up the current guild of everyone with an Emerald Nightmare kill and adds new guilds and guildless characters to the scan inputs. |
| `GuildAnalysisExporter` | Exports a guild's level 110 members with artifact traits, Artifact Knowledge, item level and legendaries for the hidden guild pages. |
| `RatedBgRosterExporter` | Exports the race, class, spec, artifact traits and item level of the players in `Data/rated-bg-players.txt` for the unlisted `/rated-bg-picker` page. |
| `ChristmasGiveawayExporter` | Exports the achievement points, honorable kills and current 2v2 rating of the characters in `Data/christmas-giveaway.txt` for the `/christmas-giveaway` page. |
| `QuickUpdate` | Runs the Mythic+ and raid log exports, BattlegroundCollector and the arena ladder export in one process for `Run-QuickUpdate.cmd`, and ends with how long they took and what each one added. |
| `EndlessGuildExporter` | Produces a formatted Excel guild roster. |

## Processing model

1. Load, normalize, and deduplicate character or guild targets.
2. Fetch workflow-specific data through the shared, concurrency-limited API client.
3. Map unstable external responses into stable internal and export models.
4. Sort results deterministically and write them to temporary files.
5. Atomically publish completed outputs and preserve failures for retry.

The main scan treats a character as one consistent snapshot: the achievements and item-appearance
requests must both succeed before publication. Every job that produces player rows (the full
scan and the missing-player backfill) goes through the same `CharacterScanner`, and every
job that reads or writes Players.csv goes through `PlayerCsvFormat`, so rows cannot differ by
the job that produced them. Transient HTTP, network, timeout, and invalid-response failures are
retried. Unresolved targets are recorded for the next run rather than silently discarded.

Players.csv stores the date each character earned "Level 10" (`Level10Date`); the frontend
derives the character's age from it at display time.

## Technology

- .NET 10, C#, nullable reference types
- `HttpClient`, `System.Text.Json`
- `Parallel.ForEachAsync`, `SemaphoreSlim`, concurrent collections
- CSV, JSON, text, and Open XML `.xlsx` generation
- xUnit, Coverlet, GitHub Actions

The solution intentionally has no database or web server. File-based publishing is a conscious
fit for its static frontend and scheduled batch workflow.

## Quick start

Requirements: .NET 10 SDK and valid Tauri API credentials. Commands that publish frontend data
write directly to the monorepo's `spa/src` directory.

```powershell
Copy-Item AchievementLadder/appsettings.example.json AchievementLadder/appsettings.json
$env:TAURI_API_APIKEY = "your-api-key"
$env:TAURI_API_SECRET = "your-api-secret"
dotnet run --project AchievementLadder
```

The local `appsettings.json` is ignored by Git. Environment variables can also configure
concurrency, timeouts, and retry behavior; see
[`appsettings.example.json`](AchievementLadder/appsettings.example.json) for available values.

## Commands

| Task | Command |
| --- | --- |
| Build the leaderboard | `dotnet run --project AchievementLadder` |
| Refresh guild character sources | `dotnet run --project GuildCharacterExporter` |
| Rescan only the guilds that failed last time | `dotnet run --project GuildCharacterExporter -- --retry` |
| Backfill missing players (up to 3 rounds) | `dotnet run --project MissingPlayerFinder` |
| Validate realm-first characters | `dotnet run --project RealmFirstAchievements` |
| Collect battlegrounds | `dotnet run --project BattlegroundCollector -- 95874` |
| Refill the season's arena match archive | `dotnet run --project BattlegroundCollector -c Release -- 140800` (the season's first matches; about 40 min) |
| Export the arena ladders | `dotnet run --project ArenaLadderExporter` |
| Export the Mythic+ leaderboards | `dotnet run --project MythicPlusExporter` |
| Collect guilds and guildless characters from Mythic+ runs | `dotnet run --project MythicPlusGuildAndCharScan` |
| Collect guilds and guildless characters from Emerald Nightmare raiders | `dotnet run --project RaidLogGuildAndCharScan` |
| Export one guild's statistics | `dotnet run --project GuildAnalysisExporter -- Evermoon Endless` |
| Refresh the Rated BG Picker's players and publish them | `Run-RatedBgRoster.cmd` (`dotnet run --project RatedBgRosterExporter` only writes the file) |
| Refresh the Christmas Giveaway's characters and publish them | `Run-ChristmasGiveaway.cmd` (`dotnet run --project ChristmasGiveawayExporter` only writes the file) |
| Refresh Rated BG Picker statistics and publish them | `Run-RatedBgStatistics.cmd` |
| Export the Endless workbook | `dotnet run --project EndlessGuildExporter` |

Commands with additional options expose usage through `--help` or document their arguments
at startup.

## Daily update

`Run-DailyUpdate.cmd` (or `Run-DailyUpdate.ps1`) runs the whole refresh end to end:
MythicPlusExporter, RaidLogExporter, MythicPlusGuildAndCharScan, RaidLogGuildAndCharScan,
RealmFirstAchievements, BattlegroundCollector, ArenaLadderExporter, GuildCharacterExporter, AchievementLadder,
MissingPlayerFinder, RaidLogExporter again (so the raid logs get the guilds of the new Players.csv),
GuildAnalysisExporter and ChristmasGiveawayExporter, then commits every data file as one `sync data` commit and pushes it.
That commit message triggers the Discord notification, so keep it.

- It stops at the first failed job; resume with `-From <Step>` (for example `-From Ladder`).
- It refuses to publish when Players.csv shrank by more than 2% against the last commit,
  which usually means the API was unstable. Override with `-MaxShrinkPercent`.
- `-NoPush` commits locally without pushing.

Retry queues (`MissingGuildsToScan.txt`, `MissingPlayersToScan.txt`) and run logs live in the
git-ignored `.work/` folder, and `GuildCharacters.txt` is rebuilt on every run, so there is
nothing to commit by hand or discard afterwards. Guilds the API reports as not found are removed
from the guild lists; BattlegroundCollector adds them back if they reappear.

## Tests and CI

New logic and every bug fix start with a failing test, written before the code
([docs/testing.md](../docs/testing.md)).

The solution's focused tests cover:

- Rare-achievement parsing across valid, missing, and malformed payloads
- Item-appearance counting and character mapping, including the Level 10 date
- Mount counting, the hand-kept rare mount list, and the `RareMounts.json` format
- Realm normalization
- The Players.csv format: header/row round-trip, escaping, and JSON serialization
- Atomic file writes, including a failed write leaving the previous file intact
- Successful and failed character scans through a fake `ITauriApiClient`
- Guild export retry rounds, retry-only merges, and dead-guild pruning with its safety cap
- Mythic+ scoring, leaderboard parsing, cross-realm merging, and the no-partial-publish and shrink guards
- Arena ladder parsing, and the no-partial-publish and shrink guards
- Artifact trait counting, and the rated BG roster's hand-kept list and no-partial-publish rule
- The arena match archive: which matches it keeps, one line per entry, players updated in
  place, a new season, a newer format, and reading again from its last match

Run the same Release validation used by CI:

```powershell
dotnet restore AchievementLadder.sln
dotnet build AchievementLadder.sln --configuration Release --no-restore
dotnet test AchievementLadder.sln --configuration Release --no-build
```

CI uploads Cobertura coverage reports as workflow artifacts. End-to-end scans are deliberately
excluded because they require live credentials and depend on an external API.

## Trade-offs and limitations

- Throughput is constrained by external API latency and rate limits.
- Defensive `JsonElement` parsing remains necessary for several inconsistent response shapes.
- Data-publishing commands expect the frontend at `../spa` relative to this directory.
- A custom Excel writer implements only the Open XML features required by these reports.
- Several large exporter services still contain parsing, orchestration, and presentation logic
  that should be separated incrementally.

## Roadmap

- Adopt Generic Host, dependency injection, typed options, and structured logging
- Register the API client through `IHttpClientFactory` and introduce typed response contracts
- Split large exporters into orchestration, transformation, and persistence components
- Expand integration and output-contract tests across the remaining workflows
