namespace CodeRatchet.Analysis;

/// <summary>The npm CLI's limits, to start from; they are to be tuned for C#.</summary>
internal static class Limits
{
    public const int Cognitive = 15;
    public const int Cyclomatic = 8;
    public const int FunctionLines = 50;
    public const int FunctionLinesHeavy = 80;
    /// <summary>A named function with its nested functions included.</summary>
    public const int FunctionSpan = 70;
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
}
