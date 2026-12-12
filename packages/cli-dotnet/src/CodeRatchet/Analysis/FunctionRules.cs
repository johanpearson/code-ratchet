// The rules scored on each function, as the npm CLI scores them. Each returns a hit or null; the
// caller adds the rule's name, the function's line and its name.
namespace CodeRatchet.Analysis;

/// <summary>What a rule reports.</summary>
internal sealed record Hit(double Penalty, string Message);

internal static class FunctionRules
{
    public static readonly (string Rule, Func<FunctionMetrics, Hit?> Check)[] All =
    [
        ("cognitive-complexity", CognitiveComplexity),
        ("cyclomatic-complexity", CyclomaticComplexity),
        ("long-function", LongFunction),
        ("nesting-depth", NestingDepth),
        ("too-many-parameters", TooManyParameters),
        ("hub-function", HubFunction),
        ("nested-blocks", NestedBlocks),
    ];

    private static Hit? CognitiveComplexity(FunctionMetrics fn) =>
        fn.Cognitive > Limits.Cognitive
            ? new(0.5 + 0.05 * (fn.Cognitive - Limits.Cognitive), $"cognitive complexity {fn.Cognitive} (limit {Limits.Cognitive})")
            : null;

    /// <summary>
    /// A named function carries the complexity of the lambdas inside it, so the lambdas are not
    /// scored again. Callbacks count only their own.
    /// </summary>
    private static Hit? CyclomaticComplexity(FunctionMetrics fn)
    {
        if (fn.InsideNamed || fn.CyclomaticTotal <= Limits.Cyclomatic) return null;
        var nested = fn.CyclomaticTotal > fn.Cyclomatic ? " with its nested functions" : "";
        return new(0.3 + 0.03 * (fn.CyclomaticTotal - Limits.Cyclomatic),
            $"cyclomatic complexity {fn.CyclomaticTotal}{nested} (limit {Limits.Cyclomatic})");
    }

    private static Hit? LongFunction(FunctionMetrics fn)
    {
        if (fn.Lines > Limits.FunctionLines)
        {
            var heavy = fn.Lines > Limits.FunctionLinesHeavy;
            return new(heavy ? 0.8 + 0.01 * (fn.Lines - Limits.FunctionLinesHeavy) : 0.3,
                $"{fn.Lines} lines (limit {Limits.FunctionLines}, heavier over {Limits.FunctionLinesHeavy})");
        }
        // A method made of small lambdas is still one long method to read.
        return IsOutermostNamed(fn) && fn.Span > Limits.FunctionSpan
            ? new(0.3, $"{fn.Span} lines with its nested functions (limit {Limits.FunctionSpan})")
            : null;
    }

    /// <summary>A named function that no named function encloses, the unit complexity is measured on.</summary>
    private static bool IsOutermostNamed(FunctionMetrics fn) => fn.Named && !fn.InsideNamed;

    private static Hit? NestingDepth(FunctionMetrics fn) =>
        fn.MaxNesting > Limits.Nesting
            ? new(0.4 * (fn.MaxNesting - Limits.Nesting), $"nested {fn.MaxNesting} deep (limit {Limits.Nesting})")
            : null;

    /// <summary>
    /// Unlike the npm CLI, a callback is left out: a C# lambda takes the parameters its delegate
    /// type gives it, which its author does not choose. A constructor has a limit of its own, since
    /// it takes the services its class depends on.
    /// </summary>
    private static Hit? TooManyParameters(FunctionMetrics fn)
    {
        if (!fn.Named) return null;
        var limit = fn.Constructor ? Limits.ConstructorParameters : Limits.Parameters;
        return fn.Parameters.Count > limit
            ? new(0.2 * (fn.Parameters.Count - limit), $"{fn.Parameters.Count} parameters (limit {limit})")
            : null;
    }

    private static Hit? HubFunction(FunctionMetrics fn) =>
        IsHub(fn)
            ? new(1, $"hub function: {fn.Lines} lines, cognitive complexity {fn.Cognitive}, nested {fn.MaxNesting} deep, used by {fn.Callers} other functions")
            : null;

    private static Hit? NestedBlocks(FunctionMetrics fn) =>
        fn.NestedBlocks > Limits.NestedBlocks
            ? new(0.3 * (fn.NestedBlocks - Limits.NestedBlocks), $"{fn.NestedBlocks} blocks that nest another control structure")
            : null;

    /// <summary>
    /// Long, complex and deeply nested, and used by other functions in the file: the function the
    /// class's behaviour hangs on, so every change goes through it.
    /// </summary>
    public static bool IsHub(FunctionMetrics fn) => IsLongAndComplex(fn) && IsDeepAndShared(fn);

    private static bool IsLongAndComplex(FunctionMetrics fn) => fn.Lines > Limits.FunctionLines && fn.Cognitive > Limits.Cognitive;

    private static bool IsDeepAndShared(FunctionMetrics fn) => fn.MaxNesting >= Limits.Nesting && fn.Callers >= Limits.HubCallers;

    /// <summary>Branch conditions with two or more logical operators, each a finding of its own.</summary>
    public static IEnumerable<Finding> CompoundConditions(FunctionMetrics fn) =>
        fn.Conditions
            .Where(c => c.Operators >= Limits.ConditionOperators)
            .Select(c => new Finding("compound-condition", c.Line,
                $"{fn.Name}: condition with {c.Operators} logical operators (limit {Limits.ConditionOperators - 1})", 0.2));

    public static IEnumerable<Finding> FindingsFor(FunctionMetrics fn) =>
        All.Select(rule => (rule.Rule, Hit: rule.Check(fn)))
            .Where(result => result.Hit is not null)
            .Select(result => new Finding(result.Rule, fn.Line, $"{fn.Name}: {result.Hit!.Message}", result.Hit.Penalty))
            .Concat(CompoundConditions(fn));
}
