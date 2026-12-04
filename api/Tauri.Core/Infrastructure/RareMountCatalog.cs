using System.Globalization;
using Tauri.Core.Models;

namespace Tauri.Core.Infrastructure;

public static class RareMountCatalog
{
    public static IReadOnlyList<RareMountDefinition> Load(string path)
    {
        if (!File.Exists(path))
        {
            throw new FileNotFoundException($"Could not find rare mount list: {path}", path);
        }

        var mounts = new List<RareMountDefinition>();
        var itemIds = new HashSet<int>();
        var spellIds = new HashSet<int>();

        foreach (var rawLine in File.ReadLines(path))
        {
            var line = rawLine.Trim();
            if (line.Length == 0)
            {
                continue;
            }

            var mount = ParseLine(line, rawLine);
            if (!itemIds.Add(mount.ItemId) || !spellIds.Add(mount.SpellId))
            {
                throw new FormatException(
                    $"Rare mount line '{rawLine}' repeats an item id or spell id listed earlier."
                );
            }

            mounts.Add(mount);
        }

        return mounts;
    }

    private static RareMountDefinition ParseLine(string line, string rawLine)
    {
        var spellSeparator = line.LastIndexOf('-');
        var itemSeparator = spellSeparator > 0 ? line.LastIndexOf('-', spellSeparator - 1) : -1;
        if (
            itemSeparator <= 0
            || !TryParseId(line[(spellSeparator + 1)..], out var spellId)
            || !TryParseId(line[(itemSeparator + 1)..spellSeparator], out var itemId)
        )
        {
            throw new FormatException(
                $"Invalid rare mount line: '{rawLine}'. Expected 'Name - ItemId - SpellId'."
            );
        }

        var name = line[..itemSeparator].Trim();
        if (name.Length == 0)
        {
            throw new FormatException($"Rare mount line '{rawLine}' has no name.");
        }

        return new RareMountDefinition(itemId, spellId, name);
    }

    private static bool TryParseId(string text, out int id) =>
        int.TryParse(text.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out id)
        && id > 0;
}
