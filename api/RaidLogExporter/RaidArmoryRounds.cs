using System.Collections.Concurrent;

namespace RaidLogExporter;

public sealed record RaidArmoryLookup(int CharacterCount, IReadOnlyList<string> Failures)
{
    public static readonly RaidArmoryLookup None = new(0, []);
}

public sealed class RaidArmoryRounds(TextWriter progress, TimeSpan retryPause)
{
    public const int RetryRounds = 3;

    private const int MaxParallelCharacters = 8;

    public async Task<RaidArmoryLookup> RunAsync<T>(
        string task,
        IReadOnlyList<T> characters,
        Func<T, string> label,
        Func<T, CancellationToken, Task<string?>> read,
        CancellationToken cancellationToken
    )
    {
        if (characters.Count == 0)
        {
            return RaidArmoryLookup.None;
        }

        progress.WriteLine($"{task} {characters.Count} characters...");
        var failures = await ReadRoundAsync(characters, read, cancellationToken);
        for (var round = 1; round <= RetryRounds && failures.Count > 0; round++)
        {
            progress.WriteLine(
                $"  {task} {failures.Count} characters again (round {round} of {RetryRounds})..."
            );
            await Task.Delay(retryPause, cancellationToken);
            failures = await ReadRoundAsync(
                [.. failures.Select(failure => failure.Character)],
                read,
                cancellationToken
            );
        }

        return new RaidArmoryLookup(
            characters.Count,
            [
                .. failures
                    .Select(failure => $"{label(failure.Character)}: {failure.Message}")
                    .Order(StringComparer.Ordinal),
            ]
        );
    }

    private static async Task<IReadOnlyList<(T Character, string Message)>> ReadRoundAsync<T>(
        IReadOnlyList<T> characters,
        Func<T, CancellationToken, Task<string?>> read,
        CancellationToken cancellationToken
    )
    {
        var failures = new ConcurrentBag<(T, string)>();
        await Parallel.ForEachAsync(
            characters,
            new ParallelOptions
            {
                MaxDegreeOfParallelism = MaxParallelCharacters,
                CancellationToken = cancellationToken,
            },
            async (character, token) =>
            {
                if (await read(character, token) is { } failure)
                {
                    failures.Add((character, failure));
                }
            }
        );

        return [.. failures];
    }
}
