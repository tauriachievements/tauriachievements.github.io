using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using MythicPlusExporter;
using Tauri.Core.Infrastructure;

namespace AchievementLadder.Tests;

public sealed class MythicPlusExportServiceTests
{
    internal const string Evermoon = "[EN] Evermoon";
    internal const string WoD = "[HU] Warriors of Darkness";
    internal const string Tauri = "[HU] Tauri WoW Server";

    [Theory]
    [InlineData(18, 1_245_000, 1440, 186.7)]
    [InlineData(16, 982_000, 1440, 174.0)]
    [InlineData(16, 1_440_000, 1440, 170.0)]
    [InlineData(16, 2_950_000, 2700, 160.6)]
    [InlineData(16, 2_016_000, 1440, 154.5)]
    [InlineData(16, 2_016_001, 1440, 0.0)]
    [InlineData(20, 3_510_000, 2340, 0.0)]
    [InlineData(2, 9_000_000, 1440, 0.0)]
    public void Score_RewardsLevelFirstAndTimeSecond(
        int keyLevel,
        long clearTimeMilliseconds,
        int timerSeconds,
        double expected
    )
    {
        Assert.Equal(
            expected,
            MythicPlusScore.Calculate(keyLevel, clearTimeMilliseconds, timerSeconds)
        );
    }

    [Theory]
    [InlineData(20, 1_837_000, 2340, 202.7)]
    [InlineData(20, 1_623_000, 1800, 201.2)]
    [InlineData(18, 1_860_000, 2100, 186.4)]
    [InlineData(18, 1_980_000, 2100, 185.7)]
    [InlineData(17, 1_530_000, 1440, 168.8)]
    [InlineData(20, 2_460_000, 2340, 191.5)]
    [InlineData(19, 2_339_000, 2340, 192.5)]
    [InlineData(19, 1_404_000, 2340, 197.5)]
    public void Score_MatchesTheScoringPageExamples(
        int keyLevel,
        long clearTimeMilliseconds,
        int timerSeconds,
        double expected
    )
    {
        Assert.Equal(
            expected,
            MythicPlusScore.Calculate(keyLevel, clearTimeMilliseconds, timerSeconds)
        );
    }

    [Theory]
    [InlineData(202.7, 1014)]
    [InlineData(192.5, 963)]
    [InlineData(201.2, 1006)]
    [InlineData(186.4, 932)]
    [InlineData(185.7, 929)]
    [InlineData(168.8, 844)]
    [InlineData(0, 0)]
    public void PointTenths_AreHalfTheScoreRoundedHalfUp(double score, long expected)
    {
        Assert.Equal(expected, MythicPlusScore.PointTenths(score));
    }

    [Fact]
    public void ParseLeaderboard_DropsEmptyAffixSlotsAndUnknownCharacters()
    {
        var response = Parse(
            LeaderboardJson(
                Run(
                    9,
                    1_500_000,
                    100,
                    affixIds: [7, 0, 0],
                    Member("Pashao", Evermoon, 12, "Vengeance", 0, "Хранители Вечности"),
                    "{}",
                    Member("Swag", "[HU] Tauri WoW Server", 3, "Marksmanship", 2, "")
                )
            )
        );

        var run = Assert.Single(ChallengeResponseParser.ParseLeaderboard(response));

        var affix = Assert.Single(run.Affixes);
        Assert.Equal((7, 4), (affix.Id, affix.Level));
        Assert.Collection(
            run.Members,
            tank =>
            {
                Assert.Equal(("Pashao", "Evermoon", "tank"), (tank.Name, tank.Realm, tank.Role));
                Assert.Equal("Хранители Вечности", tank.Guild);
            },
            dps => Assert.Equal(("Swag", "Tauri", "dps"), (dps.Name, dps.Realm, dps.Role))
        );
    }

    [Fact]
    public void ParseLeaderboard_ReadsTheGuildTheArmoryCreditsARunTo()
    {
        var member = Member("Larahh", Tauri, 7, "Restoration", 1, "Outlaws");
        var response = Parse(
            RealmLeaderboardJson(
                Tauri,
                CreditedRun("Outlaws", Run(19, 1_900_000, 300, [8, 3, 10], member)),
                Run(18, 1_900_000, 200, [8, 3, 10], member),
                CreditedRun(null, Run(17, 1_900_000, 100, [8, 3, 10], member))
            )
        );

        var runs = ChallengeResponseParser.ParseLeaderboard(response);

        Assert.Equal(
            [new ChallengeGuild("Outlaws", "Tauri"), null, null],
            runs.Select(run => run.Guild)
        );
    }

