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

    private static FileLinePositionSpan LineSpanOf(SyntaxNode node) => node.GetLocation().GetLineSpan();
}
