using System.Net;
using System.Net.Sockets;
using System.Text;
using Tauri.Core.Configuration;
using Tauri.Core.Infrastructure;

namespace Tauri.Core.Tests;

public sealed class TauriApiClientTests
{
    private const string CharacterNotFound =
        """{"success":false,"errorcode":6,"errorstring":"character not found"}""";
    private const string GuildNotFound =
        """{"success":false,"errorcode":13,"errorstring":"guild not found"}""";

    [Fact]
    public async Task FetchResponseElementAsync_PrintsNothingForTheErrorTheCallerExpects()
    {
        var (result, printed) = await FetchAsync(
            CharacterNotFound,
            TauriApiResponseResult.CharacterNotFoundErrorCode
        );

        Assert.False(result.Succeeded);
        Assert.Equal(TauriApiResponseResult.CharacterNotFoundErrorCode, result.ApiErrorCode);
        Assert.Equal("", printed);
    }

    [Fact]
    public async Task FetchResponseElementAsync_PrintsAnErrorTheCallerDoesNotExpect()
    {
        var (_, printed) = await FetchAsync(
            GuildNotFound,
            TauriApiResponseResult.CharacterNotFoundErrorCode
        );

        Assert.Contains("Skipping a test request", printed);
        Assert.Contains("error 13: guild not found", printed);
    }

    [Fact]
    public async Task FetchResponseElementAsync_PrintsEveryErrorWhenTheCallerExpectsNone()
    {
        var (_, printed) = await FetchAsync(CharacterNotFound, null);

        Assert.Contains("Skipping a test request", printed);
        Assert.Contains("error 6: character not found", printed);
    }

    private static async Task<(TauriApiResponseResult Result, string Printed)> FetchAsync(
        string errorBody,
        int? expectedErrorCode
    )
    {
        using var listener = new HttpListener();
        var url = $"http://localhost:{FreePort()}/";
        listener.Prefixes.Add(url);
        listener.Start();
        var answer = AnswerOnceAsync(listener, errorBody);
        using var client = new TauriApiClient(
            new TauriApiOptions
            {
                BaseUrl = url,
                ApiKey = "key",
                Secret = "secret",
                MaxRetryAttempts = 1,
            }
        );
        ITauriApiClient api = client;
        var originalError = Console.Error;
        using var error = new StringWriter();
        Console.SetError(error);
        try
        {
            var result = expectedErrorCode is { } code
                ? await api.FetchResponseElementAsync(
                    "endpoint",
                    new { },
                    "a test request",
                    code,
                    CancellationToken.None
                )
                : await api.FetchResponseElementAsync(
                    "endpoint",
                    new { },
                    "a test request",
                    CancellationToken.None
                );
            await answer;
            return (result, error.ToString());
        }
        finally
        {
            Console.SetError(originalError);
        }
    }

    private static async Task AnswerOnceAsync(HttpListener listener, string errorBody)
    {
        var context = await listener.GetContextAsync();
        context.Response.StatusCode = (int)HttpStatusCode.BadRequest;
        await context.Response.OutputStream.WriteAsync(Encoding.UTF8.GetBytes(errorBody));
        context.Response.Close();
    }

    private static int FreePort()
    {
        using var probe = new TcpListener(IPAddress.Loopback, 0);
        probe.Start();
        return ((IPEndPoint)probe.LocalEndpoint).Port;
    }
}
