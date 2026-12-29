using System.Globalization;
using ArenaLadderExporter;
using MythicPlusExporter;
using RaidLogExporter;

namespace QuickUpdate;

public static class QuickUpdateReport
{
    public const string ReadingMythicPlus = "Reading the Mythic+ leaderboards...";
    public const string ReadingRaidLogs = $"Reading {RaidCatalog.Name} logs...";
    public const string ReadingArena = "Reading the rated arena matches and ladders...";

    private const int LabelWidth = 33;
    private const int ValueWidth = 6;
    private const string Failed = "failed";

    public static IReadOnlyList<string> Summary(QuickUpdateResults results, TimeSpan elapsed) =>
        [
            .. Finished(elapsed),
            Line("New M+ runs since last export", MythicPlusValue(results.MythicPlus)),
            .. RaidLogsLines(results.RaidLogs),
            Line("New rated arena matches recorded", ArenaMatchesValue(results.Arena)),
            .. ArenaLadderSource.ArenaBrackets.Select(bracket =>
                Line(
                    $"New {bracket.Name} rated arena games",
                    ArenaValue(results.Arena?.Ladder, bracket)
                )
            ),
        ];

    public static IReadOnlyList<string> RaidLogsSummary(
        RaidLogExportResult? result,
        TimeSpan elapsed
    ) => [.. Finished(elapsed), .. RaidLogsLines(result)];

    private static IEnumerable<string> Finished(TimeSpan elapsed) =>
        [$"Finished in {MythicPlusConsoleReport.Duration(elapsed)}.", ""];

    private static IEnumerable<string> RaidLogsLines(RaidLogExportResult? result) =>
        [
            Line("New raid logs since last export", RaidLogsValue(result)),
            Line("Characters read for raid traits", TraitsValue(result)),
            .. result is { Realms.Failures.Count: > 0 and var uncheckedCount }
                ?
                [
                    Line(
                        "Raiders with an unchecked realm",
                        (Count(uncheckedCount), "counted as Evermoon's")
                    ),
                ]
                : Array.Empty<string>(),
        ];

    private static (string Count, string Note) MythicPlusValue(MythicPlusExportResult? result) =>
        result switch
        {
            null => (Failed, ""),
            { PreviousRunCount: 0 } => (Count(result.Dataset.RunCount), "first export"),
            _ => (Count(result.Dataset.RunCount - result.PreviousRunCount), ""),
        };

    private static (string Count, string Note) RaidLogsValue(RaidLogExportResult? result) =>
        result switch
        {
            null => (Failed, ""),
            { PreviousLogCount: 0 } => (Count(result.NewLogs.Count), "first export"),
            _ => (Count(result.NewLogs.Count), Difficulties(result.NewLogs)),
        };

    private static (string Count, string Note) TraitsValue(RaidLogExportResult? result) =>
        result?.Traits switch
        {
            null => (Failed, ""),
            { Failures.Count: 0 } traits => (Count(traits.CharacterCount), ""),
            var traits => (Count(traits.CharacterCount), $"{Count(traits.Failures.Count)} failed"),
        };

    private static (string Count, string Note) ArenaMatchesValue(ArenaUpdateResult? result) =>
        result is null ? (Failed, "") : (Count(result.Matches.NewArenaMatchCount), "");

    private static (string Count, string Note) ArenaValue(
        ArenaLadderExportResult? result,
        ArenaBracket bracket
    ) =>
        result?.Brackets.FirstOrDefault(export => export.Bracket == bracket) switch
        {
            null => (Failed, ""),
            { PreviousGamesPlayed: 0 } export => (
                Count(export.GamesPlayed),
                "first export this season"
            ),
            var export => (Count(export.GamesPlayed - export.PreviousGamesPlayed), ""),
        };

    private static string Difficulties(IReadOnlyList<RaidLog> logs) =>
        string.Join(
            ", ",
            RaidCatalog
                .Difficulties.Select(difficulty =>
                    (
                        difficulty.ShortName,
                        Count: logs.Count(log => log.DifficultyId == difficulty.Id)
                    )
                )
                .Where(difficulty => difficulty.Count > 0)
                .Select(difficulty => $"{difficulty.ShortName} {Count(difficulty.Count)}")
        );

    private static string Line(string label, (string Count, string Note) value) =>
        $"{label, -LabelWidth}{value.Count, ValueWidth}"
        + (value.Note.Length > 0 ? $"  ({value.Note})" : "");

    private static string Count(int value) => value.ToString("N0", CultureInfo.InvariantCulture);
}
