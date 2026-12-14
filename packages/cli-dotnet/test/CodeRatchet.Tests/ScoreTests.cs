using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class ScoreTests
{
    private static FunctionMetrics Fn(string name = "F") => new() { Name = name, Line = 7 };

    private static List<Finding> FindingsFor(params FunctionMetrics[] functions) =>
        [.. Score.Of(new FileMetrics { Lines = 10, Functions = functions, NamedFunctions = functions.Length }).Findings];

    [Fact]
    public void ScoresTenWithNoFindings()
    {
        var scored = Score.Of(new FileMetrics { Functions = [Fn() with { MaxNesting = 3 }] });
        Assert.Equal(10, scored.Score);
        Assert.Empty(scored.Findings);
    }

    [Fact]
    public void ScoresOnePlusNineTimesTheDecayOfThePenalties()
    {
        // Penalties 0.25 and 0.75: 1 + 9·e^(−1/12), to two decimals.
        var scored = Score.Of(new FileMetrics { Functions = [Fn("A") with { MaxNesting = 4 }, Fn("B") with { MaxNesting = 6 }] });
        Assert.Equal(9.28, scored.Score);
        Assert.Equal("B: nested 6 deep (limit 3)", scored.Findings[1].Message);
    }

    [Theory]
    [InlineData(9.705, 9.71)]
    [InlineData(9.7049, 9.7)]
    [InlineData(1, 1)]
    public void RoundsHalvesUpLikeJavaScript(double score, double rounded)
    {
        Assert.Equal(rounded, Score.Round(score));
    }

    private static readonly Dictionary<string, (string Rule, FunctionMetrics Fn, double Penalty)> FunctionRuleCases = new()
    {
        ["cognitive"] = ("cognitive-complexity", Fn() with { Cognitive = 17 }, 0.12),
        ["cyclomatic"] = ("cyclomatic-complexity", Fn() with { Cyclomatic = 9, CyclomaticTotal = 10 }, 0.36),
        ["long"] = ("long-function", Fn() with { Lines = 70, Span = 70 }, 0.3),
        ["very long"] = ("long-function", Fn() with { Lines = 110, Span = 110 }, 0.7),
        ["long with nested"] = ("long-function", Fn() with { Lines = 20, Span = 70 }, 0.3),
        ["parameters"] = ("too-many-parameters", Fn() with { Parameters = new(6, 6, 0, 0) }, 0.2),
        ["nested blocks"] = ("nested-blocks", Fn() with { NestedBlocks = 3 }, 0.2),
    };

    public static TheoryData<string> FunctionRuleCaseNames => [.. FunctionRuleCases.Keys];

    [Theory]
    [MemberData(nameof(FunctionRuleCaseNames))]
    public void ScoresEachFunctionRuleBeyondItsLimit(string name)
    {
        var (rule, fn, penalty) = FunctionRuleCases[name];
        var finding = Assert.Single(FindingsFor(fn));
        Assert.Equal((rule, 7), (finding.Rule, finding.Line));
        Assert.Equal(penalty, finding.Penalty, 6);
    }

    [Fact]
    public void GivesConstructorsOneParameterMoreAndLeavesCallbacksOut()
    {
        Assert.Empty(FindingsFor(Fn() with { Constructor = true, Parameters = new(5, 5, 0, 0) }));
        var finding = Assert.Single(FindingsFor(Fn() with { Constructor = true, Parameters = new(6, 6, 0, 0) }));
        Assert.Equal(("too-many-parameters", 0.2), (finding.Rule, finding.Penalty));
        Assert.Empty(FindingsFor(Fn() with { Named = false, Parameters = new(6, 0, 0, 0) }));
    }

    [Fact]
    public void CostsTheSameForEveryParameterOverTheLimit()
    {
        var five = Assert.Single(FindingsFor(Fn() with { Parameters = new(5, 5, 0, 0) }));
        var nine = Assert.Single(FindingsFor(Fn() with { Parameters = new(9, 9, 0, 0) }));
        Assert.Equal(five.Penalty, nine.Penalty);
    }

    [Fact]
    public void LeavesLambdasInsideANamedFunctionToItsCyclomaticComplexity()
    {
        Assert.Empty(FindingsFor(Fn() with { Cyclomatic = 12, CyclomaticTotal = 12, InsideNamed = true, Named = false }));
    }

    [Fact]
    public void FindsAHubFunctionAndCompoundConditions()
    {
        var hub = Fn() with { Lines = 75, Span = 75, Cognitive = 20, MaxNesting = 3, Callers = 2, Conditions = [new(9, 2), new(10, 1)] };
        var findings = FindingsFor(hub);
        Assert.Contains(findings, f => f.Rule == "hub-function" && f.Penalty == 0.1);
        var condition = Assert.Single(findings, f => f.Rule == "compound-condition");
        Assert.Equal((9, "F: condition with 2 logical operators (limit 1)"), (condition.Line, condition.Message));
    }
}
