// The rules on copied code, class cohesion and test assertions, as the npm CLI scores them.
namespace CodeRatchet.Analysis;

internal static class CopyRules
{
    public static IEnumerable<Finding> FindingsFor(FileMetrics metrics, bool test) =>
        [.. UnrelatedGroups(metrics), .. DuplicateCode(metrics), .. (test ? AssertionFindings(metrics) : [])];

    private static IEnumerable<Finding> UnrelatedGroups(FileMetrics metrics) =>
        metrics.Cohesion > Limits.CohesionGroups && metrics.NamedFunctions >= Limits.CohesionMinFunctions
            ? [new Finding("unrelated-groups", 1,
                $"{metrics.Cohesion} unrelated groups of functions (LCOM4; limit {Limits.CohesionGroups})",
                0.2 * (metrics.Cohesion - Limits.CohesionGroups))]
            : [];

    private static IEnumerable<Finding> DuplicateCode(FileMetrics metrics) =>
        metrics.Duplicates.Where(IsLargeEnough).Select(copy => new Finding("duplicate-code", copy.Line, Describe(copy), 0.4));

    private static bool IsLargeEnough(Duplicate copy) =>
        copy.Nodes >= (copy.Kind == CopyKind.Block ? Limits.DuplicateBlockNodes : Limits.DuplicateNodes);

    private static string Describe(Duplicate copy)
    {
        var at = $"{copy.OriginalName} (line {copy.OriginalLine})";
        return copy.Kind switch
        {
            CopyKind.Outline => $"{copy.Name} has the same outline and size as {at}",
            CopyKind.Function => $"{copy.Name} repeats {at} with only names or values changed",
            _ => $"{copy.Name}: {copy.Lines} line(s) repeat code in {at} with only names or values changed",
        };
    }

    private static IEnumerable<Finding> AssertionFindings(FileMetrics metrics)
    {
        var large = metrics.AssertionBlocks
            .Where(block => block.Length > Limits.AssertionBlock)
            .Select(block => new Finding("long-assertion-run", block.Line,
                $"{block.Length} consecutive assertions (limit {Limits.AssertionBlock})", 0.2));
        var repeated = metrics.AssertionBlocks
            .Where(block => block.CopyOf is not null && block.Length >= Limits.DuplicateAssertions)
            .Select(block => new Finding("repeated-assertions", block.Line,
                $"{block.Length} assertions that repeat the block at line {block.CopyOf} with only values changed", 0.2));
        return [.. large, .. repeated];
    }
}
