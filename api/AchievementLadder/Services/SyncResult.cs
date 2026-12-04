namespace AchievementLadder.Services;

public sealed record SyncResult(
    int PlayerCount,
    int RetryCharacterCount,
    string PlayersCsvPath,
    string RareAchievementsPath,
    string RareItemsPath,
    string RareItemFindingsPath,
    int NewRareItemFindingCount,
    string RareMountsPath,
    int RareMountOwnerCount,
    string LastUpdatedPath,
    string RetryOutputPath
);
