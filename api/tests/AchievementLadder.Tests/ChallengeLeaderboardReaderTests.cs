using MythicPlusExporter;
using Tauri.Core.Infrastructure;
using static AchievementLadder.Tests.MythicPlusExportServiceTests;

namespace AchievementLadder.Tests;

public sealed class ChallengeLeaderboardReaderTests
{
    [Fact]
    public async Task ReadLeaderboards_DownloadsOneLeaderboardAtATime()
    {
        var apiClient = new InFlightCountingApiClient(
            new FakeChallengeApiClient(
                IndexJson(),
                new()
                {
                    [(Evermoon, 197)] = LeaderboardJson(),
                    [(Evermoon, 200)] = LeaderboardJson(),
                    [(WoD, 197)] = LeaderboardJson(),
                    [(WoD, 200)] = LeaderboardJson(),
                }
            )
        );
        var reader = new ChallengeLeaderboardReader(apiClient, TextWriter.Null);

        var index = await reader.ReadIndexAsync(Evermoon, CancellationToken.None);
        var leaderboards = await reader.ReadLeaderboardsAsync(
            index,
            [Evermoon, WoD],
            CancellationToken.None
        );

        Assert.Empty(leaderboards.Failures);
        Assert.Equal(1, apiClient.MostInFlight);
    }

    private sealed class InFlightCountingApiClient(ITauriApiClient inner) : ITauriApiClient
    {
        private readonly Lock _lock = new();
        private int _inFlight;

        public int MostInFlight { get; private set; }

        public async Task<TauriApiResponseResult> FetchResponseElementAsync(
            string endpoint,
            object parameters,
            string requestLabel,
            CancellationToken cancellationToken
        )
        {
            lock (_lock)
            {
                _inFlight++;
                MostInFlight = Math.Max(MostInFlight, _inFlight);
            }

            try
            {
                await Task.Delay(TimeSpan.FromMilliseconds(50), cancellationToken);
                return await inner.FetchResponseElementAsync(
                    endpoint,
                    parameters,
                    requestLabel,
                    cancellationToken
                );
            }
            finally
            {
                lock (_lock)
                {
                    _inFlight--;
                }
            }
        }
    }
}
