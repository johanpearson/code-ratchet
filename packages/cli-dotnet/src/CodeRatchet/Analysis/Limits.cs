namespace CodeRatchet.Analysis;

/// <summary>
/// The npm CLI's limits, tuned for C# where a comment says so: measured on open-source C#
/// libraries and their tests, against what C# reviewers flag.
/// </summary>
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
    /// <summary>
    /// A constructor's parameters. Dependency injection hands a class its services through its
    /// constructor, so five of them is ordinary in C#; from six, the class does too much.
    /// </summary>
    public const int ConstructorParameters = 5;
    public const int NestedBlocks = 1;
    public const int ConditionOperators = 2;
    public const int StringParametersMin = 6;
    public const double StringShare = 0.5;
    public const int PrimitiveParametersMin = 4;
    /// <summary>
    /// More than half. The npm CLI's 40% fires on most C# classes with a few overloads, since C#
    /// spells out every `int` and `bool` a JavaScript function leaves untyped.
    /// </summary>
    public const double PrimitiveShare = 0.5;
    /// <summary>
    /// Code lines in the file. The npm CLI's 400 lines fit a JavaScript module; a C# file holds
    /// one class, whose size the function and cohesion rules already judge, and its braces, XML
    /// documentation and `using` lines would make most classes of any weight "long".
    /// </summary>
    public const int FileLines = 1000;
    /// <summary>
    /// The npm CLI's 30 fits a module of free functions; a C# class counts every property accessor
    /// and overload, and a test class every test.
    /// </summary>
    public const int NamedFunctions = 75;
    public const int HubCallers = 2;
    public const int HubFileFunctions = 15;
    /// <summary>A file's branches across all its functions, and the mean cyclomatic complexity per function.</summary>
    public const int OverallPaths = 25;
    public const int OverallMean = 4;
    public const int OverallFunctions = 3;
    public const int CohesionGroups = 1;
    /// <summary>
    /// Cohesion is judged from this many named functions in the file. The npm CLI judges every
    /// module; a small C# class whose few members do not share state, such as a test double, a
    /// DTO with a helper or a handful of extension methods, has little to split.
    /// </summary>
    public const int CohesionMinFunctions = 40;
    public const int AssertionBlock = 6;
    /// <summary>A copied function, in syntax-tree nodes.</summary>
    public const int DuplicateNodes = 20;
    /// <summary>A copied block of statements, found from this size.</summary>
    public const int DuplicateBlockNodes = CopiedBlocks.MinSourceBlockNodes;
    /// <summary>
    /// A copied block is also reported only from this many lines. The npm CLI counts nodes only;
    /// measured on open-source C# libraries and their tests, shorter blocks that reach the node
    /// minimum were seldom duplication a reviewer would ask to remove.
    /// </summary>
    public const int DuplicateBlockLines = 5;
    public const int DuplicateAssertions = 3;
}
