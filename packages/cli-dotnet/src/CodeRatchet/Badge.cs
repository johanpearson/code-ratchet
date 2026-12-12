// A shields.io endpoint badge for the codebase score: https://shields.io/badges/endpoint-badge
using System.Globalization;

namespace CodeRatchet;

internal sealed record BadgeJson(int SchemaVersion, string Label, string Message, string Color);

internal static class Badge
{
    // From the lowest score each colour needs; anything below the last is red.
    private static readonly (double Minimum, string Colour)[] Colours =
    [
        (10, "brightgreen"),
        (9.5, "green"),
        (9, "yellowgreen"),
        (8, "yellow"),
        (7, "orange"),
    ];

    /// <summary>The badge for the source files' score, weighted by lines.</summary>
    public static BadgeJson For(CodebaseScore source) =>
        new(1, "code-ratchet", Display(source.Weighted), ColourFor(source.Weighted));

    /// <summary>Rounds down, so 9.996 shows as 9.99 and only a codebase that is all 10 shows 10.</summary>
    public static string Display(double score)
    {
        // The epsilon keeps 9.2, stored as 9.1999…, from showing as 9.19.
        var floored = Math.Floor(score * 100 + 1e-9) / 100;
        return floored >= 10 ? "10" : floored.ToString("0.00", CultureInfo.InvariantCulture);
    }

    private static string ColourFor(double score) =>
        Colours.FirstOrDefault(c => score >= c.Minimum).Colour ?? "red";
}
