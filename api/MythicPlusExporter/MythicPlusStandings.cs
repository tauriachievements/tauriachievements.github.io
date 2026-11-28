namespace MythicPlusExporter;

public sealed record MythicPlusStanding(
    string Name,
    string Realm,
    double Score,
    long TimeMilliseconds,
    double? ScoreChange = null,
    long? TimeChangeMilliseconds = null
);

public static class MythicPlusStandings
{
    public static IReadOnlyList<MythicPlusStanding> Build(MythicPlusDataset dataset)
    {
        var playerIndexes = dataset
            .Players.Select((player, index) => (player, index))
            .ToDictionary(entry => (entry.player.Realm, entry.player.Name), entry => entry.index);
        var best = new BestRuns(dataset.Players.Count);

        foreach (var dungeon in dataset.Dungeons)
        {
            var weeks = MythicPlusWeeks.Of(
                dungeon
                    .Runs.Select(scored =>
                        (
                            scored.Run.CompletedAt,
                            (IReadOnlyList<int>)
                                scored.Run.Affixes.Select(affix => affix.Id).ToList()
                        )
                    )
                    .ToList()
            );
            best.StartDungeon();
            for (var position = 0; position < dungeon.Runs.Count; position++)
            {
                var scored = dungeon.Runs[position];
                if (!scored.IsValid)
                {
                    continue;
                }

                foreach (var member in scored.Run.Members)
                {
                    best.Add(
                        playerIndexes[(member.Realm, member.Name)],
                        weeks[position],
                        scored.Score,
                        scored.Run.ClearTimeMilliseconds
                    );
                }
            }
            best.EndDungeon();
        }

        return Totals(
            dataset.Players.Select(player => (player.Realm, player.Name)).ToList(),
            best.Scores,
            best.Times
        );
    }

    internal static IReadOnlyList<MythicPlusStanding> Totals(
        IReadOnlyList<(string Realm, string Name)> players,
        IReadOnlyList<double> scores,
        IReadOnlyList<long> times
    ) =>
        players
            .Select(
                (player, index) =>
                    new MythicPlusStanding(
                        player.Name,
                        player.Realm,
                        RoundScore(scores[index]),
                        times[index]
                    )
            )
            .ToList();

    public static IReadOnlyList<MythicPlusStanding> Compare(
        IReadOnlyList<MythicPlusStanding> current,
        IReadOnlyDictionary<(string Realm, string Name), MythicPlusStanding> previous
    ) =>
        current
            .Select(standing =>
            {
                if (!previous.TryGetValue((standing.Realm, standing.Name), out var old))
                {
                    return standing;
                }

                return standing with
                {
                    ScoreChange = RoundScore(standing.Score - old.Score),
                    TimeChangeMilliseconds = standing.TimeMilliseconds - old.TimeMilliseconds,
                };
            })
            .ToList();

    public static IReadOnlyList<MythicPlusStanding> Departed(
        IReadOnlyList<MythicPlusStanding> current,
        IReadOnlyDictionary<(string Realm, string Name), MythicPlusStanding> previous
    )
    {
        var present = current.Select(standing => (standing.Realm, standing.Name)).ToHashSet();
        return previous.Values.Where(old => !present.Contains((old.Realm, old.Name))).ToList();
    }

    internal static double RoundScore(double score)
    {
        var rounded = Math.Round(score, 1, MidpointRounding.AwayFromZero);
        return rounded == 0 ? 0 : rounded;
    }

    internal sealed class BestRuns(int playerCount)
    {
        private static readonly MythicPlusWeek[] Weeks = Enum.GetValues<MythicPlusWeek>();

        private readonly double[,] _dungeonScores = new double[Weeks.Length, playerCount];
        private readonly long[,] _dungeonTimes = new long[Weeks.Length, playerCount];
        private readonly bool[,] _played = new bool[Weeks.Length, playerCount];
        private readonly long[] _pointTenths = new long[playerCount];

        public IReadOnlyList<double> Scores => _pointTenths.Select(tenths => tenths / 10d).ToList();
        public long[] Times { get; } = new long[playerCount];

        public void StartDungeon() => Array.Clear(_played);

        public void Add(
            int playerIndex,
            MythicPlusWeek week,
            double score,
            long clearTimeMilliseconds
        )
        {
            var slot = (int)week;
            if (
                !_played[slot, playerIndex]
                || score > _dungeonScores[slot, playerIndex]
                || (
                    score == _dungeonScores[slot, playerIndex]
                    && clearTimeMilliseconds < _dungeonTimes[slot, playerIndex]
                )
            )
            {
                _played[slot, playerIndex] = true;
                _dungeonScores[slot, playerIndex] = score;
                _dungeonTimes[slot, playerIndex] = clearTimeMilliseconds;
            }
        }

        public void EndDungeon()
        {
            for (var playerIndex = 0; playerIndex < _pointTenths.Length; playerIndex++)
            {
                foreach (var week in Weeks)
                {
                    var slot = (int)week;
                    if (_played[slot, playerIndex])
                    {
                        _pointTenths[playerIndex] += MythicPlusScore.PointTenths(
                            _dungeonScores[slot, playerIndex]
                        );
                        Times[playerIndex] += _dungeonTimes[slot, playerIndex];
                    }
                }
            }
        }
    }
}
