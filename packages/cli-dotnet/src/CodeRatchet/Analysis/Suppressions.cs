// Findings a project has accepted, marked in the code with a comment and a reason, read as the npm
// CLI reads them (suppress.ts). A comment that starts `code-ratchet-ignore <rule>[, <rule>…]: <reason>`
// covers the function right below it, and one that starts `code-ratchet-ignore-file` the whole
// file. A suppressed finding costs nothing but is still reported, with its reason, so an exception
// stays visible. A comment that cannot be used is reported as an `invalid-suppression` finding.
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeRatchet.Analysis;

/// <summary>A function's first and last line.</summary>
internal sealed record LineRange(int Line, int End);

/// <summary>A `code-ratchet-ignore` comment, read: a Suppression or a BadSuppression.</summary>
internal abstract record ReadComment(int Line);

/// <summary>
/// A usable comment: the rules it names, and the lines whose findings it covers, From to To, but
/// not those of the functions nested there (Except). WholeFile for `code-ratchet-ignore-file`.
/// </summary>
internal sealed record Suppression(
    int Line,
    IReadOnlyList<string> Rules,
    string Reason,
    bool WholeFile,
    int From,
    int To,
    IReadOnlyList<LineRange> Except) : ReadComment(Line)
{
    /// <summary>Whether `line` is the suppression's function's own, rather than a nested function's.</summary>
    public bool Covers(int line) =>
        line >= From && line <= To && !Except.Any(fn => line >= fn.Line && line <= fn.End);
}

internal sealed record BadSuppression(int Line, string Problem) : ReadComment(Line);

internal sealed record SuppressionComments(IReadOnlyList<Suppression> Suppressions, IReadOnlyList<BadSuppression> Invalid);

internal static partial class Suppressions
{
    public const string NeedsReason =
        "needs a rule id and a reason, as in code-ratchet-ignore long-function: why it is accepted";

    public const string NoFunction =
        "has no function right below it; put it on the line above the function, or use code-ratchet-ignore-file for the file";

    // Letters spelled out, as `\w` takes in more letters in .NET than in JavaScript.
    [GeneratedRegex(@"^code-ratchet-ignore(-file)?(?![A-Za-z0-9_-])")]
    private static partial Regex Marker();

    [GeneratedRegex(@"^([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)\s*:\s*(\S[\s\S]*)$")]
    private static partial Regex RulesAndReason();

    /// <summary>What may stand between a comment and its function: blank lines, comments, decorators, attributes.</summary>
    [GeneratedRegex(@"^\s*($|//|/\*|\*|@|\[)")]
    private static partial Regex Between();

    [GeneratedRegex(@"^[/*]+")]
    private static partial Regex LeadingDelimiters();

    [GeneratedRegex(@"\*+/?$")]
    private static partial Regex TrailingDelimiters();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    /// <summary>A comment's text, and the lines it starts and ends on.</summary>
    private sealed record Comment(string Text, int Line, int EndLine);

    private sealed record Marked(Comment Comment, bool WholeFile, string Body);

    /// <summary>The file's text, for what lies between a comment and the function below it.</summary>
    private sealed record Source(IReadOnlyList<string> Lines, IReadOnlyList<LineRange> Functions);

    private static readonly LineRange WholeFile = new(1, int.MaxValue);

    /// <summary>
    /// The file's suppression comments, each tied to the function right below it or to the file;
    /// null when there are none.
    /// </summary>
    public static SuppressionComments? Read(SyntaxNode root, string text, IReadOnlyList<LineRange> functions)
    {
        var marked = CommentsIn(root).SelectMany(MarkedComment).ToList();
        if (marked.Count == 0) return null;
        var source = new Source(text.Split('\n'), functions);
        var read = marked.Select(m => ReadOne(m, source)).ToList();
        return new SuppressionComments([.. read.OfType<Suppression>()], [.. read.OfType<BadSuppression>()]);
    }

    private static IEnumerable<Comment> CommentsIn(SyntaxNode root) =>
        root.DescendantTrivia()
            .Where(trivia => trivia.IsKind(SyntaxKind.SingleLineCommentTrivia)
                || trivia.IsKind(SyntaxKind.MultiLineCommentTrivia)
                || trivia.IsKind(SyntaxKind.SingleLineDocumentationCommentTrivia)
                || trivia.IsKind(SyntaxKind.MultiLineDocumentationCommentTrivia))
            .Select(trivia =>
            {
                var text = trivia.ToFullString().TrimEnd();
                var line = trivia.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
                // A `///` comment's span runs on to the next line; its text doesn't.
                return new Comment(text, line, line + text.Count(c => c == '\n'));
            });

    /// <summary>
    /// A comment's words, without the `/` and `*` a comment starts its lines with, so a doc comment
    /// reads as a `//` comment does.
    /// </summary>
    internal static string CommentWords(string text) =>
        string.Join(' ', text.Split('\n')
            .Select(line => TrailingDelimiters().Replace(LeadingDelimiters().Replace(line.Trim(), ""), "").Trim())
            .Where(line => line.Length > 0));

    private static IEnumerable<Marked> MarkedComment(Comment comment)
    {
        var text = CommentWords(comment.Text);
        var marker = Marker().Match(text);
        if (!marker.Success) return [];
        return [new Marked(comment, marker.Groups[1].Success, text[marker.Length..].Trim())];
    }

    private static ReadComment ReadOne(Marked marked, Source source)
    {
        var line = marked.Comment.Line;
        var parsed = RulesAndReason().Match(marked.Body);
        if (!parsed.Success) return new BadSuppression(line, NeedsReason);
        var target = marked.WholeFile ? WholeFile : FunctionBelow(source, marked.Comment.EndLine);
        if (target is null) return new BadSuppression(line, NoFunction);
        var rules = parsed.Groups[1].Value.Split(',').Select(rule => rule.Trim()).ToList();
        var reason = Spaces().Replace(parsed.Groups[2].Value, " ").Trim();
        var except = marked.WholeFile ? [] : NestedIn(target, source.Functions);
        return new Suppression(line, rules, reason, marked.WholeFile, target.Line, target.End, except);
    }

    /// <summary>
    /// The function right below `line`, with nothing but blank lines, comments and attributes
    /// between; of two on the same line, the outer one.
    /// </summary>
    private static LineRange? FunctionBelow(Source source, int line)
    {
        var next = source.Functions.Where(fn => fn.Line > line).OrderBy(fn => fn.Line).ThenByDescending(fn => fn.End).FirstOrDefault();
        if (next is null) return null;
        var between = source.Lines.Skip(line).Take(next.Line - 1 - line);
        return between.All(text => Between().IsMatch(text)) ? next : null;
    }

    /// <summary>Functions that start inside `outer`, after its first line.</summary>
    private static List<LineRange> NestedIn(LineRange outer, IReadOnlyList<LineRange> functions) =>
        [.. functions.Where(fn => fn.Line > outer.Line && fn.End <= outer.End)];
}
