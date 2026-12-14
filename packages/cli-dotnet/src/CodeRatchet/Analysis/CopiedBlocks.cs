// Runs of consecutive statements, anywhere in the file, whose shape matches an earlier run with
// names and literal values blanked, as the npm CLI finds them. Overlapping matches in one
// statement list merge into one copied block, and a copy inside another reported copy is not
// reported again. Source files are searched more closely than tests: a smaller minimum, and
// near-copies that differ in one statement.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

/// <summary>A run of statements that repeats an earlier run: where it is, its size, and where the original starts.</summary>
internal sealed record CopiedBlock(int Start, int End, int Nodes, int OriginalStart);

internal static class CopiedBlocks
{
    /// <summary>The smallest exactly copied block reported in tests, in syntax-tree nodes.</summary>
    public const int MinBlockNodes = 35;

    /// <summary>The smallest block reported in source files, for exact copies and near-copies alike.</summary>
    public const int MinSourceBlockNodes = 25;

    /// <summary>The fewest statements in a run that may differ in one of them and still count as a near-copy.</summary>
    private const int MinNearStatements = 3;

    private sealed record Statement(SyntaxNode Node, Shaped Shape);

    /// <summary>
    /// The shortest run starting at a statement that reaches the minimum size, its key, and the
    /// outermost function it is in (null at the top level).
    /// </summary>
    private sealed record Window(int List, int From, int To, string Key, int Start, int End, SyntaxNode? Function);

    private sealed record Match(Window Copy, Window Original);

    /// <summary>How large a run must be, and whether it may differ in one statement.</summary>
    private sealed record Search(int MinNodes, bool Near);

    private static readonly Search Exact = new(MinBlockNodes, Near: false);
    private static readonly Search CloseExact = new(MinSourceBlockNodes, Near: false);
    private static readonly Search CloseNear = new(MinSourceBlockNodes, Near: true);

    public static List<CopiedBlock> Find(SyntaxNode root, bool close)
    {
        var shaper = new Shaper(Blanking.NamesAndLiterals);
        var lists = StatementLists(root)
            .Select(list => list.Select(node => new Statement(node, shaper.Of(node))).ToList())
            .ToList();
        var seeds = lists.SelectMany((list, index) => close
            ? [.. Windows(list, index, CloseExact), .. Windows(list, index, CloseNear)]
            : Windows(list, index, Exact));
        return Outermost(Merge(PairWithOriginals(seeds), lists));
    }

    /// <summary>Everywhere code is a sequence: blocks, switch sections, top-level statements, and expression bodies.</summary>
    private static List<IReadOnlyList<SyntaxNode>> StatementLists(SyntaxNode root) =>
        [.. root.DescendantNodesAndSelf().Select(StatementsOf).Where(list => list.Count > 0)];

    private static IReadOnlyList<SyntaxNode> StatementsOf(SyntaxNode node) => node switch
    {
        BlockSyntax block => block.Statements,
        SwitchSectionSyntax section => section.Statements,
        CompilationUnitSyntax unit => [.. unit.Members.OfType<GlobalStatementSyntax>()],
        ArrowExpressionClauseSyntax arrow => [arrow.Expression],
        LambdaExpressionSyntax { ExpressionBody: { } body } => [body],
        _ => [],
    };

    /// <summary>
    /// For each start, the shortest run that reaches `minNodes`. An exact search keys it by its
    /// statements; a near search keys it once per statement with that one statement left out, for
    /// runs of three or more. Two runs that share a key then match even if one statement was changed.
    /// </summary>
    private static IEnumerable<Window> Windows(List<Statement> list, int index, Search search)
    {
        for (var from = 0; from < list.Count; from++)
        {
            var to = EndOfShortestRun(list[from..], search.MinNodes);
            if (to < 0) yield break;
            to += from;
            var ids = list[from..(to + 1)].Select(s => s.Shape.Id).ToList();
            var function = list[from].Node.Ancestors().LastOrDefault(Functions.IsFunction);
            foreach (var key in KeysOf(ids, search))
            {
                yield return new Window(index, from, to, key, list[from].Node.SpanStart, list[to].Node.Span.End, function);
            }
        }
    }

    /// <summary>Where the shortest run from the first statement reaching `minNodes` ends; -1 when none does.</summary>
    private static int EndOfShortestRun(List<Statement> list, int minNodes)
    {
        var nodes = 0;
        for (var to = 0; to < list.Count; to++)
        {
            nodes += list[to].Shape.Nodes;
            if (nodes >= minNodes) return to;
        }
        return -1;
    }

    private static IEnumerable<string> KeysOf(List<int> ids, Search search)
    {
        if (!search.Near) return [string.Join(',', ids)];
        if (ids.Count < MinNearStatements) return [];
        return ids.Select((_, skip) => string.Join(',', ids.Select((id, i) => i == skip ? "*" : id.ToString(System.Globalization.CultureInfo.InvariantCulture))));
    }

    /// <summary>
    /// Each window with the same key as an earlier window that it does not overlap, in another
    /// function. Unlike the npm CLI, a run repeated within one function is not a copy: measured on
    /// open-source C# libraries and their tests, such repeats were seldom duplication a reviewer
    /// would ask to remove, and they made ordinary edits fail the ratchet.
    /// </summary>
    private static List<Match> PairWithOriginals(IEnumerable<Window> windows)
    {
        var byKey = new Dictionary<string, List<Window>>(StringComparer.Ordinal);
        var matches = new List<Match>();
        foreach (var copy in windows.OrderBy(w => w.Start))
        {
            if (!byKey.TryGetValue(copy.Key, out var earlier)) byKey[copy.Key] = earlier = [];
            var original = earlier.FirstOrDefault(w => w.End <= copy.Start && (w.Function is null || w.Function != copy.Function));
            earlier.Add(copy);
            if (original is not null) matches.Add(new Match(copy, original));
        }
        return matches;
    }

    /// <summary>Overlapping copied windows in the same statement list are one copied block.</summary>
    private static List<CopiedBlock> Merge(List<Match> matches, List<List<Statement>> lists)
    {
        var runs = new List<(Match First, int List, int From, int To)>();
        foreach (var match in matches.OrderBy(m => m.Copy.List).ThenBy(m => m.Copy.From))
        {
            if (runs.Count > 0 && Overlaps(runs[^1], match.Copy))
            {
                runs[^1] = runs[^1] with { To = Math.Max(runs[^1].To, match.Copy.To) };
            }
            else
            {
                runs.Add((match, match.Copy.List, match.Copy.From, match.Copy.To));
            }
        }
        return [.. runs.Select(run =>
        {
            var statements = lists[run.List][run.From..(run.To + 1)];
            return new CopiedBlock(run.First.Copy.Start, statements[^1].Node.Span.End, statements.Sum(s => s.Shape.Nodes), run.First.Original.Start);
        })];
    }

    private static bool Overlaps((Match First, int List, int From, int To) run, Window window) =>
        run.List == window.List && window.From <= run.To;

    /// <summary>Blocks not inside another block.</summary>
    private static List<CopiedBlock> Outermost(List<CopiedBlock> blocks)
    {
        var sorted = blocks.OrderBy(b => b.Start).ThenByDescending(b => b.End).ToList();
        return [.. sorted.Where((block, i) => !sorted.Take(i).Any(outer => outer.Start <= block.Start && block.End <= outer.End))];
    }
}
