using System.Text;

namespace CodeRatchet.Tests;

public class GitTests
{
    [Fact]
    public void ParsesNameStatusKeepingOldPathsOfRenames()
    {
        var output = "M\0a.cs\0R087\0old.cs\0new.cs\0A\0added.cs\0D\0gone.cs\0C100\0from.cs\0copy.cs\0";
        Assert.Equal(
            [new("a.cs", "a.cs"), new("new.cs", "old.cs"), new("added.cs", null), new ChangedFile("copy.cs", null)],
            Git.ParseNameStatus(output));
    }

    [Fact]
    public void ParsesBatchOutputSkippingMissingFiles()
    {
        // Sizes are in bytes: "é" is two.
        var output = Encoding.UTF8.GetBytes("abc blob 5\nhéj\n\nHEAD:gone.cs missing\ndef blob 0\n\n");
        Assert.Equal(
            new Dictionary<string, string> { ["a.cs"] = "héj\n", ["empty.cs"] = "" },
            Git.ParseBatch(output, ["a.cs", "gone.cs", "empty.cs"]));
    }
}
