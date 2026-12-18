using System.Globalization;

namespace Tauri.Core.Shared;

public static class ArenaSeason
{
    public static readonly DateTimeOffset Start = new(2026, 9, 16, 0, 0, 0, TimeSpan.FromHours(2));

    public static string StartText => FormatStart(Start);

    public static string FormatStart(DateTimeOffset seasonStart) =>
        seasonStart.ToString("yyyy-MM-dd'T'HH:mm:sszzz", CultureInfo.InvariantCulture);
}
