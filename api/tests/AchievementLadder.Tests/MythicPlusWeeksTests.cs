using MythicPlusExporter;

namespace AchievementLadder.Tests;

public sealed class MythicPlusWeeksTests
{
    private const MythicPlusWeek F = MythicPlusWeek.Fortified;
    private const MythicPlusWeek T = MythicPlusWeek.Tyrannical;

    private static readonly (long CompletedAt, IReadOnlyList<int> AffixIds)[] Season =
    [
        Key(9, 16, 14, 0, 7, 1, 9),
        Key(9, 22, 23, 0, 7),
        Key(9, 23, 8, 49),
        Key(9, 23, 9, 40, 8, 3, 10),
        Key(9, 29, 20, 0, 8, 3, 10),
        Key(9, 30, 8, 49, 8),
        Key(9, 30, 9, 40, 5, 4, 9),
        Key(10, 5, 19, 59, 5, 4, 9),
    ];

    [Fact]
    public void Of_ReadsTheWeekFromAKeysOwnAffixOrFromTheWeekItWasPlayedIn()
    {
        Assert.Equal([T, T, F, F, F, F, T, T], MythicPlusWeeks.Of(Season));
    }

    [Fact]
    public void Of_DoesNotDependOnTheOrderTheKeysComeIn()
    {
        Assert.Equal(
            [T, T, F, F, F, F, T, T],
            MythicPlusWeeks.Of(Season.Reverse().ToList()).Reverse()
        );
    }

    [Fact]
    public void Of_CountsEveryKeyAsFortifiedWhileNoKeyShowsTheWeek()
    {
        Assert.Equal([F, F], MythicPlusWeeks.Of([Key(9, 16, 14, 0), Key(9, 16, 15, 0, 7, 1)]));
        Assert.Empty(MythicPlusWeeks.Of([]));
    }

    private static (long CompletedAt, IReadOnlyList<int> AffixIds) Key(
        int month,
        int day,
        int hour,
        int minute,
        params int[] affixIds
    ) =>
        (
            new DateTimeOffset(
                2026,
                month,
                day,
                hour,
                minute,
                0,
                TimeSpan.Zero
            ).ToUnixTimeSeconds(),
            affixIds
        );
}
