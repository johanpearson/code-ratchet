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
    public void RefusesAFileThatIsNotValid(string text)
    {
        var error = Assert.Throws<ConfigException>(() => Config.Parse(text));
        Assert.StartsWith(Config.FileName, error.Message, StringComparison.Ordinal);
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
