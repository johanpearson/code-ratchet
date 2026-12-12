using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class ScoreTests
{
    private static FileMetrics Nested(params int[] depths) =>
        new([.. depths.Select((depth, i) => new FunctionMetrics($"F{i}", i + 1, depth))]);

    [Fact]
    public void ScoresTenWithNoFindings()
    {
        var scored = Score.Of(Nested(3, 0));
        Assert.Equal(10, scored.Score);
        Assert.Empty(scored.Findings);
    }

    [Fact]
    public void TakesPointFourPerLevelBeyondTheLimit()
    {
        var scored = Score.Of(Nested(4, 6));
        Assert.Equal([0.4, 0.4 * 3], scored.Findings.Select(f => f.Penalty));
        Assert.Equal("F1: nested 6 deep (limit 3)", scored.Findings[1].Message);
        // 1 + 9·e^(−1.6/12), to two decimals.
        Assert.Equal(8.88, scored.Score);
    }

    [Theory]
    [InlineData(9.705, 9.71)]
    [InlineData(9.7049, 9.7)]
    [InlineData(1, 1)]
    public void RoundsHalvesUpLikeJavaScript(double score, double rounded)
    {
        Assert.Equal(rounded, Score.Round(score));
    }
}
