using System.Collections.Concurrent;
using Tauri.Core.Helpers;
using Tauri.Core.Infrastructure;

namespace RaidLogExporter;

public readonly record struct RaidTraitKey(string Realm, string Name, int SpecId);

public sealed record RaidTraits(
    IReadOnlyDictionary<RaidTraitKey, int> BySpec,
    RaidArmoryLookup Lookup
);

public sealed class RaidTraitReader(
    ITauriApiClient apiClient,
    TextWriter progress,
    TimeSpan retryPause
)
{
    private const string ArtifactEndpoint = "character-artifact";

    private readonly TextWriter _progress = progress;
    private readonly RaidArmoryRounds _rounds = new(progress, retryPause);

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
        var lookup = await _rounds.RunAsync(
            "Reading the traits of",
            characters,
            character => $"{character.Name} ({character.Realm})",
            (character, token) => ReadCharacterAsync(character, traits, token),
            cancellationToken
        );
        if (lookup.Failures.Count > 0)
        {
            _progress.WriteLine(
                $"  Could not read the traits of {lookup.Failures.Count} characters; their kills show none."
            );
        }

        return new RaidTraits(traits, lookup);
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
