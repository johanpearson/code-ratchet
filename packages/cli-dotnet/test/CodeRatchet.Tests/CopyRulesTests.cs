using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class CopyRulesTests
{
    private static List<Finding> FindingsFor(FileMetrics metrics, bool test) => [.. Score.Of(metrics, test).Findings];

    [Fact]
    public void ScoresUnrelatedGroupsAndLargeEnoughCopies()
    {
        var metrics = new FileMetrics
        {
            Cohesion = 3,
            NamedFunctions = Limits.CohesionMinFunctions,
            Duplicates =
            [
                new(CopyKind.Function, "B", 9, 6, 20, "A", 3),
                new(CopyKind.Block, "D", 20, 4, 24, "C", 12),
                new(CopyKind.Outline, "F", 30, 12, 80, "E", 15),
            ],
        };
        Assert.Equal(
            [
                ("unrelated-groups", 1, "3 unrelated groups of functions (LCOM4; limit 1)", 0.3),
                ("duplicate-code", 9, "B repeats A (line 3) with only names or values changed", 0.15),
                ("duplicate-code", 30, "F has the same outline and size as E (line 15)", 0.15),
            ],
            FindingsFor(metrics, test: false).Select(f => (f.Rule, f.Line, f.Message, f.Penalty)));
    }

    [Fact]
    public void CostsTheSameForAnyNumberOfUnrelatedGroups()
    {
        var two = FindingsFor(new FileMetrics { Cohesion = 2, NamedFunctions = Limits.CohesionMinFunctions }, test: false);
        var many = FindingsFor(new FileMetrics { Cohesion = 14, NamedFunctions = Limits.CohesionMinFunctions }, test: false);
        Assert.Equal(Assert.Single(two).Penalty, Assert.Single(many).Penalty);
    }

    [Fact]
    public void LeavesTheCohesionOfSmallFilesOut()
    {
        var metrics = new FileMetrics { Cohesion = 3, NamedFunctions = Limits.CohesionMinFunctions - 1 };
        Assert.Empty(FindingsFor(metrics, test: false));
    }

    [Fact]
    public void ScoresLongAndRepeatedAssertionRunsInTestsOnly()
    {
        var metrics = new FileMetrics { AssertionBlocks = [new(5, 7), new(20, 3, CopyOf: 10), new(30, 2, CopyOf: 10)] };
        Assert.Equal([("long-assertion-run", 0.2), ("repeated-assertions", 0.1)], FindingsFor(metrics, test: true).Select(f => (f.Rule, f.Penalty)));
        Assert.Empty(FindingsFor(metrics, test: false));
    }
}
