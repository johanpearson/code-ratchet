namespace CodeRatchet.Tests;

public class GlobTests
{
    [Theory]
    [InlineData("src/legacy/**", "src/legacy/A.cs", true)]
    [InlineData("src/legacy/**", "src/legacy/deep/B.cs", true)]
    [InlineData("src/legacy/**", "src/legacyx/A.cs", false)]
    [InlineData("src/legacy", "src/legacy/deep/B.cs", true)]
    [InlineData("src/legacy", "lib/src/legacy/A.cs", false)]
    [InlineData("src/legacy/", "src/legacy/deep/B.cs", true)]
    [InlineData("./src/legacy", "src/legacy/A.cs", true)]
    [InlineData("**/Migrations/**", "src/Data/Migrations/0001_Init.cs", true)]
    [InlineData("**/Migrations/**", "src/Data/MigrationsOld/A.cs", false)]
    [InlineData("**/*.Designer.cs", "Form.Designer.cs", true)]
    [InlineData("src/*.cs", "src/A.cs", true)]
    [InlineData("src/*.cs", "src/deep/A.cs", false)]
    [InlineData("src/a/**/B.cs", "src/a/B.cs", true)]
    [InlineData("src/a/**/B.cs", "src/a/x/y/B.cs", true)]
    [InlineData("src/?.cs", "src/A.cs", true)]
    [InlineData("src/?.cs", "src/AB.cs", false)]
    [InlineData("src/a+b.cs", "src/a+b.cs", true)]
    [InlineData("src/A.cs", "src/Axcs", false)]
    [InlineData("**", "anything/at/all.cs", true)]
    public void MatchesAsTheNpmCliDoes(string pattern, string path, bool matches)
    {
        var compiled = Glob.Compile([pattern]);
        Assert.Empty(compiled.Problems);
        Assert.Equal(matches, compiled.Matcher!.IsMatch(path));
    }

    [Theory]
    [InlineData("")]
    [InlineData("./")]
    [InlineData("/src/**")]
    [InlineData("!src/**")]
    [InlineData("src\\legacy")]
    [InlineData("src/[ab].cs")]
    [InlineData("src/*.{cs,csx}")]
    public void RefusesWhatItDoesNotSupport(string pattern)
    {
        var compiled = Glob.Compile(["ok/**", pattern]);
        Assert.Null(compiled.Matcher);
        Assert.Single(compiled.Problems);
    }

    [Fact]
    public void QuotesAPatternAsTheNpmCliDoes()
    {
        Assert.Equal("\"src/[a+b].cs\": only **, * and ? are supported", Assert.Single(Glob.Compile(["src/[a+b].cs"]).Problems));
    }
}
