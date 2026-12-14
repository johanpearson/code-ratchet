// Scores a file's metrics from 10 down to 1, with the npm CLI's formula: each rule that fires adds
// a penalty, and the score is 1 + 9·e^(−total/12), so only a file with no findings scores 10. The
// penalties are tuned for C# in the rules; the curve is the npm CLI's.
namespace CodeRatchet.Analysis;

internal static class Score
{
    /// <summary>Larger means penalties come off closer to one for one before the curve flattens.</summary>
    private const double Saturation = 12;

    /// <summary>A `code-ratchet-ignore` comment that cannot be used; it can't be suppressed itself.</summary>
    public const string InvalidSuppression = "invalid-suppression";

    /// <summary>The rules a `code-ratchet-ignore` comment can name: the npm CLI's, as both report the same rules.</summary>
    public static readonly IReadOnlySet<string> RuleIds = new HashSet<string>(StringComparer.Ordinal)
    {
        "cognitive-complexity", "cyclomatic-complexity", "long-function", "nesting-depth",
        "too-many-parameters", "hub-function", "nested-blocks", "compound-condition",
        "file-complexity", "long-file", "function-count", "hub-file", "unrelated-groups",
        "string-parameters", "primitive-parameters", "duplicate-code", "long-assertion-run",
        "repeated-assertions",
    };

    /// <summary>Rules about the whole file, reported at its first line: only `code-ratchet-ignore-file` can accept them.</summary>
    private static readonly IReadOnlySet<string> FileRuleIds = new HashSet<string>(StringComparer.Ordinal)
    {
        "file-complexity", "long-file", "function-count", "hub-file", "unrelated-groups",
        "string-parameters", "primitive-parameters",
    };

    /// <summary>Why a comment can't name its rules, or null when it can.</summary>
    private static string? RuleProblem(Suppression suppression)
    {
        var unknown = suppression.Rules.Where(rule => !RuleIds.Contains(rule)).ToList();
        if (unknown.Count > 0) return $"names an unknown rule: {string.Join(", ", unknown)}";
        var fileRules = suppression.Rules.Where(FileRuleIds.Contains).ToList();
        return !suppression.WholeFile && fileRules.Count > 0
            ? $"names a rule about the whole file: {string.Join(", ", fileRules)}; use code-ratchet-ignore-file"
            : null;
    }

    /// <summary>`off` is the rules the project turned off for this kind of file: their findings are dropped.</summary>
    public static Scored Of(FileMetrics metrics, bool test = false, IReadOnlyList<string>? off = null)
    {
        var found = metrics.Functions
            .SelectMany(FunctionRules.FindingsFor)
            .Concat(FileRules.FindingsFor(metrics, test))
            .Concat(CopyRules.FindingsFor(metrics, test))
            .Where(finding => off?.Contains(finding.Rule) != true);
        var findings = ApplySuppressions(found, metrics.Suppressions)
            .OrderBy(f => f.Line)
            .ThenBy(f => f.Rule, StringComparer.Ordinal)
            .ToList();
        var total = findings.Where(f => f.Suppressed != true).Sum(f => f.Penalty);
        return new Scored(Round(1 + 9 * Math.Exp(-total / Saturation)), findings);
    }

    private static Finding Invalid(BadSuppression bad) =>
        new(InvalidSuppression, bad.Line, $"code-ratchet-ignore {bad.Problem}", 0.5);

    /// <summary>Marks the findings a comment covers, and reports the comments that can't be used.</summary>
    private static IEnumerable<Finding> ApplySuppressions(IEnumerable<Finding> findings, SuppressionComments? comments)
    {
        if (comments is null) return findings;
        var problems = comments.Invalid.Select(Invalid).ToList();
        var usable = new List<Suppression>();
        foreach (var suppression in comments.Suppressions)
        {
            if (RuleProblem(suppression) is { } problem) problems.Add(Invalid(new BadSuppression(suppression.Line, problem)));
            else usable.Add(suppression);
        }
        var marked = findings.Select(finding =>
            usable.FirstOrDefault(s => s.Rules.Contains(finding.Rule) && s.Covers(finding.Line)) is { } covering
                ? finding with { Suppressed = true, Reason = covering.Reason }
                : finding);
        return marked.Concat(problems);
    }

    /// <summary>To two decimals, halves up, as JavaScript's Math.round does.</summary>
    public static double Round(double score) => Math.Floor(score * 100 + 0.5) / 100;
}
