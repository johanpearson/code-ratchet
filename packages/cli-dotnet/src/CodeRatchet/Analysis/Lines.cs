using Microsoft.CodeAnalysis;

namespace CodeRatchet.Analysis;

internal static class Lines
{
    /// <summary>The 1-based line a node starts on, leading comments left out.</summary>
    public static int StartOf(SyntaxNode node) => node.GetLocation().GetLineSpan().StartLinePosition.Line + 1;

    /// <summary>How many lines a node spans, from its first line to its last.</summary>
    public static int SpanOf(SyntaxNode node)
    {
        var span = node.GetLocation().GetLineSpan();
        return span.EndLinePosition.Line - span.StartLinePosition.Line + 1;
    }

    /// <summary>A file's lines, not counting the empty one after a final newline.</summary>
    public static int InFile(string text)
    {
        var body = text.EndsWith('\n') ? text[..^1] : text;
        return body.Length == 0 ? 0 : body.Count(c => c == '\n') + 1;
    }
}
