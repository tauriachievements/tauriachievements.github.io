using System.Globalization;
using Tauri.Core.Configuration;
using Tauri.Core.Infrastructure;

namespace ChristmasGiveawayExporter;

internal static class Program
{
    private const string UsageText = """
        ChristmasGiveawayExporter - refreshes the characters of the /christmas-giveaway page.

        Usage:
          dotnet run --project ChristmasGiveawayExporter

        Reads AchievementLadder/Data/christmas-giveaway.txt (one Name-Realm per line, kept by
        hand) and writes each character's achievement points, honorable kills and current 2v2
        rating to spa/src/christmas-giveaway.json. The build adds their Mythic+ and raid scores.

        Options:
          --help   Show this help text.
        """;

    public static async Task<int> Main(string[] args)
    {
        if (args.Length > 0)
        {
            var showHelp = args is ["--help"] or ["-h"] or ["/?"];
            if (!showHelp)
            {
                Console.Error.WriteLine($"Unknown argument: {args[0]}");
                Console.Error.WriteLine();
            }

            Console.WriteLine(UsageText);
            return showHelp ? 0 : 1;
        }

        var projectRoot = ProjectPaths.FindProjectRoot(
            AppContext.BaseDirectory,
            "ChristmasGiveawayExporter.csproj"
        );
        var solutionRoot = ProjectPaths.FindSolutionRoot(projectRoot);
        var settingsPath = ResolveSettingsPath(projectRoot, solutionRoot);
        var listPath = Path.Combine(
            solutionRoot,
            "AchievementLadder",
            "Data",
            ChristmasGiveawayList.FileName
        );
        var outputDirectory = ProjectPaths.GetFrontendSrcDirectory(solutionRoot);

        using var cancellationTokenSource = new CancellationTokenSource();
        Console.CancelKeyPress += (_, eventArgs) =>
        {
            eventArgs.Cancel = true;
            cancellationTokenSource.Cancel();
        };

        try
        {
            var characters = ChristmasGiveawayList.Parse(await File.ReadAllLinesAsync(listPath));
            var settings = AppSettings.Load(settingsPath);
            using var apiClient = new TauriApiClient(settings.TauriApi);
            var exporter = new ChristmasGiveawayExportService(outputDirectory, apiClient);

            Console.WriteLine(
                $"Reading {characters.Count} characters from {ChristmasGiveawayList.FileName}..."
            );
            var result = await exporter.ExportAsync(
                characters,
                DateTimeOffset.UtcNow,
                cancellationTokenSource.Token
            );

            Console.WriteLine();
            foreach (var entry in result.Characters)
            {
                Console.WriteLine(Describe(entry));
            }

            Console.WriteLine();
            if (result.NotFound.Count > 0)
            {
                Console.WriteLine(
                    $"The armory doesn't know {string.Join(", ", result.NotFound.Select(entry => $"{entry.Name}-{entry.Realm}"))}: check the name in {ChristmasGiveawayList.FileName}."
                );
            }
            Console.WriteLine($"Wrote {result.Characters.Count} characters to {result.OutputPath}");
            return 0;
        }
        catch (OperationCanceledException)
        {
            Console.Error.WriteLine("Christmas giveaway export cancelled.");
            return 1;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"Christmas giveaway export failed: {ex.Message}");
            return 1;
        }
    }

    private static string Describe(GiveawayEntry entry)
    {
        var label = $"{entry.Name}-{entry.Realm}".PadRight(26);
        if (!entry.Found)
        {
            return $"{label}not found on the armory";
        }

        var rating = entry.TwosRating is { } value ? Number(value) : "-";
        return $"{label}Ach {Number(entry.AchievementPoints), 7}   HK {Number(entry.HonorableKills), 8}   2v2 {rating, 5}";
    }

    private static string Number(int value) => value.ToString("N0", CultureInfo.InvariantCulture);

    private static string ResolveSettingsPath(string projectRoot, string solutionRoot)
    {
        var sharedSettingsPath = Path.Combine(
            solutionRoot,
            "AchievementLadder",
            "appsettings.json"
        );
        if (File.Exists(sharedSettingsPath))
        {
            return sharedSettingsPath;
        }

        var localSettingsPath = Path.Combine(projectRoot, "appsettings.json");
        if (File.Exists(localSettingsPath))
        {
            return localSettingsPath;
        }

        throw new FileNotFoundException(
            "Could not find appsettings.json in either AchievementLadder or ChristmasGiveawayExporter.",
            sharedSettingsPath
        );
    }
}
