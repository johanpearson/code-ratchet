using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class FileRulesTests
{
    private static FunctionMetrics Fn(int cyclomatic = 1, Parameters? parameters = null) =>
        new() { Name = "F", Line = 3, Cyclomatic = cyclomatic, CyclomaticTotal = cyclomatic, Parameters = parameters ?? Parameters.None };

    private static Finding Only(FileMetrics metrics, string rule)
    {
        var finding = Assert.Single(Score.Of(metrics, test: false).Findings, f => f.Rule == rule);
        Assert.Equal(1, finding.Line);
        return finding;
    }

    /// <summary>The same penalty however far past the limits, so a long file that grows scores the same.</summary>
    [Theory]
    [InlineData(1100, 80)]
    [InlineData(8000, 300)]
    public void FindsALongFileAndTooManyNamedFunctions(int codeLines, int namedFunctions)
    {
        var metrics = new FileMetrics { Lines = codeLines + 400, CodeLines = codeLines, NamedFunctions = namedFunctions, Functions = [Fn()] };
        Assert.Equal(0.5, Only(metrics, "long-file").Penalty, 6);
        Assert.Equal(0.4, Only(metrics, "function-count").Penalty, 6);
    }

    [Fact]
    public void CountsOnlyCodeLinesTowardsALongFile()
    {
        var metrics = new FileMetrics { Lines = 1500, CodeLines = 900, Functions = [Fn()] };
        Assert.DoesNotContain(Score.Of(metrics, test: false).Findings, f => f.Rule == "long-file");
    }

    [Fact]
    public void FindsManyBranchesSpreadOverTheFile()
    {
        // Five functions of 7 paths: 30 branches, mean 7, each under the per-function limit.
        var metrics = new FileMetrics { Lines = 100, Functions = [.. Enumerable.Repeat(Fn(cyclomatic: 7), 5)] };
        var finding = Only(metrics, "file-complexity");
        Assert.Equal("30 branches across the file's functions, mean cyclomatic complexity 7.0 (limits 25 and 4)", finding.Message);
        Assert.Equal(0.525, finding.Penalty, 6);
    }

    [Fact]
    public void LeavesBranchesInOneOrTwoFunctionsToTheFunctionRules()
    {
        var metrics = new FileMetrics { Lines = 100, Functions = [Fn(cyclomatic: 20), Fn(cyclomatic: 20)] };
        Assert.DoesNotContain(Score.Of(metrics, test: false).Findings, f => f.Rule == "file-complexity");
    }

    [Fact]
    public void FindsAnInterfaceOfMostlyStringsOrBuiltInTypes()
    {
        var metrics = new FileMetrics { Lines = 20, Functions = [Fn(parameters: new(4, 4, 4, 4)), Fn(parameters: new(3, 3, 2, 2))] };
        var strings = Only(metrics, "string-parameters");
        Assert.Equal(("6 of 7 function parameters are strings (limit 50%)", 0.5), (strings.Message, strings.Penalty));
        var primitives = Only(metrics, "primitive-parameters");
        Assert.StartsWith("6 of 7 typed parameters", primitives.Message, StringComparison.Ordinal);
        Assert.Equal(0.1, primitives.Penalty);
    }

    [Fact]
    public void LeavesTestFilesOutOfTheParameterTypeRules()
    {
        var metrics = new FileMetrics { Lines = 20, Functions = [Fn(parameters: new(4, 4, 4, 4)), Fn(parameters: new(4, 4, 4, 4))] };
        Assert.Empty(Score.Of(metrics, test: true).Findings);
    }
}
