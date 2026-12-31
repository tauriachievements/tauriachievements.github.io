using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;
using RaidLogExporter;
using Tauri.Core.Infrastructure;

namespace AchievementLadder.Tests;

public sealed class RaidLogExportServiceTests
{
    private const string Tauri = "[HU] Tauri WoW Server";
    private const string Evermoon = "[EN] Evermoon";
    private const string WoD = "[HU] Warriors of Darkness";

    private const int Nythendra = 1853;
    private const int Xavius = 1864;
    private const int Normal = 14;
    private const int Heroic = 15;
    private const int Mythic = 16;

    private const int EvermoonRealmId = 9;
    private const int WoDRealmId = 11;
    private const int TauriRealmId = 12;

    [Theory]
    [InlineData("r=[HU] Tauri WoW Server&amp;n=M#27479630", "Tauri", "Tauri")]
    [InlineData("r=[EN] Evermoon&n=Sósa", "Tauri", "Evermoon")]
    [InlineData("", "Tauri", "Evermoon")]
    [InlineData("", "WoD", "WoD")]
    [InlineData("r=[HU] Warriors of Darkness&amp;n=Pala", "WoD", "WoD")]
    public void MemberRealm_FollowsTheLinkElseTheRealmSharingTauriLogs(
        string link,
        string logRealm,
        string expected
    )
    {
        Assert.Equal(expected, RaidLogResponseParser.MemberRealm(link, logRealm));
    }

    [Fact]
    public void ParseLog_ReadsMembersLootAndDropsAnotherRealmsGuildName()
    {
        var listed = new ListedRaidLog(new RaidLogKey("Tauri", 501), Tauri, Nythendra, Heroic);
        var response = Parse(
            LogJson(
                501,
                Nythendra,
                Heroic,
                killedAt: 1_790_000_000,
                fightMs: 200_000,
                guild: (7440, EvermoonRealmId, "Knights Of Paradise", 0),
                items: [139236, 139197],
                Member("Tank", "", classId: 12, specId: 581, race: 10),
                Member(
                    "Healer",
                    "r=[HU] Tauri WoW Server&amp;n=Healer",
                    2,
                    65,
                    race: 10,
                    guild: "Outlaws"
                ),
                Member("Oddity", "", classId: 11, specId: 70, race: 4)
            )
        );

        var log = RaidLogResponseParser.ParseLog(response, listed);

        Assert.NotNull(log);
        Assert.Equal((1_790_000_000L, 200_000L), (log.KilledAt, log.FightMilliseconds));
        Assert.Equal(new RaidGuild(7440, "", "Evermoon", RaidCatalog.Horde), log.Guild);
        Assert.Equal(RaidCatalog.Horde, log.Faction);
        Assert.Equal([139236, 139197], log.Items);
        Assert.Collection(
            log.Members,
            tank => Assert.Equal(("Tank", "Evermoon", 581), (tank.Name, tank.Realm, tank.SpecId)),
            healer =>
            {
                Assert.Equal(
                    ("Healer", "Tauri", "Outlaws"),
                    (healer.Name, healer.Realm, healer.Guild)
                );
                Assert.Equal(
                    (1_000L, 4_000_000L, 500_000L),
                    (healer.DamageDone, healer.HealingDone, healer.AbsorbDone)
                );
            },
            oddity => Assert.Equal((11, 0), (oddity.ClassId, oddity.SpecId))
        );
    }

    [Fact]
    public void ParseLog_KeepsTheNameOfAGuildOfTheLogsOwnRealm()
    {
        var listed = new ListedRaidLog(new RaidLogKey("Tauri", 7), Tauri, Xavius, Mythic);
        var response = Parse(
            LogJson(
                7,
                Xavius,
                Mythic,
                1,
                300_000,
                (602, TauriRealmId, "Outlaws", 0),
                [],
                Member("A", "", 1, 71)
            )
        );

        var log = RaidLogResponseParser.ParseLog(response, listed);

        Assert.Equal(new RaidGuild(602, "Outlaws", "Tauri", RaidCatalog.Alliance), log!.Guild);
    }

    [Fact]
    public void ParseLog_ReadsTheInstanceTheKillWasIn()
    {
        var listed = new ListedRaidLog(new RaidLogKey("Tauri", 7), Tauri, Xavius, Mythic);
        var response = Parse(
            InInstance(
                3_377_699_722_142_392,
                LogJson(7, Xavius, Mythic, 1, 300_000, null, [], Member("A", "", 1, 71))
            )
        );

        var log = RaidLogResponseParser.ParseLog(response, listed);

        Assert.Equal(3_377_699_722_142_392, log!.InstanceId);
    }

    [Fact]
    public void ParseLog_RejectsDetailsOfAnotherKill()
    {
        var listed = new ListedRaidLog(new RaidLogKey("Tauri", 7), Tauri, Xavius, Mythic);

        Assert.Null(
            RaidLogResponseParser.ParseLog(
                Parse(LogJson(7, Xavius, Heroic, 1, 1, null, [], Member("A", "", 1, 71))),
                listed
            )
        );
    }

    [Fact]
    public void ParseLog_ReadsTalentColumnsAndTrinkets()
    {
        var listed = new ListedRaidLog(new RaidLogKey("Tauri", 7), Tauri, Xavius, Mythic);
        var response = Parse(
            LogJson(
                7,
                Xavius,
                Mythic,
                1,
                300_000,
                null,
                [],
                Member(
                    "Geared",
                    "",
                    1,
                    71,
                    talents: "Za!1212.12",
                    trinkets: [(127842, 835, "Infernal Alchemist Stone"), (133644, 860, "Memento")]
                ),
                Member("Bare", "", 1, 71)
            )
        );

        var log = RaidLogResponseParser.ParseLog(response, listed);

        var (geared, bare) = (log!.Members[0], log.Members[1]);
        Assert.Equal("1212.12", geared.Talents);
        Assert.Equal(
            [
                new RaidTrinket(127842, 835, "Infernal Alchemist Stone", 4, "inv_127842"),
                new RaidTrinket(133644, 860, "Memento", 4, "inv_133644"),
            ],
            geared.Trinkets
        );
        Assert.Equal(("", 0), (bare.Talents, bare.Trinkets.Count));
    }

    [Theory]
    [InlineData("Za!1212212", "1212212")]
    [InlineData("ba!0201120", "0201120")]
    [InlineData("XZ!00.....", "00.....")]
    [InlineData("", "")]
    [InlineData("Za!1213212", "")]
    [InlineData("Za!12122121", "")]
    public void ParseTalents_KeepsTheColumnOfEachTier(string code, string expected)
    {
        Assert.Equal(expected, RaidLogResponseParser.ParseTalents(code));
    }

    [Fact]
    public void ParseFragment_PicksTheSpecsOwnTalentElseTheClassWideOne()
    {
        const string ownTier = """
            [
              {"71": {"tier": "0", "column": "0", "id": "202297", "name": "Dauntless", "icon": "dauntless", "spec": "71"},
               "72": {"tier": "0", "column": "0", "id": "215556", "name": "War Machine", "icon": "war_machine", "spec": "72"}},
              [{"tier": "0", "column": "1", "id": "7384", "name": "Overpower", "icon": "overpower", "spec": "0"}],
              []
            ]
            """;
        const string sharedTier = """
            [[{"tier": "1", "column": "0", "id": "46968", "name": "Shockwave", "icon": "shockwave", "spec": "0"}]]
            """;
        string Fragment(string firstTier, int tiers) =>
            $$"""{"talents": [{{string.Join(",", [firstTier, .. Enumerable.Repeat(sharedTier, tiers - 1)])}}]}""";

        var talents = TauriShootTalentSource.ParseFragment(Parse(Fragment(ownTier, 7)), [71, 72]);

        Assert.NotNull(talents);
        var (arms, fury) = (talents[0], talents[1]);
        Assert.Equal((71, 7), (arms.SpecId, arms.Tiers.Count));
        Assert.Equal(
            [
                new RaidTalent(202297, "Dauntless", "dauntless"),
                new RaidTalent(7384, "Overpower", "overpower"),
                null,
            ],
            arms.Tiers[0]
        );
        Assert.Equal("War Machine", fury.Tiers[0][0]!.Name);
        Assert.Equal(new RaidTalent(46968, "Shockwave", "shockwave"), fury.Tiers[6][0]);

        Assert.Null(TauriShootTalentSource.ParseFragment(Parse(Fragment(ownTier, 6)), [71]));
        const string armsOnlyTier = """
            [{"71": {"id": "202297", "name": "Dauntless", "icon": "dauntless", "spec": "71"}}]
            """;
        Assert.Null(TauriShootTalentSource.ParseFragment(Parse(Fragment(armsOnlyTier, 7)), [72]));
    }