    [Fact]
    public async Task ExportAsync_WritesEachRunsCreditedGuildIntoAGuildTable()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var apiClient = new FakeChallengeApiClient(
                IndexJson(),
                new()
                {
                    [(Evermoon, 200)] = RealmLeaderboardJson(
                        Tauri,
                        CreditedRun(
                            "Outlaws",
                            Run(
                                15,
                                2_000_000,
                                300,
                                [8, 3, 10],
                                Member("Larahh", Tauri, 7, "Restoration", 1, "Outlaws"),
                                Member("Nimphel", Tauri, 2, "Holy", 1, "Outlaws"),
                                Member("Waffel", Evermoon, 3, "Marksmanship", 2, "Impact")
                            )
                        ),
                        CreditedRun(
                            "Mythic",
                            Run(
                                14,
                                2_000_000,
                                200,
                                [8, 3, 10],
                                Member("Alpha", Evermoon, 6, "Blood", 0, "Mythic")
                            )
                        ),
                        CreditedRun(
                            "Gone",
                            Run(
                                13,
                                2_000_000,
                                100,
                                [8, 3, 10],
                                Member("Beta", Tauri, 6, "Blood", 0, ""),
                                Member("Gamma", Tauri, 2, "Holy", 1, ""),
                                Member("Delta", Evermoon, 3, "Marksmanship", 2, "Other")
                            )
                        ),
                        Run(
                            12,
                            2_000_000,
                            90,
                            [8, 3, 10],
                            Member("Alpha", Evermoon, 6, "Blood", 0, "Mythic")
                        )
                    ),
                    [(WoD, 200)] = RealmLeaderboardJson(
                        WoD,
                        CreditedRun(
                            "Mythic",
                            Run(
                                11,
                                2_000_000,
                                50,
                                [8, 3, 10],
                                Member("Omega", WoD, 6, "Blood", 0, "Mythic")
                            )
                        )
                    ),
                    [(Evermoon, 197)] = RealmLeaderboardJson(
                        Tauri,
                        CreditedRun(
                            "Outlaws",
                            Run(
                                18,
                                1_900_000,
                                80,
                                [8, 3, 10],
                                Member("Csikimonk", Tauri, 10, "Brewmaster", 0, "Outlaws")
                            )
                        ),
                        Run(
                            17,
                            1_900_000,
                            70,
                            [8, 3, 10],
                            Member("Pretz", Evermoon, 10, "Brewmaster", 0, "")
                        )
                    ),
                    [(WoD, 197)] = RealmLeaderboardJson(WoD),
                }
            );

