using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class CohesionTests
{
    private static int CohesionOf(string text) => CSharpAnalyzer.Analyse(text).Cohesion;

    [Fact]
    public void LinksMethodsThatShareAFieldOrCallEachOther()
    {
        Assert.Equal(1, CohesionOf("""
            class Cart
            {
                private readonly List<int> items = [];
                public void Add(int item) => items.Add(item);
                public int Count => items.Count;
                public bool IsEmpty() => Count == 0;
            }
            """));
    }

    [Fact]
    public void CountsUnrelatedGroups()
    {
        Assert.Equal(3, CohesionOf("""
            static class Helpers
            {
                public static int Twice(int n) => n * 2;
                public static string Shout(string s) => s.ToUpper();
                public static bool IsEven(int n) => n % 2 == 0;
            }
            """));
    }

    [Fact]
    public void LeavesConstructorsOutSinceTheyTouchEveryField()
    {
        Assert.Equal(2, CohesionOf("""
            class Pair(int left, int right)
            {
                private readonly int a = left;
                private readonly int b = right;
                public C() { a = 1; b = 2; }
                public int Left() => a;
                public int Right() => b;
            }
            """));
    }

    [Fact]
    public void CountsTestMethodsAsOneMember()
    {
        Assert.Equal(1, CohesionOf("""
            public class CartTests
            {
                [Fact] public void A() => Assert.True(true);
                [Theory, InlineData(1)] public void B(int n) => Assert.Equal(1, n);
                [Xunit.FactAttribute] public void C() { }
            }
            """));
    }

    [Fact]
    public void CountsTheLeastCohesiveClassInTheFile()
    {
        Assert.Equal(2, CohesionOf("class A { int x; int F() => x; int G() => x; }  class B { int F() => 1; int G() => 2; }"));
    }
}