    [Fact]
    public void ParseTooltipXml_ReadsNameQualityIconAndTooltip()
    {
        var item = TauriShootItemSource.ParseTooltipXml(
            """
            <?xml version="1.0" encoding="UTF-8"?>
            <wowhead><item id="139236"><name><![CDATA[Grubby Silver Ring]]></name>
            <quality id="4">Unknown</quality><icon displayId="1">
              inv_70_raid_ring1b
            </icon>
            <htmlTooltip><![CDATA[<span class="q i">Item Level 850</span><br /><span class="s1">+1149 Stamina</span>]]></htmlTooltip>
            </item></wowhead>
            """,
            139236
        );

        Assert.NotNull(item);
        Assert.Equal(
            new RaidItem(139236, "Grubby Silver Ring", 4, "inv_70_raid_ring1b"),
            item.Item
        );
        Assert.NotNull(item.Tooltip);
        Assert.Equal(139236, item.Tooltip.ItemId);
        Assert.Equal(["+1149 Stamina"], item.Tooltip.Stats);
    }

    [Fact]
    public void ParsePower_ReadsTheDetailsAndAPlainDescription()
    {
        var tooltip = TauriShootSpellTooltipSource.ParsePower(
            """
            $TauriPower.registerSpell(123986, 0,{icon: 'spell_arcane_arcanetorrent',tooltip_enus: '<table class=\"tooltip-t\"><tr><td><b>Chi Burst<\/b><br />40 yd range<br /><table width=\"100%\"><tr><td>1 sec cast<\/td><th>30 sec cooldown<\/th><\/tr><\/table><\/td><\/tr><\/table><table><tr><td><span class=\"q\">Hurls a torrent of Chi energy up to 40 yds forward, dealing 0 Nature damage to all enemies, and 0 healing to the Monk and all allies in its path.<\/span><\/td><\/tr><\/table>'}, "legion");
            """,
            123986
        );

        Assert.NotNull(tooltip);
        Assert.Equal(123986, tooltip.SpellId);
        Assert.Equal(["40 yd range", "1 sec cast", "30 sec cooldown"], tooltip.Details);
        Assert.Equal(
            "Hurls a torrent of Chi energy up to 40 yds forward, dealing Nature damage to all enemies, and healing to the Monk and all allies in its path.",
            tooltip.Description
        );
    }

    [Fact]
    public void ParsePower_KeepsParagraphsAndGivesAPassiveNoDetails()
    {
        var tooltip = TauriShootSpellTooltipSource.ParsePower(
            """
            $TauriPower.registerSpell(213313, 0,{icon: 'spell_nature_timestop',tooltip_enus: '<table class=\"tooltip-t\"><tr><td><b>Divine Intervention<\/b><br />Instant<\/td><\/tr><\/table><table><tr><td><span class=\"q\">Reduces your Divine Shield cooldown by -20%. In addition, any attack which would kill you instead reduces you to 20% of your maximum health and triggers Divine Shield.<br /><br />Cannot occur while Divine Shield is on cooldown or Forbearance is active. <\/span><\/td><\/tr><\/table>'}, "legion");
            """,
            213313
        );

        Assert.NotNull(tooltip);
        Assert.Empty(tooltip.Details);
        Assert.Equal(
            "Reduces your Divine Shield cooldown by 20%. In addition, any attack which would kill you instead reduces you to 20% of your maximum health and triggers Divine Shield.\n\nCannot occur while Divine Shield is on cooldown or Forbearance is active.",
            tooltip.Description
        );
    }

    [Fact]
    public void ParsePower_ReadsNothingForASpellTauriShootDoesNotKnow()
    {
        Assert.Null(
            TauriShootSpellTooltipSource.ParsePower(
                """$TauriPower.registerSpell(999999999, 0,{}, "legion");""",
                999999999
            )
        );
    }

    [Theory]
    [InlineData(
        """<table class="tooltip-t"><tr><td><b>Grimoire of Sacrifice</b><br /><table width="100%"><tr><td>1% of base mana<br /></td><th>40 yd range<br /></th></tr></table><table width="100%"><tr><td>Instant</td><th>30 sec cooldown</th></tr></table></td></tr></table><table><tr><td>""",
        "40 yd range|Instant|30 sec cooldown"
    )]
    [InlineData(
        """<table class="tooltip-t"><tr><td><b>Channel</b><br />40 yd range<br /><table width="100%"><tr><td>Channeled</td><th>2 min cooldown</th></tr></table></td></tr></table><table><tr><td>""",
        "40 yd range|Channeled|2 min cooldown"
    )]
    [InlineData(
        """<table class="tooltip-t"><tr><td><b>Disengage</b><br />Unlimited range<br /><table width="100%"><tr><td>Instant</td><th>1 sec cooldown</th></tr></table></td></tr></table><table><tr><td>""",
        ""
    )]
    [InlineData(
        """<table class="tooltip-t"><tr><td><b>Dauntless</b><br />Instant</td></tr></table><table><tr><td>""",
        ""
    )]
    public void ReadDetails_KeepsRangeCastAndCooldownButNoCostOrShortCooldown(
        string header,
        string expected
    )
    {
        Assert.Equal(expected, string.Join("|", TauriShootSpellTooltipSource.ReadDetails(header)));
    }

    [Theory]
    [InlineData(
        "Hurls your weapon at an enemy, causing 0 Physical damage and stunning for 5 sec.",
        "Hurls your weapon at an enemy, causing Physical damage and stunning for 5 sec."
    )]
    [InlineData(
        "A powerful shot which deals up to 1550 Physical damage to the target.",
        "A powerful shot which deals Physical damage to the target."
    )]
    [InlineData("Heals up to 6 allies for 0.", "Heals up to 6 allies.")]
    [InlineData(
        "Grants Critical Strike, Haste, or Mastery by 0 for 10 sec.",
        "Grants Critical Strike, Haste, or Mastery for 10 sec."
    )]
    [InlineData("Your abilities cost -10% less Rage.", "Your abilities cost 10% less Rage.")]
    [InlineData(
        "Mortal Strike and Execute hit 2 additional nearby targets.",
        "Mortal Strike and Execute hit 2 additional nearby targets."
    )]
    [InlineData("Abilities cost 0% less Energy while Stealth is active.", "")]
    [InlineData("Restores 25% health every 0 sec1 sec.", "")]
    [InlineData("Grants $192082s% increased movement speed for 5 sec.", "")]
    [InlineData("Reduces all damage you take by %.", "")]
    [InlineData("Heals the target and -1 injured allies.", "")]
    [InlineData("Increases your run speed by -15000% for 3 sec.", "")]
    [InlineData("Reduces the cooldown of Light of Dawn by -1.5.1 sec.", "")]
    public void CleanDescription_DropsStandInAmountsAndHidesUnresolvedOnes(
        string text,
        string expected
    )
    {
        Assert.Equal(expected, TauriShootText.CleanDescription(text));
    }

