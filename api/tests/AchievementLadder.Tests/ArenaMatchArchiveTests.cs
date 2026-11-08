using System.Text.Json;
using BattlegroundCollector;
using Tauri.Core.Infrastructure;
using Tauri.Core.Shared;

namespace AchievementLadder.Tests;

public sealed class ArenaMatchArchiveTests : IDisposable
{
    private static readonly long SeasonStartUnix = ArenaSeason.Start.ToUnixTimeSeconds();

    private readonly string _testRoot = Path.Combine(
        Path.GetTempPath(),
        $"arena-match-archive-tests-{Guid.NewGuid():N}"
    );
    private readonly string _projectRoot;
    private readonly string _frontendSrc;

    public ArenaMatchArchiveTests()
    {
        _projectRoot = Path.Combine(_testRoot, "BattlegroundCollector");
        _frontendSrc = Path.Combine(_testRoot, "frontend", "src");
        Directory.CreateDirectory(_projectRoot);
        Directory.CreateDirectory(_frontendSrc);
    }

    private string ArchivePath => Path.Combine(_frontendSrc, "arena-matches.json");

    public void Dispose()
    {
        if (Directory.Exists(_testRoot))
        {
            Directory.Delete(_testRoot, recursive: true);
        }
    }

    [Fact]
    public async Task ExecuteAsync_KeepsTheSeasonsRatedArenaMatchesOnePerLine()
    {
        var api = new MatchApi(
            new()
            {
                [100] = ArenaMatch(
                    100,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 60,
                    winner: 0,
                    Member(2403831, "Diaara", 9, side: 1, spec: 267, rating: 1886, change: 15),
                    Member(2456116, "Zbafromtemu", 2, side: 1, spec: 65, rating: 1032, change: 82),
                    Member(2298978, "Yodawar", 1, side: 0, spec: 71, rating: 0, change: 0),
                    Member(
                        27480616,
                        "Heaven",
                        11,
                        side: 0,
                        spec: 0,
                        rating: 1676,
                        change: -14,
                        realm: "[HU] Tauri WoW Server"
                    )
                ),
                [101] = ArenaMatch(
                    101,
                    bgType: 3,
                    ranked: false,
                    SeasonStartUnix + 120,
                    winner: 1,
                    Member(1, "Skirmisher", 1, side: 0, spec: 71, rating: 0, change: 0)
                ),
                [102] = ArenaMatch(
                    102,
                    bgType: 0,
                    ranked: true,
                    SeasonStartUnix + 180,
                    winner: 1,
                    Member(2, "Battleground", 1, side: 0, spec: 71, rating: 0, change: 0),
                    mapName: "Warsong Gulch",
                    mapId: 489
                ),
                [103] = ArenaMatch(
                    103,
                    bgType: 3,
                    ranked: true,
                    SeasonStartUnix + 240,
                    winner: 2,
                    Member(2403831, "Diaara", 9, side: 0, spec: 267, rating: 1901, change: 9),
                    Member(3, "Third", 5, side: 1, spec: 256, rating: 1700, change: -9),
                    mapName: "Nagrand Arena",
                    mapId: 1505
                ),
                [104] = ArenaMatch(
                    104,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix - 60,
                    winner: 0,
                    Member(4, "LastSeason", 1, side: 0, spec: 71, rating: 1500, change: 10)
                ),
            }
        );

        var result = await Collector(api).ExecuteAsync(Options(100), CancellationToken.None);

        Assert.Equal(2, result.NewArenaMatchCount);
        Assert.Equal(2, result.TotalArenaMatchCount);
        Assert.Equal(ArchivePath, result.ArenaOutputPath);

        var lines = (await File.ReadAllTextAsync(ArchivePath)).Split('\n');
        Assert.Equal(
            $$"""{"version":1,"seasonStart":"{{ArenaSeason.StartText}}","lastMatchId":104,"maps":[""",
            lines[0]
        );
        Assert.Contains("""[572,"Ruins of Lordaeron"],""", lines);
        Assert.Contains("""[1505,"Nagrand Arena"]],"players":[""", lines);
        Assert.Contains("""[2403831,"Evermoon","Diaara",9,8,1,1,"Endless"],""", lines);
        Assert.Contains("""[27480616,"Tauri","Heaven",11,8,1,1,"Endless"],""", lines);
        Assert.Contains("""[3,"Evermoon","Third",5,8,1,1,"Endless"]],"matches":[""", lines);
        Assert.Contains(
            $"[100,2,{SeasonStartUnix + 60},151885,572,1,["
                + "[0,1,267,1886,15,1900,7,1000,2000,3000,4000,1,0],"
                + "[1,1,65,1032,82,1900,7,1000,2000,3000,4000,1,0],"
                + "[2,0,71,0,0,1900,7,1000,2000,3000,4000,1,0],"
                + "[3,0,0,1676,-14,1900,7,1000,2000,3000,4000,1,0]]],",
            lines
        );
        Assert.Contains(
            $"[103,3,{SeasonStartUnix + 240},151885,1505,-1,["
                + "[0,0,267,1901,9,1900,7,1000,2000,3000,4000,1,0],"
                + "[4,1,256,1700,-9,1900,7,1000,2000,3000,4000,1,0]]]]}",
            lines
        );

        var archive = await ReadArchiveAsync();
        Assert.Equal(
            ["Diaara", "Zbafromtemu", "Yodawar", "Heaven", "Third"],
            archive.GetProperty("players").EnumerateArray().Select(player => player[2].GetString())
        );
    }

