using MythicPlusExporter;

namespace AchievementLadder.Tests;

public sealed class MythicPlusRestoredRunsTests
{
    private const string Wod = "WoD";
    private const string Hookers = "Hookers";
    private const int Tauren = 6;
    private const int BloodElf = 10;
    private const long CourtOfStarsRun = 1_790_427_096;
    private const long FirstRun = 1_789_570_024;
    private const long AfterTheRaceChange = 1_798_000_000;

    [Theory]
    [InlineData("cos", CourtOfStarsRun, 72, "Fury")]
    [InlineData("arc", FirstRun, 71, "Arms")]
    public void Apply_PutsHookersBackIntoTheRunAsTheNewestRunNamesHim(
        string dungeon,
        long completedAt,
        int specId,
        string specName
    )
    {
        var old = Run(completedAt, Teammates(4));
        var restored = MythicPlusRestoredRuns.From([
            old,
            Run(AfterTheRaceChange + 100, Warrior(Hookers, Wod, "Mythic", Tauren)),
            Run(AfterTheRaceChange, Warrior(Hookers, Wod, "Outlaws", BloodElf)),
        ]);

        var run = restored.Apply(dungeon, old);

        ChallengeMember[] expected =
        [
            .. old.Members,
            new(Hookers, Wod, "Mythic", 1, Tauren, 0, specId, specName, "dps"),
        ];
        Assert.Equal(expected, run.Members);
        Assert.Equal(
            (old.KeyLevel, old.ClearTimeMilliseconds, old.CompletedAt),
            (run.KeyLevel, run.ClearTimeMilliseconds, run.CompletedAt)
        );
    }

    [Theory]
    [InlineData("cos", 1)]
    [InlineData("cos", -1)]
    [InlineData("votw", 0)]
    public void Apply_KeepsEveryOtherRun(string dungeon, int secondsAfter)
    {
        var run = Run(CourtOfStarsRun + secondsAfter, Teammates(4));

        Assert.Same(run, WithHookersPlaying(run).Apply(dungeon, run));
    }

    [Fact]
    public void Apply_KeepsARunTheLeaderboardsNameHookersInAgain()
    {
        var run = Run(CourtOfStarsRun, [.. Teammates(3), Warrior(Hookers, Wod, "Mythic", Tauren)]);

        Assert.Same(run, WithHookersPlaying(run).Apply("cos", run));
    }

    [Fact]
    public void Apply_KeepsAFullGroup()
    {
        var run = Run(CourtOfStarsRun, Teammates(5));

        Assert.Same(run, WithHookersPlaying(run).Apply("cos", run));
    }

    [Theory]
    [InlineData(Hookers, "Evermoon")]
    [InlineData("Hooker", Wod)]
    public void Apply_KeepsTheRunWhileNoRunNamesHookers(string name, string realm)
    {
        var run = Run(CourtOfStarsRun, Teammates(4));
        var restored = MythicPlusRestoredRuns.From([
            run,
            Run(AfterTheRaceChange, Warrior(name, realm, "Mythic", Tauren)),
        ]);

        Assert.Same(run, restored.Apply("cos", run));
    }

    private static MythicPlusRestoredRuns WithHookersPlaying(ChallengeRun run) =>
        MythicPlusRestoredRuns.From([
            run,
            Run(AfterTheRaceChange, Warrior(Hookers, Wod, "Mythic", Tauren)),
        ]);

    private static ChallengeRun Run(long completedAt, params ChallengeMember[] members) =>
        new(15, 1_653_564, completedAt, [], members);

    private static ChallengeMember[] Teammates(int count) =>
        [.. Enumerable.Range(1, count).Select(number => Warrior($"Ally{number}", Wod, "", 1))];

    private static ChallengeMember Warrior(string name, string realm, string guild, int race) =>
        new(name, realm, guild, 1, race, 0, 73, "Protection", "tank");
}
