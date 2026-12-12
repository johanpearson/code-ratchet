namespace CodeRatchet.Tests;

public class NestingTests
{
    private static Dictionary<string, int> DepthsIn(string members) =>
        Measure.Functions(members).ToDictionary(pair => pair.Key, pair => pair.Value.MaxNesting);

    [Fact]
    public void CountsIfSwitchCatchAndEveryLoop()
    {
        var depths = DepthsIn("""
            void Loops(int[] xs) { for (;;) { foreach (var x in xs) { while (true) { do { } while (false); } } } }
            void Branches(int a) { if (a > 0) { switch (a) { case 1: try { } catch { } break; } } }
            """);
        Assert.Equal(4, depths["Loops"]);
        Assert.Equal(3, depths["Branches"]);
    }

    [Theory]
    [InlineData("int F(int a) { if (a == 1) return 1; else if (a == 2) return 2; else if (a == 3) { if (a > 0) return 3; } return 0; }", 2)]
    [InlineData("void F(object o) { try { using (null as IDisposable) { lock (o) { } } } finally { } }", 0)]
    public void KeepsElseIfAtItsIfsLevelAndDoesNotCountTryUsingOrLock(string member, int depth)
    {
        Assert.Equal(depth, DepthsIn(member)["F"]);
    }

    [Fact]
    public void StartsANestedFunctionFromZero()
    {
        var depths = DepthsIn("""
            void Outer(int[] xs) { foreach (var x in xs) { Run(() => { if (x > 0) { } }); void Local() { while (true) { } } } }
            static void Run(Action action) => action();
            """);
        Assert.Equal(1, depths["Outer"]);
        Assert.Equal(1, depths["Outer › Run callback"]);
        Assert.Equal(1, depths["Local"]);
    }

    [Theory]
    // Two bodies at the top level hold an `if`; the bare `if` holds nothing.
    [InlineData(2, """
        if (a > 0) { if (a > 1) { } }
        if (a < 0) { }
        while (a > 2) { if (a > 3) { } }
        """)]
    // Inside one loop, the loop body, the `if` body and the `else` body each count.
    [InlineData(3, """
        foreach (var x in xs)
        {
            if (x > 0) { if (x > 1) { } }
            else { while (x < 0) { } }
        }
        """)]
    // Flat branches and an `else if` chain hold no other control structure.
    [InlineData(0, """
        if (a > 0) { } else if (a < 0) { } else { }
        foreach (var c in xs) { }
        """)]
    public void CountsBodiesThatHoldAnotherControlStructure(int blocks, string body)
    {
        Assert.Equal(blocks, Measure.Function($"void F(int a, int[] xs)\n{{\n{body}\n}}").NestedBlocks);
    }
}