    [Fact]
    public async Task ExecuteAsync_AddsNewMatchesAsNewLinesAndNeverTwice()
    {
        var api = new MatchApi(
            new()
            {
                [100] = ArenaMatch(
                    100,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 60,
                    winner: 0,
                    Member(10, "First", 1, side: 1, spec: 71, rating: 1500, change: 10)
                ),
            }
        );
        await Collector(api).ExecuteAsync(Options(100), CancellationToken.None);
        var first = await ReadArchiveAsync();

        api.Responses[101] = ArenaMatch(
            101,
            bgType: 2,
            ranked: true,
            SeasonStartUnix + 120,
            winner: 1,
            Member(10, "First", 1, side: 0, spec: 71, rating: 1510, change: 12),
            Member(11, "Second", 2, side: 1, spec: 65, rating: 1400, change: -12)
        );
        var rerun = await Collector(api).ExecuteAsync(Options(100), CancellationToken.None);

        Assert.Equal(1, rerun.NewArenaMatchCount);
        Assert.Equal(2, rerun.TotalArenaMatchCount);
        var second = await ReadArchiveAsync();
        foreach (var table in new[] { "players", "matches" })
        {
            var before = Entries(first, table);
            Assert.Equal(before, Entries(second, table).Take(before.Count));
        }
        Assert.Equal(
            [100, 101],
            second.GetProperty("matches").EnumerateArray().Select(match => match[0].GetInt32())
        );
        Assert.Equal(2, Entries(second, "players").Count);
    }

    [Fact]
    public async Task ExecuteAsync_UpdatesAKnownPlayerInPlaceAndKeepsThemWhenAMatchBlanksThem()
    {
        var api = new MatchApi(
            new()
            {
                [100] = ArenaMatch(
                    100,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 60,
                    winner: 0,
                    Member(10, "Before", 1, side: 1, spec: 71, rating: 1500, change: 10),
                    Member(11, "Other", 2, side: 0, spec: 65, rating: 1500, change: -10)
                ),
                [101] = ArenaMatch(
                    101,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 120,
                    winner: 0,
                    Member(
                        10,
                        "Renamed",
                        1,
                        side: 1,
                        spec: 71,
                        rating: 1510,
                        change: 10,
                        guild: "New Guild"
                    ),
                    Member(11, "", 0, side: 0, spec: 65, rating: 1490, change: -10),
                    Member(12, "", 0, side: 0, spec: 0, rating: 0, change: 0)
                ),
            }
        );

        await Collector(api).ExecuteAsync(Options(100), CancellationToken.None);

        var players = (await ReadArchiveAsync())
            .GetProperty("players")
            .EnumerateArray()
            .Select(player => player.GetRawText())
            .ToList();
        Assert.Equal(
            [
                """[10,"Evermoon","Renamed",1,8,1,1,"New Guild"]""",
                """[11,"Evermoon","Other",2,8,1,1,"Endless"]""",
                """[12,"Evermoon","",0,0,0,0,""]""",
            ],
            players
        );
    }

