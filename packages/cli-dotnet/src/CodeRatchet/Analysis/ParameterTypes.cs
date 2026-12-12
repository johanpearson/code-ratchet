// What a function's parameters say about its interface: how many are typed, strings, or other
// built-in types. Across a file, a mostly-string or mostly-primitive interface is the smell.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class ParameterTypes
{
    private static readonly HashSet<SyntaxKind> Primitive =
    [
        SyntaxKind.StringKeyword, SyntaxKind.BoolKeyword, SyntaxKind.CharKeyword,
        SyntaxKind.IntKeyword, SyntaxKind.LongKeyword, SyntaxKind.ShortKeyword, SyntaxKind.ByteKeyword,
        SyntaxKind.UIntKeyword, SyntaxKind.ULongKeyword, SyntaxKind.UShortKeyword, SyntaxKind.SByteKeyword,
        SyntaxKind.DoubleKeyword, SyntaxKind.FloatKeyword, SyntaxKind.DecimalKeyword,
    ];

    public static Parameters Of(SyntaxNode function)
    {
        var parameters = ListOf(function);
        var types = parameters.Select(p => Bare(p.Type)).ToList();
        return new Parameters(
            Count: parameters.Count,
            Typed: types.Count(t => t is not null),
            Strings: types.Count(t => t is PredefinedTypeSyntax p && p.Keyword.IsKind(SyntaxKind.StringKeyword)),
            Primitives: types.Count(t => t is PredefinedTypeSyntax p && Primitive.Contains(p.Keyword.Kind())));
    }

    private static SeparatedSyntaxList<ParameterSyntax> ListOf(SyntaxNode function) => function switch
    {
        BaseMethodDeclarationSyntax method => method.ParameterList.Parameters,
        LocalFunctionStatementSyntax local => local.ParameterList.Parameters,
        ParenthesizedLambdaExpressionSyntax lambda => lambda.ParameterList.Parameters,
        SimpleLambdaExpressionSyntax lambda => SyntaxFactory.SingletonSeparatedList(lambda.Parameter),
        AnonymousMethodExpressionSyntax method => method.ParameterList?.Parameters ?? default,
        IndexerDeclarationSyntax indexer => indexer.ParameterList.Parameters,
        _ => default,
    };

    /// <summary>`string?` is still a string.</summary>
    private static TypeSyntax? Bare(TypeSyntax? type) => type is NullableTypeSyntax nullable ? nullable.ElementType : type;
}
