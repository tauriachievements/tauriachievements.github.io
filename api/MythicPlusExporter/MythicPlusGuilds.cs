namespace MythicPlusExporter;

public sealed record MythicPlusGuild(string Name, string Realm);

public static class MythicPlusGuilds
{
    private sealed record RealmVotes(
        Dictionary<string, int> Members,
        Dictionary<string, int> Groups
    );

    public static IReadOnlyDictionary<ChallengeGuild, MythicPlusGuild> Resolve(
        IEnumerable<ChallengeRun> runs
    )
    {
        var votes = new Dictionary<ChallengeGuild, RealmVotes>();
        foreach (var run in runs)
        {
            if (run.Guild is not { } guild)
            {
                continue;
            }

            if (!votes.TryGetValue(guild, out var tally))
            {
                tally = new RealmVotes(
                    new Dictionary<string, int>(StringComparer.Ordinal),
                    new Dictionary<string, int>(StringComparer.Ordinal)
                );
                votes[guild] = tally;
            }

            foreach (var member in run.Members)
            {
                Count(tally.Groups, member.Realm);
                if (member.Guild == guild.Name)
                {
                    Count(tally.Members, member.Realm);
                }
            }
        }

        return votes.ToDictionary(
            entry => entry.Key,
            entry => new MythicPlusGuild(
                entry.Key.Name,
                MostVoted(entry.Value.Members.Count > 0 ? entry.Value.Members : entry.Value.Groups)
            )
        );
    }

    private static void Count(Dictionary<string, int> votes, string realm) =>
        votes[realm] = votes.GetValueOrDefault(realm) + 1;

    private static string MostVoted(Dictionary<string, int> votes) =>
        votes
            .OrderByDescending(vote => vote.Value)
            .ThenBy(vote => vote.Key, StringComparer.Ordinal)
            .First()
            .Key;
}
