using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

/// <summary>Measures members written inside a class.</summary>
internal static class Measure
{
    public static FileMetrics File(string members) => CSharpAnalyzer.Analyse($"class C\n{{\n{members}\n}}\n");

    public static Dictionary<string, FunctionMetrics> Functions(string members) =>
        File(members).Functions.ToDictionary(f => f.Name);

    public static FunctionMetrics Function(string member) => Assert.Single(File(member).Functions);
}
