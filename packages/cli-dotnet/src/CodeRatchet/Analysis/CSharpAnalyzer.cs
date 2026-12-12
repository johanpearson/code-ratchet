// Measures a C# file through Roslyn's syntax tree. Only syntax: no compilation, references or
// semantic model, so a file is measured on its own, as quickly as it parses.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class CSharpAnalyzer
{
    public static FileMetrics Analyse(string text)
    {
        var root = CSharpSyntaxTree.ParseText(text).GetRoot();
        var functions = root.DescendantNodes()
            .Where(Functions.IsFunction)
            .Select(Measure)
            .ToList();
        return new FileMetrics(functions);
    }

    private static FunctionMetrics Measure(SyntaxNode function) =>
        new(Functions.NameOf(function), Functions.LineOf(function), Nesting.MaxDepth(function));
}
