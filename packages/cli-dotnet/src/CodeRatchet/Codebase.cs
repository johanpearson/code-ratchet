// One figure for the whole codebase, so progress on a refactoring shows at a glance. Informational
// only: the gate stays per file.
namespace CodeRatchet;

/// <summary>
/// Weighted is the mean of file scores weighted by lines, so a large bad file counts for more.
/// Suppressed counts the findings accepted with a `code-ratchet-ignore` comment, which cost nothing.
/// Lines is the files' lines, which weigh their scores, so a tool can combine two codebases.
/// </summary>
internal sealed record CodebaseScore(int Files, double Weighted, double Mean, int AtTen, int Suppressed = 0, int Lines = 0);

internal sealed record CodebaseScores(CodebaseScore Source, CodebaseScore Tests);

/// <summary>A file's score and size, already worked out.</summary>
internal sealed record SizedFile(string Path, double Score, int Lines, int Suppressed = 0);

internal static class Codebase
{
    public static int LineCount(string text) => text.Count(c => c == '\n') + 1;

    public static CodebaseScore ScoreOf(IReadOnlyCollection<SizedFile> files)
    {
        var lines = files.Sum(f => f.Lines);
        return new CodebaseScore(
            Files: files.Count,
            Weighted: lines == 0 ? 10 : files.Sum(f => f.Score * f.Lines) / lines,
            Mean: files.Count == 0 ? 10 : files.Sum(f => f.Score) / files.Count,
            AtTen: files.Count(f => f.Score >= 10),
            Suppressed: files.Sum(f => f.Suppressed),
            Lines: lines);
    }

    /// <summary>Sums up files already scored: source and tests separately.</summary>
    public static CodebaseScores Summarize(IReadOnlyCollection<SizedFile> files, FileRules rules)
    {
        var tests = files.Where(f => Source.IsTest(f.Path, rules)).ToList();
        var source = files.Where(f => !Source.IsTest(f.Path, rules)).ToList();
        return new CodebaseScores(ScoreOf(source), ScoreOf(tests));
    }

    /// <summary>Scores the files and sums them up; generated files are not scored, so they are left out.</summary>
    public static CodebaseScores Score(IEnumerable<SourceFile> files, FileRules rules) =>
        Summarize(files.SelectMany(file => Sized(file, rules) is { } sized ? [sized] : Array.Empty<SizedFile>()).ToList(), rules);

    public static SizedFile? Sized(SourceFile file, FileRules rules) =>
        CodeRatchet.Source.ScoreOf(file, rules) is { } scored
            ? new SizedFile(file.Path, scored.Score, LineCount(file.Text), scored.Findings.Count(f => f.Suppressed == true))
            : null;
}
