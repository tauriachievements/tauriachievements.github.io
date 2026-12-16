using System.Collections.Concurrent;
using System.Text.Json;
using ChristmasGiveawayExporter;
using Tauri.Core.Infrastructure;

namespace AchievementLadder.Tests;

public sealed class ChristmasGiveawayExportServiceTests : IDisposable
{
    private static readonly DateTimeOffset GeneratedAt = new(2026, 12, 16, 18, 5, 0, TimeSpan.Zero);

    private readonly string _outputDirectory = Path.Combine(
        Path.GetTempPath(),
        $"christmas-giveaway-tests-{Guid.NewGuid():N}"
    );

    public void Dispose()
    {
        if (Directory.Exists(_outputDirectory))
        {
            Directory.Delete(_outputDirectory, recursive: true);
        }
    }

    [Fact]
    public void Parse_ReadsOneNameRealmPerLine()
    {
        var characters = ChristmasGiveawayList.Parse([
            "# Drawn on 26 December",
            "Xyhop-Evermoon",
            "",
            "  Larahh-tauri  ",
            "Lakmir-WoD",
        ]);

        Assert.Equal(
            [
                new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon"),
                new GiveawayCharacter("Larahh", "[HU] Tauri WoW Server", "Tauri"),
                new GiveawayCharacter("Lakmir", "[HU] Warriors of Darkness", "WoD"),
            ],
            characters
        );
    }

    [Fact]
    public void Parse_RejectsABadLineAndACharacterListedTwice()
    {
        var error = Assert.Throws<FormatException>(() =>
            ChristmasGiveawayList.Parse([
                "Xyhop-Evermoon",
                "Nap",
                "Trelhy-Outland",
                "xyhop-evermoon",
                "Nap-Evermoon-Holy",
            ])
        );

        Assert.DoesNotContain("Line 1", error.Message);
        Assert.Contains("Line 2: \"Nap\" isn't Name-Realm", error.Message);
        Assert.Contains("Line 3: \"Trelhy-Outland\" isn't Name-Realm", error.Message);
        Assert.Contains("Line 4: xyhop-Evermoon is already listed.", error.Message);
        Assert.Contains("Line 5: \"Nap-Evermoon-Holy\" isn't Name-Realm", error.Message);
    }

    [Fact]
    public void Parse_RejectsAListWithNoCharacters()
    {
        var error = Assert.Throws<FormatException>(() =>
            ChristmasGiveawayList.Parse(["# nobody drawn yet", ""])
        );

        Assert.Equal("The list names no characters.", error.Message);
    }

    [Fact]
    public async Task ExportAsync_ReadsAchievementPointsHonorableKillsAndThe2v2Rating()
    {
        var client = new FakeGiveawayApiClient(
            new Dictionary<string, object>
            {
                ["Xyhop"] = Character(5, 9, 1, "Competence Optional", 20680, 77754),
                ["Larahh"] = Character(11, 4, 1, "Outlaws", 21035, 337930),
            },
            Ladder(
                LadderEntry(2173876, "[EN] Evermoon", "Xyhop", 5, 1177),
                LadderEntry(26482804, "[HU] Tauri WoW Server", "Larahh", 11, 1999),
                LadderEntry(2427398, "[EN] Evermoon", "Zerololq", 6, 2846)
            )
        );

        var result = await Export(
            client,
            new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon"),
            new GiveawayCharacter("Larahh", "[HU] Tauri WoW Server", "Tauri")
        );

        Assert.Equal(
            [
                new GiveawayEntry(
                    "Xyhop",
                    "Evermoon",
                    true,
                    5,
                    9,
                    1,
                    "Competence Optional",
                    20680,
                    77754,
                    1177
                ),
                new GiveawayEntry(
                    "Larahh",
                    "Tauri",
                    true,
                    11,
                    4,
                    1,
                    "Outlaws",
                    21035,
                    337930,
                    1999
                ),
            ],
            result.Characters
        );
        Assert.Contains(("character-achievements", "Xyhop"), client.Requests);
        Assert.Single(client.Requests, request => request.Endpoint == "arena-ladder");
    }

    [Fact]
    public async Task ExportAsync_GivesNoRatingToACharacterOffThe2v2Ladder()
    {
        var client = new FakeGiveawayApiClient(
            new Dictionary<string, object> { ["Nap"] = Character(2, 1, 0, "", 15000, 12000) },
            Ladder(LadderEntry(2173876, "[EN] Evermoon", "Nap", 5, 1500, realmName: "Tauri"))
        );

        var result = await Export(
            client,
            new GiveawayCharacter("Nap", "[EN] Evermoon", "Evermoon")
        );

        Assert.Null(Assert.Single(result.Characters).TwosRating);
    }

    [Fact]
    public async Task ExportAsync_KeepsACharacterTheArmoryDoesNotKnowAsNotFound()
    {
        var client = new FakeGiveawayApiClient(
            new Dictionary<string, object> { ["Xyhop"] = Character(5, 9, 1, "", 20680, 77754) },
            Ladder(LadderEntry(2173876, "[EN] Evermoon", "Xyhop", 5, 1177)),
            notFound: ["Ghost"]
        );

        var result = await Export(
            client,
            new GiveawayCharacter("Ghost", "[EN] Evermoon", "Evermoon"),
            new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon")
        );

        Assert.Equal(
            [GiveawayEntry.Missing(new GiveawayCharacter("Ghost", "[EN] Evermoon", "Evermoon"))],
            result.NotFound
        );
        Assert.Equal(["Ghost", "Xyhop"], result.Characters.Select(entry => entry.Name));
    }

