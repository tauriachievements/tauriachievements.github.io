namespace ArenaLadderExporter;

public sealed record ArenaLadderExporterOptions(bool AllowShrink, bool IncludeRatedBg = false)
{
    public static string UsageText =>
        """
            ArenaLadderExporter - exports the rated arena ladders and optional Rated BG ladder.

            Usage:
              dotnet run --project ArenaLadderExporter
              dotnet run --project ArenaLadderExporter -- --allow-shrink
              dotnet run --project ArenaLadderExporter -- --include-rated-bg

            Writes spa/src/arena-ladder-2v2.json and spa/src/arena-ladder-3v3.json.
            --include-rated-bg also writes spa/src/rated-bg-ladder.json.
            The ladder is shared by Evermoon, Tauri and WoD, so one request per bracket reads all three.

            Options:
              --allow-shrink   Publish even if the ladder holds fewer games than last time,
                               e.g. after a season reset.
              --include-rated-bg
                               Also export the 10v10 Rated BG ladder.
              --help           Show this help text.
            """;

    public static bool TryParse(
        string[] args,
        out ArenaLadderExporterOptions? options,
        out string? errorMessage,
        out bool showHelp
    )
    {
        options = null;
        errorMessage = null;
        showHelp = false;

        var allowShrink = false;
        var includeRatedBg = false;

        foreach (var argument in args)
        {
            switch (argument)
            {
                case "--help":
                case "-h":
                case "/?":
                    showHelp = true;
                    return false;

                case "--allow-shrink":
                    allowShrink = true;
                    break;

                case "--include-rated-bg":
                    includeRatedBg = true;
                    break;

                default:
                    errorMessage = argument.StartsWith("--", StringComparison.Ordinal)
                        ? $"Unknown option: {argument}"
                        : $"Unknown argument: {argument}";
                    return false;
            }
        }

        options = new ArenaLadderExporterOptions(allowShrink, includeRatedBg);
        return true;
    }
}
