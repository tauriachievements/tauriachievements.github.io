using System.Collections.Concurrent;
using Tauri.Core.Infrastructure;

namespace RaidLogExporter;

public sealed record RaidLogExportResult(
    RaidDataset Dataset,
    int PreviousLogCount,
    int ReadLogCount,
    IReadOnlyList<RaidLogKey> SkippedLogs,
    string OutputDirectory,
    int TalentSpecCount,
    RaidTooltipLookup? TalentTooltips,
    IReadOnlyList<RaidLog> NewLogs,
    RaidTraitLookup Traits
);

public sealed record RaidTooltipLookup(int SpellCount, int WrittenCount, int LookedUpCount);

public sealed class RaidLogExportService(
    string outputDirectory,
    ITauriApiClient apiClient,
    IRaidItemSource itemSource,
    IRaidTalentSource talentSource,
    IRaidSpellTooltipSource tooltipSource,
    PlayerGuildDirectory guildDirectory,
    InvalidRaidLogs invalidLogs,
    TimeProvider? timeProvider = null,
    TextWriter? progress = null,
    TimeSpan? traitRetryPause = null
)
{
    private const double MaxShrinkFraction = 0.02;

    private const int MaxParallelItems = 8;
    private const int MaxParallelTooltips = 4;

    private readonly TextWriter _progress = progress ?? Console.Out;
    private readonly RaidLogReader _reader = new(apiClient, progress);
    private readonly RaidGuildResolver _guildResolver = new(apiClient, guildDirectory, progress);
    private readonly RaidTraitReader _traitReader = new(
        apiClient,
        progress ?? Console.Out,
        traitRetryPause ?? TimeSpan.FromSeconds(15)
    );
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    public async Task<RaidLogExportResult> ExportAsync(
        RaidLogExporterOptions options,
        CancellationToken cancellationToken
    )
    {
        var rankings = await _reader.ReadRankingsAsync(options.Realms, cancellationToken);
        if (rankings.Failures.Count > 0)
        {
            throw new InvalidOperationException(
                "Could not read every encounter ranking, nothing was written:"
                    + Environment.NewLine
                    + string.Join(Environment.NewLine, rankings.Failures)
            );
        }
        var scannedAt = _timeProvider.GetUtcNow();

        var previous = RaidLogFileReader.Read(outputDirectory);
        var cached =
            options.Full || previous.OutOfDate ? PreviousRaidExport.Empty.Logs : previous.Logs;
        var toRead = rankings.Logs.Where(log => !cached.ContainsKey(log.Key)).ToList();

        if (previous.OutOfDate)
        {
            _progress.WriteLine("The files are in an older format: reading every log again.");
        }

        if (toRead.Count > 0)
        {
            _progress.WriteLine($"Reading {toRead.Count} new logs...");
        }

        var details = await _reader.ReadLogsAsync(toRead, cancellationToken);
        if (details.Failures.Count > 0)
        {
            throw new InvalidOperationException(
                $"Could not read {details.Failures.Count} logs, nothing was written:"
                    + Environment.NewLine
                    + string.Join(Environment.NewLine, details.Failures.Take(20))
            );
        }

        var fetched = details.Logs.ToDictionary(log => log.Key);
        var logs = await _guildResolver.ResolveAsync(
            [
                .. rankings
                    .Logs.Select(listed =>
                        cached.TryGetValue(listed.Key, out var known)
                            ? known
                            : fetched.GetValueOrDefault(listed.Key)
                    )
                    .OfType<RaidLog>(),
            ],
            cancellationToken
        );

        if (
            !options.AllowShrink
            && previous.LogCount > 0
            && logs.Count < previous.LogCount * (1 - MaxShrinkFraction)
        )
        {
            throw new InvalidOperationException(
                $"The rankings shrank from {previous.LogCount} to {logs.Count} kills, "
                    + "so the API probably answered only in part. Nothing was written. "
                    + "Run again later, or pass --allow-shrink if the drop is real."
            );
        }

        var traits = await _traitReader.ReadAsync(
            logs.Where(log => fetched.ContainsKey(log.Key) && !previous.Logs.ContainsKey(log.Key))
                .SelectMany(log => log.Members),
            cancellationToken
        );
        logs = [.. logs.Select(log => WithTraits(log, fetched, previous.Logs, traits))];

        var items = await LoadItemsAsync(logs, previous.Items, cancellationToken);
        var dataset = RaidLogDatasetBuilder.Build(logs, items, guildDirectory, invalidLogs);

        var talents = await talentSource.LoadAsync(cancellationToken);
        (IReadOnlyList<RaidSpellTooltip> Tooltips, RaidTooltipLookup Lookup)? tooltips = talents
            is null
            ? null
            : await LoadTooltipsAsync(
                talents,
                options.Full
                    ? new Dictionary<int, RaidSpellTooltip>()
                    : RaidLogFileReader.ReadTalentTooltips(outputDirectory),
                cancellationToken
            );

        await RaidLogFileWriter.WriteAsync(
            outputDirectory,
            dataset,
            scannedAt,
            ScanChanges(previous, dataset),
            talents,
            tooltips?.Tooltips,
            cancellationToken
        );
        return new RaidLogExportResult(
            dataset,
            previous.LogCount,
            toRead.Count,
            details.Mismatched,
            outputDirectory,
            talents?.Count ?? 0,
            tooltips?.Lookup,
            [.. dataset.Logs.Where(log => !previous.Logs.ContainsKey(log.Key))],
            traits.Lookup
        );
    }

    private static RaidLog WithTraits(
        RaidLog log,
        IReadOnlyDictionary<RaidLogKey, RaidLog> fetched,
        IReadOnlyDictionary<RaidLogKey, RaidLog> previous,
        RaidTraits traits
    )
    {
        if (!fetched.ContainsKey(log.Key))
        {
            return log;
        }

        if (previous.TryGetValue(log.Key, out var earlier))
        {
            var stored = earlier.Members.ToDictionary(
                member => (member.Realm, member.Name),
                member => member.Traits
            );
            return log with
            {
                Members =
                [
                    .. log.Members.Select(member =>
                        member with
                        {
                            Traits = stored.GetValueOrDefault((member.Realm, member.Name)),
                        }
                    ),
                ],
            };
        }

        return log with
        {
            Members =
            [
                .. log.Members.Select(member =>
                    member with
                    {
                        Traits = traits.BySpec.TryGetValue(
                            new RaidTraitKey(member.Realm, member.Name, member.SpecId),
                            out var count
                        )
                            ? count
                            : null,
                    }
                ),
            ],
        };
    }

    private async Task<(
        IReadOnlyList<RaidSpellTooltip> Tooltips,
        RaidTooltipLookup Lookup
    )> LoadTooltipsAsync(
        IReadOnlyList<RaidSpecTalents> talents,
        IReadOnlyDictionary<int, RaidSpellTooltip> known,
        CancellationToken cancellationToken
    )
    {
        var spellIds = talents
            .SelectMany(spec => spec.Tiers)
            .SelectMany(tier => tier)
            .OfType<RaidTalent>()
            .Select(talent => talent.SpellId)
            .Distinct()
            .Order()
            .ToList();
        var missing = spellIds.Where(id => !known.ContainsKey(id)).ToList();
        var loaded = new ConcurrentDictionary<int, RaidSpellTooltip>();

        await Parallel.ForEachAsync(
            missing,
            new ParallelOptions
            {
                MaxDegreeOfParallelism = MaxParallelTooltips,
                CancellationToken = cancellationToken,
            },
            async (id, token) =>
            {
                if (await tooltipSource.LoadAsync(id, token) is { } tooltip)
                {
                    loaded[id] = tooltip;
                }
            }
        );

        var tooltips = spellIds
            .Select(id => known.GetValueOrDefault(id) ?? loaded.GetValueOrDefault(id))
            .OfType<RaidSpellTooltip>()
            .ToList();
        return (tooltips, new RaidTooltipLookup(spellIds.Count, tooltips.Count, missing.Count));
    }

    private static RaidScanChanges? ScanChanges(PreviousRaidExport previous, RaidDataset dataset)
    {
        if (previous.GeneratedAt is not { } previousGeneratedAt || previous.Logs.Count == 0)
        {
            return null;
        }

        var added = dataset
            .Logs.Where(log => !previous.Logs.ContainsKey(log.Key))
            .Select(log => log.Key)
            .ToList();
        return added.Count > 0 ? new RaidScanChanges(previousGeneratedAt, added) : previous.Changes;
    }

    private async Task<IReadOnlyDictionary<int, RaidItem>> LoadItemsAsync(
        IReadOnlyList<RaidLog> logs,
        IReadOnlyDictionary<int, RaidItem> known,
        CancellationToken cancellationToken
    )
    {
        var items = new Dictionary<int, RaidItem>(known);
        var missing = logs.SelectMany(log => log.Items)
            .Distinct()
            .Where(id => !items.ContainsKey(id))
            .Order()
            .ToList();
        var loaded = new ConcurrentBag<RaidItem>();

        await Parallel.ForEachAsync(
            missing,
            new ParallelOptions
            {
                MaxDegreeOfParallelism = MaxParallelItems,
                CancellationToken = cancellationToken,
            },
            async (id, token) =>
            {
                if (await itemSource.LoadAsync(id, token) is { } item)
                {
                    loaded.Add(item);
                }
            }
        );

        foreach (var item in loaded)
        {
            items[item.Id] = item;
        }

        return items;
    }
}
