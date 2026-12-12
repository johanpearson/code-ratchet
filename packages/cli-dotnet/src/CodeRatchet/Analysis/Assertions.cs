// Assertion blocks in tests: runs of consecutive assertion statements, and which of them repeat an
// earlier block with only literal values changed. An assertion is a statement whose call chain
// starts at a class named like Assert (xUnit, NUnit, MSTest: Assert, CollectionAssert,
// StringAssert, ClassicAssert), or goes through FluentAssertions' Should() or a Shouldly ShouldX().
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

/// <summary>A run of assertions; CopyOf is the line of an earlier run with the same assertions, if this one repeats it.</summary>
internal sealed record AssertionBlock(int Line, int Length, int? CopyOf = null);

internal static class Assertions
{
    public static List<AssertionBlock> Find(SyntaxNode root)
    {
        var runs = Runs(root);
        var copies = Copies.Find(runs, new Shape<List<StatementSyntax>>(run => run, Blanking.Literals))
            .ToDictionary(copy => copy.Item, copy => Lines.StartOf(copy.Original[0]));
        return [.. runs.Select(run => new AssertionBlock(Lines.StartOf(run[0]), run.Count, copies.TryGetValue(run, out var line) ? line : null))];
    }

    /// <summary>Runs of two or more consecutive assertions in any block.</summary>
    private static List<List<StatementSyntax>> Runs(SyntaxNode root)
    {
        var runs = new List<List<StatementSyntax>>();
        foreach (var block in root.DescendantNodesAndSelf().OfType<BlockSyntax>())
        {
            var run = new List<StatementSyntax>();
            foreach (var statement in block.Statements.Append(null))
            {
                if (statement is not null && IsAssertion(statement))
                {
                    run.Add(statement);
                    continue;
                }
                if (run.Count > 1) runs.Add(run);
                run = [];
            }
        }
        return runs;
    }

    private static bool IsAssertion(StatementSyntax statement) =>
        statement is ExpressionStatementSyntax { Expression: var expression } && IsAssertionChain(expression);

    /// <summary>Walks the chain from its last call back to where it starts, awaited or not.</summary>
    private static bool IsAssertionChain(ExpressionSyntax expression)
    {
        var node = expression;
        while (true)
        {
            switch (node)
            {
                case AwaitExpressionSyntax awaited:
                    node = awaited.Expression;
                    break;
                case InvocationExpressionSyntax call:
                    if (IsShould(call.Expression)) return true;
                    node = call.Expression;
                    break;
                case MemberAccessExpressionSyntax access:
                    node = access.Expression;
                    break;
                default:
                    return node is IdentifierNameSyntax name && name.Identifier.Text.EndsWith("Assert", StringComparison.Ordinal);
            }
        }
    }

    private static bool IsShould(ExpressionSyntax callee) =>
        callee is MemberAccessExpressionSyntax access && access.Name.Identifier.Text.StartsWith("Should", StringComparison.Ordinal);
}