    [Fact]
    public async Task ExecuteAsync_StartsANewArchiveForANewSeason()
    {
        await File.WriteAllTextAsync(
            ArchivePath,
            """
            {"version":1,"seasonStart":"2026-01-01T00:00:00+01:00","lastMatchId":50,"maps":[
            [572,"Ruins of Lordaeron"]
            ],"players":[
            [99,"Evermoon","OldSeason",1,8,1,1,""]
            ],"matches":[
            [50,2,1767222000,1000,572,1,[[0,1,71,1500,10,1500,10,1,1,1,1,0,0]]]
            ]}
            """
        );
        var api = new MatchApi(
            new()
            {
                [100] = ArenaMatch(
                    100,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 60,
                    winner: 0,
                    Member(10, "NewSeason", 1, side: 1, spec: 71, rating: 1500, change: 10)
                ),
            }
        );

        await Collector(api).ExecuteAsync(Options(100), CancellationToken.None);

        var archive = await ReadArchiveAsync();
        Assert.Equal(ArenaSeason.StartText, archive.GetProperty("seasonStart").GetString());
        Assert.Equal(
            ["NewSeason"],
            archive.GetProperty("players").EnumerateArray().Select(player => player[2].GetString())
        );
    }

    [Fact]
    public async Task ExecuteAsync_RefusesAnArchiveOfANewerFormatAndWritesNothing()
    {
        var newer = """{"version":99,"seasonStart":"x","lastMatchId":1,"matches":[]}""";
        await File.WriteAllTextAsync(ArchivePath, newer);
        var api = new MatchApi(
            new()
            {
                [100] = ArenaMatch(
                    100,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 60,
                    winner: 0,
                    Member(10, "Anyone", 1, side: 1, spec: 71, rating: 1500, change: 10)
                ),
            }
        );

        await Assert.ThrowsAsync<InvalidDataException>(() =>
            Collector(api).ExecuteAsync(Options(100), CancellationToken.None)
        );

        Assert.Equal(newer, await File.ReadAllTextAsync(ArchivePath));
        Assert.Empty(api.RequestedMatchIds);
    }

    [Fact]
    public async Task ExecuteAsync_ReadsAgainFromTheArchivesLastMatchWhenTheStateIsAhead()
    {
        await File.WriteAllTextAsync(
            ArchivePath,
            $$"""
            {"version":1,"seasonStart":"{{ArenaSeason.StartText}}","lastMatchId":104,"maps":[
            ],"players":[
            ],"matches":[
            ]}
            """
        );
        await File.WriteAllTextAsync(
            Path.Combine(_frontendSrc, "battleground-collector-state.json"),
            """
            {
              "nextMatchId": 110,
              "apiRealm": "[EN] Evermoon",
              "displayRealm": "Evermoon",
              "lastScanUtc": "2026-11-01T00:00:00+00:00",
              "lastStopReason": "stop",
              "lastAddedCount": 0,
              "lastAddedMatchId": null
            }
            """
        );
        var api = new MatchApi(
            new()
            {
                [105] = ArenaMatch(
                    105,
                    bgType: 2,
                    ranked: true,
                    SeasonStartUnix + 60,
                    winner: 0,
                    Member(10, "Gap", 1, side: 1, spec: 71, rating: 1500, change: 10)
                ),
            }
        );

        var result = await Collector(api).ExecuteAsync(Options(null), CancellationToken.None);

        Assert.Equal(105, result.StartMatchId);
        Assert.Equal(1, result.NewArenaMatchCount);
        Assert.Equal(105, (await ReadArchiveAsync()).GetProperty("lastMatchId").GetInt32());
    }

    [Fact]
    public async Task ExecuteAsync_StartsFromTheStateWhenThereIsNoArchiveYet()
    {
        await File.WriteAllTextAsync(
            Path.Combine(_frontendSrc, "battleground-collector-state.json"),
            """
            {
              "nextMatchId": 110,
              "apiRealm": "[EN] Evermoon",
              "displayRealm": "Evermoon",
              "lastScanUtc": "2026-11-01T00:00:00+00:00",
              "lastStopReason": "stop",
              "lastAddedCount": 0,
              "lastAddedMatchId": null
            }
            """
        );
        var api = new MatchApi(new());

        var result = await Collector(api).ExecuteAsync(Options(null), CancellationToken.None);

        Assert.Equal(110, result.StartMatchId);
        Assert.Equal([110], api.RequestedMatchIds);
    }

