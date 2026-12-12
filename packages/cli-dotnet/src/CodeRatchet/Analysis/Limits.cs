namespace CodeRatchet.Analysis;

/// <summary>The npm CLI's limits, to start from; they are to be tuned for C#.</summary>
internal static class Limits
{
    public const int Cognitive = 15;
    public const int Cyclomatic = 8;
    /// <summary>
    /// Code lines, so a function is long from 70 of them, nested functions counted or not. The npm
    /// CLI's 50, 80 and 70 count every line; C# puts braces on lines of their own, and on C# code
    /// 70 code lines is where a method starts to read as long. The heavier band stays 30 lines wide.
    /// </summary>
    public const int FunctionLines = 69;
    public const int FunctionLinesHeavy = 100;
    /// <summary>A named function with its nested functions included.</summary>
    public const int FunctionSpan = 69;
    public const int Nesting = 3;
    public const int Parameters = 4;
    public const int NestedBlocks = 1;
    public const int ConditionOperators = 2;
    public const int StringParametersMin = 6;
    public const double StringShare = 0.5;
    public const int PrimitiveParametersMin = 4;
    public const double PrimitiveShare = 0.4;
    public const int FileLines = 400;
    public const int NamedFunctions = 30;
    public const int HubCallers = 2;
    public const int HubFileFunctions = 15;
    /// <summary>A file's branches across all its functions, and the mean cyclomatic complexity per function.</summary>
    public const int OverallPaths = 25;
    public const int OverallMean = 4;
    public const int CohesionGroups = 1;
    public const int AssertionBlock = 6;
    /// <summary>A copied function, in syntax-tree nodes.</summary>
    public const int DuplicateNodes = 20;
    /// <summary>A copied block of statements, found from this size.</summary>
    public const int DuplicateBlockNodes = CopiedBlocks.MinSourceBlockNodes;
    public const int DuplicateAssertions = 3;
}
