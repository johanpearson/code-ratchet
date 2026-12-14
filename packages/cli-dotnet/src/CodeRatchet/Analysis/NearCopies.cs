// Functions that repeat an earlier function in the file with small changes: a line added, an
// argument more, a call swapped. Exact copies, with only names and values changed, are found by
// Copies; these differ in their shape too, so they are compared by their tokens and lines instead.
// The npm CLI has no such search. Only test files are searched: measured on open-source C#
// libraries, near-copies in tests were mostly duplication a reviewer would ask to remove, while in
// source files reporting them ranked files worse, not better.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class NearCopies
{
    /// <summary>
    /// Functions from this many lines are compared. Measured on open-source C# test suites, shorter
    /// near-copies were mostly small test cases written to one pattern, rarely worth merging.
    /// </summary>
    public const int MinLines = 12;

    /// <summary>The share of lines, names and values blanked, that two functions must have in the same order.</summary>
    public const double MinLineSimilarity = 0.8;

    /// <summary>The share of token triples, names and values blanked, that two functions must have in common.</summary>
    public const double MinTokenSimilarity = 0.9;

    private sealed record Candidate(FoundFunction Function, Dictionary<string, int> Triples, int Count, List<string> Lines);

    /// <summary>Each function paired with the earliest function before it that it nearly repeats.</summary>
    public static List<Copy<FoundFunction>> Find(IEnumerable<FoundFunction> functions)
    {
        var candidates = functions
            .Where(fn => fn.OwnName is not null && !fn.Metrics.InsideNamed && LinesOf(fn.Node) >= MinLines)
            .Select(Prepare)
            .ToList();
        var copies = new List<Copy<FoundFunction>>();
        for (var i = 1; i < candidates.Count; i++)
        {
            var copy = candidates[i];
            var original = candidates.Take(i).FirstOrDefault(earlier => IsNearCopy(earlier, copy));
            if (original is not null) copies.Add(new Copy<FoundFunction>(copy.Function, original.Function, Shaper.SizeOf(copy.Function.Node)));
        }
        return copies;
    }

    private static int LinesOf(SyntaxNode node)
    {
        var span = node.SyntaxTree.GetLineSpan(node.Span);
        return span.EndLinePosition.Line - span.StartLinePosition.Line + 1;
    }

    private static Candidate Prepare(FoundFunction fn)
    {
        var tokens = fn.Node.DescendantTokens().ToList();
        var shapes = tokens.Select(TokenShape).ToList();
        var triples = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i + 2 < shapes.Count; i++)
        {
            var key = $"{shapes[i]} {shapes[i + 1]} {shapes[i + 2]}";
            triples[key] = triples.GetValueOrDefault(key) + 1;
        }
        var lines = tokens.Zip(shapes)
            .GroupBy(t => t.First.GetLocation().GetLineSpan().StartLinePosition.Line)
            .Select(line => string.Join(' ', line.Select(t => t.Second)))
            .Where(line => line is not "{" and not "}")
            .ToList();
        return new Candidate(fn, triples, Math.Max(0, shapes.Count - 2), lines);
    }

    /// <summary>Token triples first, as they are cheap and rule most pairs out; then lines in order.</summary>
    private static bool IsNearCopy(Candidate a, Candidate b) =>
        TokenSimilarity(a, b) >= MinTokenSimilarity && LineSimilarity(a.Lines, b.Lines) >= MinLineSimilarity;

    private static double TokenSimilarity(Candidate a, Candidate b)
    {
        var total = a.Count + b.Count;
        // Two sizes this far apart cannot share enough triples.
        if (total == 0 || 2.0 * Math.Min(a.Count, b.Count) / total < MinTokenSimilarity) return 0;
        var (small, large) = a.Triples.Count <= b.Triples.Count ? (a, b) : (b, a);
        var shared = small.Triples.Sum(t => Math.Min(t.Value, large.Triples.GetValueOrDefault(t.Key)));
        return 2.0 * shared / total;
    }

    /// <summary>Twice the longest run of lines the two have in order, over their lines together.</summary>
    private static double LineSimilarity(List<string> a, List<string> b)
    {
        var previous = new int[b.Count + 1];
        var current = new int[b.Count + 1];
        foreach (var line in a)
        {
            for (var j = 1; j <= b.Count; j++)
            {
                current[j] = line == b[j - 1] ? previous[j - 1] + 1 : Math.Max(previous[j], current[j - 1]);
            }
            (previous, current) = (current, previous);
        }
        return a.Count + b.Count == 0 ? 0 : 2.0 * previous[b.Count] / (a.Count + b.Count);
    }

    /// <summary>A token as its shape: keywords and punctuation as written, member names kept, other names and values blanked.</summary>
    private static string TokenShape(SyntaxToken token) => token.Kind() switch
    {
        SyntaxKind.IdentifierToken when IsMemberName(token) => token.Text,
        SyntaxKind.IdentifierToken => "id",
        SyntaxKind.NumericLiteralToken or SyntaxKind.StringLiteralToken or SyntaxKind.CharacterLiteralToken
            or SyntaxKind.InterpolatedStringTextToken => "lit",
        _ => token.Text,
    };

    /// <summary>`a.Start` and `a?.Start` name a member, not a variable, as in Shaper.</summary>
    private static bool IsMemberName(SyntaxToken token) => token.Parent is SimpleNameSyntax name && name.Parent switch
    {
        MemberAccessExpressionSyntax access => access.Name == name,
        MemberBindingExpressionSyntax => true,
        _ => false,
    };
}
