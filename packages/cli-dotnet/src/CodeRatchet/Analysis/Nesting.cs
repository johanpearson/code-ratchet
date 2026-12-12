// How deep control structures nest in a function, as the npm CLI measures it: if, switch, catch
// and loops each open a level, and `else if` continues its `if`'s level instead of going deeper,
// so a chain of them does not read as a pyramid. A nested function starts again from 0.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class Nesting
{
    public static int MaxDepth(SyntaxNode function)
    {
        var body = Functions.BodyOf(function);
        return body is null || Functions.IsFunction(body) ? 0 : Deepest(body, 0);
    }

    /// <summary>Top-level statements of a block body that nest control structures two or more deep.</summary>
    public static int NestedBlocks(SyntaxNode function) =>
        Functions.BodyOf(function) is BlockSyntax block ? block.Statements.Count(s => Deepest(s, 0) >= 2) : 0;

    private static int Deepest(SyntaxNode node, int depth)
    {
        var inside = Opens(node) ? depth + 1 : depth;
        var deepest = inside;
        foreach (var child in node.ChildNodes())
        {
            if (Functions.IsFunction(child)) continue;
            deepest = Math.Max(deepest, Deepest(child, IsElseIf(node, child) ? depth : inside));
        }
        return deepest;
    }

    private static bool Opens(SyntaxNode node) => node is IfStatementSyntax
        or SwitchStatementSyntax
        or CatchClauseSyntax
        or ForStatementSyntax
        or CommonForEachStatementSyntax
        or WhileStatementSyntax
        or DoStatementSyntax;

    /// <summary>The `else` of an `if` whose body is another `if`.</summary>
    private static bool IsElseIf(SyntaxNode node, SyntaxNode child) =>
        node is IfStatementSyntax && child is ElseClauseSyntax { Statement: IfStatementSyntax };
}
