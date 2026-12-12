using Microsoft.CodeAnalysis;

namespace CodeRatchet.Analysis;

internal static class Lines
{
    /// <summary>The 1-based line a node starts on, leading comments left out.</summary>
    public static int StartOf(SyntaxNode node) => LineSpanOf(node).StartLinePosition.Line + 1;

    /// <summary>How many lines a node spans, from its first line to its last.</summary>
    public static int SpanOf(SyntaxNode node)
    {
        var span = LineSpanOf(node);
        return span.EndLinePosition.Line - span.StartLinePosition.Line + 1;
    }

    /// <summary>
    /// The 1-based lines of a node that hold code: blank lines and lines with only a comment left
    /// out, and every line of a string literal that spans several counted.
    /// </summary>
    public static HashSet<int> CodeLinesOf(SyntaxNode node)
    {
        var lines = new HashSet<int>();
        foreach (var token in node.DescendantTokens())
        {
            var span = token.GetLocation().GetLineSpan();
            for (var line = span.StartLinePosition.Line; line <= span.EndLinePosition.Line; line++) lines.Add(line + 1);
        }
        return lines;
    }

    private static FileLinePositionSpan LineSpanOf(SyntaxNode node) => node.GetLocation().GetLineSpan();
}
