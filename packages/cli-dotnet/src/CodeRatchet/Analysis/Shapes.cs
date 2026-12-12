// Code's shape: a syntax tree with variable names and literal values blanked out, so a copy that
// only renamed things or changed its values has the same shape. Member names are kept: reading
// `a.Start` and `a.End` is different code. Wrapper nodes that ESTree has no counterpart for, such
// as argument lists, are seen through, so sizes in nodes mean about as much code as in the npm CLI.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal enum Blanking { NamesAndLiterals, Literals }

/// <summary>A subtree's shape as a number, and its size in syntax-tree nodes.</summary>
internal readonly record struct Shaped(int Id, int Nodes);

/// <summary>
/// Numbers each subtree by its shape. Two subtrees get the same number when they have the same
/// shape. Without a depth limit each node is shaped once, so shaping every statement in a file is
/// linear in its size; shapes cut off at a depth depend on where the walk started, so they are not
/// remembered.
/// </summary>
internal sealed class Shaper(Blanking blank, int maxDepth = int.MaxValue)
{
    private readonly Dictionary<string, int> ids = new(StringComparer.Ordinal);
    private readonly Dictionary<SyntaxNode, Shaped> memo = [];

    public Shaped Of(SyntaxNode node) => Shape(node, 0);

    private Shaped Shape(SyntaxNode node, int depth)
    {
        if (maxDepth == int.MaxValue && memo.TryGetValue(node, out var seen)) return seen;
        var parts = new List<string> { node.Kind().ToString() };
        parts.AddRange(OwnTokens(node));
        var nodes = 1;
        if (depth < maxDepth)
        {
            foreach (var child in ChildrenOf(node))
            {
                var inner = Shape(child, depth + 1);
                parts.Add(inner.Id.ToString(System.Globalization.CultureInfo.InvariantCulture));
                nodes += inner.Nodes;
            }
        }
        var text = string.Join(' ', parts);
        if (!ids.TryGetValue(text, out var id))
        {
            id = ids.Count;
            ids[text] = id;
        }
        var shaped = new Shaped(id, nodes);
        if (maxDepth == int.MaxValue) memo[node] = shaped;
        return shaped;
    }

    /// <summary>What a node's own tokens say: keywords always, names when kept, literal values never.</summary>
    private IEnumerable<string> OwnTokens(SyntaxNode node) =>
        node.ChildTokens()
            .Where(token => token.IsKeyword() || (token.IsKind(SyntaxKind.IdentifierToken) && KeepsName(node)))
            .Select(token => token.Text);

    private bool KeepsName(SyntaxNode node) => blank == Blanking.Literals || IsMemberName(node);

    /// <summary>`a.Start`, `a?.Start` and `new P { Start = 1 }` name a member, not a variable.</summary>
    private static bool IsMemberName(SyntaxNode node) => node.Parent switch
    {
        MemberAccessExpressionSyntax access => access.Name == node,
        MemberBindingExpressionSyntax => true,
        AssignmentExpressionSyntax { Parent: InitializerExpressionSyntax } assignment => assignment.Left == node,
        _ => false,
    };

    /// <summary>A node's children, seeing through wrappers.</summary>
    public static IEnumerable<SyntaxNode> ChildrenOf(SyntaxNode node) =>
        node.ChildNodes().SelectMany(child => IsWrapper(child) ? ChildrenOf(child) : [child]);

    private static bool IsWrapper(SyntaxNode node) => node is BaseArgumentListSyntax
        or ArgumentSyntax
        or BaseParameterListSyntax
        or EqualsValueClauseSyntax;

    /// <summary>A node's size in syntax-tree nodes, wrappers not counted.</summary>
    public static int SizeOf(SyntaxNode node) => 1 + ChildrenOf(node).Sum(SizeOf);
}