    [Fact]
    public async Task ExportAsync_WritesNothingWhenACharacterFailsToLoad()
    {
        var client = new FakeGiveawayApiClient(
            new Dictionary<string, object> { ["Xyhop"] = Character(5, 9, 1, "", 20680, 77754) },
            Ladder(LadderEntry(2173876, "[EN] Evermoon", "Xyhop", 5, 1177))
        );

        var error = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Export(
                client,
                new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon"),
                new GiveawayCharacter("Trelhy", "[EN] Evermoon", "Evermoon")
            )
        );

        Assert.Contains("Trelhy-Evermoon", error.Message);
        Assert.False(File.Exists(OutputPath));
    }

    [Fact]
    public async Task ExportAsync_WritesNothingWhenThe2v2LadderFailsOrIsEmpty()
    {
        var characters = new Dictionary<string, object>
        {
            ["Xyhop"] = Character(5, 9, 1, "", 20680, 77754),
        };

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Export(
                new FakeGiveawayApiClient(characters, ladder: null),
                new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon")
            )
        );
        var emptyError = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Export(
                new FakeGiveawayApiClient(characters, Ladder()),
                new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon")
            )
        );

        Assert.Contains("2v2 ladder came back empty", emptyError.Message);
        Assert.False(File.Exists(OutputPath));
    }

    [Fact]
    public async Task ExportAsync_WritesTheCharactersInListOrder()
    {
        var client = new FakeGiveawayApiClient(
            new Dictionary<string, object>
            {
                ["Xyhop"] = Character(5, 9, 1, "Competence Optional", 20680, 77754),
                ["Nap"] = Character(2, 1, 0, "", 15000, 12000),
            },
            Ladder(LadderEntry(2173876, "[EN] Evermoon", "Xyhop", 5, 1177)),
            notFound: ["Ghost"]
        );

        await Export(
            client,
            new GiveawayCharacter("Xyhop", "[EN] Evermoon", "Evermoon"),
            new GiveawayCharacter("Nap", "[EN] Evermoon", "Evermoon"),
            new GiveawayCharacter("Ghost", "[HU] Tauri WoW Server", "Tauri")
        );

        Assert.Equal(
            """
            {"version":1,"generatedAt":"2026-12-16T18:05:00Z","characters":[
            {"name":"Xyhop","realm":"Evermoon","class":5,"race":9,"gender":1,"guild":"Competence Optional","achievementPoints":20680,"honorableKills":77754,"rating2v2":1177},
            {"name":"Nap","realm":"Evermoon","class":2,"race":1,"gender":0,"guild":"","achievementPoints":15000,"honorableKills":12000},
            {"name":"Ghost","realm":"Tauri","notFound":true}]}
            """.ReplaceLineEndings("\n"),
            (await File.ReadAllTextAsync(OutputPath)).ReplaceLineEndings("\n")
        );
    }

    private string OutputPath =>
        Path.Combine(_outputDirectory, ChristmasGiveawayExportService.FileName);

    private Task<ChristmasGiveawayExportResult> Export(
        ITauriApiClient client,
        params GiveawayCharacter[] characters
    ) =>
        new ChristmasGiveawayExportService(_outputDirectory, client).ExportAsync(
            characters,
            GeneratedAt,
            CancellationToken.None
        );

    private static object Character(
        int @class,
        int race,
        int gender,
        string guildName,
        int pts,
        int playerHonorKills
    ) =>
        new
        {
            race,
            gender,
            @class,
            level = 110,
            pts,
            playerHonorKills,
            guildName,
            Achievements = new { },
        };

    private static object Ladder(params object[] entries) => new { ladder = entries };

    private static object LadderEntry(
        int guid,
        string apiRealm,
        string name,
        int classId,
        int rating,
        string? realmName = null
    ) =>
        new Dictionary<string, object>
        {
            ["Guid"] = guid,
            ["realmName"] = realmName ?? apiRealm,
            ["character-minimal-data"] = new
            {
                charname = name,
                @class = classId,
                race = 1,
                gender = 0,
                faction = 1,
                guildname = "",
            },
            ["played_season"] = 40,
            ["wons_season"] = 20,
            ["personal_rating"] = rating,
        };

    private sealed class FakeGiveawayApiClient(
        IReadOnlyDictionary<string, object> charactersByName,
        object? ladder,
        IReadOnlyList<string>? notFound = null
    ) : ITauriApiClient
    {
        private readonly ConcurrentQueue<(string Endpoint, string Name)> _requests = new();

        public IReadOnlyList<(string Endpoint, string Name)> Requests => _requests.ToList();

        public Task<TauriApiResponseResult> FetchResponseElementAsync(
            string endpoint,
            object parameters,
            string requestLabel,
            CancellationToken cancellationToken
        )
        {
            var request = JsonSerializer.SerializeToElement(parameters);
            if (endpoint == "arena-ladder")
            {
                _requests.Enqueue((endpoint, ""));
                Assert.Equal(2, request.GetProperty("ts").GetInt32());
                return Task.FromResult(
                    ladder is null
                        ? TauriApiResponseResult.Failure("Request timed out.")
                        : TauriApiResponseResult.Success(JsonSerializer.SerializeToElement(ladder))
                );
            }

            var name = request.GetProperty("n").GetString()!;
            _requests.Enqueue((endpoint, name));

            if (
                endpoint == "character-achievements"
                && charactersByName.TryGetValue(name, out var character)
            )
            {
                return Task.FromResult(
                    TauriApiResponseResult.Success(JsonSerializer.SerializeToElement(character))
                );
            }

            return Task.FromResult(
                notFound?.Contains(name) == true
                    ? TauriApiResponseResult.Failure(
                        "character not found",
                        TauriApiResponseResult.CharacterNotFoundErrorCode
                    )
                    : TauriApiResponseResult.Failure("Request timed out.")
            );
        }
    }
}
