using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class SuppressionsTests
{
    private const string Nested = """
            public static int Check(int a)
            {
                if (a > 0) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }
                return 0;
            }
        """;

    private static Scored ScoreOf(string members) =>
        Source.ScoreOf(new SourceFile("src/Cart.cs", $"public static class Cart\n{{\n{members}\n}}\n"), Config.Default.Files)!;

    /// <summary>Two copied methods have other findings too, which are beside the point here.</summary>
    private static List<string> RulesOf(string members) =>
        [.. ScoreOf(members).Findings
            .Where(f => f.Rule is "nesting-depth" or Score.InvalidSuppression)
            .Select(f => f.Suppressed == true ? $"{f.Rule} (suppressed)" : f.Rule)];

    private static string Twice(string first) => $"{first}\n{Nested.Replace("Check", "CheckAgain", StringComparison.Ordinal)}";

    [Fact]
    public void SuppressesTheRuleInTheNextMethodWithItsReasonAtNoCost()
    {
        var scored = ScoreOf($"    // code-ratchet-ignore nesting-depth, nested-blocks: a lookup table, see #12\n    [Pure]\n{Nested}");
        Assert.Equal(10, scored.Score);
        Assert.Equal(["nested-blocks", "nesting-depth"], scored.Findings.Select(f => f.Rule).Order(StringComparer.Ordinal));
        Assert.All(scored.Findings, f => Assert.Equal((true, "a lookup table, see #12"), (f.Suppressed, f.Reason)));
    }

    [Theory]
    [InlineData("    /* code-ratchet-ignore long-function, nesting-depth: by hand */\n", "nesting-depth (suppressed)|nesting-depth")]
    [InlineData("    // code-ratchet-ignore long-function: no\n", "nesting-depth|nesting-depth")]
    [InlineData("    // code-ratchet-ignore nesting-depth: why\n\n    // more\n    [Pure]\n", "nesting-depth (suppressed)|nesting-depth")]
    [InlineData("    /// code-ratchet-ignore nesting-depth: a lookup table\n", "nesting-depth (suppressed)|nesting-depth")]
    [InlineData("    /**\n     * code-ratchet-ignore nesting-depth: a lookup table\n     */\n", "nesting-depth (suppressed)|nesting-depth")]
    [InlineData("    // code-ratchet-ignore-file nesting-depth: ported as is\n", "nesting-depth (suppressed)|nesting-depth (suppressed)")]
    [InlineData("    // code-ratchet-ignore-file invalid-suppression: no\n", "invalid-suppression|nesting-depth|nesting-depth")]
    [InlineData("    // see code-ratchet-ignore in the README\n    // code-ratchet-ignored\n    /// <summary>code-ratchet-ignore nesting-depth: doc</summary>\n", "nesting-depth|nesting-depth")]
    public void CoversWhatTheNpmCliCovers(string comments, string expected)
    {
        Assert.Equal(expected.Split('|'), RulesOf(Twice(comments + Nested)));
    }

    [Theory]
    [InlineData("// code-ratchet-ignore nesting-depth", Suppressions.NeedsReason)]
    [InlineData("// code-ratchet-ignore nesting-depth:   ", Suppressions.NeedsReason)]
    [InlineData("// code-ratchet-ignore: because", Suppressions.NeedsReason)]
    [InlineData("// code-ratchet-ignore deep-nesting: why", "names an unknown rule: deep-nesting")]
    [InlineData("// code-ratchet-ignore long-file: why", "use code-ratchet-ignore-file")]
    [InlineData("// code-ratchet-ignore nesting-depth: why\n    public const int X = 1;", Suppressions.NoFunction)]
    public void ReportsAnUnusableCommentAndSuppressesNothing(string comment, string problem)
    {
        var findings = ScoreOf($"    {comment}\n{Nested}").Findings;
        Assert.Equal([Score.InvalidSuppression, "nesting-depth"], RulesOf($"    {comment}\n{Nested}"));
        Assert.Equal(3, findings[0].Line);
        Assert.EndsWith(problem, findings[0].Message, StringComparison.Ordinal);
        Assert.DoesNotContain(findings, f => f.Suppressed == true);
    }

    [Fact]
    public void ReportsACommentWithNoMethodAfterIt()
    {
        var members = $"{Nested}\n    // code-ratchet-ignore nesting-depth: why\n";
        Assert.Equal(["nesting-depth", Score.InvalidSuppression], RulesOf(members));
        Assert.True(ScoreOf(members).Score < 10);
    }

    [Fact]
    public void LeavesOutTheFunctionsNestedInTheOneBelowIt()
    {
        var members = """
                // code-ratchet-ignore nesting-depth, nested-blocks: the outer method only
                public static int Outer(int a)
                {
                    int Inner(int b)
                    {
                        if (b > 0) { if (b > 1) { if (b > 2) { if (b > 3) { return 4; } } } }
                        return 0;
                    }
                    return Inner(a);
                }
            """;
        Assert.Contains("nesting-depth", RulesOf(members));
    }

    [Fact]
    public void LeavesStringsThatLookLikeAComment()
    {
        var text = "    public const string S = \"// code-ratchet-ignore x\";\n" + Nested;
        Assert.Equal(["nesting-depth"], RulesOf(text));
    }
}
