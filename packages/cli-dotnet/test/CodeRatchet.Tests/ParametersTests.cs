using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class ParametersTests
{
    [Fact]
    public void CountsTypedStringAndBuiltInParameters()
    {
        var fn = Measure.Function("void F(string a, string? b, int c, Uri d, bool e = false, params object[] rest) { }");
        Assert.Equal(new Parameters(Count: 6, Typed: 6, Strings: 2, Primitives: 4), fn.Parameters);
    }

    [Fact]
    public void MarksInstanceConstructors()
    {
        var functions = Measure.Functions("public C(int a) { }  void M(int a) { }");
        Assert.Equal((true, false), (functions["C"].Constructor, functions["M"].Constructor));
    }

    [Fact]
    public void LeavesLambdaParametersWithoutWrittenTypesUntyped()
    {
        var functions = Measure.Functions("Func<int, int, int> add = (a, b) => a + b;  Func<string, int> length = (string s) => s.Length;");
        Assert.Equal(new Parameters(2, 0, 0, 0), functions["add"].Parameters);
        Assert.Equal(new Parameters(1, 1, 1, 1), functions["length"].Parameters);
    }
}
