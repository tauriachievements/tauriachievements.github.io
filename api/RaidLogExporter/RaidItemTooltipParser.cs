using System.Globalization;
using System.Text.RegularExpressions;

namespace RaidLogExporter;

public static partial class RaidItemTooltipParser
{
    public static RaidItemTooltip? Parse(string html, int itemId)
    {
        var itemLevel = ItemLevel().Match(html);
        if (!itemLevel.Success)
        {
            return null;
        }

        var stats = LineEnd()
            .Split(RatingNote().Replace(html, ""))
            .Select(TauriShootText.ToText)
            .Where(line => KeptStat().IsMatch(line))
            .Select(line => StatChoice().Replace(line, "$1"));
        var effects = Effect()
            .Matches(html)
            .Select(effect => CleanEffect(TauriShootText.ToText(effect.Groups[1].Value)));
        var flavour = Flavour()
            .Matches(html)
            .Select(text => TauriShootText.ToText(text.Groups[1].Value));

        return new RaidItemTooltip(
            itemId,
            int.Parse(itemLevel.Groups[1].Value, CultureInfo.InvariantCulture),
            [.. stats],
            string.Join('\n', effects.Concat(flavour).Where(text => text.Length > 0))
        );
    }

    public static string CleanEffect(string text)
    {
        var trigger = Trigger().Match(text).Value;
        var cleaned = UnresolvedInterval().Replace(text[trigger.Length..], "");
        cleaned = ZeroStat().Replace(cleaned, "");
        cleaned = ZeroShare().Replace(cleaned, "");
        cleaned = ZeroIncrease().Replace(cleaned, "");

        var sentences = SentenceBreak()
            .Split(cleaned.Trim())
            .Select(TauriShootText.CleanDescription)
            .Where(sentence => sentence.Length > 0)
            .ToList();
        return sentences.Count > 0 ? trigger + string.Join(' ', sentences) : "";
    }

    [GeneratedRegex(@"Item Level (\d+)")]
    private static partial Regex ItemLevel();

    [GeneratedRegex(@"<br\s*/?>|</?table[^>]*>|</td>|</th>", RegexOptions.IgnoreCase)]
    private static partial Regex LineEnd();

    [GeneratedRegex("<small>.*?</small>", RegexOptions.Singleline)]
    private static partial Regex RatingNote();

    [GeneratedRegex(@"^(?:\+?\d+ [A-Z\[].*|Classes: .+|Requires [A-Z].+ \(\d+\))$")]
    private static partial Regex KeptStat();

    [GeneratedRegex(@"\[([^\]]+)\]")]
    private static partial Regex StatChoice();

    [GeneratedRegex(
        """<span class="q\d">((?:Use|Equip|Chance on hit):.*?)</span>""",
        RegexOptions.Singleline
    )]
    private static partial Regex Effect();

    [GeneratedRegex("""<span class="q">(".*?")</span>""", RegexOptions.Singleline)]
    private static partial Regex Flavour();

    [GeneratedRegex("^(?:Use|Equip|Chance on hit): ")]
    private static partial Regex Trigger();

    [GeneratedRegex(@"(?<!once) ?\b[Ee]very (?:\$\{[^}]*\}[\d.]*|\d+ sec\d+) sec\b")]
    private static partial Regex UnresolvedInterval();

    [GeneratedRegex(@"\b(?:up to )?(?<![\d.,])0 (?=[A-Z][a-z]|additional )")]
    private static partial Regex ZeroStat();

    [GeneratedRegex(@"(?<![\d.,])0% of (?=damage )")]
    private static partial Regex ZeroShare();

    [GeneratedRegex(" by 0(?=[.,](?: |$))")]
    private static partial Regex ZeroIncrease();

    [GeneratedRegex(@"(?<=[.!?])\s+(?=[A-Z])")]
    private static partial Regex SentenceBreak();
}
