using Tauri.Core.Helpers;

namespace ChristmasGiveawayExporter;

public sealed record GiveawayCharacter(string Name, string ApiRealm, string DisplayRealm)
{
    public string Label => $"{Name}-{DisplayRealm}";
}

public static class ChristmasGiveawayList
{
    public const string FileName = "christmas-giveaway.txt";

    public static IReadOnlyList<GiveawayCharacter> Parse(IReadOnlyList<string> lines)
    {
        var characters = new List<GiveawayCharacter>();
        var listed = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var errors = new List<string>();

        for (var index = 0; index < lines.Count; index++)
        {
            var line = lines[index].Trim();
            if (line.Length == 0 || line.StartsWith('#'))
            {
                continue;
            }

            if (ParseCharacter(line) is not { } character)
            {
                errors.Add(
                    $"Line {index + 1}: \"{line}\" isn't Name-Realm with the realm Evermoon, Tauri or WoD."
                );
            }
            else if (!listed.Add(character.Label))
            {
                errors.Add($"Line {index + 1}: {character.Label} is already listed.");
            }
            else
            {
                characters.Add(character);
            }
        }

        if (errors.Count > 0)
        {
            throw new FormatException(string.Join(Environment.NewLine, errors));
        }

        if (characters.Count == 0)
        {
            throw new FormatException("The list names no characters.");
        }

        return characters;
    }

    private static GiveawayCharacter? ParseCharacter(string text)
    {
        var parts = text.Split('-', StringSplitOptions.TrimEntries);
        return
            parts.Length != 2
            || parts[0].Length == 0
            || !CharacterHelpers.TryResolveRealm(parts[1], out var apiRealm, out var displayRealm)
            ? null
            : new GiveawayCharacter(parts[0], apiRealm, displayRealm);
    }
}
