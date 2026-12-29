using System.Net;
using System.Text.RegularExpressions;

namespace RaidLogExporter;

public static partial class TauriShootText
{
    public static string ToText(string html)
    {
        var text = WebUtility.HtmlDecode(Tag().Replace(LineBreak().Replace(html, "\n"), ""));
        var lines = text.Split('\n').Select(line => Whitespace().Replace(line, " ").Trim());
        return BlankLines().Replace(string.Join('\n', lines), "\n\n").Trim();
    }

    public static string CleanDescription(string text)
    {
        var cleaned = StatAmount().Replace(text, "$1");
        cleaned = ZeroHealAmount().Replace(cleaned, "");
        cleaned = ZeroRating().Replace(cleaned, " ");
        cleaned = SignedReduction().Replace(cleaned, "$1 ");
        return Unresolved().IsMatch(cleaned) ? "" : cleaned;
    }

    [GeneratedRegex(@"<br\s*/?>", RegexOptions.IgnoreCase)]
    private static partial Regex LineBreak();

    [GeneratedRegex("<[^>]*>")]
    private static partial Regex Tag();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    [GeneratedRegex(@"\n{3,}")]
    private static partial Regex BlankLines();

    [GeneratedRegex(@"\b(?:up to )?\d[\d,]*(?:\.\d+)? ((?:[A-Z][a-z]+ )?(?:damage|healing)\b)")]
    private static partial Regex StatAmount();

    [GeneratedRegex(" for 0(?=[.,]| and )")]
    private static partial Regex ZeroHealAmount();

    [GeneratedRegex(" by 0 (?=for )")]
    private static partial Regex ZeroRating();

    [GeneratedRegex(@"\b(by|take|costs?|in|additional) -(?=\d)")]
    private static partial Regex SignedReduction();

    [GeneratedRegex(
        @"\$|(?<![\d.,])0(?![\d.,]*\d)|sec\d|(?<!\d)%|(?<![\d\w])-\d|\d{4,}%|\d\.\d+\.\d|\.\d{4,}"
    )]
    private static partial Regex Unresolved();
}