    [Fact]
    public async Task ExportAsync_WritesBossFilesAndAnIndexOfEveryKill()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            File.WriteAllText(Path.Combine(outputDirectory, "old-boss-heroic.json"), "{}");
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 101];
            api.Rankings[(Tauri, Xavius, Mythic)] = [102];
            api.Rankings[(WoD, Nythendra, Normal)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                1_790_000_000,
                100_000,
                (7440, EvermoonRealmId, "Knights Of Paradise", 0),
                [139236],
                Member(
                    "Mage",
                    "",
                    8,
                    63,
                    race: 10,
                    damage: 60_000_000,
                    talents: "ea!2102121",
                    trinkets: [(1, 850, "Stone"), (2, 835, "Memento")]
                ),
                Member("Priest", "", 5, 256, race: 10, heal: 30_000_000, absorb: 10_000_000)
            );
            api.Logs[(Tauri, 101)] = LogJson(
                101,
                Nythendra,
                Heroic,
                1_790_100_000,
                200_000,
                null,
                [],
                Member(
                    "Mage",
                    "",
                    8,
                    63,
                    race: 10,
                    damage: 140_000_000,
                    trinkets: [(1, 860, "Stone")]
                ),
                Member(
                    "Warrior",
                    "r=[HU] Tauri WoW Server&amp;n=Warrior",
                    1,
                    71,
                    race: 1,
                    damage: 90_000_000
                )
            );
            api.Logs[(Tauri, 102)] = LogJson(
                102,
                Xavius,
                Mythic,
                1_790_200_000,
                300_000,
                (602, TauriRealmId, "Outlaws", 0),
                [],
                Member("Warrior", "r=[HU] Tauri WoW Server&amp;n=Warrior", 1, 71, race: 1)
            );
            api.Logs[(WoD, 100)] = LogJson(
                100,
                Nythendra,
                Normal,
                1_790_050_000,
                250_000,
                (22361, WoDRealmId, "Mythic", 1),
                [],
                Member("Hunter", "r=[HU] Warriors of Darkness&amp;n=Hunter", 3, 254)
            );
            api.Guilds[(Evermoon, "Competence Optional")] = GuildInfoJson(
                7440,
                "Competence Optional",
                1
            );
            var directory = new PlayerGuildDirectory(
                new() { [("Evermoon", "Mage")] = "Competence Optional" }
            );
            var service = new RaidLogExportService(
                outputDirectory,
                api,
                new FakeItemSource(),
                new FakeTalentSource(),
                new FakeTooltipSource(),
                directory,
                InvalidRaidLogs.Empty,
                new FixedTimeProvider(
                    new DateTimeOffset(2026, 10, 12, 18, 0, 0, TimeSpan.FromHours(2))
                )
            );

            var result = await service.ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(4, result.Dataset.Logs.Count);
            Assert.Equal(
                [
                    "index.json",
                    "item-tooltips.json",
                    "nythendra-heroic.json",
                    "nythendra-normal.json",
                    "talent-tooltips.json",
                    "talents.json",
                    "xavius-mythic.json",
                ],
                Directory
                    .EnumerateFiles(outputDirectory)
                    .Select(Path.GetFileName)
                    .Order(StringComparer.Ordinal)
            );

            using var index = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "index.json"))
            );
            var root = index.RootElement;
            Assert.Equal("2026-10-12T16:00:00Z", root.GetProperty("generatedAt").GetString());
            Assert.Equal(
                [0, 1, 2, 1],
                root.GetProperty("difficulties")
                    .EnumerateArray()
                    .Select(difficulty => difficulty.GetProperty("kills").GetInt32())
            );
            Assert.Equal(
                [
                    "Competence Optional|Evermoon|1|7440",
                    "Mythic|WoD|1|22361",
                    "Outlaws|Tauri|0|602",
                ],
                root.GetProperty("guilds")
                    .EnumerateArray()
                    .Select(guild =>
                        $"{guild[0].GetString()}|{guild[1].GetString()}|{guild[2].GetInt32()}|{guild[3].GetInt32()}"
                    )
            );
            Assert.Equal(
                ["Tauri 100 0 15 0", "WoD 100 0 14 1", "Tauri 101 0 15 -1", "Tauri 102 6 16 2"],
                root.GetProperty("logs")
                    .EnumerateArray()
                    .Select(log =>
                        $"{log[0].GetString()} {log[1].GetInt32()} {log[2].GetInt32()} {log[3].GetInt32()} {log[6].GetInt32()}"
                    )
            );

            var heroic = root.GetProperty("top")
                .EnumerateArray()
                .Single(top => top.GetProperty("difficulty").GetString() == "heroic");
            Assert.Equal("Mage", heroic.GetProperty("dps")[0].GetString());
            Assert.Equal(700_000, heroic.GetProperty("dps")[4].GetInt64());
            Assert.Equal(101, heroic.GetProperty("dps")[6].GetInt32());
            Assert.Equal("Priest", heroic.GetProperty("hps")[0].GetString());
            Assert.Equal(400_000, heroic.GetProperty("hps")[4].GetInt64());
            Assert.Equal(
                [139236],
                root.GetProperty("items").EnumerateArray().Select(item => item[0].GetInt32())
            );

            using var boss = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "nythendra-heroic.json"))
            );
            var players = boss.RootElement.GetProperty("players").EnumerateArray().ToList();
            Assert.Equal(
                ["Mage|Evermoon|Competence Optional", "Priest|Evermoon|", "Warrior|Tauri|"],
                players.Select(player =>
                    $"{player[0].GetString()}|{player[1].GetString()}|{player[5].GetString()}"
                )
            );
            var logs = boss.RootElement.GetProperty("logs").EnumerateArray().ToList();
            Assert.Equal([100, 101], logs.Select(log => log[1].GetInt32()));
            Assert.Equal(0, logs[1][9][0][0].GetInt32());

            Assert.Equal(
                ["1 850 Stone", "2 835 Memento", "1 860 Stone"],
                boss.RootElement.GetProperty("trinkets")
                    .EnumerateArray()
                    .Select(trinket =>
                        $"{trinket[0].GetInt32()} {trinket[1].GetInt32()} {trinket[2].GetString()}"
                    )
            );
            static string Loadout(JsonElement member) =>
                $"{member[10].GetString()} [{string.Join(",", member[11].EnumerateArray().Select(trinket => trinket.GetInt32()))}]";
            Assert.Equal("2102121 [0,1]", Loadout(logs[0][9][0]));
            Assert.Equal(" []", Loadout(logs[0][9][1]));
            Assert.Equal(" [2]", Loadout(logs[1][9][0]));

            using var talents = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "talents.json"))
            );
            var arms = Assert.Single(talents.RootElement.GetProperty("specs").EnumerateArray());
            Assert.Equal(71, arms[0].GetInt32());
            Assert.Equal(7, arms[1].GetArrayLength());
            Assert.Equal(
                "1006 Talent 6",
                $"{arms[1][6][0][0].GetInt32()} {arms[1][6][0][1].GetString()}"
            );
            Assert.Equal(JsonValueKind.Null, arms[1][6][1].ValueKind);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_OnlyReadsKillsTheLastExportDoesNotHave()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                (7440, EvermoonRealmId, "", 0),
                [5],
                Member("Mage", "", 8, 63, talents: "ea!2102121", trinkets: [(1, 850, "Stone")])
            );
            api.Guilds[(Evermoon, "Competence Optional")] = GuildInfoJson(
                7440,
                "Competence Optional",
                1
            );
            var directory = new PlayerGuildDirectory(
                new() { [("Evermoon", "Mage")] = "Competence Optional" }
            );

            await Service(outputDirectory, api, directory)
                .ExportAsync(Options(), CancellationToken.None);
            var firstBossFile = File.ReadAllText(
                Path.Combine(outputDirectory, "nythendra-heroic.json")
            );

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103];
            api.Logs[(Tauri, 103)] = LogJson(
                103,
                Nythendra,
                Heroic,
                20,
                100_000,
                (7440, EvermoonRealmId, "", 0),
                [],
                Member("Mage", "", 8, 63)
            );
            api.Requests.Clear();

            var result = await Service(outputDirectory, api, directory)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(1, result.PreviousLogCount);
            Assert.Equal(1, result.ReadLogCount);
            Assert.Equal(
                ["raid-log Tauri 103", "character-artifact Evermoon Mage"],
                api.Requests.Where(request =>
                    !request.StartsWith("raid-rank", StringComparison.Ordinal)
                )
            );
            Assert.All(
                result.Dataset.Logs,
                log => Assert.Equal("Competence Optional", log.Guild!.Name)
            );
            Assert.Equal("Item 5", Assert.Single(result.Dataset.Items).Name);

            var secondBossFile = File.ReadAllText(
                Path.Combine(outputDirectory, "nythendra-heroic.json")
            );
            var olderKill = firstBossFile
                .Split('\n')
                .Single(line => line.StartsWith("[\"Tauri\",100,", StringComparison.Ordinal));
            Assert.Contains(
                olderKill[..^2] + ",\n[\"Tauri\",103,",
                secondBossFile,
                StringComparison.Ordinal
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ListsTheKillsAddedSinceTheLastExport()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );
            var directory = PlayerGuildDirectory.Empty;
            async Task<JsonElement> ExportAt(int hour, bool full = false)
            {
                await new RaidLogExportService(
                    outputDirectory,
                    api,
                    new FakeItemSource(),
                    new FakeTalentSource(),
                    new FakeTooltipSource(),
                    directory,
                    InvalidRaidLogs.Empty,
                    new FixedTimeProvider(
                        new DateTimeOffset(2026, 10, 12, hour, 0, 0, TimeSpan.Zero)
                    )
                ).ExportAsync(Options() with { Full = full }, CancellationToken.None);
                return Parse(File.ReadAllText(Path.Combine(outputDirectory, "index.json")));
            }
            static string[] NewLogs(JsonElement index) =>
                [
                    .. index
                        .GetProperty("newLogs")
                        .EnumerateArray()
                        .Select(key => $"{key[0].GetString()} {key[1].GetInt32()}"),
                ];

            var first = await ExportAt(10);
            Assert.False(first.TryGetProperty("previousGeneratedAt", out _));
            Assert.False(first.TryGetProperty("newLogs", out _));

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103];
            api.Rankings[(WoD, Nythendra, Normal)] = [103];
            api.Logs[(Tauri, 103)] = LogJson(
                103,
                Nythendra,
                Heroic,
                30,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );
            api.Logs[(WoD, 103)] = LogJson(
                103,
                Nythendra,
                Normal,
                20,
                100_000,
                null,
                [],
                Member("Hunter", "", 3, 254)
            );
            var second = await ExportAt(12);
            Assert.Equal(
                "2026-10-12T10:00:00Z",
                second.GetProperty("previousGeneratedAt").GetString()
            );
            Assert.Equal(["WoD 103", "Tauri 103"], NewLogs(second));

            var rerun = await ExportAt(13);
            Assert.Equal("2026-10-12T13:00:00Z", rerun.GetProperty("generatedAt").GetString());
            Assert.Equal(
                "2026-10-12T10:00:00Z",
                rerun.GetProperty("previousGeneratedAt").GetString()
            );
            Assert.Equal(["WoD 103", "Tauri 103"], NewLogs(rerun));

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103, 104];
            api.Logs[(Tauri, 104)] = LogJson(
                104,
                Nythendra,
                Heroic,
                40,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );
            var full = await ExportAt(14, full: true);
            Assert.Equal(
                "2026-10-12T13:00:00Z",
                full.GetProperty("previousGeneratedAt").GetString()
            );
            Assert.Equal(["Tauri 104"], NewLogs(full));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ReturnsTheKillsTheLastExportDidNotHave()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );

            var first = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            Assert.Equal(
                [("Tauri", 100)],
                first.NewLogs.Select(log => (log.Key.Realm, log.Key.LogId))
            );

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103];
            api.Rankings[(WoD, Nythendra, Normal)] = [103];
            api.Logs[(Tauri, 103)] = LogJson(
                103,
                Nythendra,
                Heroic,
                30,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );
            api.Logs[(WoD, 103)] = LogJson(
                103,
                Nythendra,
                Normal,
                20,
                100_000,
                null,
                [],
                Member("Hunter", "", 3, 254)
            );

            var second = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(
                [("Tauri", 103, Heroic), ("WoD", 103, Normal)],
                second
                    .NewLogs.Select(log => (log.Key.Realm, log.Key.LogId, log.DifficultyId))
                    .OrderBy(log => log.Realm, StringComparer.Ordinal)
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_StoresTheTraitsOfTheArtifactOfTheSpecEachMemberKilledWith()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63),
                Member("Prist", "", 5, 258),
                Member("Gone", "", 1, 71)
            );
            api.Artifacts[(Evermoon, "Mage")] = ArtifactJson((127857, 30), (128820, 25));
            api.Artifacts[(Evermoon, "Prist")] = ArtifactJson((128825, 40));

            var result = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal([25, null, null], TraitsOf(outputDirectory, "nythendra-heroic.json", 100));
            Assert.Equal(
                [25, null, null],
                Assert.Single(result.Dataset.Logs).Members.Select(member => member.Traits)
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ReadsTraitsForNewKillsOnlyAndKeepsTheStoredOnes()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63),
                Member("Late", "", 8, 63)
            );
            api.Artifacts[(Evermoon, "Mage")] = ArtifactJson((128820, 25));
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103];
            api.Logs[(Tauri, 103)] = LogJson(
                103,
                Nythendra,
                Heroic,
                20,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63),
                Member("Late", "", 8, 63)
            );
            api.Artifacts[(Evermoon, "Mage")] = ArtifactJson((128820, 31));
            api.Artifacts[(Evermoon, "Late")] = ArtifactJson((128820, 12));
            api.Requests.Clear();

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal([25, null], TraitsOf(outputDirectory, "nythendra-heroic.json", 100));
            Assert.Equal([31, 12], TraitsOf(outputDirectory, "nythendra-heroic.json", 103));
            Assert.Equal(
                ["character-artifact Evermoon Late", "character-artifact Evermoon Mage"],
                api.Requests.Where(request =>
                        request.StartsWith("character-artifact", StringComparison.Ordinal)
                    )
                    .Order(StringComparer.Ordinal)
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_KeepsTheStoredTraitsWhenReadingEveryLogAgain()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );
            api.Artifacts[(Evermoon, "Mage")] = ArtifactJson((128820, 25));
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            api.Artifacts[(Evermoon, "Mage")] = ArtifactJson((128820, 31));
            api.Requests.Clear();

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options() with { Full = true }, CancellationToken.None);

            Assert.Equal([25], TraitsOf(outputDirectory, "nythendra-heroic.json", 100));
            Assert.DoesNotContain(
                api.Requests,
                request => request.StartsWith("character-artifact", StringComparison.Ordinal)
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_TriesAFailedArmoryInThreeMoreRoundsThenLeavesTheTraitsOut()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63),
                Member("Flaky", "", 8, 63),
                Member("Gone", "", 8, 63)
            );
            api.Artifacts[(Evermoon, "Mage")] = ArtifactJson((128820, 25));
            api.Artifacts[(Evermoon, "Flaky")] = ArtifactJson((128820, 20));
            api.ArtifactFailures[(Evermoon, "Mage")] = 3;
            api.ArtifactFailures[(Evermoon, "Flaky")] = 4;

            var result = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal([25, null, null], TraitsOf(outputDirectory, "nythendra-heroic.json", 100));
            Assert.Equal(4, api.Requests.Count(request => request.EndsWith(" Mage")));
            Assert.Equal(4, api.Requests.Count(request => request.EndsWith(" Flaky")));
            Assert.Equal(1, api.Requests.Count(request => request.EndsWith(" Gone")));
            Assert.Equal(3, result.Traits.CharacterCount);
            Assert.Contains("Flaky", Assert.Single(result.Traits.Failures));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public void ParseLog_KeepsTheGuidOfAMemberWithoutAnArmoryLink()
    {
        var listed = new ListedRaidLog(new RaidLogKey("Tauri", 7), Tauri, Xavius, Mythic);
        var response = Parse(
            LogJson(
                7,
                Xavius,
                Mythic,
                1,
                300_000,
                null,
                [],
                Member("Cygram", "", 1, 71, guid: 2_031_930),
                Member("Airis", "r=[HU] Tauri WoW Server&amp;n=Airis", 9, 267, guid: 22_690)
            )
        );

        var log = RaidLogResponseParser.ParseLog(response, listed);

        Assert.Equal([2_031_930L, 0L], log!.Members.Select(member => member.UnlinkedGuid));
    }

    [Fact]
    public async Task ExportAsync_PutsAnUnlinkedRaiderOfATauriLogOnWoDWhenWoDHasTheirGuid()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Rankings[(WoD, Nythendra, Heroic)] = [200];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Cygram", "", 8, 63, guid: 2_031_930),
                Member("Melchîor", "", 8, 63, guid: 3_167_991),
                Member("Ezegyorc", "", 8, 63, guid: 2_268_625),
                Member("Eziox", "", 8, 63, guid: 969_748),
                Member("Airis", "r=[HU] Tauri WoW Server&amp;n=Airis", 8, 63, guid: 22_690)
            );
            api.Logs[(WoD, 200)] = LogJson(
                200,
                Nythendra,
                Heroic,
                20,
                100_000,
                null,
                [],
                Member("Renamed", "", 8, 63, guid: 3_350_672)
            );
            api.Artifacts[(WoD, "Cygram")] = OfCharacter(2_031_930, ArtifactJson((128820, 11)));
            api.Artifacts[(WoD, "Melchîor")] = OfCharacter(3_167_991, ArtifactJson((128820, 12)));
            api.Artifacts[(Evermoon, "Melchîor")] = OfCharacter(
                2_455_405,
                ArtifactJson((128820, 99))
            );
            api.Artifacts[(Evermoon, "Ezegyorc")] = OfCharacter(
                2_268_625,
                ArtifactJson((128820, 13))
            );
            api.Artifacts[(WoD, "Ezegyorc")] = OfCharacter(2_573_217, ArtifactJson((128820, 98)));
            api.Artifacts[(Evermoon, "Eziox")] = OfCharacter(969_748, ArtifactJson((128820, 14)));
            api.Artifacts[(Tauri, "Airis")] = OfCharacter(22_690, ArtifactJson((128820, 15)));

            var result = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(
                [
                    "Cygram WoD",
                    "Melchîor WoD",
                    "Ezegyorc Evermoon",
                    "Eziox Evermoon",
                    "Airis Tauri",
                ],
                RealmsOf(outputDirectory, "nythendra-heroic.json", 100)
            );
            Assert.Equal(
                [11, 12, 13, 14, 15],
                TraitsOf(outputDirectory, "nythendra-heroic.json", 100)
            );
            Assert.Equal(["Renamed WoD"], RealmsOf(outputDirectory, "nythendra-heroic.json", 200));
            Assert.Equal((4, 0), (result.Realms.CharacterCount, result.Realms.Failures.Count));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ChecksTheRealmOfNewKillsRaidersOnceEach()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            var kill = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Eziox", "", 8, 63, guid: 969_748)
            );
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 101];
            api.Logs[(Tauri, 100)] = kill;
            api.Logs[(Tauri, 101)] = kill.Replace("\"log_id\": 100", "\"log_id\": 101");

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            var first = api.Requests.Count(request => request == "character-artifact WoD Eziox");
            api.Requests.Clear();
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(1, first);
            Assert.DoesNotContain("character-artifact WoD Eziox", api.Requests);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ExpectsRaidersMissingOnWoDOnlyWhenCheckingTheirRealm()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Eziox", "", 8, 63, guid: 969_748)
            );

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Contains("character-artifact Evermoon Eziox", api.Requests);
            Assert.Equal(["realm of 'Eziox' on WoD: 6"], api.ExpectedErrors);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_MovesAStoredRaiderToWoDWhenReadingEveryLogAgainWithoutTheNamesakesTraits()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Melchîor", "", 8, 63, guid: 3_167_991)
            );
            api.Artifacts[(Evermoon, "Melchîor")] = OfCharacter(
                2_455_405,
                ArtifactJson((128820, 99))
            );
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            Assert.Equal(
                ["Melchîor Evermoon"],
                RealmsOf(outputDirectory, "nythendra-heroic.json", 100)
            );

            api.Artifacts[(WoD, "Melchîor")] = OfCharacter(3_167_991, ArtifactJson((128820, 12)));
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options() with { Full = true }, CancellationToken.None);

            Assert.Equal(["Melchîor WoD"], RealmsOf(outputDirectory, "nythendra-heroic.json", 100));
            Assert.Equal([null], TraitsOf(outputDirectory, "nythendra-heroic.json", 100));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_TriesAFailedRealmCheckInThreeMoreRoundsThenKeepsEvermoon()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Slow", "", 8, 63, guid: 11),
                Member("Stuck", "", 8, 63, guid: 12)
            );
            api.Artifacts[(WoD, "Slow")] = OfCharacter(11, ArtifactJson((128820, 25)));
            api.Artifacts[(WoD, "Stuck")] = OfCharacter(12, ArtifactJson((128820, 20)));
            api.ArtifactFailures[(WoD, "Slow")] = 3;
            api.ArtifactFailures[(WoD, "Stuck")] = 4;

            var result = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(
                ["Slow WoD", "Stuck Evermoon"],
                RealmsOf(outputDirectory, "nythendra-heroic.json", 100)
            );
            Assert.Equal(2, result.Realms.CharacterCount);
            Assert.Contains("Stuck", Assert.Single(result.Realms.Failures));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesItsProgressToTheGivenWriter()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                (7440, EvermoonRealmId, "", 0),
                [],
                Member("Mage", "", 8, 63)
            );
            var progress = new StringWriter();

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty, progress: progress)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(
                [
                    "Reading 1 new logs...",
                    "  Named 0 of 1 guilds the logs did not name.",
                    "Reading the traits of 1 characters...",
                ],
                progress
                    .ToString()
                    .Split(Environment.NewLine, StringSplitOptions.RemoveEmptyEntries)
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ReadsEveryLogAgainOverFilesOfAnOlderFormat()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [5],
                Member("Mage", "", 8, 63, talents: "ea!2102121", trinkets: [(1, 850, "Stone")])
            );
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            foreach (
                var path in new[] { "index.json", "nythendra-heroic.json" }.Select(name =>
                    Path.Combine(outputDirectory, name)
                )
            )
            {
                var file = JsonNode.Parse(File.ReadAllText(path))!.AsObject();
                file["version"] = 1;
                if (file.Remove("trinkets"))
                {
                    foreach (var log in file["logs"]!.AsArray())
                    {
                        foreach (var member in log![9]!.AsArray())
                        {
                            member!.AsArray().RemoveAt(11);
                            member.AsArray().RemoveAt(10);
                        }
                    }
                }
                File.WriteAllText(path, file.ToJsonString());
            }

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103];
            api.Logs[(Tauri, 103)] = LogJson(
                103,
                Nythendra,
                Heroic,
                20,
                100_000,
                null,
                [],
                Member("Mage", "", 8, 63)
            );
            api.Requests.Clear();

            var result = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(2, result.ReadLogCount);
            var mage = result.Dataset.Logs[0].Members[0];
            Assert.Equal(("2102121", 1), (mage.Talents, mage.Trinkets.Count));
            using var index = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "index.json"))
            );
            Assert.Equal(
                RaidLogFileWriter.FormatVersion,
                index.RootElement.GetProperty("version").GetInt32()
            );
            Assert.Equal(
                [103],
                index
                    .RootElement.GetProperty("newLogs")
                    .EnumerateArray()
                    .Select(key => key[1].GetInt32())
            );
            Assert.Equal("Item 5", Assert.Single(result.Dataset.Items).Name);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_GivesEachClassOfANameItsOwnPlayerRowAndMarksTheFormerOnes()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Rankings[(Tauri, Xavius, Mythic)] = [101];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Deadsolf", "", 10, 269, race: 1, guild: "Old Guild")
            );
            api.Logs[(Tauri, 101)] = LogJson(
                101,
                Xavius,
                Mythic,
                15,
                100_000,
                null,
                [],
                Member("Deadsolf", "", 10, 269, race: 1, guild: "Old Guild")
            );
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            static string[] Players(JsonDocument file) =>
                [
                    .. file
                        .RootElement.GetProperty("players")
                        .EnumerateArray()
                        .Select(player => string.Join("|", player.EnumerateArray())),
                ];
            using (
                var before = JsonDocument.Parse(
                    File.ReadAllText(Path.Combine(outputDirectory, "xavius-mythic.json"))
                )
            )
            {
                Assert.Equal(["Deadsolf|Evermoon|10|1|0|Old Guild"], Players(before));
            }
            var directory = new PlayerGuildDirectory(
                new() { [("Evermoon", "Deadsolf")] = "Warlocks" }
            );

            api.Rankings[(Tauri, Nythendra, Heroic)] = [100, 103];
            api.Logs[(Tauri, 103)] = LogJson(
                103,
                Nythendra,
                Heroic,
                20,
                100_000,
                null,
                [],
                Member("Deadsolf", "", 9, 267, race: 5)
            );
            await Service(outputDirectory, api, directory)
                .ExportAsync(Options(), CancellationToken.None);
            var rerun = await Service(outputDirectory, api, directory)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(0, rerun.ReadLogCount);
            Assert.Equal(
                [(10, 269, 1), (10, 269, 1), (9, 267, 5)],
                rerun
                    .Dataset.Logs.Select(log => log.Members[0])
                    .Select(member => (member.ClassId, member.SpecId, member.Race))
            );
            using var boss = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "nythendra-heroic.json"))
            );
            Assert.Equal(
                ["Deadsolf|Evermoon|10|1|0|Old Guild|1", "Deadsolf|Evermoon|9|5|0|Warlocks"],
                Players(boss)
            );
            Assert.Equal(
                [0, 1],
                boss.RootElement.GetProperty("logs")
                    .EnumerateArray()
                    .Select(log => log[9][0][0].GetInt32())
            );
            using var otherBoss = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "xavius-mythic.json"))
            );
            Assert.Equal(["Deadsolf|Evermoon|10|1|0|Old Guild|1"], Players(otherBoss));
            using var index = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "index.json"))
            );
            Assert.Equal(
                """[["Deadsolf","Evermoon",9,[10]]]""",
                index.RootElement.GetProperty("formerCharacters").GetRawText().Replace("\n", "")
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_KeepsTheLastTalentsWhenTauriShootCannotBeRead()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Warrior", "", 1, 71)
            );
            var talentsPath = Path.Combine(outputDirectory, "talents.json");
            var tooltipsPath = Path.Combine(outputDirectory, "talent-tooltips.json");

            var first = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            var written = File.ReadAllText(talentsPath);
            var writtenTooltips = File.ReadAllText(tooltipsPath);
            var tooltips = new FakeTooltipSource();
            var second = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    new FakeTalentSource(fails: true),
                    tooltips
                )
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal((1, 0), (first.TalentSpecCount, second.TalentSpecCount));
            Assert.Equal(written, File.ReadAllText(talentsPath));
            Assert.Null(second.TalentTooltips);
            Assert.Empty(tooltips.Requests);
            Assert.Equal(writtenTooltips, File.ReadAllText(tooltipsPath));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesTalentTooltipsAndLooksUpOnlyNewOnes()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Warrior", "", 1, 71)
            );
            var first = new FakeTooltipSource();
            var cached = new FakeTooltipSource();
            var full = new FakeTooltipSource();

            var result = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    tooltips: first
                )
                .ExportAsync(Options(), CancellationToken.None);
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty, tooltips: cached)
                .ExportAsync(Options(), CancellationToken.None);
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty, tooltips: full)
                .ExportAsync(Options() with { Full = true }, CancellationToken.None);

            Assert.Equal(new RaidTooltipLookup(7, 7, 7), result.TalentTooltips);
            Assert.Equal(7, first.Requests.Count);
            Assert.Empty(cached.Requests);
            Assert.Equal(7, full.Requests.Count);
            using var file = JsonDocument.Parse(
                File.ReadAllText(Path.Combine(outputDirectory, "talent-tooltips.json"))
            );
            Assert.Equal(1, file.RootElement.GetProperty("version").GetInt32());
            var spells = file.RootElement.GetProperty("spells");
            Assert.Equal(
                Enumerable.Range(1000, 7),
                spells.EnumerateArray().Select(spell => spell[0].GetInt32())
            );
            Assert.Equal("""[1000,["Instant"],"Spell 1000."]""", spells[0].GetRawText());
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_LeavesOutATooltipThatCannotBeReadAndLooksItUpNextRun()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                null,
                [],
                Member("Warrior", "", 1, 71)
            );
            var retry = new FakeTooltipSource();

            var first = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    tooltips: new FakeTooltipSource(1003)
                )
                .ExportAsync(Options(), CancellationToken.None);
            var second = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    tooltips: retry
                )
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(new RaidTooltipLookup(7, 6, 7), first.TalentTooltips);
            Assert.Equal([1003], retry.Requests);
            Assert.Equal(new RaidTooltipLookup(7, 7, 1), second.TalentTooltips);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesItemTooltipsAndLooksUpOnlyNewOnes()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = ApiWithLoot([139236, 139225]);
            var first = new FakeItemSource();
            var cached = new FakeItemSource();
            var full = new FakeItemSource();

            var result = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    items: first
                )
                .ExportAsync(Options(), CancellationToken.None);
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty, items: cached)
                .ExportAsync(Options(), CancellationToken.None);
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty, items: full)
                .ExportAsync(Options() with { Full = true }, CancellationToken.None);

            Assert.Equal(new RaidTooltipLookup(2, 2, 2), result.ItemTooltips);
            Assert.Equal([139225, 139236], first.Requests.Order());
            Assert.Empty(cached.Requests);
            Assert.Equal([139225, 139236], full.Requests.Order());
            Assert.Equal(
                """{"version":1,"items":[[139225,["+10 Haste"],"Equip: Item 139225."],[139236,["+10 Haste"],"Equip: Item 139236."]]}""",
                WithoutLineBreaks(outputDirectory, "item-tooltips.json")
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_LooksUpAnItemItKnowsWhenItsTooltipIsMissing()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = ApiWithLoot([139236, 139225]);
            var retry = new FakeItemSource();

            var first = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    items: new FakeItemSource(withoutTooltip: 139236)
                )
                .ExportAsync(Options(), CancellationToken.None);
            var second = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    items: retry
                )
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(new RaidTooltipLookup(2, 1, 2), first.ItemTooltips);
            Assert.Equal(2, first.Dataset.Items.Count);
            Assert.Equal([139236], retry.Requests);
            Assert.Equal(new RaidTooltipLookup(2, 2, 1), second.ItemTooltips);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_KeepsAnItemItKnowsWhenTauriShootCannotGiveItsTooltip()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = ApiWithLoot([139236]);
            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            File.Delete(Path.Combine(outputDirectory, "item-tooltips.json"));

            var result = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    items: new FakeItemSource(failing: 139236)
                )
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(new RaidTooltipLookup(1, 0, 1), result.ItemTooltips);
            Assert.Equal(["Item 139236"], result.Dataset.Items.Select(item => item.Name));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_LeavesAGuildUnnamedWhenNoCandidateHasItsId()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
            api.Logs[(Tauri, 100)] = LogJson(
                100,
                Nythendra,
                Heroic,
                10,
                100_000,
                (8489, EvermoonRealmId, "", 0),
                [],
                Member("Mage", "", 8, 63, race: 10)
            );
            api.Guilds[(Evermoon, "Identity Unknown")] = GuildInfoJson(1234, "Identity Unknown", 0);
            var directory = new PlayerGuildDirectory(
                new() { [("Evermoon", "Mage")] = "Identity Unknown" }
            );

            var result = await Service(outputDirectory, api, directory)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(
                new RaidGuild(8489, "", "Evermoon", RaidCatalog.Horde),
                Assert.Single(result.Dataset.Logs).Guild
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_WritesNothingWhenARankingCannotBeRead()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient { FailRankings = true };

            var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
                Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                    .ExportAsync(Options(), CancellationToken.None)
            );

            Assert.Contains("nothing was written", error.Message, StringComparison.Ordinal);
            Assert.Empty(Directory.EnumerateFiles(outputDirectory));
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ListsInvalidLogsAndLeavesThemOutOfTheBestAndTheKillCounts()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Xavius, Mythic)] = [1, 2];
            api.Logs[(Tauri, 1)] = LogJson(
                1,
                Xavius,
                Mythic,
                1_790_000_000,
                100_000,
                null,
                [],
                Member("Honest", "", 8, 63, damage: 50_000_000, heal: 1_000, absorb: 0),
                Member("Healer", "", 5, 256, heal: 20_000_000, absorb: 0)
            );
            api.Logs[(Tauri, 2)] = LogJson(
                2,
                Xavius,
                Mythic,
                1_790_100_000,
                100_000,
                null,
                [],
                Member("Abuser", "", 9, 267, damage: 90_000_000, heal: 1_000, absorb: 0),
                Member("Healer", "", 5, 256, heal: 60_000_000, absorb: 0)
            );
            var invalidLogs = InvalidRaidLogs.Parse([
                "Tauri 2 Invalid log, bug abusing",
                "Tauri 999 Never killed",
            ]);

            var result = await Service(
                    outputDirectory,
                    api,
                    PlayerGuildDirectory.Empty,
                    invalidLogs: invalidLogs
                )
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(
                [new InvalidRaidLog(new RaidLogKey("Tauri", 2), "Invalid log, bug abusing")],
                result.Dataset.InvalidLogs
            );
            var index = Parse(File.ReadAllText(Path.Combine(outputDirectory, "index.json")));
            Assert.Equal(
                ["Tauri 2 Invalid log, bug abusing"],
                index
                    .GetProperty("invalidLogs")
                    .EnumerateArray()
                    .Select(log => $"{log[0].GetString()} {log[1].GetInt32()} {log[2].GetString()}")
            );
            Assert.Equal(
                [1, 2],
                index.GetProperty("logs").EnumerateArray().Select(log => log[1].GetInt32())
            );
            Assert.Equal(
                1,
                index
                    .GetProperty("difficulties")
                    .EnumerateArray()
                    .Single(difficulty => difficulty.GetProperty("slug").GetString() == "mythic")
                    .GetProperty("kills")
                    .GetInt32()
            );
            var top = index.GetProperty("top").EnumerateArray().Single();
            Assert.Equal(
                ("Honest", 1),
                (top.GetProperty("dps")[0].GetString(), top.GetProperty("dps")[6].GetInt32())
            );
            Assert.Equal(200_000, top.GetProperty("hps")[4].GetInt64());
            var boss = Parse(File.ReadAllText(Path.Combine(outputDirectory, "xavius-mythic.json")));
            Assert.Equal(
                [1, 2],
                boss.GetProperty("logs").EnumerateArray().Select(log => log[1].GetInt32())
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_PicksTheBestHealingOfTheHealersAndTanks()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            api.Rankings[(Tauri, Xavius, Mythic)] = [1];
            api.Logs[(Tauri, 1)] = LogJson(
                1,
                Xavius,
                Mythic,
                1_790_000_000,
                100_000,
                null,
                [],
                Member("Healer", "", 5, 256, heal: 20_000_000, absorb: 0),
                Member("Brewmaster", "", 10, 268, heal: 30_000_000, absorb: 5_000_000),
                Member("Leecher", "", 8, 63, damage: 50_000_000, heal: 90_000_000, absorb: 0)
            );

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            var index = Parse(File.ReadAllText(Path.Combine(outputDirectory, "index.json")));
            var top = index.GetProperty("top").EnumerateArray().Single();
            Assert.Equal(
                ("Brewmaster", 350_000L),
                (top.GetProperty("hps")[0].GetString(), top.GetProperty("hps")[4].GetInt64())
            );
            Assert.Equal("Leecher", top.GetProperty("dps")[0].GetString());
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public async Task ExportAsync_ListsEachInstanceWithEveryBossDownAsAClear()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            var killOrder = new[] { 1853, 1841, 1854, 1876, 1873, 1877, 1864 };
            void Kill(
                long instance,
                int logId,
                int encounter,
                int difficulty,
                params string[] members
            )
            {
                var key = (Tauri, encounter, difficulty);
                api.Rankings[key] = [.. api.Rankings.GetValueOrDefault(key) ?? [], logId];
                api.Logs[(Tauri, logId)] = InInstance(
                    instance,
                    LogJson(
                        logId,
                        encounter,
                        difficulty,
                        1_790_000_000 + logId * 600,
                        120_000,
                        null,
                        [],
                        members
                    )
                );
            }

            string[] evermoonRaid =
            [
                Member("Mage", "", 8, 63),
                Member("Priest", "", 5, 256),
                Member("Warrior", "r=[HU] Tauri WoW Server&amp;n=Warrior", 1, 71),
            ];
            string[] tauriRaid =
            [
                Member("Hunter", "r=[HU] Tauri WoW Server&amp;n=Hunter", 3, 254),
                Member("Rogue", "r=[HU] Tauri WoW Server&amp;n=Rogue", 4, 259),
                Member("Druid", "", 11, 105),
            ];
            for (var boss = 0; boss < killOrder.Length; boss++)
            {
                Kill(900, 100 + boss, killOrder[boss], Mythic, evermoonRaid);
                Kill(902, 10 + boss, killOrder[boss], Heroic, tauriRaid);
                if (killOrder[boss] != Xavius)
                {
                    Kill(901, 200 + boss, killOrder[boss], Mythic, evermoonRaid);
                }
            }

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            var rerun = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);

            Assert.Equal(0, rerun.ReadLogCount);
            var index = Parse(File.ReadAllText(Path.Combine(outputDirectory, "index.json")));
            Assert.Equal(
                ["Tauri 15 Tauri 10,1,1,1,1,1,1", "Tauri 16 Evermoon 100,1,1,1,1,1,1"],
                index
                    .GetProperty("clears")
                    .EnumerateArray()
                    .Select(clear =>
                        $"{clear[0].GetString()} {clear[1].GetInt32()} {clear[2].GetString()} "
                        + string.Join(",", clear[3].EnumerateArray().Select(id => id.GetInt32()))
                    )
            );
            var ursoc = Parse(File.ReadAllText(Path.Combine(outputDirectory, "ursoc-mythic.json")));
            Assert.Equal(
                [900L, 901L],
                ursoc.GetProperty("logs").EnumerateArray().Select(log => log[11].GetInt64())
            );
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public void InvalidRaidLogs_ReadsTheRealmLogIdAndReasonOfEachLine()
    {
        var invalidLogs = InvalidRaidLogs.Parse([
            "Tauri 1704157 Invalid log, bug abusing",
            "",
            "  evermoon   12   Wrong boss  ",
            "WoD 5 x",
        ]);

        Assert.Equal(3, invalidLogs.Count);
        Assert.Equal(
            "Invalid log, bug abusing",
            invalidLogs.Reason(new RaidLogKey("Tauri", 1704157))
        );
        Assert.Equal("Wrong boss", invalidLogs.Reason(new RaidLogKey("Evermoon", 12)));
        Assert.True(invalidLogs.Contains(new RaidLogKey("WoD", 5)));
        Assert.False(invalidLogs.Contains(new RaidLogKey("Tauri", 5)));
    }

    [Theory]
    [InlineData("Tauri 1704157")]
    [InlineData("Narnia 1704157 Bug abusing")]
    [InlineData("Tauri log Bug abusing")]
    [InlineData("Tauri 0 Bug abusing")]
    public void InvalidRaidLogs_RejectsALineWithoutRealmLogIdAndReason(string line)
    {
        Assert.Throws<FormatException>(() => InvalidRaidLogs.Parse(["Tauri 1 Fine", line]));
    }

    [Fact]
    public void InvalidRaidLogs_IsEmptyWithoutAFile()
    {
        Assert.Equal(
            0,
            InvalidRaidLogs.Load(Path.Combine(Path.GetTempPath(), $"{Guid.NewGuid():N}.txt")).Count
        );
    }

    [Fact]
    public async Task ExportAsync_RefusesToPublishFarFewerKillsUnlessAllowed()
    {
        var outputDirectory = CreateTempDirectory();
        try
        {
            var api = new FakeRaidApiClient();
            var ids = Enumerable.Range(1, 10).ToList();
            api.Rankings[(Tauri, Nythendra, Normal)] = ids;
            foreach (var id in ids)
            {
                api.Logs[(Tauri, id)] = LogJson(
                    id,
                    Nythendra,
                    Normal,
                    id,
                    100_000,
                    null,
                    [],
                    Member("Mage", "", 8, 63)
                );
            }

            await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options(), CancellationToken.None);
            api.Rankings[(Tauri, Nythendra, Normal)] = ids[..5];

            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                    .ExportAsync(Options(), CancellationToken.None)
            );
            var result = await Service(outputDirectory, api, PlayerGuildDirectory.Empty)
                .ExportAsync(Options() with { AllowShrink = true }, CancellationToken.None);

            Assert.Equal(5, result.Dataset.Logs.Count);
        }
        finally
        {
            Directory.Delete(outputDirectory, recursive: true);
        }
    }

    [Fact]
    public void PlayerGuildDirectory_ReadsTheLadderCsv()
    {
        var path = Path.Combine(Path.GetTempPath(), $"players-{Guid.NewGuid():N}.csv");
        try
        {
            File.WriteAllLines(
                path,
                [
                    "\"Name\",\"Race\",\"Gender\",\"Class\",\"Level\",\"Realm\",\"Guild\"",
                    "\"Larahh\",4,1,11,110,\"Tauri\",\"Outlaws\"",
                    "\"Sósa\",10,0,8,110,\"Evermoon\",\"Competence, Optional\"",
                    "\"Loner\",1,0,1,110,\"Evermoon\",\"\"",
                ]
            );

            var directory = PlayerGuildDirectory.Load(path);

            Assert.Equal(2, directory.Count);
            Assert.Equal("Outlaws", directory.Find("Tauri", "Larahh"));
            Assert.Equal("Competence, Optional", directory.Find("Evermoon", "Sósa"));
            Assert.Null(directory.Find("Evermoon", "Loner"));
        }
        finally
        {
            File.Delete(path);
        }
    }

    private static FakeRaidApiClient ApiWithLoot(int[] items)
    {
        var api = new FakeRaidApiClient();
        api.Rankings[(Tauri, Nythendra, Heroic)] = [100];
        api.Logs[(Tauri, 100)] = LogJson(
            100,
            Nythendra,
            Heroic,
            10,
            100_000,
            null,
            items,
            Member("Warrior", "", 1, 71)
        );
        return api;
    }

    private static string WithoutLineBreaks(string outputDirectory, string fileName) =>
        File.ReadAllText(Path.Combine(outputDirectory, fileName))
            .Replace("\r", "", StringComparison.Ordinal)
            .Replace("\n", "", StringComparison.Ordinal);

    private static RaidLogExporterOptions Options() =>
        new([Tauri, Evermoon, WoD], Full: false, AllowShrink: false);

    private static RaidLogExportService Service(
        string outputDirectory,
        FakeRaidApiClient api,
        PlayerGuildDirectory directory,
        IRaidTalentSource? talents = null,
        IRaidSpellTooltipSource? tooltips = null,
        InvalidRaidLogs? invalidLogs = null,
        TextWriter? progress = null,
        IRaidItemSource? items = null
    ) =>
        new(
            outputDirectory,
            api,
            items ?? new FakeItemSource(),
            talents ?? new FakeTalentSource(),
            tooltips ?? new FakeTooltipSource(),
            directory,
            invalidLogs ?? InvalidRaidLogs.Empty,
            progress: progress ?? TextWriter.Null,
            armoryRetryPause: TimeSpan.Zero
        );

    private static string ArtifactJson(params (int ItemId, int Traits)[] weapons) =>
        $$"""
            {"artifacts": [{{string.Join(
                ",",
                weapons.Select(weapon =>
                    $$$"""
                        {"ID": {{{weapon.ItemId}}}, "name": "Weapon {{{weapon.ItemId}}}",
                         "artifact": {"artifactpowers": [{"purchasedrank": {{{weapon.Traits}}}}]}}
                        """
                )
            )}}]}
            """;

    private static string OfCharacter(long guid, string artifactJson) =>
        $$"""{"guid": {{guid}}, {{artifactJson.TrimStart()[1..]}}""";

    private static string[] RealmsOf(string outputDirectory, string bossFile, int logId)
    {
        var file = Parse(File.ReadAllText(Path.Combine(outputDirectory, bossFile)));
        var log = file.GetProperty("logs")
            .EnumerateArray()
            .Single(log => log[1].GetInt32() == logId);
        return
        [
            .. log[9]
                .EnumerateArray()
                .Select(member => file.GetProperty("players")[member[0].GetInt32()])
                .Select(player => $"{player[0].GetString()} {player[1].GetString()}"),
        ];
    }

    private static int?[] TraitsOf(string outputDirectory, string bossFile, int logId)
    {
        var file = Parse(File.ReadAllText(Path.Combine(outputDirectory, bossFile)));
        var log = file.GetProperty("logs")
            .EnumerateArray()
            .Single(log => log[1].GetInt32() == logId);
        return
        [
            .. log[9]
                .EnumerateArray()
                .Select(member =>
                    member.GetArrayLength() > 12 ? member[12].GetInt32() : (int?)null
                ),
        ];
    }

    private static string LogJson(
        int logId,
        int encounterId,
        int difficulty,
        long killedAt,
        long fightMs,
        (int Id, int RealmId, string Name, int Faction)? guild,
        int[] items,
        params string[] members
    )
    {
        var guildData =
            guild is { } value && value.Name.Length > 0
                ? $$"""{"name": "{{value.Name}}", "faction": {{value.Faction}}, "leadername": "x"}"""
                : "{}";
        return $$"""
            {
              "log_id": {{logId}}, "map_id": 1520, "difficulty": {{difficulty}}, "rid": 12,
              "guildid": {{guild?.Id ?? 0}}, "guildrid": {{guild?.RealmId ?? 0}},
              "guilddata": {{guildData}},
              "killtime": {{killedAt}}, "wipes": 1, "deahts_total": 2, "fight_time": {{fightMs}},
              "deaths_fight": 2, "resurrects_fight": 1, "encounter_id": {{encounterId}},
              "member_count": {{members.Length}},
              "members": [{{string.Join(",", members)}}],
              "item_count": {{items.Length}},
              "items": [{{string.Join(
                ",",
                items.Select(id => $$"""{"itemid": {{id}}, "count": 1}""")
            )}}]
            }
            """;
    }

    private static string InInstance(long instanceId, string logJson) =>
        logJson.Replace("\"map_id\": 1520", $"\"instance_uid\": {instanceId}, \"map_id\": 1520");

    private static string Member(
        string name,
        string link,
        int classId,
        int specId,
        int race = 1,
        long damage = 1_000,
        long heal = 4_000_000,
        long absorb = 500_000,
        string guild = "",
        string talents = "",
        (int Id, int ItemLevel, string Name)[]? trinkets = null,
        long guid = 0
    ) =>
        $$"""
            {
              "valid_player": {{(
                link.Length > 0 ? "true" : "false"
            )}}, "guid": {{guid}}, "name": "{{name}}",
              "link": "{{link}}", "guildName": "{{guild}}", "class": {{classId}}, "spec": {{specId}},
              "race": {{race}}, "gender": 0, "ilvl": 870, "dmg_done": {{damage}},
              "heal_done": {{heal}}, "absorb_done": {{absorb}}, "overheal": 7, "dmg_taken": 8,
              "talents": "{{talents}}", {{TrinketsJson(trinkets ?? [])}}
              "interrupts": 1, "dispells": 2
            }
            """;

    private static string TrinketsJson((int Id, int ItemLevel, string Name)[] trinkets) =>
        string.Concat(
            trinkets.Select(
                (trinket, slot) =>
                    $$"""
                        "trinket_{{slot}}": {
                          "entry": {{trinket.Id}}, "ilevel": {{trinket.ItemLevel}}, "name": "{{trinket.Name}}",
                          "rarity": 4, "icon": "inv_{{trinket.Id}}", "gems": [], "ench": {}
                        },
                        """
            )
        );

    private static string GuildInfoJson(int id, string name, int faction) =>
        $$"""{"guildid": {{id}}, "guildName": "{{name}}", "gFaction": {{faction}}, "guildList": {} }""";

    private static string CreateTempDirectory()
    {
        var path = Path.Combine(Path.GetTempPath(), $"raid-log-tests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(path);
        return path;
    }

    private static JsonElement Parse(string json) => JsonDocument.Parse(json).RootElement.Clone();

    private sealed class FakeRaidApiClient : ITauriApiClient
    {
        public Dictionary<
            (string Realm, int Encounter, int Difficulty),
            List<int>
        > Rankings { get; } = [];
        public Dictionary<(string Realm, int LogId), string> Logs { get; } = [];
        public Dictionary<(string Realm, string Name), string> Guilds { get; } = [];
        public Dictionary<(string Realm, string Name), string> Artifacts { get; } = [];
        public ConcurrentDictionary<(string Realm, string Name), int> ArtifactFailures { get; } =
            new();
        public ConcurrentQueue<string> Requests { get; } = new();
        public ConcurrentQueue<string> ExpectedErrors { get; } = new();
        public bool FailRankings { get; init; }

        public Task<TauriApiResponseResult> FetchResponseElementAsync(
            string endpoint,
            object parameters,
            string requestLabel,
            int expectedErrorCode,
            CancellationToken cancellationToken
        )
        {
            ExpectedErrors.Enqueue($"{requestLabel}: {expectedErrorCode}");
            return FetchResponseElementAsync(endpoint, parameters, requestLabel, cancellationToken);
        }

        public Task<TauriApiResponseResult> FetchResponseElementAsync(
            string endpoint,
            object parameters,
            string requestLabel,
            CancellationToken cancellationToken
        )
        {
            var request = JsonSerializer.SerializeToElement(parameters);
            var realm = request.GetProperty("r").GetString()!;

            switch (endpoint)
            {
                case "raid-rank-encounter":
                {
                    var encounter = request.GetProperty("encounter").GetInt32();
                    var difficulty = request.GetProperty("difficulty").GetInt32();
                    Requests.Enqueue($"raid-rank {realm} {encounter} {difficulty}");
                    if (FailRankings)
                    {
                        return Task.FromResult(TauriApiResponseResult.Failure("Timed out."));
                    }

                    var ids = Rankings.GetValueOrDefault((realm, encounter, difficulty)) ?? [];
                    var logs = ids.Select(id =>
                        $$"""{"rank": 1, "log_id": {{id}}, "encounter_id": {{encounter}}, "difficulty": {{difficulty}} }"""
                    );
                    return Success($$"""{"logs": [{{string.Join(",", logs)}}]}""");
                }

                case "raid-log":
                {
                    var id = request.GetProperty("id").GetInt32();
                    Requests.Enqueue($"raid-log {RaidLogResponseParser.DisplayRealm(realm)} {id}");
                    return Logs.TryGetValue((realm, id), out var json)
                        ? Success(json)
                        : Task.FromResult(TauriApiResponseResult.Failure("No fake log."));
                }

                case "guild-info":
                {
                    var name = request.GetProperty("gn").GetString()!;
                    Requests.Enqueue($"guild-info {realm} {name}");
                    return Guilds.TryGetValue((realm, name), out var json)
                        ? Success(json)
                        : Task.FromResult(TauriApiResponseResult.Failure("guild not found", 13));
                }

                case "character-artifact":
                {
                    var name = request.GetProperty("n").GetString()!;
                    Requests.Enqueue(
                        $"character-artifact {RaidLogResponseParser.DisplayRealm(realm)} {name}"
                    );
                    if (
                        ArtifactFailures.TryGetValue((realm, name), out var failures)
                        && failures > 0
                    )
                    {
                        ArtifactFailures[(realm, name)] = failures - 1;
                        return Task.FromResult(TauriApiResponseResult.Failure("Timed out."));
                    }

                    return Artifacts.TryGetValue((realm, name), out var json)
                        ? Success(json)
                        : Task.FromResult(
                            TauriApiResponseResult.Failure(
                                "character not found",
                                TauriApiResponseResult.CharacterNotFoundErrorCode
                            )
                        );
                }

                default:
                    throw new InvalidOperationException($"Unexpected endpoint {endpoint}.");
            }
        }

        private static Task<TauriApiResponseResult> Success(string json) =>
            Task.FromResult(TauriApiResponseResult.Success(Parse(json)));
    }

    private sealed class FakeItemSource(int? withoutTooltip = null, int? failing = null)
        : IRaidItemSource
    {
        public ConcurrentQueue<int> Requests { get; } = new();

        public Task<RaidItemDetails?> LoadAsync(int itemId, CancellationToken cancellationToken)
        {
            Requests.Enqueue(itemId);
            return Task.FromResult(
                itemId == failing
                    ? null
                    : new RaidItemDetails(
                        new RaidItem(itemId, $"Item {itemId}", 4, "icon"),
                        itemId == withoutTooltip
                            ? null
                            : new RaidItemTooltip(itemId, ["+10 Haste"], $"Equip: Item {itemId}.")
                    )
            );
        }
    }

    private sealed class FakeTalentSource(bool fails = false) : IRaidTalentSource
    {
        public Task<IReadOnlyList<RaidSpecTalents>?> LoadAsync(
            CancellationToken cancellationToken
        ) =>
            Task.FromResult<IReadOnlyList<RaidSpecTalents>?>(
                fails
                    ? null
                    :
                    [
                        new RaidSpecTalents(
                            71,
                            [
                                .. Enumerable
                                    .Range(0, RaidCatalog.TalentTiers)
                                    .Select(tier =>
                                        (IReadOnlyList<RaidTalent?>)
                                            [
                                                new RaidTalent(
                                                    1000 + tier,
                                                    $"Talent {tier}",
                                                    "icon"
                                                ),
                                                null,
                                                null,
                                            ]
                                    ),
                            ]
                        ),
                    ]
            );
    }

    private sealed class FakeTooltipSource(params int[] failing) : IRaidSpellTooltipSource
    {
        public ConcurrentQueue<int> Requests { get; } = new();

        public Task<RaidSpellTooltip?> LoadAsync(int spellId, CancellationToken cancellationToken)
        {
            Requests.Enqueue(spellId);
            return Task.FromResult<RaidSpellTooltip?>(
                failing.Contains(spellId)
                    ? null
                    : new RaidSpellTooltip(spellId, ["Instant"], $"Spell {spellId}.")
            );
        }
    }

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now.ToUniversalTime();
    }
}
