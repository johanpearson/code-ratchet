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

    /// <summary>
    /// Bodies of branches, loops, `catch` clauses and `switch` sections that hold another control
    /// structure, at any depth. The npm CLI counts only the top-level statements of the function
    /// that nest two deep; C# methods often wrap their logic in one `foreach` or `try`, and then
    /// every bump sits inside that one statement and would count once.
    /// </summary>
    public static int NestedBlocks(SyntaxNode function)
    {
        var body = Functions.BodyOf(function);
        return body is null ? 0 : Inside(body).SelectMany(BodiesOf).Count(HoldsControl);
    }

    private static IEnumerable<SyntaxNode> BodiesOf(SyntaxNode node) => node switch
    {
        IfStatementSyntax branch => BranchesOf(branch),
        CatchClauseSyntax handler => [handler.Block],
        SwitchSectionSyntax section => [section],
        _ => LoopBodyOf(node) is { } body ? [body] : [],
    };

    /// <summary>An `if` body, and its `else` body unless that is an `else if`, which is measured as an `if` of its own.</summary>
    private static IEnumerable<SyntaxNode> BranchesOf(IfStatementSyntax branch) =>
        branch.Else is { Statement: not IfStatementSyntax } otherwise ? [branch.Statement, otherwise.Statement] : [branch.Statement];

    private static StatementSyntax? LoopBodyOf(SyntaxNode node) => node switch
    {
        ForStatementSyntax loop => loop.Statement,
        CommonForEachStatementSyntax loop => loop.Statement,
        WhileStatementSyntax loop => loop.Statement,
        DoStatementSyntax loop => loop.Statement,
        _ => null,
    };

    /// <summary>A control structure inside the body, the body itself left out unless it is a `switch` section's statement.</summary>
    private static bool HoldsControl(SyntaxNode body) =>
        Inside(body).Any(node => (node != body || body is SwitchSectionSyntax) && Opens(node) && node is not CatchClauseSyntax);

    /// <summary>A node and what is inside it, without functions nested in it.</summary>
    private static IEnumerable<SyntaxNode> Inside(SyntaxNode node) =>
        node.DescendantNodesAndSelf(child => child == node || !Functions.IsFunction(child))
            .Where(child => child == node || !Functions.IsFunction(child));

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
