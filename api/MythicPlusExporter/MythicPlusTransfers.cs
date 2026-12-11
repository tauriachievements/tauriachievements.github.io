namespace MythicPlusExporter;

public sealed class MythicPlusTransfers
{
    private sealed record Transfer(string OldRealm, string Placeholder, string Realm, string Name);

    private static readonly Transfer[] Transfers =
    [
        new("Evermoon", "M#2497475", "Tauri", "Mónikanénje"),
        new("Tauri", "M#27485672", "Evermoon", "Olcsojatek"),
    ];

    private readonly Dictionary<Transfer, ChallengeMember> _newest;

    private MythicPlusTransfers(Dictionary<Transfer, ChallengeMember> newest) => _newest = newest;

    public static MythicPlusTransfers From(IEnumerable<ChallengeRun> runs)
    {
        var newest = new Dictionary<Transfer, (long CompletedAt, ChallengeMember Member)>();
        foreach (var run in runs)
        {
            foreach (var member in run.Members)
            {
                var transfer = Array.Find(
                    Transfers,
                    transfer => transfer.Realm == member.Realm && transfer.Name == member.Name
                );
                if (
                    transfer is not null
                    && (
                        !newest.TryGetValue(transfer, out var known)
                        || run.CompletedAt > known.CompletedAt
                    )
                )
                {
                    newest[transfer] = (run.CompletedAt, member);
                }
            }
        }

        return new(newest.ToDictionary(entry => entry.Key, entry => entry.Value.Member));
    }

    public ChallengeRun Apply(ChallengeRun run) =>
        run.Members.Any(member => TransferOf(member) is not null)
            ? run with
            {
                Members = [.. run.Members.Select(Move)],
            }
            : run;

    private ChallengeMember Move(ChallengeMember member)
    {
        if (TransferOf(member) is not { } transfer)
        {
            return member;
        }

        var moved = member with { Name = transfer.Name, Realm = transfer.Realm };
        return _newest.TryGetValue(transfer, out var now)
            ? moved with
            {
                Guild = now.Guild,
                Race = now.Race,
                Gender = now.Gender,
            }
            : moved;
    }

    private static Transfer? TransferOf(ChallengeMember member) =>
        Array.Find(
            Transfers,
            transfer => transfer.OldRealm == member.Realm && transfer.Placeholder == member.Name
        );
}
