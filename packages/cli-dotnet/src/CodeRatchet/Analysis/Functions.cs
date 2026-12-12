// Which syntax nodes are functions, the body each is measured in, and the line to report it at.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class Functions
{
    /// <summary>A member or function with a body of its own; abstract and interface members have none.</summary>
    public static bool IsFunction(SyntaxNode node) => BodyOf(node) is not null;

    /// <summary>The body a function is measured in; null for anything else.</summary>
    public static SyntaxNode? BodyOf(SyntaxNode node) => node switch
    {
        BaseMethodDeclarationSyntax method => (SyntaxNode?)method.Body ?? method.ExpressionBody,
        AccessorDeclarationSyntax accessor => (SyntaxNode?)accessor.Body ?? accessor.ExpressionBody,
        LocalFunctionStatementSyntax local => (SyntaxNode?)local.Body ?? local.ExpressionBody,
        AnonymousFunctionExpressionSyntax lambda => lambda.Body,
        // `int Total => a + b;` is a getter with no accessor node.
        PropertyDeclarationSyntax property => property.ExpressionBody,
        IndexerDeclarationSyntax indexer => indexer.ExpressionBody,
        _ => null,
    };

    /// <summary>The line of a member's name, after any attributes; a lambda's own first line.</summary>
    public static int LineOf(SyntaxNode function)
    {
        var token = function switch
        {
            MethodDeclarationSyntax method => method.Identifier,
            ConstructorDeclarationSyntax constructor => constructor.Identifier,
            DestructorDeclarationSyntax destructor => destructor.Identifier,
            LocalFunctionStatementSyntax local => local.Identifier,
            PropertyDeclarationSyntax property => property.Identifier,
            AccessorDeclarationSyntax accessor => accessor.Keyword,
            _ => function.GetFirstToken(),
        };
        return token.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
    }
}
