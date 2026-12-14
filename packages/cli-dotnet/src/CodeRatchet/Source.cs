// Which files are scored, which count as tests, and how one file's text becomes a score.
using System.Text.RegularExpressions;
using CodeRatchet.Analysis;

namespace CodeRatchet;

internal sealed record SourceFile(string Path, string Text);

internal static partial class Source
{
    // Roslyn's own rules for generated code: these file names, or a comment at the top.
    [GeneratedRegex(@"(\.designer|\.generated|\.g|\.g\.i)\.cs$|(^|/)TemporaryGeneratedFile_[^/]*$", RegexOptions.IgnoreCase)]
    private static partial Regex GeneratedName();

    [GeneratedRegex(@"<auto-?generated|@generated\b", RegexOptions.IgnoreCase)]
    private static partial Regex GeneratedComment();

    // Installed packages are someone else's code, even in a repo whose .gitignore doesn't list them.
    [GeneratedRegex(@"(^|/)node_modules/")]
    private static partial Regex Dependency();

    public static bool IsScored(string path, FileRules rules) =>
        rules.Source.IsMatch(path)
        && !GeneratedName().IsMatch(path)
        && !Dependency().IsMatch(path)
        && rules.Exclude?.IsMatch(path) != true;

    public static bool IsTest(string path, FileRules rules) => rules.Test.IsMatch(path);

    /// <summary>Null for a generated file, which is not scored.</summary>
    public static Scored? ScoreOf(SourceFile file, FileRules rules)
    {
        var top = string.Join('\n', file.Text.Split('\n').Take(5));
        if (GeneratedComment().IsMatch(top) || CSharpAnalyzer.IsMarkedGenerated(file.Text)) return null;
        var test = IsTest(file.Path, rules);
        var off = test ? rules.Off?.Tests : rules.Off?.Source;
        return Score.Of(CSharpAnalyzer.Analyse(file.Text, closeDuplicates: !test), test, off);
    }
}
