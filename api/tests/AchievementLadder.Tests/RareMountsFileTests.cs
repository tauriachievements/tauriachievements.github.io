using AchievementLadder.Services;
using Tauri.Core.Models;

namespace AchievementLadder.Tests;

public sealed class RareMountsFileTests : IDisposable
{
    private static readonly DateTimeOffset Tonight = new(2026, 12, 5, 2, 46, 0, TimeSpan.Zero);
    private static readonly RareItemDefinition IvoryRaptor = new(
        13317,
        "Whistle of the Ivory Raptor"
    );
    private static readonly RareItemDefinition Palomino = new(12354, "Palomino Bridle");

    private readonly string _directory = Path.Combine(
        Path.GetTempPath(),
        $"rare-mounts-tests-{Guid.NewGuid():N}"
    );

    private string FilePath => Path.Combine(_directory, RareMountsFile.FileName);

    [Fact]
    public async Task WriteAsync_ThenReadAsync_GivesTheSameOwners()
    {
        var export = Sample();

        await RareMountsFile.WriteAsync(FilePath, export, CancellationToken.None);
        var read = await RareMountsFile.ReadAsync(FilePath, CancellationToken.None);

        Assert.NotNull(read);
        Assert.Equal(RareMountsFile.FormatVersion, read.Version);
        Assert.Equal(Tonight, read.GeneratedAt);
        Assert.Equal(export.Items, read.Items);
        Assert.Equal(2, read.Characters.Count);
        Assert.Equal(
            export.Characters[0] with
            {
                Items = [],
            },
            read.Characters[0] with
            {
                Items = [],
            }
        );
        Assert.Equal([IvoryRaptor, Palomino], read.Characters[0].Items);
    }

    [Fact]
    public async Task WriteAsync_PutsEachMountAndCharacterOnItsOwnLine()
    {
        await RareMountsFile.WriteAsync(FilePath, Sample(), CancellationToken.None);
        var content = await File.ReadAllTextAsync(FilePath, CancellationToken.None);

        Assert.DoesNotContain('\r', content);
        var lines = content.Split('\n');
        Assert.Equal(
            [
                "{\"version\":1,\"generatedAt\":\"2026-12-05T02:46:00+00:00\",\"items\":[",
                "{\"id\":13317,\"name\":\"Whistle of the Ivory Raptor\"},",
                "{\"id\":12354,\"name\":\"Palomino Bridle\"}],\"characters\":[",
                "{\"name\":\"Рилд\",\"realm\":\"Evermoon\",\"race\":2,\"gender\":0,\"class\":3,\"guild\":\"Hunter's Lodge\",\"items\":[{\"id\":13317,\"name\":\"Whistle of the Ivory Raptor\"},{\"id\":12354,\"name\":\"Palomino Bridle\"}]},",
                "{\"name\":\"Larahh\",\"realm\":\"Tauri\",\"race\":4,\"gender\":1,\"class\":11,\"guild\":\"Outlaws\",\"items\":[{\"id\":12354,\"name\":\"Palomino Bridle\"}]}]}",
            ],
            lines
        );
    }

    [Fact]
    public async Task ReadAsync_MissingFile_ReturnsNull()
    {
        Assert.Null(await RareMountsFile.ReadAsync(FilePath, CancellationToken.None));
    }

    [Fact]
    public async Task ReadAsync_AnotherVersion_ReturnsNull()
    {
        Directory.CreateDirectory(_directory);
        await File.WriteAllTextAsync(
            FilePath,
            """{"version":2,"generatedAt":"2026-12-05T02:46:00+00:00","items":[],"characters":[]}""",
            CancellationToken.None
        );

        Assert.Null(await RareMountsFile.ReadAsync(FilePath, CancellationToken.None));
    }

    [Fact]
    public async Task ReadAsync_UnreadableFile_ReturnsNull()
    {
        Directory.CreateDirectory(_directory);
        await File.WriteAllTextAsync(FilePath, "{\"version\":1,", CancellationToken.None);

        Assert.Null(await RareMountsFile.ReadAsync(FilePath, CancellationToken.None));
    }

    private static RareMountExport Sample() =>
        new(
            RareMountsFile.FormatVersion,
            Tonight,
            [IvoryRaptor, Palomino],
            [
                new CharacterRareItemEntry(
                    "Рилд",
                    "Evermoon",
                    2,
                    0,
                    3,
                    "Hunter's Lodge",
                    [IvoryRaptor, Palomino]
                ),
                new CharacterRareItemEntry("Larahh", "Tauri", 4, 1, 11, "Outlaws", [Palomino]),
            ]
        );

    public void Dispose()
    {
        if (Directory.Exists(_directory))
        {
            Directory.Delete(_directory, recursive: true);
        }
    }
}
