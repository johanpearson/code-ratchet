namespace CodeRatchet.Tests;

public class OutputTests
{
    private static readonly Finding Finding = new("nesting-depth", 7, "F: nested 4 deep (limit 3)", 0.4);

    private static readonly RatchetReport Report = new(
        Base: "origin/main",
        MergeBase: "abc123",
        Threshold: 10,
        Scope: Scope.Changes,
        Changes: [new("src/a,b.cs", new Scored(9.67, [Finding]), null), new("src/Kept.cs", new Scored(8, []), new Scored(8, []))],
        Problems: [new("src/a,b.cs", "is new and scores 9.67; new files must score 10", [Finding])],
        Below: [new("src/Kept.cs", 8)],
        Codebase: new(new CodebaseScore(2, 9.5, 9.6, 1), new CodebaseScore(1, 10, 10, 1)),
        CodebaseAtBase: null);

    private static List<string> Lines(Format format, bool list = false) =>
        [.. Output.Format(Report, new CliOptions(list, format, false, [])).Select(line => line.Text)];

    [Fact]
    public void PrintsProblemsToStderrAndTheSummaryLast()
    {
        var lines = Output.Format(Report, new CliOptions(false, Format.Text, false, []));
        Assert.Equal(
            [
                "\nsrc/a,b.cs is new and scores 9.67; new files must score 10",
                "  src/a,b.cs:7  nesting-depth  F: nested 4 deep (limit 3)  (−0.40)",
                "\nCode ratchet: 1 file(s) failed. 2 changed file(s) checked against origin/main; 1 file(s) in the repo below 10.",
            ],
            lines.Where(line => line.Stream == CodeRatchet.Stream.Stderr).Select(line => line.Text));
        Assert.Contains("Codebase source: 9.50 weighted by lines, 9.60 mean, 1 of 2 files at 10", lines.Select(line => line.Text));
    }

    [Fact]
    public void ListsTheFilesBelowTheThresholdWithList()
    {
        Assert.DoesNotContain("8.00  src/Kept.cs", Lines(Format.Text));
        Assert.Contains("8.00  src/Kept.cs", Lines(Format.Text, list: true));
    }

    [Fact]
    public void AnnotatesForGitHubEscapingCommasInPaths()
    {
        Assert.Equal(
            [
                "::error file=src/a%2Cb.cs::is new and scores 9.67; new files must score 10",
                "::error file=src/a%2Cb.cs,line=7,title=nesting-depth (−0.40)::F: nested 4 deep (limit 3)",
            ],
            Lines(Format.Github).Take(2));
    }

    [Fact]
    public void WritesJsonAsTheNpmCliDoes()
    {
        var json = Assert.Single(Lines(Format.Json));
        Assert.Contains("\"baseScore\": null,", json, StringComparison.Ordinal);
        Assert.Contains("\"problem\": \"is new and scores 9.67; new files must score 10\"", json, StringComparison.Ordinal);
        Assert.Contains("\"weighted\": 9.5,", json, StringComparison.Ordinal);
        Assert.DoesNotContain("codebaseAtBase", json, StringComparison.Ordinal);
    }

    [Fact]
    public void LeavesSuppressedFindingsOutOfTheFailureButInTheJsonAndTheCount()
    {
        var accepted = Finding with { Line = 2, Suppressed = true, Reason = "a lookup table" };
        var report = Report with
        {
            Changes = [new("src/a,b.cs", new Scored(9.67, [accepted, Finding]), null)],
            Problems = [Report.Problems[0] with { Findings = [accepted, Finding] }],
            Codebase = Report.Codebase! with { Source = Report.Codebase.Source with { Suppressed = 3 } },
        };
        List<string> LinesOf(Format format) =>
            [.. Output.Format(report, new CliOptions(false, format, false, [])).Select(line => line.Text)];
        Assert.Single(LinesOf(Format.Text), line => line.Contains("nesting-depth", StringComparison.Ordinal));
        Assert.Contains("Codebase source: 9.50 weighted by lines, 9.60 mean, 1 of 2 files at 10 (3 finding(s) suppressed)", LinesOf(Format.Text));
        Assert.Single(LinesOf(Format.Github), line => line.Contains("line=", StringComparison.Ordinal));
        var json = Assert.Single(LinesOf(Format.Json));
        Assert.Contains("\"suppressed\": true,", json, StringComparison.Ordinal);
        Assert.Contains("\"reason\": \"a lookup table\"", json, StringComparison.Ordinal);
        // The scored finding has neither property, rather than nulls.
        Assert.Equal(2, json.Split("\"reason\"").Length);
        Assert.DoesNotContain("\"suppressed\": null", json, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(10, "10")]
    [InlineData(9.996, "9.99")]
    [InlineData(9.2, "9.20")]
    [InlineData(6.5, "6.50")]
    public void ShowsTheBadgeScoreRoundedDown(double weighted, string message)
    {
        Assert.Equal(message, Badge.For(new CodebaseScore(1, weighted, weighted, 0)).Message);
    }

    [Theory]
    [InlineData(10, "brightgreen")]
    [InlineData(9.5, "green")]
    [InlineData(8.99, "yellow")]
    [InlineData(6.9, "red")]
    public void ColoursTheBadgeByScore(double weighted, string colour)
    {
        Assert.Equal(colour, Badge.For(new CodebaseScore(1, weighted, weighted, 0)).Color);
    }
}
