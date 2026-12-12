// The paths through one function body (cyclomatic complexity), its compound branch conditions,
// and which of its code lines belong to functions nested in it, all in one walk. Nested functions
// are left to their own measurement.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal sealed record PathMetrics(int Cyclomatic, IReadOnlyList<Condition> Conditions, IReadOnlySet<int> NestedLines);

internal static class Paths
{
    public static PathMetrics Of(SyntaxNode? body)
    {
        var cyclomatic = 1;
        var conditions = new List<Condition>();
        var nestedLines = new HashSet<int>();
        void Walk(SyntaxNode node)
        {
            if (node != body && Functions.IsFunction(node))
            {
                nestedLines.UnionWith(Lines.CodeLinesOf(node));
                return;
            }
            if (AddsPath(node)) cyclomatic++;
            if (ConditionOf(node) is { } condition && LogicalOperators(condition) is var operators and > 0)
            {
                conditions.Add(new Condition(Lines.StartOf(condition), operators));
            }
            foreach (var child in node.ChildNodes()) Walk(child);
        }
        if (body is not null) Walk(body);
        return new PathMetrics(cyclomatic, conditions, nestedLines);
    }

    /// <summary>
    /// Each branch, loop, `catch`, `case`, `&&` and `||` adds a path, and so does each `?.` chain: a
    /// way past part of the function. `??` does not, because it only supplies a default value.
    /// Unlike the npm CLI, `throw` does not either: C# guards its arguments with `if (x == null)
    /// throw ...`, and the `if` already counts, so a method with six guard clauses would otherwise
    /// read as twice as complex as it is.
    /// </summary>
    private static bool AddsPath(SyntaxNode node) => IsBranch(node) || IsWayOut(node);

    private static bool IsBranch(SyntaxNode node) => node switch
    {
        IfStatementSyntax or ConditionalExpressionSyntax or CatchClauseSyntax => true,
        ForStatementSyntax or CommonForEachStatementSyntax or WhileStatementSyntax or DoStatementSyntax => true,
        CaseSwitchLabelSyntax or CasePatternSwitchLabelSyntax => true,
        SwitchExpressionArmSyntax arm => arm.Pattern is not DiscardPatternSyntax,
        _ => false,
    };

    private static bool IsWayOut(SyntaxNode node) => node switch
    {
        BinaryExpressionSyntax binary => binary.IsKind(SyntaxKind.LogicalAndExpression) || binary.IsKind(SyntaxKind.LogicalOrExpression),
        // `a?.b?.c` is one chain: count the outermost `?.` only.
        ConditionalAccessExpressionSyntax access => access.Parent is not ConditionalAccessExpressionSyntax,
        _ => false,
    };

    private static ExpressionSyntax? ConditionOf(SyntaxNode node) => node switch
    {
        IfStatementSyntax ifStatement => ifStatement.Condition,
        ConditionalExpressionSyntax conditional => conditional.Condition,
        WhileStatementSyntax whileStatement => whileStatement.Condition,
        DoStatementSyntax doStatement => doStatement.Condition,
        ForStatementSyntax forStatement => forStatement.Condition,
        _ => null,
    };

    /// <summary>The `&&`, `||` and `??` operators in a condition, nested functions left out.</summary>
    private static int LogicalOperators(SyntaxNode node) =>
        node.DescendantNodesAndSelf(descend => !Functions.IsFunction(descend))
            .Count(n => n.IsKind(SyntaxKind.LogicalAndExpression)
                || n.IsKind(SyntaxKind.LogicalOrExpression)
                || n.IsKind(SyntaxKind.CoalesceExpression));
}
