namespace MythicPlusExporter;

public sealed class MythicPlusRestoredRuns
{
    private const string Realm = "WoD";
    private const string Name = "Hookers";
    private const int GroupSize = 5;

    private sealed record Spec(int Id, string Name, string Role);

    private sealed record RestoredRuns(
        string Dungeon,
        Spec Spec,
        IReadOnlyList<long> CompletedAtUnix
    );

    private static readonly Spec Arms = new(71, "Arms", "dps");
    private static readonly Spec Fury = new(72, "Fury", "dps");

    private static readonly RestoredRuns[] Restored =
    [
        new("arc", Arms, [1_789_570_024, 1_789_673_066]),
        new("arc", Fury, [1_791_393_988, 1_791_718_783]),
        new(
            "brh",
            Arms,
            [1_789_910_940, 1_790_192_225, 1_790_364_179, 1_791_485_802, 1_796_149_239]
        ),
        new(
            "brh",
            Fury,
            [
                1_789_765_463,
                1_790_356_437,
                1_790_447_340,
                1_790_609_814,
                1_791_042_692,
                1_791_491_646,
                1_791_720_154,
                1_796_151_019,
            ]
        ),
        new("cos", Arms, [1_789_907_422, 1_790_011_877, 1_791_481_118]),
        new(
            "cos",
            Fury,
            [1_790_361_497, 1_790_427_096, 1_790_865_668, 1_791_400_955, 1_796_146_782]
        ),
        new("dht", Arms, [1_789_917_124, 1_790_007_903, 1_790_186_631, 1_790_188_613]),
        new(
            "dht",
            Fury,
            [
                1_789_829_302,
                1_790_195_112,
                1_790_707_759,
                1_791_479_367,
                1_791_488_733,
                1_791_490_129,
                1_791_627_804,
            ]
        ),
        new("eoa", Arms, [1_789_744_330, 1_789_745_763]),
        new(
            "eoa",
            Fury,
            [
                1_790_024_713,
                1_790_359_202,
                1_790_423_278,
                1_791_046_894,
                1_791_487_374,
                1_791_556_957,
                1_791_721_715,
            ]
        ),
        new("hov", Arms, [1_789_572_076, 1_789_660_300, 1_790_262_758, 1_791_484_264]),
        new("hov", Fury, [1_789_925_650]),
        new("mos", Arms, [1_789_574_613, 1_791_396_647, 1_791_482_195]),
        new(
            "mos",
            Fury,
            [
                1_789_751_042,
                1_789_752_559,
                1_789_766_691,
                1_789_831_713,
                1_791_386_924,
                1_791_397_830,
                1_791_553_808,
                1_791_555_240,
            ]
        ),
        new("nl", Arms, [1_789_927_893, 1_790_090_643, 1_791_629_376]),
        new(
            "nl",
            Fury,
            [1_789_747_714, 1_791_039_753, 1_791_044_908, 1_791_390_815, 1_796_147_682]
        ),
        new(
            "votw",
            Arms,
            [
                1_789_656_580,
                1_789_665_008,
                1_789_905_415,
                1_789_931_420,
                1_790_088_913,
                1_790_182_482,
                1_790_184_230,
                1_790_259_739,
            ]
        ),
        new(
            "votw",
            Fury,
            [
                1_789_763_603,
                1_790_023_062,
                1_790_264_657,
                1_790_266_794,
                1_791_388_587,
                1_791_659_742,
            ]
        ),
    ];

    private static readonly Dictionary<(string Dungeon, long CompletedAt), Spec> SpecByRun =
        Restored
            .SelectMany(runs =>
                runs.CompletedAtUnix.Select(completedAt => (runs.Dungeon, completedAt, runs.Spec))
            )
            .ToDictionary(run => (run.Dungeon, run.completedAt), run => run.Spec);

    private readonly ChallengeMember? _newest;

    private MythicPlusRestoredRuns(ChallengeMember? newest) => _newest = newest;

    public static MythicPlusRestoredRuns From(IEnumerable<ChallengeRun> runs) =>
        new(
            runs.Where(run => run.Members.Any(IsRestored))
                .MaxBy(run => run.CompletedAt)
                ?.Members.First(IsRestored)
        );

    public ChallengeRun Apply(string dungeonSlug, ChallengeRun run) =>
        _newest is not null
        && run.Members.Count < GroupSize
        && SpecByRun.TryGetValue((dungeonSlug, run.CompletedAt), out var spec)
        && !run.Members.Any(IsRestored)
            ? run with
            {
                Members =
                [
                    .. run.Members,
                    _newest with
                    {
                        SpecId = spec.Id,
                        SpecName = spec.Name,
                        Role = spec.Role,
                    },
                ],
            }
            : run;

    private static bool IsRestored(ChallengeMember member) =>
        member.Realm == Realm && member.Name == Name;
}
