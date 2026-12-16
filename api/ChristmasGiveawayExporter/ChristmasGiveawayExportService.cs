using Tauri.Core.Infrastructure;
using Tauri.Core.Models;

namespace ChristmasGiveawayExporter;

public sealed record ChristmasGiveawayExportResult(
    IReadOnlyList<GiveawayEntry> Characters,
    IReadOnlyList<GiveawayEntry> NotFound,
    string OutputPath
);

public sealed record GiveawayEntry(
    string Name,
    string Realm,
    bool Found,
    int Class,
    int Race,
    int Gender,
    string Guild,
    int AchievementPoints,
    int HonorableKills,
    int? TwosRating
)
{
    public static GiveawayEntry Missing(GiveawayCharacter character) =>
        new(character.Name, character.DisplayRealm, false, 0, 0, 0, string.Empty, 0, 0, null);
}

public sealed class ChristmasGiveawayExportService(
    string outputDirectory,
    ITauriApiClient apiClient
)
{
    public const string FileName = "christmas-giveaway.json";

    private const int TwosTeamSize = 2;

    private static readonly IReadOnlyDictionary<int, RareItemDefinition> NoRareItems =
        new Dictionary<int, RareItemDefinition>();

    private readonly string _outputDirectory = Path.GetFullPath(outputDirectory);

    public async Task<ChristmasGiveawayExportResult> ExportAsync(
        IReadOnlyList<GiveawayCharacter> characters,
        DateTimeOffset generatedAt,
        CancellationToken cancellationToken
    )
    {
        ArgumentNullException.ThrowIfNull(characters);

        var scans = await Task.WhenAll(
            characters.Select(character => ScanAsync(character, cancellationToken))
        );
        var failed = scans.Where(scan => !scan.Result.Succeeded && !scan.Result.CharacterNotFound);
        if (failed.Any())
        {
            throw new InvalidOperationException(
                $"Could not read {string.Join(", ", failed.Select(scan => scan.Character.Label))} from the armory, so nothing was written."
            );
        }

        var ladder = await ArenaLadderReader.ReadAsync(
            apiClient,
            TwosTeamSize,
            "2v2",
            cancellationToken
        );
        if (ladder.Players.Count == 0)
        {
            throw new InvalidOperationException(
                "The 2v2 ladder came back empty, so nothing was written. Run again later."
            );
        }

        var entries = scans
            .Select(scan =>
                scan.Result.Player is { } player
                    ? Found(scan.Character, player, ladder)
                    : GiveawayEntry.Missing(scan.Character)
            )
            .ToList();
        var outputPath = Path.Combine(_outputDirectory, FileName);
        await ChristmasGiveawayFileWriter.WriteAsync(
            outputPath,
            entries,
            generatedAt,
            cancellationToken
        );

        return new ChristmasGiveawayExportResult(
            entries,
            entries.Where(entry => !entry.Found).ToList(),
            outputPath
        );
    }

    private async Task<(GiveawayCharacter Character, CharacterScanResult Result)> ScanAsync(
        GiveawayCharacter character,
        CancellationToken cancellationToken
    ) =>
        (
            character,
            await CharacterScanner.ScanAsync(
                apiClient,
                character.Name,
                character.ApiRealm,
                character.DisplayRealm,
                NoRareItems,
                NoRareItems,
                CharacterScanMode.AchievementsOnly,
                cancellationToken
            )
        );

    private static GiveawayEntry Found(
        GiveawayCharacter character,
        Player player,
        ArenaLadder ladder
    ) =>
        new(
            player.Name,
            character.DisplayRealm,
            true,
            player.Class,
            player.Race,
            player.Gender,
            player.Guild,
            player.AchievementPoints,
            player.HonorableKills,
            ladder
                .Players.FirstOrDefault(entry =>
                    string.Equals(entry.Realm, character.DisplayRealm, StringComparison.Ordinal)
                    && string.Equals(entry.Name, player.Name, StringComparison.OrdinalIgnoreCase)
                )
                ?.Rating
        );
}
