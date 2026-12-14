namespace CodeRatchet.Tests;

public class ConfigTests
{
    [Fact]
    public void UsesTheDefaultsWithoutAFile()
    {
        Assert.Same(Config.Default, Config.Parse(null));
    }

    [Fact]
    public void ReadsEverySetting()
    {
        var config = Config.Parse("""{ "roots": ["src"], "source": "\\.csx?$", "test": "Spec", "threshold": 9.5, "base": "origin/develop" }""");
        Assert.Equal(["src"], config.Roots);
        Assert.Matches(config.Files.Source, "a.csx");
        Assert.Matches(config.Files.Test, "CartSpec.cs");
        Assert.Equal((9.5, "origin/develop"), (config.Threshold, config.Base));
    }

    [Theory]
    [InlineData("not json")]
    [InlineData("[]")]
    [InlineData("""{ "treshold": 9 }""")]
    [InlineData("""{ "threshold": 11 }""")]
    [InlineData("""{ "threshold": "high" }""")]
    [InlineData("""{ "roots": [] }""")]
    [InlineData("""{ "source": "(" }""")]
    [InlineData("""{ "base": "" }""")]
    [InlineData("""{ "exclude": "src/**" }""")]
    [InlineData("""{ "rules": { "deep-nesting": "off" } }""")]
    [InlineData("""{ "rules": { "invalid-suppression": "off" } }""")]
    [InlineData("""{ "rules": { "long-file": "on" } }""")]
    [InlineData("""{ "rules": { "long-file": { "docs": "off" } } }""")]
    [InlineData("""{ "rules": ["long-file"] }""")]
    [InlineData("""{ "exclude": ["src/*.{cs,csx}"] }""")]
    public void RefusesAFileThatIsNotValid(string text)
    {
        var error = Assert.Throws<ConfigException>(() => Config.Parse(text));
        Assert.StartsWith(Config.FileName, error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void LeavesOutTheFilesTheExcludeGlobsMatchAndNothingByDefault()
    {
        var files = Config.Parse("""{ "exclude": ["src/Legacy/**", "**/Migrations/**"] }""").Files;
        string[] paths = ["src/Legacy/Old.cs", "src/Data/Migrations/0001_Init.cs", "src/Cart.cs"];
        Assert.Equal(["src/Cart.cs"], paths.Where(path => Source.IsScored(path, files)));
        Assert.Null(Config.Default.Files.Exclude);
        Assert.Null(Config.Parse("""{ "exclude": [] }""").Files.Exclude);
    }

    [Fact]
    public void TurnsRulesOffEverywhereOrInSourceFilesOrTestsOnly()
    {
        var files = Config.Parse("""
            { "rules": { "long-file": "off", "nested-blocks": { "source": "off" }, "nesting-depth": { "tests": "off" } } }
            """).Files;
        Assert.Equal(["long-file", "nested-blocks"], files.Off!.Source);
        Assert.Equal(["long-file", "nesting-depth"], files.Off.Tests);
        const string Text = """
            public static class Cart
            {
                public static int Check(int a)
                {
                    if (a > 0) { if (a > 1) { if (a > 2) { if (a > 3) { return 4; } } } }
                    return 0;
                }
            }
            """;
        List<string> RulesIn(string path) => [.. Source.ScoreOf(new SourceFile(path, Text), files)!.Findings.Select(f => f.Rule)];
        Assert.Equal(["nesting-depth"], RulesIn("src/Cart.cs"));
        Assert.Equal(["nested-blocks"], RulesIn("tests/CartTests.cs"));
        Assert.Null(Config.Parse("""{ "rules": {} }""").Files.Off);
    }

    [Fact]
    public void LetsRatchetBaseWinOverTheFile()
    {
        var folder = Directory.CreateTempSubdirectory().FullName;
        File.WriteAllText(Path.Combine(folder, Config.FileName), """{ "base": "main" }""");
        Assert.Equal("release", Config.Load(folder, "release").Base);
        Assert.Equal("main", Config.Load(folder, null).Base);
    }
}
