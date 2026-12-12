// Measures a C# file through Roslyn's syntax tree. Only syntax: no compilation, references or
// semantic model, so a file is measured on its own, as quickly as it parses.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class CSharpAnalyzer
{
    /// <summary>Source files are searched more closely for duplicated blocks than tests: a smaller minimum, and near-copies.</summary>
    public static FileMetrics Analyse(string text, bool closeDuplicates = true)
    {
        var root = CSharpSyntaxTree.ParseText(text).GetRoot();
        var found = new List<Found>();
        Visit(root, new Context(null, null), found);
        var functions = found.Select(fn => new FoundFunction(fn.Node, fn.Metrics with
        {
            CyclomaticTotal = fn.Metrics.Cyclomatic + fn.NestedPaths,
            Callers = CallersOf(fn, found),
        }, fn.OwnName)).ToList();
        return new FileMetrics
        {
            Lines = LinesIn(text),
            Functions = [.. functions.Select(fn => fn.Metrics)],
            NamedFunctions = found.Count(fn => fn.OwnName is not null),
            Cohesion = Cohesion.Of(root),
            Duplicates = Duplicates.Find(root, functions, closeDuplicates),
            AssertionBlocks = Assertions.Find(root),
        };
    }

    /// <summary>A file's lines, not counting the empty one after a final newline.</summary>
    private static int LinesIn(string text)
    {
        var body = text.EndsWith('\n') ? text[..^1] : text;
        return body.Length == 0 ? 0 : body.Count(c => c == '\n') + 1;
    }

    /// <summary>A function found in the file, before callers are counted and nested paths folded in.</summary>
    private sealed class Found(SyntaxNode node, FunctionMetrics metrics, string? ownName, HashSet<string> uses)
    {
        public SyntaxNode Node { get; } = node;
        public FunctionMetrics Metrics { get; } = metrics;
        public string? OwnName { get; } = ownName;
        /// <summary>Names its own body reads, nested functions left out.</summary>
        public HashSet<string> Uses { get; } = uses;
        /// <summary>Extra paths in the functions nested in it, for an outermost named function.</summary>
        public int NestedPaths { get; set; }
    }

    /// <summary>The enclosing function's display name, and the outermost named function, which carries nested complexity.</summary>
    private sealed record Context(string? Outer, Found? Root);

    private static void Visit(SyntaxNode node, Context at, List<Found> found)
    {
        var next = at;
        if (Functions.IsFunction(node))
        {
            var fn = Measure(node, at);
            found.Add(fn);
            if (at.Root is not null) at.Root.NestedPaths += fn.Metrics.Cyclomatic - 1;
            next = new Context(fn.Metrics.Name, at.Root ?? (fn.OwnName is null ? null : fn));
        }
        foreach (var child in node.ChildNodes()) Visit(child, next, found);
    }

    private static Found Measure(SyntaxNode function, Context at)
    {
        var body = Functions.BodyOf(function);
        var ownName = FunctionNames.OwnNameOf(function);
        var name = FunctionNames.NameOf(function);
        var paths = Paths.Of(body);
        var span = Lines.SpanOf(function);
        var metrics = new FunctionMetrics
        {
            // An unnamed callback is reported under the function that contains it.
            Name = ownName is null && at.Outer is not null ? $"{at.Outer} › {name}" : name,
            Line = Functions.LineOf(function),
            Lines = span - paths.NestedLines,
            Span = span,
            Named = ownName is not null,
            Parameters = ParameterTypes.Of(function),
            Cognitive = Cognitive.Of(body),
            Cyclomatic = paths.Cyclomatic,
            InsideNamed = at.Root is not null,
            MaxNesting = Nesting.MaxDepth(function),
            NestedBlocks = Nesting.NestedBlocks(function),
            Conditions = paths.Conditions,
        };
        return new Found(function, metrics, ownName, NamesUsedIn(body));
    }

    /// <summary>The identifiers a body reads, without those of functions nested in it.</summary>
    private static HashSet<string> NamesUsedIn(SyntaxNode? body) =>
        body is null
            ? []
            : [.. body.DescendantNodes(node => node == body || !Functions.IsFunction(node))
                .OfType<IdentifierNameSyntax>()
                .Select(identifier => identifier.Identifier.Text)];

    private static int CallersOf(Found fn, List<Found> all) =>
        fn.OwnName is null ? 0 : all.Count(other => other != fn && other.Uses.Contains(fn.OwnName));
}
