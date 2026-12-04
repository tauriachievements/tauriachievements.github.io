using Tauri.Core.Models;
using Tauri.Core.Shared;

namespace Tauri.Core.Infrastructure;

public static class CharacterScanner
{
    public static async Task<CharacterScanResult> ScanAsync(
        ITauriApiClient apiClient,
        string name,
        string apiRealm,
        string displayRealm,
        IReadOnlyDictionary<int, RareItemDefinition> rareItemsById,
        IReadOnlyDictionary<int, RareItemDefinition> rareMountsBySpellId,
        CharacterScanMode mode,
        CancellationToken cancellationToken
    )
    {
        ArgumentNullException.ThrowIfNull(apiClient);
        ArgumentNullException.ThrowIfNull(rareItemsById);
        ArgumentNullException.ThrowIfNull(rareMountsBySpellId);

        var requestParameters = new { r = apiRealm, n = name };
        var requestLabel = $"{name}-{displayRealm}";

        var responseResult = await apiClient.FetchResponseElementAsync(
            "character-achievements",
            requestParameters,
            requestLabel,
            cancellationToken
        );

        if (!responseResult.Succeeded || responseResult.ResponseElement is not { } response)
        {
            return responseResult.ApiErrorCode == TauriApiResponseResult.CharacterNotFoundErrorCode
                ? CharacterScanResult.NotFound()
                : CharacterScanResult.Failure();
        }

        var achievements = RareAchievementExtractor.ExtractAchievements(
            response,
            RareScanCatalog.DateTrackedAchievementIds
        );
        var player = CharacterResponseMapper.CreatePlayer(
            response,
            achievements,
            name,
            displayRealm
        );
        var rareAchievements = RareAchievementExtractor.ExtractRareAchievements(
            achievements,
            RareScanCatalog.RareAchievementDefinitions,
            RareScanCatalog.RareAchievementDateRequirements
        );

        if (mode == CharacterScanMode.AchievementsOnly)
        {
            return CharacterScanResult.Success(player, rareAchievements, [], []);
        }

        var appearanceResponseResult = await apiClient.FetchResponseElementAsync(
            "character-itemappearances",
            requestParameters,
            requestLabel,
            cancellationToken
        );

        if (
            !appearanceResponseResult.Succeeded
            || appearanceResponseResult.ResponseElement is not { } appearanceResponse
            || !ItemAppearanceCounter.TryCountOwned(appearanceResponse, out var appearanceCount)
            || !ItemAppearanceCounter.TryFindOwned(
                appearanceResponse,
                rareItemsById,
                out var foundRareItems
            )
        )
        {
            return CharacterScanResult.Failure();
        }

        var mountResponseResult = await apiClient.FetchResponseElementAsync(
            "character-mounts",
            requestParameters,
            requestLabel,
            cancellationToken
        );

        if (
            !mountResponseResult.Succeeded
            || mountResponseResult.ResponseElement is not { } mountResponse
            || !MountCollectionReader.TryRead(
                mountResponse,
                rareMountsBySpellId,
                out var mountCount,
                out var foundRareMounts
            )
        )
        {
            return CharacterScanResult.Failure();
        }

        player.AppearanceCount = appearanceCount;
        player.MountCount = mountCount;

        return CharacterScanResult.Success(
            player,
            rareAchievements,
            foundRareItems,
            foundRareMounts
        );
    }
}

public enum CharacterScanMode
{
    Full,

    AchievementsOnly,
}

public readonly record struct CharacterScanResult(
    Player? Player,
    IReadOnlyList<CharacterRareAchievement> RareAchievements,
    IReadOnlyList<RareItemDefinition> RareItems,
    IReadOnlyList<RareItemDefinition> RareMounts,
    bool Succeeded,
    bool CharacterNotFound = false
)
{
    public static CharacterScanResult Success(
        Player player,
        IReadOnlyList<CharacterRareAchievement> rareAchievements,
        IReadOnlyList<RareItemDefinition> rareItems,
        IReadOnlyList<RareItemDefinition> rareMounts
    ) => new(player, rareAchievements, rareItems, rareMounts, true);

    public static CharacterScanResult Failure() => new(null, [], [], [], false);

    public static CharacterScanResult NotFound() => new(null, [], [], [], false, true);
}
