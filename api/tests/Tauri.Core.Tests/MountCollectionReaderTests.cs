using System.Text.Json;
using Tauri.Core.Infrastructure;
using Tauri.Core.Models;

namespace Tauri.Core.Tests;

public sealed class MountCollectionReaderTests
{
    private static readonly RareItemDefinition IvoryRaptor = new(
        13317,
        "Whistle of the Ivory Raptor"
    );
    private static readonly RareItemDefinition Palomino = new(12354, "Palomino Bridle");
    private static readonly RareItemDefinition TealKodo = new(15293, "Teal Kodo");

    private static readonly IReadOnlyDictionary<int, RareItemDefinition> RareMountsBySpellId =
        new Dictionary<int, RareItemDefinition>
        {
            [17450] = IvoryRaptor,
            [16082] = Palomino,
            [18992] = TealKodo,
        };

    [Fact]
    public void TryRead_CountsEachMountOnce()
    {
        var response = Parse(
            """
            {
              "mounts": [
                { "spellid": 458, "spellname": "Brown Horse", "itementry": 0 },
                { "spellid": 6648, "spellname": "Chestnut Mare", "itementry": 0 },
                { "spellid": 458, "spellname": "Brown Horse", "itementry": 0 }
              ]
            }
            """
        );

        var succeeded = MountCollectionReader.TryRead(
            response,
            RareMountsBySpellId,
            out var mountCount,
            out var rareMounts
        );

        Assert.True(succeeded);
        Assert.Equal(2, mountCount);
        Assert.Empty(rareMounts);
    }

    [Fact]
    public void TryRead_FindsTheWatchedMountsBySpellId_InNameOrder()
    {
        var response = Parse(
            """
            {
              "mounts": [
                { "spellid": 18992, "spellname": "Teal Kodo" },
                { "spellid": 458, "spellname": "Brown Horse" },
                { "spellid": 16082, "spellname": "Palomino" },
                { "spellid": 13317, "spellname": "Item id, not a spell id" }
              ]
            }
            """
        );

        var succeeded = MountCollectionReader.TryRead(
            response,
            RareMountsBySpellId,
            out var mountCount,
            out var rareMounts
        );

        Assert.True(succeeded);
        Assert.Equal(4, mountCount);
        Assert.Equal([Palomino, TealKodo], rareMounts);
    }

    [Fact]
    public void TryRead_NoMounts_CountsZero()
    {
        var succeeded = MountCollectionReader.TryRead(
            Parse("""{ "name": "Fresh", "mounts": [] }"""),
            RareMountsBySpellId,
            out var mountCount,
            out var rareMounts
        );

        Assert.True(succeeded);
        Assert.Equal(0, mountCount);
        Assert.Empty(rareMounts);
    }

    [Theory]
    [InlineData("""{ "name": "No list" }""")]
    [InlineData("""{ "mounts": {} }""")]
    [InlineData("""{ "mounts": null }""")]
    public void TryRead_WithoutAMountList_Fails(string json)
    {
        Assert.False(MountCollectionReader.TryRead(Parse(json), RareMountsBySpellId, out _, out _));
    }

    [Fact]
    public void TryRead_SkipsEntriesWithoutASpellId()
    {
        var succeeded = MountCollectionReader.TryRead(
            Parse(
                """{ "mounts": [{ "spellid": 458 }, { "spellname": "Broken" }, { "spellid": 0 }, "x"] }"""
            ),
            RareMountsBySpellId,
            out var mountCount,
            out _
        );

        Assert.True(succeeded);
        Assert.Equal(1, mountCount);
    }

    private static JsonElement Parse(string json) => JsonDocument.Parse(json).RootElement.Clone();
}
