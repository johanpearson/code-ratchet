using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class AssertionsTests
{
    private static List<AssertionBlock> BlocksIn(string body) =>
        [.. CSharpAnalyzer.Analyse($"class T\n{{\n    async Task Test()\n    {{\n{body}\n    }}\n}}\n").AssertionBlocks];

    [Fact]
    public void FindsRunsOfAssertionsOfEachLibrary()
    {
        var blocks = BlocksIn("""
                Assert.Equal(1, a);
                CollectionAssert.AreEqual(b, c);
                a.Should().Be(1);
                await act.Should().ThrowAsync<Exception>();
                a.ShouldBe(1);
                var x = 2;
                Assert.True(x > 1);
            """);
        Assert.Equal([new AssertionBlock(5, 5)], blocks);
    }

    [Fact]
    public void MarksARunThatRepeatsAnEarlierOneWithOnlyValuesChanged()
    {
        var blocks = BlocksIn("""
                Assert.Equal(1, a.X);
                Assert.Equal(2, a.Y);
                Assert.Equal(3, a.Z);
                Setup();
                Assert.Equal(4, a.X);
                Assert.Equal(5, a.Y);
                Assert.Equal(6, a.Z);
            """);
        Assert.Equal([new AssertionBlock(5, 3), new AssertionBlock(9, 3, CopyOf: 5)], blocks);
    }
}
