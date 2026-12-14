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
        var root = Parse(text);
        var found = new List<Found>();
        Visit(root, new Context(null, null), found);
        var functions = found.Select(fn => new FoundFunction(fn.Node, fn.Metrics with
        {
            CyclomaticTotal = fn.Metrics.Cyclomatic + fn.NestedPaths,
            Callers = CallersOf(fn, found),
        }, fn.OwnName)).ToList();
        var suppressions = Suppressions.Read(root, text, [.. found.Select(fn => new LineRange(fn.Metrics.Line, fn.Metrics.EndLine))]);
        return new FileMetrics
        {
            Lines = LinesIn(text),
            CodeLines = Lines.CodeLinesOf(root).Count,
            Functions = [.. functions.Select(fn => fn.Metrics)],
            NamedFunctions = found.Count(fn => fn.OwnName is not null),
            Cohesion = Cohesion.Of(root),
            Duplicates = Duplicates.Find(root, functions, closeDuplicates),
            AssertionBlocks = Assertions.Find(root),
            Suppressions = suppressions,
        };
    }

    /// <summary>
    /// Parses with the symbols the file's `#if` and `#elif` conditions mostly test for being set,
    /// so the code they guard is measured too. With no symbols, Roslyn reads `#if HAVE_X` blocks as
    /// disabled text, and a library that guards most of its code by feature or target framework
    /// would hide its complexity. A symbol mostly tested as `!NET35` stays unset, so the code for
    /// current frameworks is the code measured. The npm CLI has nothing to compare: JavaScript has
    /// no preprocessor.
    /// </summary>
    internal static SyntaxNode Parse(string text)
    {
        var tree = CSharpSyntaxTree.ParseText(text);
        var votes = new Dictionary<string, int>();
        var conditions = tree.GetRoot().DescendantTrivia()
            .Select(trivia => trivia.GetStructure())
            .OfType<ConditionalDirectiveTriviaSyntax>()
            .Select(directive => directive.Condition);
        foreach (var condition in conditions)
        {
            foreach (var identifier in condition.DescendantNodesAndSelf().OfType<IdentifierNameSyntax>())
            {
                var name = identifier.Identifier.Text;
                votes[name] = votes.GetValueOrDefault(name) + (IsNegated(identifier, condition) ? -1 : 1);
            }
        }
        var symbols = votes.Where(vote => vote.Value > 0).Select(vote => vote.Key).ToList();
        return symbols.Count == 0
            ? tree.GetRoot()
            : CSharpSyntaxTree.ParseText(text, new CSharpParseOptions(preprocessorSymbols: symbols)).GetRoot();
    }

    /// <summary>Under an odd number of `!` within the condition.</summary>
    private static bool IsNegated(SyntaxNode identifier, SyntaxNode condition) =>
        identifier.Ancestors().TakeWhile(node => node != condition.Parent)
            .Count(node => node.IsKind(SyntaxKind.LogicalNotExpression)) % 2 == 1;

    /// <summary>
    /// Every top-level type in the file carries `[GeneratedCode]`, itself or on each of its methods
    /// and constructors, as the code a designer or a generator writes does when its file has
    /// neither a generated name nor an `auto-generated` header. It is written by a tool, not by
    /// the team the score is for.
    /// </summary>
    public static bool IsMarkedGenerated(string text)
    {
        if (!text.Contains("GeneratedCode", StringComparison.Ordinal)) return false;
        var types = CSharpSyntaxTree.ParseText(text).GetRoot().DescendantNodes(node => node is not BaseTypeDeclarationSyntax)
            .OfType<BaseTypeDeclarationSyntax>()
            .ToList();
        return types.Count > 0 && types.All(IsGenerated);
    }

    private static bool IsGenerated(BaseTypeDeclarationSyntax type)
    {
        if (HasGeneratedCode(type.AttributeLists)) return true;
        var members = type.DescendantNodes().OfType<BaseMethodDeclarationSyntax>().ToList();
        return members.Count > 0 && members.All(member => HasGeneratedCode(member.AttributeLists));
    }

    private static bool HasGeneratedCode(SyntaxList<AttributeListSyntax> lists) =>
        lists.SelectMany(list => list.Attributes)
            .Any(attribute => attribute.Name.ToString().Split('.', ':').Last() is "GeneratedCode" or "GeneratedCodeAttribute");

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
        var code = Lines.CodeLinesOf(function);
        var metrics = new FunctionMetrics
        {
            // An unnamed callback is reported under the function that contains it.
            Name = ownName is null && at.Outer is not null ? $"{at.Outer} › {name}" : name,
            Line = Functions.LineOf(function),
            EndLine = function.GetLocation().GetLineSpan().EndLinePosition.Line + 1,
            Lines = code.Count(line => !paths.NestedLines.Contains(line)),
            Span = code.Count,
            Named = ownName is not null,
            Parameters = ParameterTypes.Of(function),
            Constructor = function is ConstructorDeclarationSyntax,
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
