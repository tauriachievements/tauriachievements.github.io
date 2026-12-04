using System.Text.Json;
using Tauri.Core.Models;

namespace Tauri.Core.Infrastructure;

public static class MountCollectionReader
{
    public static bool TryRead(
        JsonElement response,
        IReadOnlyDictionary<int, RareItemDefinition> rareMountsBySpellId,
        out int mountCount,
        out IReadOnlyList<RareItemDefinition> rareMounts
    )
    {
        mountCount = 0;
        rareMounts = [];

        if (
            response.ValueKind != JsonValueKind.Object
            || !response.TryGetProperty("mounts", out var mounts)
            || mounts.ValueKind != JsonValueKind.Array
        )
        {
            return false;
        }

        var spellIds = new HashSet<int>();
        foreach (var mount in mounts.EnumerateArray())
        {
            if (
                mount.ValueKind == JsonValueKind.Object
                && mount.TryGetProperty("spellid", out var spellId)
                && spellId.ValueKind == JsonValueKind.Number
                && spellId.TryGetInt32(out var id)
                && id > 0
            )
            {
                spellIds.Add(id);
            }
        }

        mountCount = spellIds.Count;
        rareMounts = spellIds
            .Where(rareMountsBySpellId.ContainsKey)
            .Select(id => rareMountsBySpellId[id])
            .OrderBy(item => item.Name, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.Id)
            .ToList();
        return true;
    }
}
