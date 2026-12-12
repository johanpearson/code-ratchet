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

    [Fact]
    public void FindsALongFileAndTooManyNamedFunctions()
    {
        var metrics = new FileMetrics { Lines = 1500, CodeLines = 1100, NamedFunctions = 80, Functions = [Fn()] };
        Assert.Equal(0.6, Only(metrics, "long-file").Penalty, 6);
        Assert.Equal(0.55, Only(metrics, "function-count").Penalty, 6);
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
        Assert.Equal("6 of 7 function parameters are strings (limit 50%)", Only(metrics, "string-parameters").Message);
        Assert.StartsWith("6 of 7 typed parameters", Only(metrics, "primitive-parameters").Message, StringComparison.Ordinal);
    }

    [Fact]
    public void LeavesTestFilesOutOfTheParameterTypeRules()
    {
        var metrics = new FileMetrics { Lines = 20, Functions = [Fn(parameters: new(4, 4, 4, 4)), Fn(parameters: new(4, 4, 4, 4))] };
        Assert.Empty(Score.Of(metrics, test: true).Findings);
    }
}
