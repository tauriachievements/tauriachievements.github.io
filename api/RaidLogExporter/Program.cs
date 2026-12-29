using Tauri.Core.Configuration;
using Tauri.Core.Infrastructure;

namespace RaidLogExporter;

internal static class Program
{
    public static async Task<int> Main(string[] args)
    {
        if (
            !RaidLogExporterOptions.TryParse(
                args,
                out var options,
                out var errorMessage,
                out var showHelp
            )
        )
        {
            if (!string.IsNullOrWhiteSpace(errorMessage))
            {
                Console.Error.WriteLine(errorMessage);
                Console.Error.WriteLine();
            }

            Console.WriteLine(RaidLogExporterOptions.UsageText);
            return showHelp ? 0 : 1;
        }

        var projectRoot = ProjectPaths.FindProjectRoot(
            AppContext.BaseDirectory,
            "RaidLogExporter.csproj"
        );
        var solutionRoot = ProjectPaths.FindSolutionRoot(projectRoot);
        var settingsPath = ResolveSettingsPath(projectRoot, solutionRoot);

        using var cancellationTokenSource = new CancellationTokenSource();

        Console.CancelKeyPress += (_, eventArgs) =>
        {
            eventArgs.Cancel = true;
            cancellationTokenSource.Cancel();
        };

        try
        {
            var settings = AppSettings.Load(settingsPath);
            using var apiClient = new TauriApiClient(settings.TauriApi);
            using var setup = new RaidLogExportSetup(solutionRoot, apiClient);
            var invalidLogs = setup.InvalidLogs;

            Console.WriteLine(
                $"Reading {RaidCatalog.Name} rankings for {string.Join(", ", options!.Realms)}..."
            );

            var result = await setup.Service.ExportAsync(options, cancellationTokenSource.Token);
            var dataset = result.Dataset;

            Console.WriteLine();
            foreach (var boss in RaidCatalog.Bosses)
            {
                var kills = RaidCatalog.Difficulties.Select(difficulty =>
                    $"{difficulty.ShortName} {dataset.Logs.Count(log => log.EncounterId == boss.EncounterId && log.DifficultyId == difficulty.Id), 4}"
                );
                Console.WriteLine($"{boss.Name, -36} {string.Join("  ", kills)}");
            }

            foreach (var skipped in result.SkippedLogs)
            {
                Console.Error.WriteLine(
                    $"Skipped log {skipped.LogId} ({skipped.Realm}): its details describe another kill."
                );
            }

            Console.WriteLine(
                result.PreviousLogCount == 0
                    ? $"Kills: {dataset.Logs.Count} (first export)"
                    : $"New kills since last export: {dataset.Logs.Count - result.PreviousLogCount}"
            );
            Console.WriteLine($"Logs read from the API: {result.ReadLogCount}");
            Console.WriteLine($"Guilds: {dataset.Guilds.Count}, items: {dataset.Items.Count}");
            Console.WriteLine($"Invalid logs: {dataset.InvalidLogs.Count}");
            foreach (
                var missing in invalidLogs.Keys.Where(key =>
                    !dataset.InvalidLogs.Any(log => log.Key == key)
                )
            )
            {
                Console.Error.WriteLine(
                    $"{InvalidRaidLogs.FileName} lists log {missing.LogId} ({missing.Realm}), which is not among the kills."
                );
            }

            PrintTooltips("Item tooltips", "items", result.ItemTooltips);
            Console.WriteLine(
                result.TalentSpecCount > 0
                    ? $"Talents: {result.TalentSpecCount} specs"
                    : "Talents: TauriShoot could not be read; the last talents.json stays"
            );
            if (result.TalentTooltips is { } tooltips)
            {
                PrintTooltips("Talent tooltips", "spells", tooltips);
            }
            Console.WriteLine(
                $"Realms: checked for {result.Realms.CharacterCount} characters the logs give none for"
            );
            foreach (var failure in result.Realms.Failures)
            {
                Console.Error.WriteLine(
                    $"Could not check the realm of {failure}; they count as Evermoon's until a run with --full."
                );
            }
            Console.WriteLine(
                $"Traits: read for the {result.Traits.CharacterCount} characters of the new kills"
            );
            foreach (var failure in result.Traits.Failures)
            {
                Console.Error.WriteLine(
                    $"Could not read the traits of {failure}; their new kills show none."
                );
            }
            Console.WriteLine($"Output: {result.OutputDirectory}");

            return 0;
        }
        catch (OperationCanceledException)
        {
            Console.Error.WriteLine("Raid log export cancelled.");
            return 1;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"Raid log export failed: {ex.Message}");
            return 1;
        }
    }

    private static void PrintTooltips(string label, string unit, RaidTooltipLookup lookup)
    {
        Console.WriteLine(
            $"{label}: {lookup.WrittenCount} of {lookup.Count} {unit}, "
                + $"{lookup.LookedUpCount} looked up on TauriShoot"
        );
        if (lookup.WrittenCount < lookup.Count)
        {
            Console.Error.WriteLine(
                $"{lookup.Count - lookup.WrittenCount} {label.ToLowerInvariant()} could not be read; they are looked up again next run."
            );
        }
    }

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
            "Could not find appsettings.json in either AchievementLadder or RaidLogExporter.",
            sharedSettingsPath
        );
    }
}
