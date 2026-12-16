using RaidLogExporter;

namespace QuickUpdate;

public sealed record QuickUpdateOptions(RaidLogExporterOptions? RaidLogsOnly)
{
    public const string RaidLogsFlag = "--raid-logs";

    public const string UsageText =
        "QuickUpdate takes no arguments, or --raid-logs followed by RaidLogExporter's --realm, --full or --allow-shrink.";

    public static bool TryParse(
        string[] args,
        out QuickUpdateOptions? options,
        out string? errorMessage
    )
    {
        options = null;
        errorMessage = null;

        if (args.Length == 0)
        {
            options = new QuickUpdateOptions(RaidLogsOnly: null);
            return true;
        }

        if (args[0] != RaidLogsFlag)
        {
            errorMessage = UsageText;
            return false;
        }

        if (
            !RaidLogExporterOptions.TryParse(
                args[1..],
                out var raidLogs,
                out var raidLogsError,
                out _
            )
        )
        {
            errorMessage = raidLogsError is null ? UsageText : $"{raidLogsError} {UsageText}";
            return false;
        }

        options = new QuickUpdateOptions(raidLogs);
        return true;
    }
}
