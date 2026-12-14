// The rules scored on the file as a whole, as the npm CLI scores them, with penalties tuned for C#
// on open-source C# libraries where a comment says so. Findings are at line 1.
// The parameter-type rules are about a class's interface, so test files are left out: an xUnit
// theory takes strings and numbers by design. (In TypeScript, test callbacks have no typed
// parameters, so the npm CLI's rules never fire on tests either.)
namespace CodeRatchet.Analysis;

internal static class FileRules
{
    private static readonly (string Rule, Func<FileMetrics, Hit?> Check)[] Everywhere =
    [
        ("file-complexity", FileComplexity),
        ("long-file", LongFile),
        ("function-count", FunctionCount),
        ("hub-file", HubFile),
    ];

    private static readonly (string Rule, Func<FileMetrics, Hit?> Check)[] OutsideTests =
    [
        ("string-parameters", StringParameters),
        ("primitive-parameters", PrimitiveParameters),
    ];

    public static IEnumerable<Finding> FindingsFor(FileMetrics metrics, bool test) =>
        (test ? Everywhere : [.. Everywhere, .. OutsideTests])
            .Select(rule => (rule.Rule, Hit: rule.Check(metrics)))
            .Where(result => result.Hit is not null)
            .Select(result => new Finding(result.Rule, 1, result.Hit!.Message, result.Hit.Penalty));

    /// <summary>
    /// Many moderately complex functions add up to a file that is hard to change, though no single
    /// function trips cognitive-complexity. Both limits must be passed, so a long file of simple
    /// functions and a short one with a single branchy function are left to the other rules.
    /// Unlike the npm CLI, the branches must also be spread over a few functions: a C# file of one
    /// method with a large `switch`, such as a lookup table, passes both limits on its own, and
    /// cyclomatic-complexity already scores that method. 0.005 a branch over the limit, where the
    /// npm CLI has 0.02: the functions that hold the branches are scored on their own.
    /// </summary>
    private static Hit? FileComplexity(FileMetrics metrics)
    {
        var outer = metrics.Functions.Where(fn => !fn.InsideNamed).ToList();
        if (outer.Count < Limits.OverallFunctions) return null;
        var paths = outer.Sum(fn => fn.CyclomaticTotal - 1);
        var mean = (double)paths / outer.Count + 1;
        return paths > Limits.OverallPaths && mean >= Limits.OverallMean
            ? new(0.5 + 0.005 * (paths - Limits.OverallPaths),
                $"{paths} branches across the file's functions, mean cyclomatic complexity {mean.ToString("F1", System.Globalization.CultureInfo.InvariantCulture)} (limits {Limits.OverallPaths} and {Limits.OverallMean})")
            : null;
    }

    /// <summary>
    /// 0.5 however long, where the npm CLI adds 0.001 a line over the limit: with that step, a few
    /// lines added to a long C# file failed the ratchet, though it was no harder to change.
    /// </summary>
    private static Hit? LongFile(FileMetrics metrics) =>
        metrics.CodeLines > Limits.FileLines
            ? new(0.5, $"{metrics.CodeLines} code lines (limit {Limits.FileLines})")
            : null;

    /// <summary>
    /// 0.4 however many, where the npm CLI has 0.5 plus 0.01 a function over the limit, so adding
    /// a test to a large test class does not fail the ratchet.
    /// </summary>
    private static Hit? FunctionCount(FileMetrics metrics) =>
        metrics.NamedFunctions > Limits.NamedFunctions
            ? new(0.4,
                $"{metrics.NamedFunctions} named functions (limit {Limits.NamedFunctions})")
            : null;

    /// <summary>A large file with many functions, built around at least one hub function.</summary>
    private static Hit? HubFile(FileMetrics metrics) =>
        IsLargeWithManyFunctions(metrics) && metrics.Functions.Any(FunctionRules.IsHub)
            ? new(1, $"hub file: {metrics.CodeLines} code lines and {metrics.NamedFunctions} named functions around a hub function")
            : null;

    private static bool IsLargeWithManyFunctions(FileMetrics metrics) =>
        metrics.CodeLines > Limits.FileLines && metrics.NamedFunctions > Limits.HubFileFunctions;

    /// <summary>
    /// Across the file, not per function: one method taking two ids is normal; a class whose
    /// interface is mostly strings is the smell.
    /// </summary>
    private static Hit? StringParameters(FileMetrics metrics) =>
        Share(metrics.Functions.Sum(fn => fn.Parameters.Strings), metrics.Functions.Sum(fn => fn.Parameters.Count), StringLimit, 0.5);

    /// <summary>
    /// Counted against parameters with a written type, so lambda parameters do not dilute it.
    /// 0.1, where the npm CLI has 0.5: C# writes out the built-in types JavaScript leaves untyped.
    /// </summary>
    private static Hit? PrimitiveParameters(FileMetrics metrics) =>
        Share(metrics.Functions.Sum(fn => fn.Parameters.Primitives), metrics.Functions.Sum(fn => fn.Parameters.Typed), PrimitiveLimit, 0.1);

    /// <summary>How many parameters it takes, and what share of them, for a parameter-type rule to fire.</summary>
    private sealed record ShareLimit(int Min, double Share, string What);

    private static readonly ShareLimit StringLimit =
        new(Limits.StringParametersMin, Limits.StringShare, "function parameters are strings");

    private static readonly ShareLimit PrimitiveLimit =
        new(Limits.PrimitiveParametersMin, Limits.PrimitiveShare, "typed parameters are built-in types such as string, int or bool");

    private static Hit? Share(int count, int of, ShareLimit limit, double penalty) =>
        count < limit.Min || (double)count / of <= limit.Share
            ? null
            : new(penalty, $"{count} of {of} {limit.What} (limit {Ratchet.Number(limit.Share * 100)}%)");
}
