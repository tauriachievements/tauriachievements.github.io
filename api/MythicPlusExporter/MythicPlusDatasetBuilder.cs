namespace MythicPlusExporter;

public sealed record ScoredRun(
    ChallengeRun Run,
    double Score,
    string? InvalidReason = null,
    MythicPlusGuild? Guild = null
)
{
    public bool IsValid => InvalidReason is null;
}

public sealed record MythicPlusDungeon(
    ChallengeMap Map,
    DungeonInfo Info,
    IReadOnlyList<ScoredRun> Runs
)
{
    public double BestScore => Runs.FirstOrDefault(run => run.IsValid)?.Score ?? 0;

    public int ValidRunCount => Runs.Count(run => run.IsValid);

    public int InvalidRunCount => Runs.Count - ValidRunCount;
}

public sealed record MythicPlusPlayer(
    string Name,
    string Realm,
    string Guild,
    int ClassId,
    int Race,
    int Gender
);

public sealed record MythicPlusSpec(int ClassId, string Name, string Role);

public sealed record MythicPlusDataset(
    string DataUrlPrefix,
    IReadOnlyList<MythicPlusDungeon> Dungeons,
    IReadOnlyList<ChallengeAffix> Affixes,
    IReadOnlyList<MythicPlusSpec> Specs,
    IReadOnlyList<MythicPlusPlayer> Players,
    IReadOnlyList<MythicPlusGuild> Guilds,
    int DuplicateRunCount
)
{
    public int RunCount => Dungeons.Sum(dungeon => dungeon.Runs.Count);

    public int InvalidRunCount => Dungeons.Sum(dungeon => dungeon.InvalidRunCount);
}

public static class MythicPlusDatasetBuilder
{
    public static MythicPlusDataset Build(
        ChallengeIndex index,
        IReadOnlyDictionary<int, IReadOnlyList<ChallengeRun>> runsByChallengeId
    )
    {
        var unique = new List<(ChallengeMap Map, DungeonInfo Info, List<ChallengeRun> Runs)>();
        var duplicateRunCount = 0;
        var transfers = MythicPlusTransfers.From(runsByChallengeId.Values.SelectMany(runs => runs));
        var restored = MythicPlusRestoredRuns.From(
            runsByChallengeId.Values.SelectMany(runs => runs)
        );

        foreach (var map in index.Maps)
        {
            if (!runsByChallengeId.TryGetValue(map.ChallengeId, out var runs) || runs.Count == 0)
            {
                continue;
            }

            var info = MythicPlusCatalog.GetDungeon(map.ChallengeId, map.Name);
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var kept = new List<ChallengeRun>(runs.Count);
            foreach (
                var run in runs.Select(transfers.Apply)
                    .Select(MythicPlusRenames.Apply)
                    .Select(run => restored.Apply(info.Slug, run))
                    .Select(run => MythicPlusSpecCorrections.Apply(info.Slug, run))
            )
            {
                if (seen.Add(RunKey(run)))
                {
                    kept.Add(run);
                }
                else
                {
                    duplicateRunCount++;
                }
            }

            unique.Add((map, info, kept));
        }

        var guildsByCredit = MythicPlusGuilds.Resolve(unique.SelectMany(dungeon => dungeon.Runs));
        var dungeons = unique
            .Select(dungeon =>
            {
                var ranked = dungeon
                    .Runs.Select(run => new ScoredRun(
                        run,
                        MythicPlusScore.Calculate(
                            run.KeyLevel,
                            run.ClearTimeMilliseconds,
                            dungeon.Map.TimerSeconds
                        ),
                        MythicPlusInvalidRuns.ReasonFor(dungeon.Info.Slug, run),
                        run.Guild is { } guild ? guildsByCredit[guild] : null
                    ))
                    .ToList();
                ranked.Sort(CompareRanked);
                return new MythicPlusDungeon(dungeon.Map, dungeon.Info, ranked);
            })
            .ToList();

        var members = dungeons
            .SelectMany(dungeon => dungeon.Runs)
            .SelectMany(scored => scored.Run.Members)
            .ToList();

        var players = members
            .DistinctBy(member => (member.Realm, member.Name))
            .Select(member => new MythicPlusPlayer(
                member.Name,
                member.Realm,
                member.Guild,
                member.ClassId,
                member.Race,
                member.Gender
            ))
            .OrderBy(player => player.Realm, StringComparer.Ordinal)
            .ThenBy(player => player.Name, StringComparer.Ordinal)
            .ToList();

        var specs = members
            .Select(member => new MythicPlusSpec(member.ClassId, member.SpecName, member.Role))
            .Distinct()
            .OrderBy(spec => spec.ClassId)
            .ThenBy(spec => spec.Name, StringComparer.Ordinal)
            .ThenBy(spec => spec.Role, StringComparer.Ordinal)
            .ToList();

        var affixes = dungeons
            .SelectMany(dungeon => dungeon.Runs)
            .SelectMany(scored => scored.Run.Affixes)
            .DistinctBy(affix => affix.Id)
            .OrderBy(affix => affix.Level)
            .ThenBy(affix => affix.Id)
            .ToList();

        var guilds = guildsByCredit
            .Values.Distinct()
            .OrderBy(guild => guild.Realm, StringComparer.Ordinal)
            .ThenBy(guild => guild.Name, StringComparer.Ordinal)
            .ToList();

        return new MythicPlusDataset(
            index.DataUrlPrefix,
            dungeons,
            affixes,
            specs,
            players,
            guilds,
            duplicateRunCount
        );
    }

    private static int CompareRanked(ScoredRun left, ScoredRun right)
    {
        var byScore = right.Score.CompareTo(left.Score);
        if (byScore != 0)
        {
            return byScore;
        }

        var byClearTime = left.Run.ClearTimeMilliseconds.CompareTo(right.Run.ClearTimeMilliseconds);
        if (byClearTime != 0)
        {
            return byClearTime;
        }

        var byCompletion = left.Run.CompletedAt.CompareTo(right.Run.CompletedAt);
        return byCompletion != 0
            ? byCompletion
            : string.CompareOrdinal(RunKey(left.Run), RunKey(right.Run));
    }

    private static string RunKey(ChallengeRun run) =>
        string.Join(
            '|',
            run.KeyLevel,
            run.ClearTimeMilliseconds,
            run.CompletedAt,
            string.Join(
                ',',
                run.Members.Select(member => $"{member.Name}@{member.Realm}")
                    .Order(StringComparer.Ordinal)
            )
        );
}
