// Turns a report into output, line for line as the npm CLI does. Text is for people, JSON for other
// tools (schema/output.schema.json), GitHub annotations put each finding on the pull request diff,
// and the badge is shields.io's endpoint JSON. Problems go to stderr in text mode.
using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace CodeRatchet;

internal enum Stream { Stdout, Stderr }

internal sealed record OutputLine(Stream Stream, string Text);

internal sealed record JsonFile(string Path, double Score, double? BaseScore, bool Passed, string? Problem, IReadOnlyList<Finding> Findings);

/// <summary>The JSON output's shape. Bump SchemaVersion on any change that could break a reader.</summary>
internal sealed record JsonReport(
    int SchemaVersion,
    bool Passed,
    string Base,
    string MergeBase,
    double Threshold,
    IReadOnlyList<JsonFile> Files,
    IReadOnlyList<FileBelow> Below,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] CodebaseScores? Codebase,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] CodebaseScores? CodebaseAtBase);

internal static class Output
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        NewLine = "\n",
        // Print "−" and quotes as they are, as JSON.stringify does.
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static IReadOnlyList<OutputLine> Format(RatchetReport report, CliOptions options) => options.Format switch
    {
        CodeRatchet.Format.Json => [Out(ToJson(JsonFor(report)))],
        CodeRatchet.Format.Github => [.. Annotations(report), .. TextLines(report, options.List)],
        CodeRatchet.Format.Badge => [Out(ToJson(Badge.For(BadgeSource(report))))],
        _ => TextLines(report, options.List),
    };

    public static string ToJson<T>(T value) => JsonSerializer.Serialize(value, JsonOptions);

    public static JsonReport JsonFor(RatchetReport report)
    {
        var failed = report.Problems.ToDictionary(p => p.Path, p => p.Message, StringComparer.Ordinal);
        var files = report.Changes
            .Select(change => new JsonFile(
                change.Path,
                change.Now.Score,
                change.Base?.Score,
                !failed.ContainsKey(change.Path),
                failed.GetValueOrDefault(change.Path),
                change.Now.Findings))
            .ToList();
        return new JsonReport(1, report.Problems.Count == 0, report.Base, report.MergeBase, report.Threshold,
            files, report.Below, report.Codebase, report.CodebaseAtBase);
    }

    private static OutputLine Out(string text) => new(Stream.Stdout, text);

    private static OutputLine Err(string text) => new(Stream.Stderr, text);

    private static string Fixed(double value, int decimals) =>
        value.ToString($"F{decimals}", CultureInfo.InvariantCulture);

    private static List<OutputLine> TextLines(RatchetReport report, bool list)
    {
        var checkedFiles = report.Scope == Scope.Files ? "file(s)" : "changed file(s)";
        var where = report.Scope == Scope.Files ? "of them" : "in the repo";
        var summary = $"{report.Changes.Count} {checkedFiles} checked against {report.Base}; "
            + $"{report.Below.Count} file(s) {where} below {Ratchet.Number(report.Threshold)}.";
        var lines = report.Problems.SelectMany(ProblemLines).ToList();
        if (list) lines.AddRange(report.Below.Select(file => Out($"{Fixed(file.Score, 2)}  {file.Path}")));
        if (report.Codebase is not null) lines.AddRange(CodebaseLines("Codebase", report.Codebase));
        if (report.CodebaseAtBase is not null) lines.AddRange(CodebaseLines($"Codebase at {report.Base}", report.CodebaseAtBase));
        lines.Add(report.Problems.Count > 0
            ? Err($"\nCode ratchet: {report.Problems.Count} file(s) failed. {summary}")
            : Out($"Code ratchet: no file got worse. {summary}"));
        return lines;
    }

    /// <summary>The findings that cost points; suppressed ones are only in the JSON and the codebase figures.</summary>
    private static IEnumerable<Finding> ScoredFindings(Problem problem) => problem.Findings.Where(f => f.Suppressed != true);

    private static IEnumerable<OutputLine> ProblemLines(Problem problem) =>
        [
            Err($"\n{problem.Path} {problem.Message}"),
            .. ScoredFindings(problem).Select(f => Err($"  {problem.Path}:{f.Line}  {f.Rule}  {f.Message}  (−{Fixed(f.Penalty, 2)})")),
        ];

    private static IEnumerable<OutputLine> CodebaseLines(string label, CodebaseScores scores) =>
        [Out($"{label} source: {Describe(scores.Source)}"), Out($"{label} tests: {Describe(scores.Tests)}")];

    private static string Describe(CodebaseScore score) =>
        $"{Fixed(score.Weighted, 2)} weighted by lines, {Fixed(score.Mean, 2)} mean, {score.AtTen} of {score.Files} files at 10"
        + (score.Suppressed > 0 ? $" ({score.Suppressed} finding(s) suppressed)" : "");

    // Workflow commands escape these characters; property values also escape `:` and `,`.
    private static string EscapeData(string text) =>
        text.Replace("%", "%25", StringComparison.Ordinal)
            .Replace("\r", "%0D", StringComparison.Ordinal)
            .Replace("\n", "%0A", StringComparison.Ordinal);

    private static string EscapeProperty(string text) =>
        EscapeData(text).Replace(":", "%3A", StringComparison.Ordinal).Replace(",", "%2C", StringComparison.Ordinal);

    private static IEnumerable<OutputLine> Annotations(RatchetReport report) =>
        report.Problems.SelectMany(problem => (IEnumerable<OutputLine>)
        [
            Out($"::error file={EscapeProperty(problem.Path)}::{EscapeData(problem.Message)}"),
            .. ScoredFindings(problem).Select(f => Out(
                $"::error file={EscapeProperty(problem.Path)},line={f.Line},title={EscapeProperty($"{f.Rule} (−{Fixed(f.Penalty, 2)})")}::{EscapeData(f.Message)}")),
        ]);

    // Args refuses `--format badge` with `--file`, the one way to get a report without figures.
    private static CodebaseScore BadgeSource(RatchetReport report) =>
        report.Codebase?.Source ?? throw new InvalidOperationException("The badge needs the codebase figures.");
}
