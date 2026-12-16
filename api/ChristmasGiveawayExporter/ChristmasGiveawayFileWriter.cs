using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using Tauri.Core.Infrastructure;

namespace ChristmasGiveawayExporter;

public static class ChristmasGiveawayFileWriter
{
    public const int FormatVersion = 1;

    private static readonly JsonWriterOptions WriterOptions = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static Task WriteAsync(
        string path,
        IReadOnlyList<GiveawayEntry> entries,
        DateTimeOffset generatedAt,
        CancellationToken cancellationToken
    ) =>
        AtomicFile.WriteAsync(
            path,
            (stream, token) => WriteEntriesAsync(stream, entries, generatedAt, token),
            cancellationToken
        );

    private static async Task WriteEntriesAsync(
        Stream stream,
        IReadOnlyList<GiveawayEntry> entries,
        DateTimeOffset generatedAt,
        CancellationToken cancellationToken
    )
    {
        await using var writer = new Utf8JsonWriter(stream, WriterOptions);
        var line = new JsonLineWriter(WriterOptions);

        writer.WriteStartObject();
        writer.WriteNumber("version", FormatVersion);
        writer.WriteString(
            "generatedAt",
            generatedAt.UtcDateTime.ToString(
                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                CultureInfo.InvariantCulture
            )
        );
        writer.WriteStartArray("characters");
        foreach (var entry in entries)
        {
            line.WriteTo(writer, item => WriteEntry(item, entry));
        }
        writer.WriteEndArray();
        writer.WriteEndObject();
        await writer.FlushAsync(cancellationToken);
    }

    private static void WriteEntry(Utf8JsonWriter item, GiveawayEntry entry)
    {
        item.WriteStartObject();
        item.WriteString("name", entry.Name);
        item.WriteString("realm", entry.Realm);
        if (!entry.Found)
        {
            item.WriteBoolean("notFound", true);
            item.WriteEndObject();
            return;
        }

        item.WriteNumber("class", entry.Class);
        item.WriteNumber("race", entry.Race);
        item.WriteNumber("gender", entry.Gender);
        item.WriteString("guild", entry.Guild);
        item.WriteNumber("achievementPoints", entry.AchievementPoints);
        item.WriteNumber("honorableKills", entry.HonorableKills);
        if (entry.TwosRating is { } rating)
        {
            item.WriteNumber("rating2v2", rating);
        }
        item.WriteEndObject();
    }
}
