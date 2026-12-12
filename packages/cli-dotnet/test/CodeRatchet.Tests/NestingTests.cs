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

    [Fact]
    public void KeepsAnElseIfChainAtItsIfsLevel()
    {
        var depths = DepthsIn("""
            int Chain(int a) { if (a == 1) return 1; else if (a == 2) return 2; else if (a == 3) { if (a > 0) return 3; } return 0; }
            """);
        Assert.Equal(2, depths["Chain"]);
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

    [Fact]
    public void DoesNotCountTryUsingOrLockAsLevels()
    {
        var depths = DepthsIn("void Plain(object o) { try { using (null as IDisposable) { lock (o) { } } } finally { } }");
        Assert.Equal(0, depths["Plain"]);
    }

    [Fact]
    public void CountsTopLevelStatementsThatNestTwoDeep()
    {
        var fn = Measure.Function("""
            void Blocks(int a)
            {
                if (a > 0) { if (a > 1) { } }
                if (a < 0) { }
                while (a > 2) { if (a > 3) { } }
            }
            """);
        Assert.Equal(2, fn.NestedBlocks);
    }
}
