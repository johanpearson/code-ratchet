// Cognitive complexity after SonarSource's definition, as the npm CLI measures it: +1 for each
// break in linear flow, plus the current nesting for structures that nest. Nested functions are
// measured on their own. Only && and || count as logical operators, as in Sonar's C# rules.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal sealed class Cognitive
{
    private readonly SyntaxNode body;
    private int total;

    private Cognitive(SyntaxNode body) => this.body = body;

    public static int Of(SyntaxNode? body)
    {
        if (body is null) return 0;
        var walk = new Cognitive(body);
        walk.Walk(body, 0);
        return walk.total;
    }

    private void Walk(SyntaxNode node, int nesting)
    {
        if (node != body && Functions.IsFunction(node)) return;
        switch (node)
        {
            case IfStatementSyntax ifStatement:
                total += 1 + nesting;
                Branches(ifStatement, nesting);
                break;
            case BinaryExpressionSyntax binary when IsLogical(binary):
                Logical(binary, nesting);
                break;
            case GotoStatementSyntax:
                total += 1;
                break;
            default:
                if (Nests(node)) total += 1 + nesting;
                WalkChildren(node, Nests(node) ? nesting + 1 : nesting);
                break;
        }
    }

    private void WalkChildren(SyntaxNode node, int nesting)
    {
        foreach (var child in node.ChildNodes()) Walk(child, nesting);
    }

    /// <summary>The condition and body of an `if`, then whatever follows `else`.</summary>
    private void Branches(IfStatementSyntax node, int nesting)
    {
        Walk(node.Condition, nesting);
        Walk(node.Statement, nesting + 1);
        if (node.Else is null) return;
        total += 1;
        if (node.Else.Statement is IfStatementSyntax elseIf) Branches(elseIf, nesting);
        else Walk(node.Else.Statement, nesting + 1);
    }

    /// <summary>One point per run of the same operator: `a && b && c || d` scores 2.</summary>
    private void Logical(BinaryExpressionSyntax node, int nesting)
    {
        var operators = new List<SyntaxKind>();
        var operands = new List<SyntaxNode>();
        Flatten(node, operators, operands);
        total += operators.Where((op, i) => i == 0 || op != operators[i - 1]).Count();
        foreach (var operand in operands) Walk(operand, nesting);
    }

    private static void Flatten(ExpressionSyntax node, List<SyntaxKind> operators, List<SyntaxNode> operands)
    {
        var inner = node is ParenthesizedExpressionSyntax parenthesized ? parenthesized.Expression : node;
        if (inner is not BinaryExpressionSyntax binary || !IsLogical(binary))
        {
            operands.Add(node);
            return;
        }
        Flatten(binary.Left, operators, operands);
        operators.Add(binary.Kind());
        Flatten(binary.Right, operators, operands);
    }

    private static bool IsLogical(BinaryExpressionSyntax node) =>
        node.IsKind(SyntaxKind.LogicalAndExpression) || node.IsKind(SyntaxKind.LogicalOrExpression);

    private static bool Nests(SyntaxNode node) => node is ConditionalExpressionSyntax
        or SwitchStatementSyntax
        or SwitchExpressionSyntax
        or CatchClauseSyntax
        or ForStatementSyntax
        or CommonForEachStatementSyntax
        or WhileStatementSyntax
        or DoStatementSyntax;
}