            await new MythicPlusExportService(
                outputDirectory,
                apiClient,
                new FixedTimeProvider(new DateTimeOffset(2026, 10, 7, 9, 30, 0, TimeSpan.Zero))
            ).ExportAsync(
                new MythicPlusExporterOptions([Evermoon, WoD], AllowShrink: false),
                CancellationToken.None
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(3, index.GetProperty("version").GetInt32());
            Assert.Equal(
                ["Mythic|Evermoon", "Gone|Tauri", "Outlaws|Tauri", "Mythic|WoD"],
                GuildNames(index)
            );

            var halls = ReadJson(outputDirectory, "hov.json").GetProperty("runs");
            Assert.Equal([2, 0, 1, null, 3], halls.EnumerateArray().Select(GuildOf));

            var eye = RunLines(outputDirectory, "eoa");
            Assert.EndsWith(
                "]],2,\"+17 or higher with a Brewmaster Monk, before the 9 November fixes\"],",
                eye[1]
            );
            Assert.EndsWith(
                "]],null,\"+17 or higher with a Brewmaster Monk, before the 9 November fixes\"]]}",
                eye[2]
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_KeepsEveryGuildInPlaceAndAddsNewGuildsAtTheEnd()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            File.WriteAllText(
                Path.Combine(outputDirectory, "index.json"),
                $$"""
                {"version":3,"generatedAt":"2026-10-07T09:30:00Z","tables":"0123456789ab",
                "season":{"id":"{{MythicPlusCatalog.Season.Id}}"},
                "dungeons":[{"id":"hov","runCount":1}],
                "specs":[{"class":6,"name":"Blood","role":"tank"}],
                "players":[["Beta","Evermoon","Zed",6,1,0]],
                "guilds":[["Zed","Evermoon"]],
                "scores":[[100,2000000]]}
                """
            );

            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 10, 8, 9, 30, 0, TimeSpan.Zero),
                CreditedRun(
                    "Apex",
                    Run(12, 2_000_000, 102, [], Member("Alpha", Evermoon, 6, "Blood", 0, "Apex"))
                ),
                CreditedRun(
                    "Zed",
                    Run(10, 2_000_000, 100, [], Member("Beta", Evermoon, 6, "Blood", 0, "Zed"))
                )
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal("0123456789ab", index.GetProperty("tables").GetString());
            Assert.Equal(["Zed|Evermoon", "Apex|Evermoon"], GuildNames(index));
            var halls = ReadJson(outputDirectory, "hov.json").GetProperty("runs");
            Assert.Equal([1, 0], halls.EnumerateArray().Select(GuildOf));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ContinuesTheTablesAndScoresOfAFormatTwoExport()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var betaScore = HallsScore(10, 2_000_000);
            File.WriteAllText(
                Path.Combine(outputDirectory, "index.json"),
                $$"""
                {"version":2,"generatedAt":"2026-10-07T09:30:00Z","tables":"0123456789ab",
                "season":{"id":"{{MythicPlusCatalog.Season.Id}}"},
                "dungeons":[{"id":"hov","runCount":1}],
                "specs":[{"class":6,"name":"Blood","role":"tank"}],
                "players":[["Beta","Evermoon","",6,1,0]],
                "scores":[[{{Invariant(Points(betaScore))}},2000000]]}
                """
            );

            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 10, 8, 9, 30, 0, TimeSpan.Zero),
                Run(10, 2_000_000, 100, [], Member("Beta", Evermoon, 6, "Blood", 0, ""))
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(3, index.GetProperty("version").GetInt32());
            Assert.Equal("0123456789ab", index.GetProperty("tables").GetString());
            Assert.Empty(index.GetProperty("guilds").EnumerateArray());
            Assert.Equal(
                "2026-10-07T09:30:00Z",
                index.GetProperty("previousGeneratedAt").GetString()
            );
            Assert.Equal([Points(betaScore), 2_000_000, 0, 0], Values(ScoresOf(index, "Beta")));
            Assert.Contains(
                $"[10,2000000,100,{Invariant(betaScore)},[],[[0,0]]]]}}",
                RunLines(outputDirectory, "hov")
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_MergesRealmLeaderboardsIntoRankedDungeonFiles()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            File.WriteAllText(Path.Combine(outputDirectory, "old-dungeon.json"), "{}");

            var shared = Run(
                15,
                2_000_000,
                300,
                [8, 3, 10],
                Member("Alpha", Evermoon, 6, "Blood", 0, "Outlaws"),
                Member("Beta", Evermoon, 2, "Holy", 1, "")
            );
            var apiClient = new FakeChallengeApiClient(
                IndexJson(),
                new()
                {
                    [(Evermoon, 200)] = LeaderboardJson(
                        Run(
                            14,
                            1_500_000,
                            200,
                            [8, 3, 10],
                            Member("Gamma", Evermoon, 10, "Windwalker", 2, "")
                        ),
                        shared
                    ),
                    [(WoD, 200)] = LeaderboardJson(shared),
                    [(Evermoon, 197)] = LeaderboardJson(
                        Run(
                            10,
                            2_500_000,
                            100,
                            [5, 0, 0],
                            Member("Alpha", Evermoon, 6, "Blood", 0, "Outlaws")
                        )
                    ),
                    [(WoD, 197)] = LeaderboardJson(),
                }
            );
            var scannedAt = new DateTimeOffset(2026, 10, 7, 11, 30, 15, TimeSpan.FromHours(2));
            var service = new MythicPlusExportService(
                outputDirectory,
                apiClient,
                new FixedTimeProvider(scannedAt)
            );

            var result = await service.ExportAsync(
                new MythicPlusExporterOptions([Evermoon, WoD], AllowShrink: false),
                CancellationToken.None
            );

            Assert.Equal(1, result.Dataset.DuplicateRunCount);
            Assert.Equal(3, result.Dataset.RunCount);
            Assert.Equal(
                ["eoa.json", "hov.json", "index.json"],
                Directory
                    .EnumerateFiles(outputDirectory)
                    .Select(Path.GetFileName)
                    .Order(StringComparer.Ordinal)
            );

            using var index = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "index.json"))
            );
            var root = index.RootElement;
            Assert.Equal("2026-10-07T09:30:15Z", root.GetProperty("generatedAt").GetString());
            Assert.Equal(
                ["eoa", "hov"],
                root.GetProperty("dungeons")
                    .EnumerateArray()
                    .Select(dungeon => dungeon.GetProperty("id").GetString())
            );
            Assert.Equal(
                ["Alpha", "Beta", "Gamma"],
                root.GetProperty("players").EnumerateArray().Select(player => player[0].GetString())
            );
            Assert.Equal(
                [5, 8, 3, 10],
                root.GetProperty("affixes")
                    .EnumerateArray()
                    .Select(affix => affix.GetProperty("id").GetInt32())
            );

            using var hov = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "hov.json"))
            );
            var runs = hov.RootElement.GetProperty("runs").EnumerateArray().ToList();
            Assert.Equal([15, 14], runs.Select(run => run[0].GetInt32()));
            Assert.Equal(0, runs[0][5][0][0].GetInt32());

            var tables = root.GetProperty("tables").GetString();
            Assert.Matches("^[0-9a-f]{12}$", tables);
            Assert.Equal(tables, hov.RootElement.GetProperty("tables").GetString());
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesScoreAndTimeChangesAgainstThePreviousScan()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var alpha = Run(10, 2_000_000, 100, [], Member("Alpha", Evermoon, 6, "Blood", 0, ""));
            var beta = Run(
                9,
                2_000_000,
                101,
                [],
                Member("Beta", Evermoon, 10, "Brewmaster", 0, "")
            );
            var firstAt = new DateTimeOffset(2026, 10, 7, 9, 30, 0, TimeSpan.Zero);
            await ExportHallsAsync(outputDirectory, firstAt, alpha, beta);

            var first = ReadJson(outputDirectory, "index.json");
            Assert.Equal(3, first.GetProperty("version").GetInt32());
            Assert.False(first.TryGetProperty("previousGeneratedAt", out _));
            Assert.False(first.TryGetProperty("departed", out _));
            Assert.Equal(
                [Points(HallsScore(10, 2_000_000)), 2_000_000],
                Values(ScoresOf(first, "Alpha"))
            );
            Assert.Equal(
                [Points(HallsScore(9, 2_000_000)), 2_000_000],
                Values(ScoresOf(first, "Beta"))
            );

            await ExportHallsAsync(
                outputDirectory,
                firstAt.AddDays(1),
                alpha,
                beta,
                Run(11, 1_900_000, 102, [], Member("Beta", Evermoon, 10, "Brewmaster", 0, ""))
            );

            var second = ReadJson(outputDirectory, "index.json");
            Assert.Equal(
                "2026-10-07T09:30:00Z",
                second.GetProperty("previousGeneratedAt").GetString()
            );
            Assert.Equal(
                [Points(HallsScore(10, 2_000_000)), 2_000_000, 0, 0],
                Values(ScoresOf(second, "Alpha"))
            );
            Assert.Equal(
                [
                    Points(HallsScore(11, 1_900_000)),
                    1_900_000,
                    RoundScore(
                        Points(HallsScore(11, 1_900_000)) - Points(HallsScore(9, 2_000_000))
                    ),
                    -100_000,
                ],
                Values(ScoresOf(second, "Beta"))
            );
            Assert.Empty(second.GetProperty("departed").EnumerateArray());
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ScoresHalfOfTheBestFortifiedAndOfTheBestTyrannicalKeyInEachDungeon()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var alpha = Member("Alpha", Evermoon, 6, "Blood", 0, "");
            var service = new MythicPlusExportService(
                outputDirectory,
                new FakeChallengeApiClient(
                    IndexJson(),
                    new()
                    {
                        [(Evermoon, 197)] = LeaderboardJson(Run(8, 1_800_000, 100, [], alpha)),
                        [(Evermoon, 200)] = LeaderboardJson(
                            Run(12, 2_100_000, 2000, [7, 1, 9], alpha),
                            Run(10, 2_000_000, 1000, [8, 3, 10], alpha),
                            Run(9, 1_500_000, 2100, [7, 1], alpha),
                            Run(9, 2_600_000, 1100, [8, 3], alpha)
                        ),
                    }
                ),
                new FixedTimeProvider(new DateTimeOffset(2026, 10, 7, 9, 30, 0, TimeSpan.Zero))
            );
            await service.ExportAsync(
                new MythicPlusExporterOptions([Evermoon], AllowShrink: false),
                CancellationToken.None
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(
                [
                    (
                        MythicPlusScore.PointTenths(MythicPlusScore.Calculate(8, 1_800_000, 2100))
                        + MythicPlusScore.PointTenths(HallsScore(10, 2_000_000))
                        + MythicPlusScore.PointTenths(HallsScore(12, 2_100_000))
                    ) / 10d,
                    1_800_000 + 2_000_000 + 2_100_000,
                ],
                Values(ScoresOf(index, "Alpha"))
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_MarksInvalidRunsAndLeavesThemOutOfScoresAndCounts()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var service = new MythicPlusExportService(
                outputDirectory,
                new FakeChallengeApiClient(
                    IndexJson(),
                    new()
                    {
                        [(Evermoon, 197)] = LeaderboardJson(
                            Run(
                                15,
                                1_800_000,
                                1_794_000_000,
                                [],
                                Member("Alpha", Evermoon, 11, "Guardian", 0, "")
                            ),
                            Run(
                                18,
                                1_700_000,
                                1_794_000_100,
                                [],
                                Member("Alpha", Evermoon, 11, "Guardian", 0, ""),
                                Member("Beta", Evermoon, 10, "Brewmaster", 0, "")
                            )
                        ),
                        [(Evermoon, 200)] = LeaderboardJson(
                            Run(
                                18,
                                2_000_000,
                                1_794_000_200,
                                [],
                                Member("Gamma", Evermoon, 1, "Fury", 2, "")
                            )
                        ),
                    }
                ),
                new FixedTimeProvider(new DateTimeOffset(2026, 11, 9, 9, 30, 0, TimeSpan.Zero))
            );
            var result = await service.ExportAsync(
                new MythicPlusExporterOptions([Evermoon], AllowShrink: false),
                CancellationToken.None
            );

            Assert.Equal(3, result.Dataset.RunCount);

            var eoa = ReadJson(outputDirectory, "eoa.json").GetProperty("runs");
            Assert.Equal(
                "+17 or higher with a Brewmaster Monk, before the 9 November fixes",
                eoa[0][7].GetString()
            );
            Assert.Equal(6, eoa[1].GetArrayLength());

            var index = ReadJson(outputDirectory, "index.json");
            var dungeons = index.GetProperty("dungeons");
            var eoaEntry = dungeons[0];
            Assert.Equal("eoa", eoaEntry.GetProperty("id").GetString());
            Assert.Equal(1, eoaEntry.GetProperty("runCount").GetInt32());
            Assert.Equal(1, eoaEntry.GetProperty("invalidRunCount").GetInt32());
            Assert.Equal(
                MythicPlusScore.Calculate(15, 1_800_000, 2100),
                eoaEntry.GetProperty("bestScore").GetDouble()
            );
            Assert.False(dungeons[1].TryGetProperty("invalidRunCount", out _));

            Assert.Equal(
                [Points(MythicPlusScore.Calculate(15, 1_800_000, 2100)), 1_800_000],
                Values(ScoresOf(index, "Alpha"))
            );
            Assert.Equal([0, 0], Values(ScoresOf(index, "Beta")));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ScoresARenamedCharactersEarlierRunsUnderTheOldName()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var lastRunAsLastguard = new DateTimeOffset(
                2026,
                11,
                13,
                16,
                23,
                51,
                TimeSpan.Zero
            ).ToUnixTimeSeconds();
            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 11, 14, 9, 30, 0, TimeSpan.Zero),
                Run(
                    15,
                    2_000_000,
                    lastRunAsLastguard,
                    [],
                    Member("Héll", Evermoon, 2, "Protection", 0, "")
                ),
                Run(
                    10,
                    2_100_000,
                    lastRunAsLastguard + 3600,
                    [],
                    Member("Héll", Evermoon, 2, "Protection", 0, "")
                )
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(["Héll", "Lastguard"], PlayerNames(index));
            Assert.Equal(
                [Points(HallsScore(15, 2_000_000)), 2_000_000],
                Values(ScoresOf(index, "Lastguard"))
            );
            Assert.Equal(
                [Points(HallsScore(10, 2_100_000)), 2_100_000],
                Values(ScoresOf(index, "Héll"))
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ScoresATransferredCharactersOldRunsOnTheNewRealm()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 12, 11, 9, 30, 0, TimeSpan.Zero),
                Run(15, 2_000_000, 100, [], Member("M#2497475", Evermoon, 10, "Windwalker", 2, "")),
                Run(
                    10,
                    2_100_000,
                    200,
                    [],
                    Member("Mónikanénje", Tauri, 10, "Windwalker", 2, "Outlaws")
                )
            );

            var index = ReadJson(outputDirectory, "index.json");
            var player = Assert.Single(index.GetProperty("players").EnumerateArray());
            Assert.Equal(
                ["Mónikanénje", "Tauri", "Outlaws"],
                player.EnumerateArray().Take(3).Select(value => value.GetString())
            );
            Assert.Equal(
                [Points(HallsScore(15, 2_000_000)), 2_000_000],
                Values(ScoresOf(index, "Mónikanénje"))
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ScoresARestoredCharactersOldRunsWithTheNewOnes()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            const long restoredHallsRun = 1_789_572_076;
            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 12, 25, 9, 30, 0, TimeSpan.Zero),
                Run(
                    15,
                    2_000_000,
                    restoredHallsRun,
                    [],
                    Member("Arrchangel", "WoD", 6, "Blood", 0, "Mythic")
                ),
                Run(
                    10,
                    2_100_000,
                    1_798_000_000,
                    [],
                    Member("Hookers", "WoD", 1, "Fury", 2, "Mythic")
                )
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(["Arrchangel", "Hookers"], PlayerNames(index).Order());
            Assert.Equal(
                [Points(HallsScore(15, 2_000_000)), 2_000_000],
                Values(ScoresOf(index, "Hookers"))
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesACorrectedSpecOverTheOneTheLeaderboardsGive()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var dnxVaultRunFinished = new DateTimeOffset(
                2026,
                11,
                15,
                10,
                59,
                58,
                TimeSpan.Zero
            ).ToUnixTimeSeconds();
            await new MythicPlusExportService(
                outputDirectory,
                new FakeChallengeApiClient(
                    """
                    {
                      "dataUrlPrefix": "legion-",
                      "challengemodemaps": {
                        "207": { "challengeid": 207, "challengemapname": "Vault of the Wardens", "bronzemedaltime": 1980 }
                      }
                    }
                    """,
                    new()
                    {
                        [(Evermoon, 207)] = LeaderboardJson(
                            Run(
                                15,
                                1_877_225,
                                dnxVaultRunFinished,
                                [],
                                Member("Deepthrust", Evermoon, 12, "Vengeance", 0, "NFA"),
                                Member("Dnx", Evermoon, 9, "Destruction", 2, "deeznuts")
                            )
                        ),
                    }
                ),
                new FixedTimeProvider(new DateTimeOffset(2026, 11, 23, 9, 30, 0, TimeSpan.Zero))
            ).ExportAsync(
                new MythicPlusExporterOptions([Evermoon], AllowShrink: false),
                CancellationToken.None
            );

            var index = ReadJson(outputDirectory, "index.json");
            var specNames = index
                .GetProperty("specs")
                .EnumerateArray()
                .Select(spec => spec.GetProperty("name").GetString())
                .ToList();
            var dnx = PlayerNames(index).IndexOf("Dnx");
            var dnxSpec = ReadJson(outputDirectory, "votw.json")
                .GetProperty("runs")[0][5]
                .EnumerateArray()
                .Single(member => member[0].GetInt32() == dnx)[1]
                .GetInt32();
            Assert.Equal("Affliction", specNames[dnxSpec]);
            Assert.DoesNotContain("Destruction", specNames);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_KeepsEveryPlayerInPlaceAndAddsNewPlayersAtTheEnd()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var delta = Run(
                9,
                2_000_000,
                101,
                [],
                Member("Delta", Evermoon, 10, "Brewmaster", 0, "")
            );
            var firstAt = new DateTimeOffset(2026, 10, 7, 9, 30, 0, TimeSpan.Zero);
            await ExportHallsAsync(
                outputDirectory,
                firstAt,
                Run(10, 2_000_000, 100, [], Member("Beta", Evermoon, 6, "Blood", 0, "Outlaws")),
                delta
            );
            var firstTables = ReadJson(outputDirectory, "index.json")
                .GetProperty("tables")
                .GetString();
            var firstDeltaLine = Assert.Single(
                RunLines(outputDirectory, "hov"),
                line => line.Contains("[[1,1]]")
            );

            await ExportHallsAsync(
                outputDirectory,
                firstAt.AddDays(1),
                Run(10, 2_000_000, 100, [], Member("Beta", Evermoon, 6, "Blood", 0, "Lawmen")),
                delta,
                Run(12, 2_000_000, 102, [], Member("Alpha", Evermoon, 6, "Blood", 0, "")),
                Run(11, 2_000_000, 103, [], Member("Gamma", Evermoon, 6, "Blood", 0, ""))
            );

            var second = ReadJson(outputDirectory, "index.json");
            Assert.Equal(["Beta", "Delta", "Alpha", "Gamma"], PlayerNames(second));
            Assert.Equal("Lawmen", second.GetProperty("players")[0][2].GetString());
            Assert.Equal(firstTables, second.GetProperty("tables").GetString());
            Assert.Equal(
                firstTables,
                ReadJson(outputDirectory, "hov.json").GetProperty("tables").GetString()
            );
            Assert.Contains(firstDeltaLine, RunLines(outputDirectory, "hov"));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_KeepsTheRowOfAPlayerWhoLeftAndListsThemAsDeparted()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var alpha = Run(10, 2_000_000, 100, [], Member("Alpha", Evermoon, 6, "Blood", 0, ""));
            var beta = Run(
                9,
                2_100_000,
                101,
                [],
                Member("Beta", Evermoon, 10, "Brewmaster", 0, "")
            );
            var firstAt = new DateTimeOffset(2026, 10, 7, 9, 30, 0, TimeSpan.Zero);
            await ExportHallsAsync(outputDirectory, firstAt, alpha, beta);

            await ExportHallsAsync(outputDirectory, firstAt.AddDays(1), allowShrink: true, alpha);

            var second = ReadJson(outputDirectory, "index.json");
            Assert.Equal(["Alpha", "Beta"], PlayerNames(second));
            Assert.Equal(0, ScoresOf(second, "Beta").GetArrayLength());
            var departed = Assert.Single(second.GetProperty("departed").EnumerateArray());
            Assert.Equal([1, Points(HallsScore(9, 2_100_000)), 2_100_000], Values(departed));

            await ExportHallsAsync(outputDirectory, firstAt.AddDays(2), alpha, beta);

            var third = ReadJson(outputDirectory, "index.json");
            Assert.Equal(["Alpha", "Beta"], PlayerNames(third));
            Assert.Equal(
                [Points(HallsScore(9, 2_100_000)), 2_100_000],
                Values(ScoresOf(third, "Beta"))
            );
            Assert.Empty(third.GetProperty("departed").EnumerateArray());
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ContinuesTheTablesOfAFormatOneExport()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var betaScore = Invariant(HallsScore(10, 2_000_000));
            var zetaScore = Invariant(HallsScore(9, 2_100_000));
            File.WriteAllText(
                Path.Combine(outputDirectory, "index.json"),
                $$"""
                {"version":1,"generatedAt":"2026-10-07T09:30:00Z","tables":"0123456789ab",
                "season":{"id":"{{MythicPlusCatalog.Season.Id}}"},
                "dungeons":[{"id":"hov","runCount":2}],
                "specs":[{"class":6,"name":"Blood","role":"tank"},{"class":10,"name":"Brewmaster","role":"tank"}],
                "players":[["Beta","Evermoon","",6,1,0],["Zeta","Evermoon","",10,1,0]],
                "standings":[[{{betaScore}},1],[{{zetaScore}},2]]}
                """
            );
            File.WriteAllText(
                Path.Combine(outputDirectory, "hov.json"),
                $$"""
                {"version":1,"dungeon":"hov","tables":"0123456789ab","runs":[
                [10,2000000,100,{{betaScore}},[],[[0,0]]],
                [9,2100000,101,{{zetaScore}},[],[[1,1]]]]}
                """
            );

            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 10, 8, 9, 30, 0, TimeSpan.Zero),
                Run(10, 2_000_000, 100, [], Member("Beta", Evermoon, 6, "Blood", 0, "")),
                Run(9, 2_100_000, 101, [], Member("Zeta", Evermoon, 10, "Brewmaster", 0, "")),
                Run(12, 2_000_000, 102, [], Member("Alpha", Evermoon, 6, "Blood", 0, ""))
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(3, index.GetProperty("version").GetInt32());
            Assert.Equal("0123456789ab", index.GetProperty("tables").GetString());
            Assert.Equal(["Beta", "Zeta", "Alpha"], PlayerNames(index));
            Assert.Equal(
                "2026-10-07T09:30:00Z",
                index.GetProperty("previousGeneratedAt").GetString()
            );
            Assert.Equal(
                [Points(HallsScore(10, 2_000_000)), 2_000_000, 0, 0],
                Values(ScoresOf(index, "Beta"))
            );
            Assert.Equal(
                [Points(HallsScore(12, 2_000_000)), 2_000_000],
                Values(ScoresOf(index, "Alpha"))
            );

            var halls = RunLines(outputDirectory, "hov");
            Assert.Contains($"[10,2000000,100,{betaScore},[],[[0,0]]],", halls);
            Assert.Contains($"[9,2100000,101,{zetaScore},[],[[1,1]]]]}}", halls);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Theory]
    [InlineData(true, 2)]
    [InlineData(false, 99)]
    public async Task ExportAsync_StartsNewTablesForANewSeasonOrANewerFormat(
        bool newSeason,
        int version
    )
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var seasonId = newSeason ? "legion-s0" : MythicPlusCatalog.Season.Id;
            File.WriteAllText(
                Path.Combine(outputDirectory, "index.json"),
                $$"""
                {"version":{{version}},"generatedAt":"2026-10-07T09:30:00Z","tables":"0123456789ab",
                "season":{"id":"{{seasonId}}"},
                "dungeons":[{"id":"hov","runCount":1}],
                "specs":[{"class":6,"name":"Blood","role":"tank"}],
                "players":[["Zeta","Evermoon","",6,1,0]],
                "scores":[[100,2000000]]}
                """
            );

            await ExportHallsAsync(
                outputDirectory,
                new DateTimeOffset(2026, 10, 8, 9, 30, 0, TimeSpan.Zero),
                Run(10, 2_000_000, 100, [], Member("Alpha", Evermoon, 6, "Blood", 0, ""))
            );

            var index = ReadJson(outputDirectory, "index.json");
            Assert.Equal(["Alpha"], PlayerNames(index));
            Assert.NotEqual("0123456789ab", index.GetProperty("tables").GetString());
            Assert.False(index.TryGetProperty("previousGeneratedAt", out _));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public void FingerprintOf_ChangesWhenPositionsShiftOnly()
    {
        IReadOnlyList<MythicPlusSpec> specs = [new MythicPlusSpec(6, "Blood", "tank")];
        var alpha = new MythicPlusPlayer("Alpha", Evermoon, "Outlaws", 6, 1, 0);
        var gamma = new MythicPlusPlayer("Gamma", Evermoon, "", 10, 2, 1);
        var original = MythicPlusTables.FingerprintOf(specs, [alpha, gamma]);

        Assert.Equal(
            original,
            MythicPlusTables.FingerprintOf(specs, [alpha with { Guild = "" }, gamma])
        );
        Assert.NotEqual(
            original,
            MythicPlusTables.FingerprintOf(
                specs,
                [alpha, new MythicPlusPlayer("Beta", Evermoon, "", 2, 1, 1), gamma]
            )
        );
    }

    [Fact]
    public async Task ExportAsync_ReadsTheFailedLeaderboardsAgainUntilTheyAnswer()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var apiClient = new FakeChallengeApiClient(
                IndexJson(),
                new()
                {
                    [(Evermoon, 197)] = LeaderboardJson(),
                    [(Evermoon, 200)] = LeaderboardJson(
                        Run(10, 2_000_000, 100, [], Member("Alpha", Evermoon, 6, "Blood", 0, ""))
                    ),
                },
                failuresBeforeAnswer: new() { [(Evermoon, 200)] = 3 }
            );
            var service = new MythicPlusExportService(
                outputDirectory,
                apiClient,
                retryPause: TimeSpan.Zero
            );

            var result = await service.ExportAsync(
                new MythicPlusExporterOptions([Evermoon], AllowShrink: false),
                CancellationToken.None
            );

            Assert.Equal(1, result.Dataset.RunCount);
            Assert.True(File.Exists(Path.Combine(outputDirectory, "hov.json")));
            Assert.Equal(4, apiClient.LeaderboardRequests(Evermoon, 200));
            Assert.Equal(1, apiClient.LeaderboardRequests(Evermoon, 197));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesNothingWhenALeaderboardFailsEveryRound()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var apiClient = new FakeChallengeApiClient(
                IndexJson(),
                new() { [(Evermoon, 197)] = LeaderboardJson() }
            );
            var service = new MythicPlusExportService(
                outputDirectory,
                apiClient,
                retryPause: TimeSpan.Zero
            );

            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.ExportAsync(
                    new MythicPlusExporterOptions([Evermoon], AllowShrink: false),
                    CancellationToken.None
                )
            );

            Assert.Contains("Halls of Valor", error.Message);
            Assert.Contains("3 more tries", error.Message);
            Assert.Equal(4, apiClient.LeaderboardRequests(Evermoon, 200));
            Assert.Equal(1, apiClient.LeaderboardRequests(Evermoon, 197));
            Assert.Empty(Directory.EnumerateFiles(outputDirectory));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_RefusesToPublishAShrunkenLeaderboardUnlessAllowed()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var previousIndex = """{"dungeons":[{"id":"hov","runCount":100}]}""";
            var indexPath = Path.Combine(outputDirectory, "index.json");
            File.WriteAllText(indexPath, previousIndex);

            var apiClient = new FakeChallengeApiClient(
                IndexJson(),
                new()
                {
                    [(Evermoon, 197)] = LeaderboardJson(),
                    [(Evermoon, 200)] = LeaderboardJson(
                        Run(10, 1_000_000, 1, [], Member("Alpha", Evermoon, 6, "Blood", 0, ""))
                    ),
                }
            );
            var service = new MythicPlusExportService(outputDirectory, apiClient);

            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.ExportAsync(
                    new MythicPlusExporterOptions([Evermoon], AllowShrink: false),
                    CancellationToken.None
                )
            );
            Assert.Equal(previousIndex, File.ReadAllText(indexPath));

            var result = await service.ExportAsync(
                new MythicPlusExporterOptions([Evermoon], AllowShrink: true),
                CancellationToken.None
            );
            Assert.Equal((100, 1), (result.PreviousRunCount, result.Dataset.RunCount));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    private static Task<MythicPlusExportResult> ExportHallsAsync(
        string outputDirectory,
        DateTimeOffset scannedAt,
        params string[] hallsRuns
    ) => ExportHallsAsync(outputDirectory, scannedAt, allowShrink: false, hallsRuns);

    private static Task<MythicPlusExportResult> ExportHallsAsync(
        string outputDirectory,
        DateTimeOffset scannedAt,
        bool allowShrink,
        params string[] hallsRuns
    ) =>
        new MythicPlusExportService(
            outputDirectory,
            new FakeChallengeApiClient(
                IndexJson(),
                new()
                {
                    [(Evermoon, 197)] = LeaderboardJson(),
                    [(Evermoon, 200)] = LeaderboardJson(hallsRuns),
                }
            ),
            new FixedTimeProvider(scannedAt)
        ).ExportAsync(
            new MythicPlusExporterOptions([Evermoon], AllowShrink: allowShrink),
            CancellationToken.None
        );

    private static double HallsScore(int keyLevel, long clearTimeMilliseconds) =>
        MythicPlusScore.Calculate(keyLevel, clearTimeMilliseconds, 2700);

    private static double RoundScore(double score) =>
        Math.Round(score, 1, MidpointRounding.AwayFromZero);

    private static double Points(double score) => MythicPlusScore.PointTenths(score) / 10d;

    private static string Invariant(double value) => value.ToString(CultureInfo.InvariantCulture);

    private static JsonElement ReadJson(string outputDirectory, string fileName) =>
        Parse(File.ReadAllText(Path.Combine(outputDirectory, fileName)));

    private static string[] RunLines(string outputDirectory, string dungeon) =>
        File.ReadAllLines(Path.Combine(outputDirectory, dungeon + ".json"));

    private static List<string?> PlayerNames(JsonElement index) =>
        index
            .GetProperty("players")
            .EnumerateArray()
            .Select(player => player[0].GetString())
            .ToList();

    private static JsonElement ScoresOf(JsonElement index, string name) =>
        index.GetProperty("scores")[PlayerNames(index).IndexOf(name)];

    private static double[] Values(JsonElement entry) =>
        entry.EnumerateArray().Select(value => value.GetDouble()).ToArray();

    internal static string CreateTempDirectory()
    {
        var path = Path.Combine(Path.GetTempPath(), $"mythic-plus-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(path);
        return path;
    }

    internal static JsonElement Parse(string json) => JsonDocument.Parse(json).RootElement.Clone();

    internal static string IndexJson() =>
        """
            {
              "dataUrlPrefix": "legion-",
              "challengemodemaps": {
                "239": { "challengeid": 239, "challengemapname": "Seat of the Triumvirate", "bronzemedaltime": 2100 },
                "200": { "challengeid": 200, "challengemapname": "Halls of Valor", "bronzemedaltime": 2700 },
                "197": { "challengeid": 197, "challengemapname": "Eye of Azshara", "bronzemedaltime": 2100 }
              }
            }
            """;

    internal static string LeaderboardJson(params string[] runs) =>
        $$"""{ "challengesdata": [{{string.Join(",", runs)}}] }""";

    internal static string RealmLeaderboardJson(string realm, params string[] runs) =>
        $$"""{ "realm": "{{realm}}", "challengesdata": [{{string.Join(",", runs)}}] }""";

    internal static string CreditedRun(string? guild, string run) =>
        $$"""{ "guildrank": 1, "guildinfo": {{(
            guild is null ? "{}" : $$"""{ "name": "{{guild}}", "faction": 1, "leadername": "Leader" }"""
        )}}, """
        + run.TrimStart()[1..];

    private static List<string> GuildNames(JsonElement index) =>
        index
            .GetProperty("guilds")
            .EnumerateArray()
            .Select(guild => $"{guild[0].GetString()}|{guild[1].GetString()}")
            .ToList();

    private static int? GuildOf(JsonElement run) =>
        run.GetArrayLength() > 6 && run[6].ValueKind == JsonValueKind.Number
            ? run[6].GetInt32()
            : null;

    internal static string Run(
        int level,
        long clearTimeMilliseconds,
        long completedAt,
        int[] affixIds,
        params string[] members
    ) =>
        $$"""
            {
              "completiontime": {{clearTimeMilliseconds}},
              "completedtime": {{completedAt}},
              "level": {{level}},
              "affixes": [{{string.Join(
                ",",
                affixIds.Select(id =>
                    $$"""{ "id": {{id}}, "name": "Affix {{id}}", "description": "", "icon": "icon_{{id}}" }"""
                )
            )}}],
              "players": [{{string.Join(",", members)}}]
            }
            """;

    internal static string Member(
        string name,
        string realm,
        int classId,
        string spec,
        int role,
        string guild
    ) =>
        $$"""
            {
              "specializationid": 1,
              "specializationrole": {{role}},
              "specializationname": "{{spec}}",
              "playerinfo": {
                "charname": "{{name}}", "realm": "{{realm}}", "guildname": "{{guild}}",
                "class": {{classId}}, "race": 1, "gender": 0
              }
            }
            """;

    internal sealed class FakeChallengeApiClient(
        string indexJson,
        Dictionary<(string Realm, int ChallengeId), string> leaderboards,
        Dictionary<(string Realm, int ChallengeId), int>? failuresBeforeAnswer = null
    ) : ITauriApiClient
    {
        private readonly ConcurrentDictionary<(string Realm, int ChallengeId), int> _requests =
            new();

        public int LeaderboardRequests(string realm, int challengeId) =>
            _requests.GetValueOrDefault((realm, challengeId));

        public Task<TauriApiResponseResult> FetchResponseElementAsync(
            string endpoint,
            object parameters,
            string requestLabel,
            CancellationToken cancellationToken
        )
        {
            var request = JsonSerializer.SerializeToElement(parameters);
            var realm = request.GetProperty("r").GetString()!;

            if (endpoint == "challenge-index")
            {
                return Task.FromResult(TauriApiResponseResult.Success(Parse(indexJson)));
            }

            Assert.Equal("challenge-leaderboard", endpoint);
            var challengeId = request.GetProperty("id").GetInt32();
            var attempt = _requests.AddOrUpdate((realm, challengeId), 1, (_, count) => count + 1);
            if (failuresBeforeAnswer?.GetValueOrDefault((realm, challengeId)) >= attempt)
            {
                return Task.FromResult(
                    TauriApiResponseResult.Failure("Request timed out after 30 seconds.")
                );
            }

            return Task.FromResult(
                leaderboards.TryGetValue((realm, challengeId), out var json)
                    ? TauriApiResponseResult.Success(Parse(json))
                    : TauriApiResponseResult.Failure("No fake leaderboard.")
            );
        }
    }

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now.ToUniversalTime();
    }
}
