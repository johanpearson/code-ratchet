using CodeRatchet.Analysis;

namespace CodeRatchet.Tests;

public class DuplicatesTests
{
    private static List<Duplicate> DuplicatesIn(string members, bool close = true) =>
        [.. CSharpAnalyzer.Analyse($"class C\n{{\n{members}\n}}\n", close).Duplicates];

    private const string Total = """
        int Total(int[] prices)
        {
            var sum = 0;
            foreach (var price in prices)
            {
                if (price > 0) sum += price * 2;
            }
            return sum;
        }
        """;

    [Fact]
    public void LeavesShortCopiedFunctionsOut()
    {
        const string handle = "int Handle(int[] prices)\n{\n    var sum = 0;\n    foreach (var price in prices) { if (price > 0) sum += price * 2; }\n    return sum;\n}";
        Assert.Empty(DuplicatesIn($"{handle}\n{handle.Replace("Handle", "Other")}"));
    }

    [Fact]
    public void FindsAFunctionCopiedWithOnlyNamesAndValuesChanged()
    {
        var renamed = Total.Replace("Total", "Count").Replace("price", "item").Replace("2", "3");
        var copy = Assert.Single(DuplicatesIn($"{Total}\n{renamed}"));
        Assert.Equal((CopyKind.Function, "Count", "Total", 3), (copy.Kind, copy.Name, copy.OriginalName, copy.OriginalLine));
    }

    [Fact]
    public void KeepsMemberNamesWhenComparing()
    {
        var other = Total.Replace("Total", "Count").Replace("prices)", "prices.Items)");
        Assert.Empty(DuplicatesIn($"{Total}\n{other}"));
    }

    [Fact]
    public void FindsACopiedBlockInsideDifferentFunctions()
    {
        var copy = Assert.Single(DuplicatesIn($"int A(int[] xs, int limit, int factor)\n{{\n{block}\n}}\nint B(int[] xs, int limit, int factor, bool log)\n{{\n    if (log) Console.WriteLine(\"B\");\n{block}\n}}"));
        Assert.Equal((CopyKind.Block, "B", "A"), (copy.Kind, copy.Name, copy.OriginalName));
        Assert.True(copy.Nodes >= CopiedBlocks.MinSourceBlockNodes);
    }

    private const string block = """
            var total = 0;
            foreach (var x in xs)
            {
                if (x > limit) total += x * factor; else total -= x;
            }
            Console.WriteLine(total);
            return total;
        """;

    [Fact]
    public void LeavesARunRepeatedWithinOneFunctionOut()
    {
        const string run = """
                var total = 0;
                foreach (var x in xs)
                {
                    if (x > limit) total += x * factor; else total -= x;
                }
                Console.WriteLine(total);
            """;
        Assert.Empty(DuplicatesIn($"int A(int[] xs, int limit, int factor)\n{{\n{run}\n{run}\nreturn 0;\n}}"));
    }

    [Fact]
    public void LeavesBlocksOfFewerThanFiveLinesOut()
    {
        var shortBlock = string.Join(' ', block.Split('\n').Select(line => line.Trim()));
        Assert.Empty(DuplicatesIn($"int A(int[] xs, int limit, int factor)\n{{\n{shortBlock}\n}}\nint B(int[] xs, int limit, int factor, bool log)\n{{\n    if (log) Console.WriteLine(\"B\");\n{shortBlock}\n}}"));
    }

    [Fact]
    public void FindsNearCopiesInSourceFilesOnly()
    {
        const string first = """
            void A(int[] xs)
            {
                var a = xs.Length;
                Console.WriteLine(a * 2);
                Console.WriteLine(xs[0] + a);
                Console.WriteLine(xs[^1] - a);
                Console.Error.WriteLine("done");
            }
            """;
        // One statement changed for another of about the same size, so the runs line up.
        var second = first.Replace("void A", "void B").Replace("Console.WriteLine(a * 2);", "Log(a, a + b.c);");
        Assert.Contains(DuplicatesIn($"{first}\n{second}", close: true), d => d.Kind == CopyKind.Block);
        Assert.Empty(DuplicatesIn($"{first}\n{second}", close: false));
    }

    private const string Retries = """
        void Retries_until_it_succeeds()
        {
            var attempts = 0;
            var policy = Policy.Retry(3);
            var result = policy.Execute(() =>
            {
                attempts++;
                if (attempts < 3) throw new InvalidOperationException("not yet");
                return 42;
            });
            Assert.Equal(42, result);
            Assert.Equal(3, attempts);
            Assert.True(policy.Succeeded);
            Assert.False(policy.Failed);
        }
        """;

    /// <summary>The same test for an async policy: one argument more and one assertion more.</summary>
    private static readonly string RetriesAsync = Retries
        .Replace("Retries_until_it_succeeds", "Retries_async_until_it_succeeds")
        .Replace("Policy.Retry(3)", "Policy.RetryAsync(3, TimeSpan.Zero)")
        .Replace("            Assert.False(policy.Failed);", "            Assert.False(policy.Failed);\n            Assert.Equal(0, policy.Delays);");

    [Fact]
    public void FindsATestThatRepeatsAnotherWithSmallChanges()
    {
        var copy = Assert.Single(DuplicatesIn($"{Retries}\n{RetriesAsync}", close: false));
        Assert.Equal((CopyKind.Near, "Retries_async_until_it_succeeds", "Retries_until_it_succeeds"), (copy.Kind, copy.Name, copy.OriginalName));
    }

    [Fact]
    public void LooksForNearCopiesInTestsOnly()
    {
        Assert.DoesNotContain(DuplicatesIn($"{Retries}\n{RetriesAsync}", close: true), d => d.Kind == CopyKind.Near);
    }

    [Fact]
    public void LeavesNearCopiesOfShortFunctionsOut()
    {
        // Without their assertions, both are 11 lines long.
        static string Shorter(string test) => string.Join('\n', test.Split('\n').Where(line => !line.Contains("Assert.", StringComparison.Ordinal)));
        Assert.DoesNotContain(DuplicatesIn($"{Shorter(Retries)}\n{Shorter(RetriesAsync)}", close: false), d => d.Kind == CopyKind.Near);
    }

    [Fact]
    public void ReportsACopyInsideAnotherCopyOnce()
    {
        Assert.Single(DuplicatesIn($"{Total}\n{Total.Replace("Total", "Again")}"));
    }
}
