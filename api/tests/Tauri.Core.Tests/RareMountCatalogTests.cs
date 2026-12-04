using Tauri.Core.Infrastructure;
using Tauri.Core.Models;

namespace Tauri.Core.Tests;

public sealed class RareMountCatalogTests : IDisposable
{
    private readonly DirectoryInfo _directory = Directory.CreateTempSubdirectory();

    private string ListPath => Path.Combine(_directory.FullName, "rare-mounts.txt");

    [Fact]
    public void Load_ReadsNameItemIdAndSpellId_InListOrder()
    {
        File.WriteAllText(
            ListPath,
            "Whistle of the Ivory Raptor - 13317 - 17450\n\nWhite Mechanostrider Mod B - 13326 - 15779\r\n"
        );

        var mounts = RareMountCatalog.Load(ListPath);

        Assert.Equal(
            [
                new RareMountDefinition(13317, 17450, "Whistle of the Ivory Raptor"),
                new RareMountDefinition(13326, 15779, "White Mechanostrider Mod B"),
            ],
            mounts
        );
    }

    [Fact]
    public void Load_KeepsDashesInsideTheName()
    {
        File.WriteAllText(ListPath, "Swift Zulian-Tiger - 19902 - 24252\n");

        Assert.Equal("Swift Zulian-Tiger", Assert.Single(RareMountCatalog.Load(ListPath)).Name);
    }

    [Theory]
    [InlineData("Whistle of the Ivory Raptor - 13317")]
    [InlineData("Whistle of the Ivory Raptor - 13317 - x")]
    [InlineData("Whistle of the Ivory Raptor - 0 - 17450")]
    [InlineData(" - 13317 - 17450")]
    [InlineData("Ivory Raptor - 13317 - 17450\nOther Raptor - 13317 - 16084")]
    [InlineData("Ivory Raptor - 13317 - 17450\nOther Raptor - 8586 - 17450")]
    public void Load_RejectsALineItCannotRead(string content)
    {
        File.WriteAllText(ListPath, content);

        var error = Assert.Throws<FormatException>(() => RareMountCatalog.Load(ListPath));
        Assert.Contains("rare mount", error.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Load_MissingList_Throws()
    {
        Assert.Throws<FileNotFoundException>(() => RareMountCatalog.Load(ListPath));
    }

    [Fact]
    public void ToItem_KeepsTheItemIdAndName()
    {
        var mount = new RareMountDefinition(13317, 17450, "Whistle of the Ivory Raptor");

        Assert.Equal(new RareItemDefinition(13317, "Whistle of the Ivory Raptor"), mount.ToItem());
    }

    public void Dispose() => _directory.Delete(recursive: true);
}
