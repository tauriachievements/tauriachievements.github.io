using System.Collections.Concurrent;
using System.Text.Json;
using Tauri.Core.Helpers;
using Tauri.Core.Infrastructure;

namespace RaidLogExporter;

public sealed record RaidMemberRealms(IReadOnlyList<RaidLog> Logs, RaidArmoryLookup Lookup);

public sealed class RaidMemberRealmResolver(
    ITauriApiClient apiClient,
    TextWriter progress,
    TimeSpan retryPause
)
{
    private const string ArtifactEndpoint = "character-artifact";

    private readonly TextWriter _progress = progress;
    private readonly RaidArmoryRounds _rounds = new(progress, retryPause);

    public async Task<RaidMemberRealms> ResolveAsync(
        IReadOnlyList<RaidLog> logs,
        CancellationToken cancellationToken
    )
    {
        var characters = logs.Where(HasUncertainRealms)
            .SelectMany(log => log.Members)
            .Where(member => member.UnlinkedGuid > 0)
            .Select(member => new UnlinkedCharacter(member.Name, member.UnlinkedGuid))
            .Distinct()
            .OrderBy(character => character.Name, StringComparer.Ordinal)
            .ThenBy(character => character.Guid)
            .ToList();
        var onWoD = new ConcurrentDictionary<UnlinkedCharacter, bool>();
        var lookup = await _rounds.RunAsync(
            "Checking the realm of",
            characters,
            character => character.Name,
            (character, token) => CheckAsync(character, onWoD, token),
            cancellationToken
        );
        if (lookup.Failures.Count > 0)
        {
            _progress.WriteLine(
                $"  Could not check the realm of {lookup.Failures.Count} characters; they count as Evermoon's."
            );
        }

        return new RaidMemberRealms(
            [.. logs.Select(log => HasUncertainRealms(log) ? WithRealms(log, onWoD) : log)],
            lookup
        );
    }

    private static bool HasUncertainRealms(RaidLog log) => log.Key.Realm == RaidCatalog.Tauri;

    private static RaidLog WithRealms(
        RaidLog log,
        ConcurrentDictionary<UnlinkedCharacter, bool> onWoD
    ) =>
        log with
        {
            Members =
            [
                .. log.Members.Select(member =>
                    onWoD.ContainsKey(new UnlinkedCharacter(member.Name, member.UnlinkedGuid))
                        ? member with
                        {
                            Realm = RaidCatalog.WoD,
                        }
                        : member
                ),
            ],
        };

    private async Task<string?> CheckAsync(
        UnlinkedCharacter character,
        ConcurrentDictionary<UnlinkedCharacter, bool> onWoD,
        CancellationToken cancellationToken
    )
    {
        if (!CharacterHelpers.TryResolveRealm(RaidCatalog.WoD, out var apiRealm, out _))
        {
            return null;
        }

        var result = await apiClient.FetchResponseElementAsync(
            ArtifactEndpoint,
            new { r = apiRealm, n = character.Name },
            $"realm of '{character.Name}' on {RaidCatalog.WoD}",
            TauriApiResponseResult.CharacterNotFoundErrorCode,
            cancellationToken
        );
        if (!result.Succeeded || result.ResponseElement is not { } response)
        {
            return result.ApiErrorCode == TauriApiResponseResult.CharacterNotFoundErrorCode
                ? null
                : result.FailureMessage ?? "the API sent no character";
        }

        if (
            response.ValueKind == JsonValueKind.Object
            && response.TryGetProperty("guid", out var guid)
            && guid.ValueKind == JsonValueKind.Number
            && guid.TryGetInt64(out var foundGuid)
            && foundGuid == character.Guid
        )
        {
            onWoD[character] = true;
        }

        return null;
    }

    private sealed record UnlinkedCharacter(string Name, long Guid);
}
