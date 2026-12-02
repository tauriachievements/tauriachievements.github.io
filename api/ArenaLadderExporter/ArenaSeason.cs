namespace ArenaLadderExporter;

public sealed record ArenaBracket(string Name, int TeamSize, string FileName);

public static class ArenaSeason
{
    public const string LadderRealm = "[EN] Evermoon";

    public static readonly DateTimeOffset Start = new(2026, 9, 16, 0, 0, 0, TimeSpan.FromHours(2));

    public static readonly IReadOnlyList<ArenaBracket> ArenaBrackets =
    [
        new("2v2", 2, "arena-ladder-2v2.json"),
        new("3v3", 3, "arena-ladder-3v3.json"),
    ];

    public static readonly ArenaBracket RatedBgBracket = new(
        "rated-bg",
        10,
        "rated-bg-ladder.json"
    );

    public static readonly IReadOnlyList<ArenaBracket> Brackets =
    [
        .. ArenaBrackets,
        RatedBgBracket,
    ];
}
