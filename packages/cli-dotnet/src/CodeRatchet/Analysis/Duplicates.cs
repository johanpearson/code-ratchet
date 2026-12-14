// Copied functions, functions with the same outline, and copied blocks of statements within one
// file, as the npm CLI finds them, and in test files functions that nearly repeat another. A copy inside another copy, of any kind, is not reported again.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Text;

namespace CodeRatchet.Analysis;

internal enum CopyKind { Function, Block, Outline, Near }

/// <summary>Code that repeats earlier code in the file with only names or values changed.</summary>
internal sealed record Duplicate(CopyKind Kind, string Name, int Line, int Lines, int Nodes, string OriginalName, int OriginalLine);

/// <summary>A function found in the file, with its syntax node.</summary>
internal sealed record FoundFunction(SyntaxNode Node, FunctionMetrics Metrics, string? OwnName);

internal static class Duplicates
{
    /// <summary>
    /// Small named functions with the same outline (the same parameters and the same shape of body
    /// a level down) and about the same size, though the code inside differs: functions written
    /// from one template. The npm CLI's settings, tuned on a service class.
    /// </summary>
    private const int SimilarMinLines = 10;
    private const int SimilarDepth = 1;
    /// <summary>Sizes are grouped in bands of this many per factor of e: about 1.6 times apart.</summary>
    private const int SizeBands = 2;

    private sealed record Located(int Start, int End, Duplicate Duplicate);

    public static List<Duplicate> Find(SyntaxNode root, IReadOnlyList<FoundFunction> found, bool close)
    {
        var blocks = CopiedBlocks.Find(root, close).Select(block => Block(root, block, found))
            .Where(block => block.Duplicate.Lines >= Limits.DuplicateBlockLines);
        var similar = close ? SimilarFunctions(found) : [];
        var near = close ? [] : NearCopies.Find(found).Select(copy => Function(CopyKind.Near, copy.Item, copy.Original, copy.Nodes));
        var copies = CopiedFunctions(found).Concat(near).Concat(similar).Concat(blocks)
            .OrderBy(c => c.Start).ThenByDescending(c => c.End);
        var kept = new List<Located>();
        foreach (var copy in copies)
        {
            if (!kept.Any(outer => outer.Start <= copy.Start && copy.End <= outer.End)) kept.Add(copy);
        }
        return [.. kept.Select(c => c.Duplicate)];
    }

    /// <summary>
    /// A copied function is reported from this many code lines. The npm CLI reports any copy of 20
    /// nodes or more; in C#, small members repeated with other names are how a family of overloads,
    /// handlers or test doubles is written, and a copy that short costs little to keep in step.
    /// </summary>
    private const int CopiedMinLines = 8;

    private static IEnumerable<Located> CopiedFunctions(IReadOnlyList<FoundFunction> found) =>
        Copies.Find(found, new Shape<FoundFunction>(fn => [fn.Node], Blanking.NamesAndLiterals))
            .Where(copy => copy.Item.Metrics.Span >= CopiedMinLines)
            .Select(copy => Function(CopyKind.Function, copy.Item, copy.Original, copy.Nodes));

    private static IEnumerable<Located> SimilarFunctions(IReadOnlyList<FoundFunction> found)
    {
        var eligible = found.Where(fn => fn.OwnName is not null && fn.Metrics.Span >= SimilarMinLines);
        var shape = new Shape<FoundFunction>(fn => [fn.Node], Blanking.NamesAndLiterals, SimilarDepth,
            fn => Math.Floor(Math.Log(Shaper.SizeOf(fn.Node)) * SizeBands).ToString(System.Globalization.CultureInfo.InvariantCulture));
        return Copies.Find(eligible, shape)
            .Select(copy => Function(CopyKind.Outline, copy.Item, copy.Original, Shaper.SizeOf(copy.Item.Node)));
    }

    private static Located Function(CopyKind kind, FoundFunction copy, FoundFunction original, int nodes)
    {
        var lines = LineOf(copy.Node, copy.Node.Span.End) - copy.Metrics.Line + 1;
        var duplicate = new Duplicate(kind, copy.Metrics.Name, copy.Metrics.Line, lines, nodes, original.Metrics.Name, original.Metrics.Line);
        return new Located(copy.Node.SpanStart, copy.Node.Span.End, duplicate);
    }

    private static Located Block(SyntaxNode root, CopiedBlock block, IReadOnlyList<FoundFunction> found)
    {
        var line = LineOf(root, block.Start);
        var duplicate = new Duplicate(CopyKind.Block, EnclosingName(found, block.Start), line,
            LineOf(root, block.End) - line + 1, block.Nodes, EnclosingName(found, block.OriginalStart), LineOf(root, block.OriginalStart));
        return new Located(block.Start, block.End, duplicate);
    }

    /// <summary>The innermost function around a position; functions are found outermost first.</summary>
    private static string EnclosingName(IReadOnlyList<FoundFunction> found, int position) =>
        found.LastOrDefault(fn => fn.Node.SpanStart <= position && position < fn.Node.Span.End)?.Metrics.Name ?? "(top level)";

    private static int LineOf(SyntaxNode node, int position) =>
        node.SyntaxTree.GetLineSpan(new TextSpan(position, 0)).StartLinePosition.Line + 1;
}
