namespace MythicPlusExporter;

public enum MythicPlusWeek
{
    Fortified,
    Tyrannical,
}

public static class MythicPlusWeeks
{
    private const int FortifiedAffixId = 10;
    private const int TyrannicalAffixId = 9;
    private const int FullAffixCount = 3;

    public static IReadOnlyList<MythicPlusWeek> Of(
        IReadOnlyList<(long CompletedAt, IReadOnlyList<int> AffixIds)> runs
    )
    {
        var weeks = AffixWeeks(runs);
        return runs.Select(run =>
                WeekOf(run.AffixIds)
                ?? WeekOf(weeks.LastOrDefault(week => run.CompletedAt >= week.Since).AffixIds)
                ?? MythicPlusWeek.Fortified
            )
            .ToList();
    }

    private static List<(IReadOnlyList<int> AffixIds, long Since)> AffixWeeks(
        IReadOnlyList<(long CompletedAt, IReadOnlyList<int> AffixIds)> runs
    )
    {
        var segments = new List<(IReadOnlyList<int> AffixIds, long First)>();
        foreach (
            var run in runs.Where(run => run.AffixIds.Count == FullAffixCount)
                .OrderBy(run => run.CompletedAt)
        )
        {
            if (segments.Count == 0 || !segments[^1].AffixIds.SequenceEqual(run.AffixIds))
            {
                segments.Add((run.AffixIds, run.CompletedAt));
            }
        }

        return segments
            .Select(
                (segment, index) =>
                {
                    if (index == 0)
                    {
                        return (segment.AffixIds, Since: 0L);
                    }

                    var lastOther = segments[index - 1].First;
                    foreach (var run in runs)
                    {
                        if (
                            run.CompletedAt < segment.First
                            && run.CompletedAt > lastOther
                            && Contradicts(run.AffixIds, segment.AffixIds)
                        )
                        {
                            lastOther = run.CompletedAt;
                        }
                    }
                    return (segment.AffixIds, Since: lastOther + 1);
                }
            )
            .ToList();
    }

    private static bool Contradicts(IReadOnlyList<int> affixIds, IReadOnlyList<int> week) =>
        affixIds.Where((id, slot) => slot >= week.Count || id != week[slot]).Any();

    private static MythicPlusWeek? WeekOf(IReadOnlyList<int>? affixIds) =>
        affixIds is null ? null
        : affixIds.Contains(FortifiedAffixId) ? MythicPlusWeek.Fortified
        : affixIds.Contains(TyrannicalAffixId) ? MythicPlusWeek.Tyrannical
        : null;
}
