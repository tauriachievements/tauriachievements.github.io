using System.Collections.Concurrent;
using Tauri.Core.Helpers;
using Tauri.Core.Infrastructure;

namespace RaidLogExporter;

public readonly record struct RaidTraitKey(string Realm, string Name, int SpecId);

public sealed record RaidTraitLookup(int CharacterCount, IReadOnlyList<string> Failures)
{
    public static readonly RaidTraitLookup None = new(0, []);
}

public sealed record RaidTraits(
    IReadOnlyDictionary<RaidTraitKey, int> BySpec,
    RaidTraitLookup Lookup
);

public sealed class RaidTraitReader(
    ITauriApiClient apiClient,
    TextWriter progress,
    TimeSpan retryPause
)
{
    public const int RetryRounds = 3;

    private const string ArtifactEndpoint = "character-artifact";
    private const int MaxParallelCharacters = 8;

    public async Task<RaidTraits> ReadAsync(
        IEnumerable<RaidLogMember> members,
        CancellationToken cancellationToken
    )
    {
        var characters = members
            .GroupBy(member => (member.Realm, member.Name))
            .Select(group => new TraitCharacter(
                group.Key.Realm,
                group.Key.Name,
                [.. group.Select(member => member.SpecId).Distinct()]
            ))
            .OrderBy(character => character.Realm, StringComparer.Ordinal)
            .ThenBy(character => character.Name, StringComparer.Ordinal)
            .ToList();
        var traits = new ConcurrentDictionary<RaidTraitKey, int>();
        if (characters.Count == 0)
        {
            return new RaidTraits(traits, RaidTraitLookup.None);
        }

        progress.WriteLine($"Reading the traits of {characters.Count} characters...");
        var failures = await ReadRoundAsync(characters, traits, cancellationToken);
        for (var round = 1; round <= RetryRounds && failures.Count > 0; round++)
        {
            progress.WriteLine(
                $"  Reading the traits of {failures.Count} characters again (round {round} of {RetryRounds})..."
            );
            await Task.Delay(retryPause, cancellationToken);
            failures = await ReadRoundAsync(
                [.. failures.Select(failure => failure.Character)],
                traits,
                cancellationToken
            );
        }

        if (failures.Count > 0)
        {
            progress.WriteLine(
                $"  Could not read the traits of {failures.Count} characters; their kills show none."
            );
        }

        return new RaidTraits(
            traits,
            new RaidTraitLookup(
                characters.Count,
                [
                    .. failures
                        .Select(failure =>
                            $"{failure.Character.Name} ({failure.Character.Realm}): {failure.Message}"
                        )
                        .Order(StringComparer.Ordinal),
                ]
            )
        );
    }

    private async Task<List<(TraitCharacter Character, string Message)>> ReadRoundAsync(
        IReadOnlyList<TraitCharacter> characters,
        ConcurrentDictionary<RaidTraitKey, int> traits,
        CancellationToken cancellationToken
    )
    {
        var failures = new ConcurrentBag<(TraitCharacter, string)>();
        await Parallel.ForEachAsync(
            characters,
            new ParallelOptions
            {
                MaxDegreeOfParallelism = MaxParallelCharacters,
                CancellationToken = cancellationToken,
            },
            async (character, token) =>
            {
                if (await ReadCharacterAsync(character, traits, token) is { } failure)
                {
                    failures.Add((character, failure));
                }
            }
        );

        return [.. failures];
    }

    private async Task<string?> ReadCharacterAsync(
        TraitCharacter character,
        ConcurrentDictionary<RaidTraitKey, int> traits,
        CancellationToken cancellationToken
    )
    {
        if (!CharacterHelpers.TryResolveRealm(character.Realm, out var apiRealm, out _))
        {
            return null;
        }

        var result = await apiClient.FetchResponseElementAsync(
            ArtifactEndpoint,
            new { r = apiRealm, n = character.Name },
            $"character artifact for '{character.Name}' on {character.Realm}",
            cancellationToken
        );
        if (!result.Succeeded || result.ResponseElement is not { } response)
        {
            return result.ApiErrorCode == TauriApiResponseResult.CharacterNotFoundErrorCode
                ? null
                : result.FailureMessage ?? "the API sent no character";
        }

        if (CharacterArtifactReader.Read(response) is not { } artifacts)
        {
            return null;
        }

        foreach (var specId in character.SpecIds)
        {
            var specName = RaidCatalog.SpecName(specId);
            var weapon = artifacts.Weapons.FirstOrDefault(weapon =>
                string.Equals(weapon.Specialization, specName, StringComparison.OrdinalIgnoreCase)
            );
            if (weapon is not null)
            {
                traits[new RaidTraitKey(character.Realm, character.Name, specId)] = weapon.Traits;
            }
        }

        return null;
    }

    private sealed record TraitCharacter(string Realm, string Name, IReadOnlyList<int> SpecIds);
}
