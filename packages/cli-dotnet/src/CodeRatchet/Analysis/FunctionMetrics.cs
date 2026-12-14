namespace CodeRatchet.Analysis;

/// <summary>A branch condition with two or more logical operators in it.</summary>
internal sealed record Condition(int Line, int Operators);

/// <summary>What is measured of one function: a method, accessor, local function or lambda.</summary>
internal sealed record FunctionMetrics
{
    public required string Name { get; init; }
    public required int Line { get; init; }
    /// <summary>The last line it spans, where a `code-ratchet-ignore` comment above it stops.</summary>
    public int EndLine { get; init; }
    /// <summary>
    /// Code lines of the function, minus those of functions nested inside it. Unlike the npm CLI,
    /// which counts every line it spans, blank lines and comment-only lines are left out: C# puts
    /// braces on lines of their own and documents members in XML comments, so the same logic takes
    /// more lines than in JavaScript, and a limit on code lines means the same in both styles.
    /// </summary>
    public int Lines { get; init; }
    /// <summary>Code lines of the function, nested functions included.</summary>
    public int Span { get; init; }
    /// <summary>A member, local function or lambda assigned to a name; false for a callback.</summary>
    public bool Named { get; init; } = true;
    public Parameters Parameters { get; init; } = Parameters.None;
    /// <summary>An instance constructor, which takes the dependencies its class is given.</summary>
    public bool Constructor { get; init; }
    public int Cognitive { get; init; }
    public int Cyclomatic { get; init; } = 1;
    /// <summary>
    /// For an outermost named function, its cyclomatic complexity with its nested functions folded
    /// in; for any other function, its own.
    /// </summary>
    public int CyclomaticTotal { get; init; } = 1;
    /// <summary>Nested inside a named function, which carries its complexity.</summary>
    public bool InsideNamed { get; init; }
    /// <summary>Deepest nesting of control structures; `else if` does not add a level.</summary>
    public int MaxNesting { get; init; }
    /// <summary>Bodies of branches, loops, `catch` clauses and `switch` sections that hold another control structure.</summary>
    public int NestedBlocks { get; init; }
    public IReadOnlyList<Condition> Conditions { get; init; } = [];
    /// <summary>Other functions in the file that use this one by name.</summary>
    public int Callers { get; init; }
}

/// <summary>A function's parameters: how many, and how many have a written type, a string type or a built-in type.</summary>
internal sealed record Parameters(int Count, int Typed, int Strings, int Primitives)
{
    public static readonly Parameters None = new(0, 0, 0, 0);
}

internal sealed record FileMetrics
{
    public int Lines { get; init; }
    /// <summary>Lines that hold code: blank lines and comment-only lines left out.</summary>
    public int CodeLines { get; init; }
    public IReadOnlyList<FunctionMetrics> Functions { get; init; } = [];
    /// <summary>Functions with a name of their own: members, local functions and named lambdas.</summary>
    public int NamedFunctions { get; init; }
    /// <summary>LCOM4: unrelated groups of methods and properties, summed over the file's classes.</summary>
    public int Cohesion { get; init; }
    public IReadOnlyList<Duplicate> Duplicates { get; init; } = [];
    /// <summary>Runs of consecutive assertion statements.</summary>
    public IReadOnlyList<AssertionBlock> AssertionBlocks { get; init; } = [];
    /// <summary>The file's `code-ratchet-ignore` comments (Suppressions); null when it has none.</summary>
    public SuppressionComments? Suppressions { get; init; }
}
