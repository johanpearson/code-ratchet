// Scores a file's metrics from 10 down to 1, with the npm CLI's formula: each rule that fires adds
// a penalty, and the score is 1 + 9·e^(−total/12), so only a file with no findings scores 10. The
// penalties are tuned for C# in the rules; the curve is the npm CLI's.
namespace CodeRatchet.Analysis;

internal static class Score
{
    /// <summary>Larger means penalties come off closer to one for one before the curve flattens.</summary>
    private const double Saturation = 12;

    public static Scored Of(FileMetrics metrics, bool test = false)
    {
        var findings = metrics.Functions
            .SelectMany(FunctionRules.FindingsFor)
            .Concat(FileRules.FindingsFor(metrics, test))
            .Concat(CopyRules.FindingsFor(metrics, test))
            .OrderBy(f => f.Line)
            .ThenBy(f => f.Rule, StringComparer.Ordinal)
            .ToList();
        var total = findings.Sum(f => f.Penalty);
        return new Scored(Round(1 + 9 * Math.Exp(-total / Saturation)), findings);
    }

    /// <summary>To two decimals, halves up, as JavaScript's Math.round does.</summary>
    public static double Round(double score) => Math.Floor(score * 100 + 0.5) / 100;
}
