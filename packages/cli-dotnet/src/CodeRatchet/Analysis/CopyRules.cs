// The rules on copied code, class cohesion and test assertions, as the npm CLI scores them, with
// penalties tuned for C# on open-source C# libraries where a comment says so.
namespace CodeRatchet.Analysis;

internal static class CopyRules
{
    public static IEnumerable<Finding> FindingsFor(FileMetrics metrics, bool test) =>
        [.. UnrelatedGroups(metrics), .. DuplicateCode(metrics), .. (test ? AssertionFindings(metrics) : [])];

    /// <summary>
    /// 0.3 however many groups, where the npm CLI has 0.2 a group over the limit. Cohesion is only
    /// judged in files with enough functions, and a penalty that grew with the groups made a small
    /// edit that crossed that limit swing the score by a point or more.
    /// </summary>
    private static IEnumerable<Finding> UnrelatedGroups(FileMetrics metrics) =>
        metrics.Cohesion > Limits.CohesionGroups && metrics.NamedFunctions >= Limits.CohesionMinFunctions
            ? [new Finding("unrelated-groups", 1,
                $"{metrics.Cohesion} unrelated groups of functions (LCOM4; limit {Limits.CohesionGroups})",
                0.3)]
            : [];

    /// <summary>
    /// 0.15 a copy, where the npm CLI has 0.4: C# repeats small shapes, such as overloads and
    /// test arrangements, that are found as copies, and each one is a finding of its own.
    /// </summary>
    private static IEnumerable<Finding> DuplicateCode(FileMetrics metrics) =>
        metrics.Duplicates.Where(IsLargeEnough).Select(copy => new Finding("duplicate-code", copy.Line, Describe(copy), 0.15));

    private static bool IsLargeEnough(Duplicate copy) =>
        copy.Nodes >= (copy.Kind == CopyKind.Block ? Limits.DuplicateBlockNodes : Limits.DuplicateNodes);

    private static string Describe(Duplicate copy)
    {
        var at = $"{copy.OriginalName} (line {copy.OriginalLine})";
        return copy.Kind switch
        {
            CopyKind.Outline => $"{copy.Name} has the same outline and size as {at}",
            CopyKind.Function => $"{copy.Name} repeats {at} with only names or values changed",
            CopyKind.Near => $"{copy.Name} repeats {at} with small changes",
            _ => $"{copy.Name}: {copy.Lines} line(s) repeat code in {at} with only names or values changed",
        };
    }

    private static IEnumerable<Finding> AssertionFindings(FileMetrics metrics)
    {
        var large = metrics.AssertionBlocks
            .Where(block => block.Length > Limits.AssertionBlock)
            .Select(block => new Finding("long-assertion-run", block.Line,
                $"{block.Length} consecutive assertions (limit {Limits.AssertionBlock})", 0.2));
        // 0.1 a repeated block, where the npm CLI has 0.2.
        var repeated = metrics.AssertionBlocks
            .Where(block => block.CopyOf is not null && block.Length >= Limits.DuplicateAssertions)
            .Select(block => new Finding("repeated-assertions", block.Line,
                $"{block.Length} assertions that repeat the block at line {block.CopyOf} with only values changed", 0.1));
        return [.. large, .. repeated];
    }
}
