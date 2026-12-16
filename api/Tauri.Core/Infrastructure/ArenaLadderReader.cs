namespace Tauri.Core.Infrastructure;

public static class ArenaLadderReader
{
    public const string Endpoint = "arena-ladder";

    public const string LadderRealm = "[EN] Evermoon";

    public static async Task<ArenaLadder> ReadAsync(
        ITauriApiClient apiClient,
        int teamSize,
        string bracketName,
        CancellationToken cancellationToken
    )
    {
        ArgumentNullException.ThrowIfNull(apiClient);

        var result = await apiClient.FetchResponseElementAsync(
            Endpoint,
            new { r = LadderRealm, ts = teamSize },
            $"arena ladder ({bracketName})",
            cancellationToken
        );

        if (!result.Succeeded || result.ResponseElement is not { } response)
        {
            throw new InvalidOperationException(
                $"Could not read the {bracketName} arena ladder, nothing was written: {result.FailureMessage}"
            );
        }

        return ArenaLadderParser.Parse(response);
    }
}
