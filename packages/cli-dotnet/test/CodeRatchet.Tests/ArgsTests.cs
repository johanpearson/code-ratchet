namespace CodeRatchet.Tests;

public class ArgsTests
{
    [Fact]
    public void DefaultsToTextForTheChangedFiles()
    {
        var options = Args.Parse([]);
        Assert.Equal(new CliOptions(false, Format.Text, false, []), options with { Files = [] });
        Assert.Empty(options.Files);
    }

    [Fact]
    public void ReadsEveryOptionInBothSpellings()
    {
        var options = Args.Parse(["--list", "--format=json", "--file", "a.cs", "--file=b.cs", "--"]);
        Assert.True(options.List);
        Assert.Equal(Format.Json, options.Format);
        Assert.Equal(["a.cs", "b.cs"], options.Files);
        Assert.True(Args.Parse(["-h"]).Help);
    }

    [Theory]
    [InlineData("--lsit")]
    [InlineData("--format", "xml")]
    [InlineData("--format")]
    [InlineData("--list=yes")]
    [InlineData("stray")]
    [InlineData("--format", "badge", "--file", "a.cs")]
    public void RefusesWhatItCannotRun(params string[] argv)
    {
        Assert.Throws<UsageException>(() => Args.Parse(argv));
    }
}
