using MythicPlusExporter;

namespace AchievementLadder.Tests;

public sealed class MythicPlusTransfersTests
{
    private const string Evermoon = "Evermoon";
    private const string Tauri = "Tauri";
    private const string Placeholder = "M#2497475";
    private const string Monikanenje = "Mónikanénje";
    private const long BeforeTheMove = 1_796_000_000;

    [Fact]
    public void Apply_GivesThePlaceholdersRunsToTheCharacterAsItsNewestRunNamesIt()
    {
        var teammate = Member("Ally", Evermoon, "Lawmen");
        var old = Run(BeforeTheMove, Member(Placeholder, Evermoon, "", race: 1), teammate);
        var transfers = MythicPlusTransfers.From([
            old,
            Run(BeforeTheMove + 100, Member(Monikanenje, Tauri, "Raiders", race: 24)),
            Run(BeforeTheMove + 200, Member(Monikanenje, Tauri, "Outlaws", race: 25)),
        ]);

        var moved = transfers.Apply(old);

        ChallengeMember[] expected = [Member(Monikanenje, Tauri, "Outlaws", race: 25), teammate];
        Assert.Equal(expected, moved.Members);
        Assert.Equal(
            (old.KeyLevel, old.ClearTimeMilliseconds, old.CompletedAt),
            (moved.KeyLevel, moved.ClearTimeMilliseconds, moved.CompletedAt)
        );
    }

    [Fact]
    public void Apply_KeepsThePlaceholdersGuildUntilTheCharacterPlaysOnItsNewRealm()
    {
        var old = Run(BeforeTheMove, Member(Placeholder, Evermoon, "", race: 1));

        var moved = MythicPlusTransfers.From([old]).Apply(old);

        Assert.Equal([Member(Monikanenje, Tauri, "", race: 1)], moved.Members);
    }

    [Theory]
    [InlineData(Placeholder, Tauri)]
    [InlineData("M#2124685", Evermoon)]
    [InlineData(Monikanenje, Evermoon)]
    [InlineData(Monikanenje, Tauri)]
    public void Apply_KeepsEveryOtherCharacter(string name, string realm)
    {
        var run = Run(BeforeTheMove, Member(name, realm, "", race: 1));

        Assert.Equal(run.Members, MythicPlusTransfers.From([run]).Apply(run).Members);
    }

    private static ChallengeRun Run(long completedAt, params ChallengeMember[] members) =>
        new(18, 1_700_000, completedAt, [], members);

    private static ChallengeMember Member(string name, string realm, string guild, int race = 1) =>
        new(name, realm, guild, 10, race, 1, 269, "Windwalker", "dps");
}
