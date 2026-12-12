using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class FunctionsTests
{
    private static List<FunctionMetrics> FunctionsIn(string text) => [.. CSharpAnalyzer.Analyse(text).Functions];

    [Fact]
    public void FindsEveryKindOfFunctionWithABody()
    {
        var names = FunctionsIn("""
            abstract class C
            {
                public C() { }
                ~C() { }
                public abstract void Abstract();
                public void Method() { }
                public int Total => 1;
                public int Value { get { return 1; } set { } }
                public int this[int i] => i;
                public static C operator +(C a, C b) => a;
                public static implicit operator int(C c) => 0;
                private readonly Func<int, int> twice = n => n * 2;
            }
            """).Select(f => f.Name);
        Assert.Equal(
            ["C", "~C", "Method", "Total", "Value.get", "Value.set", "this[]", "operator +", "operator int", "twice"],
            names);
    }

    [Fact]
    public void NamesCallbacksAfterTheCallAndTheFunctionTheyAreIn()
    {
        var functions = FunctionsIn("class C { int[] Evens(int[] xs) => xs.Where(x => x % 2 == 0).ToArray(); Action a = () => { }; }");
        Assert.Equal(["Evens", "Evens › Where callback", "a"], functions.Select(f => f.Name));
        Assert.Equal([true, false, true], functions.Select(f => f.Named));
    }

    [Fact]
    public void CountsOtherFunctionsThatUseOneByName()
    {
        var functions = Measure.Functions("int Shared() => 1;  int A() => Shared();  int B() => Shared() + A();  int C() { return Lambda(); int Lambda() => Shared(); }");
        Assert.Equal(3, functions["Shared"].Callers);
        Assert.Equal(1, functions["A"].Callers);
        Assert.Equal(1, functions["Lambda"].Callers);
    }

    [Fact]
    public void ReportsAMemberAtItsNameAfterItsAttributes()
    {
        var method = Assert.Single(FunctionsIn("class C\n{\n    [Obsolete]\n    [Pure]\n    void Method() { }\n}\n"));
        Assert.Equal(5, method.Line);
    }

    [Fact]
    public void IgnoresInterfaceMembersWithoutBodies()
    {
        Assert.Empty(FunctionsIn("interface I { void Method(); int Value { get; } }"));
    }
}
