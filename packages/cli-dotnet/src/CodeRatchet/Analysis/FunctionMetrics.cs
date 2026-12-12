namespace CodeRatchet.Analysis;

/// <summary>A branch condition with two or more logical operators in it.</summary>
internal sealed record Condition(int Line, int Operators);

/// <summary>What is measured of one function: a method, accessor, local function or lambda.</summary>
internal sealed record FunctionMetrics
{
    public required string Name { get; init; }
    public required int Line { get; init; }
    /// <summary>Lines the function spans, minus lines of functions nested inside it.</summary>
    public int Lines { get; init; }
    /// <summary>Lines the function spans, nested functions included.</summary>
    public int Span { get; init; }
    /// <summary>A member, local function or lambda assigned to a name; false for a callback.</summary>
    public bool Named { get; init; } = true;
    public Parameters Parameters { get; init; } = Parameters.None;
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
    /// <summary>Top-level statements of the body that nest control structures two or more deep.</summary>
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
    public IReadOnlyList<FunctionMetrics> Functions { get; init; } = [];
    /// <summary>Functions with a name of their own: members, local functions and named lambdas.</summary>
    public int NamedFunctions { get; init; }
    /// <summary>LCOM4: unrelated groups of methods and properties, summed over the file's classes.</summary>
    public int Cohesion { get; init; }
    public IReadOnlyList<Duplicate> Duplicates { get; init; } = [];
    /// <summary>Runs of consecutive assertion statements.</summary>
    public IReadOnlyList<AssertionBlock> AssertionBlocks { get; init; } = [];
}
