namespace Tauri.Core.Models;

public sealed record RareMountDefinition(int ItemId, int SpellId, string Name)
{
    public RareItemDefinition ToItem() => new(ItemId, Name);
}