    private BattlegroundCollectorService Collector(MatchApi api) =>
        new(_projectRoot, _testRoot, _frontendSrc, api);

    private static BattlegroundCollectorOptions Options(int? startMatchId) =>
        new(startMatchId, "[EN] Evermoon", "Evermoon", null, null);

    private static List<string> Entries(JsonElement archive, string table) =>
        archive.GetProperty(table).EnumerateArray().Select(entry => entry.GetRawText()).ToList();

    private async Task<JsonElement> ReadArchiveAsync()
    {
        using var document = JsonDocument.Parse(await File.ReadAllTextAsync(ArchivePath));
        return document.RootElement.Clone();
    }

    private static string Member(
        int guid,
        string name,
        int classId,
        int side,
        int spec,
        int rating,
        int change,
        string realm = "[EN] Evermoon",
        string guild = "Endless"
    )
    {
        var character =
            name.Length == 0
                ? "{}"
                : $$"""
                    {"charname":"{{name}}","realm":"{{realm}}","race":8,"class":{{classId}},"gender":1,"guildname":"{{guild}}","faction":1}
                    """;
        return $$"""
            {"guid":{{guid}},"character-minimal-data":{{character}},"realmName":"{{realm}}","side":{{side}},
             "killing_blows":1,"deaths":0,"damage_done":1000,"healing_done":2000,"damage_taken":3000,"healing_taken":4000,
             "personal_rating":{{rating}},"personal_rating_change":{{change}},"mmr_rating":1900,"mmr_rating_change":7,
             "israndom":false,"honor":2,"specid":{{spec}}}
            """;
    }

    private static TauriApiResponseResult ArenaMatch(
        int matchId,
        int bgType,
        bool ranked,
        long startUnix,
        int winner,
        params string[] members
    ) => ArenaMatch(matchId, bgType, ranked, startUnix, winner, members, "Ruins of Lordaeron", 572);

    private static TauriApiResponseResult ArenaMatch(
        int matchId,
        int bgType,
        bool ranked,
        long startUnix,
        int winner,
        string member,
        string mapName,
        int mapId
    ) => ArenaMatch(matchId, bgType, ranked, startUnix, winner, [member], mapName, mapId);

    private static TauriApiResponseResult ArenaMatch(
        int matchId,
        int bgType,
        bool ranked,
        long startUnix,
        int winner,
        string first,
        string second,
        string mapName,
        int mapId
    ) => ArenaMatch(matchId, bgType, ranked, startUnix, winner, [first, second], mapName, mapId);

    private static TauriApiResponseResult ArenaMatch(
        int matchId,
        int bgType,
        bool ranked,
        long startUnix,
        int winner,
        string[] members,
        string mapName,
        int mapId
    )
    {
        var json = $$"""
            {"matchid":{{matchId}},"mapid":{{mapId}},"mapname":"{{mapName}}","winner":{{winner}},
             "bgtype":{{bgType}},"isranked":{{ranked.ToString().ToLowerInvariant()}},
             "starttime":{{startUnix}},"length":151885,"members":[{{string.Join(",", members)}}]}
            """;
        return TauriApiResponseResult.Success(JsonDocument.Parse(json).RootElement.Clone());
    }

    private sealed class MatchApi(Dictionary<int, TauriApiResponseResult> responses)
        : ITauriApiClient
    {
        public Dictionary<int, TauriApiResponseResult> Responses { get; } = responses;

        public List<int> RequestedMatchIds { get; } = [];

        public Task<TauriApiResponseResult> FetchResponseElementAsync(
            string endpoint,
            object parameters,
            string requestLabel,
            CancellationToken cancellationToken
        )
        {
            var matchId = int.Parse(
                JsonSerializer.SerializeToElement(parameters).GetProperty("matchid").GetString()!
            );
            RequestedMatchIds.Add(matchId);
            return Task.FromResult(
                Responses.TryGetValue(matchId, out var response)
                    ? response
                    : TauriApiResponseResult.Failure("End of fake match sequence.")
            );
        }
    }
}
