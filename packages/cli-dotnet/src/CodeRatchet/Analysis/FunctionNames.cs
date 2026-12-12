// What to call a function in a finding, and the name other code uses it by.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class FunctionNames
{
    public static string NameOf(SyntaxNode function) => function switch
    {
        AnonymousFunctionExpressionSyntax lambda => LambdaName(lambda),
        AccessorDeclarationSyntax accessor => $"{OwnerOf(accessor)}.{accessor.Keyword.Text}",
        BaseMethodDeclarationSyntax method => MethodName(method),
        LocalFunctionStatementSyntax local => local.Identifier.Text,
        PropertyDeclarationSyntax property => property.Identifier.Text,
        _ => "this[]",
    };

    /// <summary>
    /// The name other code uses the function by: a member's or local function's name, or the name a
    /// lambda is assigned to. Null for a callback, which has no name of its own.
    /// </summary>
    public static string? OwnNameOf(SyntaxNode function) => function switch
    {
        AnonymousFunctionExpressionSyntax lambda => AssignedName(lambda),
        AccessorDeclarationSyntax accessor => OwnerOf(accessor),
        DestructorDeclarationSyntax => null,
        _ => NameOf(function),
    };

    private static string MethodName(BaseMethodDeclarationSyntax method) => method switch
    {
        MethodDeclarationSyntax named => named.Identifier.Text,
        ConstructorDeclarationSyntax constructor => constructor.Identifier.Text,
        DestructorDeclarationSyntax destructor => $"~{destructor.Identifier.Text}",
        OperatorDeclarationSyntax op => $"operator {op.OperatorToken.Text}",
        ConversionOperatorDeclarationSyntax conversion => $"operator {conversion.Type}",
        _ => "<method>",
    };

    private static string OwnerOf(AccessorDeclarationSyntax accessor) =>
        accessor.Parent?.Parent switch
        {
            PropertyDeclarationSyntax property => property.Identifier.Text,
            EventDeclarationSyntax @event => @event.Identifier.Text,
            IndexerDeclarationSyntax => "this[]",
            _ => "<accessor>",
        };

    /// <summary>A lambda is named after what it is assigned to or passed into, as people refer to it.</summary>
    private static string LambdaName(AnonymousFunctionExpressionSyntax lambda) =>
        AssignedName(lambda) ?? (lambda.Parent is ArgumentSyntax { Parent.Parent: InvocationExpressionSyntax call }
            ? $"{CalleeName(call)} callback"
            : "lambda");

    private static string? AssignedName(AnonymousFunctionExpressionSyntax lambda) => lambda.Parent switch
    {
        EqualsValueClauseSyntax { Parent: VariableDeclaratorSyntax variable } => variable.Identifier.Text,
        EqualsValueClauseSyntax { Parent: PropertyDeclarationSyntax property } => property.Identifier.Text,
        AssignmentExpressionSyntax assignment when assignment.IsKind(SyntaxKind.SimpleAssignmentExpression)
            => assignment.Left.ToString(),
        _ => null,
    };

    private static string CalleeName(InvocationExpressionSyntax call) => call.Expression switch
    {
        MemberAccessExpressionSyntax member => member.Name.Identifier.Text,
        SimpleNameSyntax name => name.Identifier.Text,
        _ => "call",
    };
}
