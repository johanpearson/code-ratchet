// Low cohesion: LCOM4 per class. A class's methods and properties with logic are linked when one
// uses another or when both use the same field, auto-property or primary constructor parameter.
// Each separate group counts; a cohesive class has one. Constructors are left out, since they set
// every field and would join everything. Test methods count as one member together, as tests in a
// JavaScript module's top-level code do: each test stands alone by design.
//
// A file counts its least cohesive class. One class per file is the norm in C#, and a class with a
// small nested helper type is not two unrelated groups; several classes in one file is a question
// of how files are organised, not of cohesion.
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace CodeRatchet.Analysis;

internal static class Cohesion
{
    /// <summary>A member: the names it binds, the code that runs for it, and whether it is counted or only links others.</summary>
    private sealed record Member(IReadOnlyList<string> Names, SyntaxNode? Code, bool Counted);

    /// <summary>All test methods together, under one name.</summary>
    private const string Tests = "(tests)";

    private static readonly HashSet<string> TestAttributes =
        ["Fact", "Theory", "Test", "TestCase", "TestCaseSource", "TestMethod", "DataTestMethod"];

    public static int Of(SyntaxNode root) =>
        root.DescendantNodes().OfType<TypeDeclarationSyntax>()
            .Where(t => t is not InterfaceDeclarationSyntax)
            .Select(GroupsIn)
            .DefaultIfEmpty(0)
            .Max();

    private static int GroupsIn(TypeDeclarationSyntax type)
    {
        var members = MembersOf(type).ToList();
        var groups = new UnionFind();
        var known = members.SelectMany(m => m.Names).ToHashSet(StringComparer.Ordinal);
        foreach (var member in members.Where(m => m.Code is not null))
        {
            var used = member.Code!.DescendantNodes().OfType<IdentifierNameSyntax>().Select(i => i.Identifier.Text);
            foreach (var name in used.Where(known.Contains)) groups.Join(name, member.Names[0]);
        }
        return members.Where(m => m.Counted).Select(m => groups.Find(m.Names[0])).Distinct(StringComparer.Ordinal).Count();
    }

    private static IEnumerable<Member> MembersOf(TypeDeclarationSyntax type)
    {
        var parameters = type.ParameterList?.Parameters.Select(p => p.Identifier.Text) ?? [];
        foreach (var name in parameters) yield return new Member([name], null, false);
        foreach (var member in type.Members)
        {
            if (MemberOf(member) is { } found) yield return found;
        }
    }

    private static Member? MemberOf(MemberDeclarationSyntax member) => member switch
    {
        MethodDeclarationSyntax method => new Member([IsTest(method) ? Tests : method.Identifier.Text], method, Functions.IsFunction(method)),
        PropertyDeclarationSyntax property => new Member([property.Identifier.Text], property, HasLogic(property)),
        FieldDeclarationSyntax field => new Member([.. field.Declaration.Variables.Select(v => v.Identifier.Text)], field, false),
        EventFieldDeclarationSyntax @event => new Member([.. @event.Declaration.Variables.Select(v => v.Identifier.Text)], null, false),
        _ => null,
    };

    private static bool IsTest(MethodDeclarationSyntax method) =>
        method.AttributeLists.SelectMany(list => list.Attributes).Any(a => TestAttributes.Contains(AttributeName(a)));

    /// <summary>`[Fact]`, `[Xunit.Fact]` and `[FactAttribute]` all name Fact.</summary>
    private static string AttributeName(AttributeSyntax attribute)
    {
        var name = attribute.Name is QualifiedNameSyntax qualified ? qualified.Right.Identifier.Text : attribute.Name.ToString();
        return name.EndsWith("Attribute", StringComparison.Ordinal) ? name[..^"Attribute".Length] : name;
    }

    /// <summary>An expression body or an accessor with a body: not a plain auto-property.</summary>
    private static bool HasLogic(PropertyDeclarationSyntax property) =>
        property.ExpressionBody is not null || property.AccessorList?.Accessors.Any(Functions.IsFunction) == true;

    private sealed class UnionFind
    {
        private readonly Dictionary<string, string> parent = new(StringComparer.Ordinal);

        public string Find(string name)
        {
            if (!parent.TryGetValue(name, out var up) || up == name) return name;
            var top = Find(up);
            parent[name] = top;
            return top;
        }

        public void Join(string a, string b) => parent[Find(a)] = Find(b);
    }
}
