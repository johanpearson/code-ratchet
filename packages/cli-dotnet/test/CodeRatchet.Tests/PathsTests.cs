namespace CodeRatchet.Tests;

public class PathsTests
{
    private static int CyclomaticOf(string member) => Measure.Function(member).Cyclomatic;

    [Fact]
    public void CountsBranchesLoopsCasesAndLogicalOperators()
    {
        Assert.Equal(9, CyclomaticOf("""
            int F(int a, int[] xs)
            {
                if (a > 0 && a < 10) return 1;           // +2
                foreach (var x in xs) { while (x > a) { } } // +2
                switch (a) { case 1: case 2: break; default: break; } // +2
                return a > 5 || a < -5 ? 1 : 0;           // +2
            }
            """));
    }

    [Fact]
    public void CountsEachConditionalAccessChainButNotThrowOrCoalesce()
    {
        // if +1, one `?.` chain +1; the throw statement, the throw expression and `??` add nothing.
        Assert.Equal(3, CyclomaticOf("string F(string? s) { if (s is null) throw new ArgumentException(); return s?.Trim()?.ToUpper() ?? throw new InvalidOperationException(); }"));
    }

    [Fact]
    public void CountsGuardClausesOnceEach()
    {
        Assert.Equal(3, CyclomaticOf("""
            void F(string a, string b)
            {
                if (a == null) throw new ArgumentNullException(nameof(a));
                if (b == null) throw new ArgumentNullException(nameof(b));
            }
            """));
    }

    [Fact]
    public void CountsSwitchExpressionArmsButNotTheDiscard()
    {
        Assert.Equal(3, CyclomaticOf("int F(int a) => a switch { 1 => 10, 2 => 20, _ => 0 };"));
    }

    [Fact]
    public void FoldsNestedFunctionsIntoTheOutermostNamedFunction()
    {
        var functions = Measure.Functions("void Outer(int[] xs) { if (xs.Length > 0) { } Run(() => { if (xs[0] > 0) { } }); } void Run(Action a) => a();");
        Assert.Equal((2, 3), (functions["Outer"].Cyclomatic, functions["Outer"].CyclomaticTotal));
        Assert.True(functions["Outer › Run callback"].InsideNamed);
    }

    [Fact]
    public void FindsConditionsWithLogicalOperators()
    {
        var fn = Measure.Function("""
            void F(bool a, bool b, bool c)
            {
                if (a && b || c) { }
                while (a ?? false) { }
                if (a) { }
            }
            """);
        Assert.Equal([new(5, 2), new(6, 1)], fn.Conditions);
    }

    [Fact]
    public void CountsLinesWithoutNestedFunctions()
    {
        var fn = Measure.Functions("""
            void Outer()
            {
                void Local()
                {
                }
            }
            """)["Outer"];
        Assert.Equal((3, 6), (fn.Lines, fn.Span));
    }

    [Fact]
    public void CountsCodeLinesOnly()
    {
        var fn = Measure.Function("""
            string F()
            {
                // a comment

                /* a block
                   comment */
                return @"a
            b";
            }
            """);
        Assert.Equal(5, fn.Lines);
    }

    [Fact]
    public void MeasuresCodeUnderTheSymbolsThatPreprocessorConditionsTestFor()
    {
        var fn = Measure.Function("""
            int F(int a)
            {
            #if HAVE_FEATURE
                if (a > 0) return 1;
            #endif
            #if !LEGACY
                if (a < 0) return -1;
            #else
                if (a < -10) return -1;
                if (a < -20) return -2;
            #endif
                return 0;
            }
            """);
        Assert.Equal(3, fn.Cyclomatic);
    }
}
