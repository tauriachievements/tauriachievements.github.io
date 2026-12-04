using System.Text.Encodings.Web;
using System.Text.Json;
using Tauri.Core.Infrastructure;
using Tauri.Core.Models;

namespace AchievementLadder.Services;

public sealed record RareMountExport(
    int Version,
    DateTimeOffset GeneratedAt,
    IReadOnlyList<RareItemDefinition> Items,
    IReadOnlyList<CharacterRareItemEntry> Characters
);

public static class RareMountsFile
{
    public const string FileName = "RareMounts.json";

    public const int FormatVersion = 1;

    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private static readonly JsonWriterOptions WriterOptions = new()
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static async Task<RareMountExport?> ReadAsync(
        string path,
        CancellationToken cancellationToken
    )
    {
        if (!File.Exists(path))
        {
            return null;
        }

        try
        {
            await using var stream = File.OpenRead(path);
            var export = await JsonSerializer.DeserializeAsync<RareMountExport>(
                stream,
                SerializerOptions,
                cancellationToken
            );
            return export?.Version == FormatVersion ? export : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public static Task WriteAsync(
        string path,
        RareMountExport export,
        CancellationToken cancellationToken
    ) =>
        AtomicFile.WriteAsync(
            path,
            (stream, token) => WriteExportAsync(stream, export, token),
            cancellationToken
        );

    private static async Task WriteExportAsync(
        Stream stream,
        RareMountExport export,
        CancellationToken cancellationToken
    )
    {
        await using var writer = new Utf8JsonWriter(stream, WriterOptions);
        var line = new JsonLineWriter(WriterOptions);

        writer.WriteStartObject();
        writer.WriteNumber("version", export.Version);
        writer.WriteString("generatedAt", export.GeneratedAt);
        writer.WriteStartArray("items");
        foreach (var item in export.Items)
        {
            line.WriteTo(writer, json => JsonSerializer.Serialize(json, item, SerializerOptions));
        }
        writer.WriteEndArray();
        writer.WriteStartArray("characters");
        foreach (var character in export.Characters)
        {
            line.WriteTo(
                writer,
                json => JsonSerializer.Serialize(json, character, SerializerOptions)
            );
            await JsonLineWriter.FlushIfLargeAsync(writer, cancellationToken);
        }
        writer.WriteEndArray();
        writer.WriteEndObject();
        await writer.FlushAsync(cancellationToken);
    }
}
