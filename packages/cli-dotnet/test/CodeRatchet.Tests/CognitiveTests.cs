namespace CodeRatchet.Tests;

// The examples are SonarSource's, from the cognitive complexity white paper, written in C#.
public class CognitiveTests
{
    private static int CognitiveOf(string member) => Measure.Function(member).Cognitive;

    [Fact]
    public void AddsNestingForNestedStructuresAndOneForAJump()
    {
        Assert.Equal(7, CognitiveOf("""
            int SumOfPrimes(int max)
            {
                int total = 0;
                for (int i = 1; i <= max; ++i)        // +1
                {
                    for (int j = 2; j < i; ++j)       // +2
                    {
                        if (i % j == 0) goto next;    // +3, and +1 for the goto
                    }
                    total += i;
                next:;
                }
                return total;
            }
            """));
    }

    [Fact]
    public void CountsASwitchOnce()
    {
        Assert.Equal(1, CognitiveOf("""
            string GetWords(int number)
            {
                switch (number)
                {
                    case 1: return "one";
                    case 2: return "a couple";
                    default: return "lots";
                }
            }
            """));
    }

    [Theory]
    [InlineData("a && b", 1)]
    [InlineData("a && b && c", 1)]
    [InlineData("a && b || c", 2)]
    [InlineData("a && (b || c) && d", 3)]
    [InlineData("a ?? b", 0)]
    public void CountsOneForEachRunOfTheSameLogicalOperator(string expression, int points)
    {
        Assert.Equal(points, CognitiveOf($"bool F(bool a, bool b, bool c, bool d) => {expression};"));
    }

    [Fact]
    public void CountsElseAndElseIfWithoutNesting()
    {
        // if +1, else if +1, else +1, and the nested if +2.
        Assert.Equal(5, CognitiveOf("int F(int a) { if (a > 0) { if (a > 1) return 2; } else if (a < 0) return 1; else return 0; return 3; }"));
    }

    [Fact]
    public void NestsTernariesAndSwitchExpressions()
    {
        // switch expression +1, the ternary inside it +2.
        Assert.Equal(3, CognitiveOf("int F(int a) => a switch { 1 => a > 0 ? 1 : 2, _ => 0 };"));
    }

    [Fact]
    public void LeavesNestedFunctionsToTheirOwnMeasure()
    {
        var functions = Measure.Functions("void Outer(int[] xs) { if (xs.Length > 0) { Run(() => { if (xs[0] > 0) { } }); } }  void Run(Action a) => a();");
        Assert.Equal(1, functions["Outer"].Cognitive);
        Assert.Equal(1, functions["Outer › Run callback"].Cognitive);
    }
}
