// The glob patterns of the `exclude` setting, read as the npm CLI reads them (glob.ts), so one
// config file means the same to both:
//   **   any number of folders, none included, when it is a whole path segment
//   *    any characters except `/`
//   ?    one character except `/`
// Everything else matches itself. A pattern matches the whole repo path, or a folder and all
// that is in it, so `src/legacy`, `src/legacy/` and `src/legacy/**` all exclude that folder. A
// leading `./` is the repo root, as no leading slash is.
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CodeRatchet;

/// <summary>The patterns as one regular expression, or, when Matcher is null, why some can't be used.</summary>
internal sealed record CompiledGlobs(Regex? Matcher, IReadOnlyList<string> Problems);

internal static class Glob
{
    // Quote a pattern as JSON.stringify does, so both CLIs print the same message.
    private static readonly JsonSerializerOptions Quoting = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static CompiledGlobs Compile(IReadOnlyList<string> texts)
    {
        var patterns = texts.Select(text => new GlobPattern(text)).ToList();
        var problems = patterns
            .Where(pattern => pattern.Problem is not null)
            .Select(pattern => $"{JsonSerializer.Serialize(pattern.Text, Quoting)}: {pattern.Problem}")
            .ToList();
        if (problems.Count > 0) return new CompiledGlobs(null, problems);
        return new CompiledGlobs(new Regex($"^(?:{string.Join('|', patterns.Select(pattern => pattern.Source))})(?:/.*)?$"), []);
    }
}

/// <summary>One pattern, as written in the config file.</summary>
internal sealed partial record GlobPattern(string Text)
{
    [GeneratedRegex(@"^(\./)+|/+$")]
    private static partial Regex Redundant();

    /// <summary>Without a leading `./` or trailing slashes, which mean nothing more.</summary>
    private string Normalized => Redundant().Replace(Text, "");

    /// <summary>Why it can't be used, or null when it can.</summary>
    public string? Problem
    {
        get
        {
            if (Normalized.Length == 0) return "a pattern cannot be empty";
            if (Text.StartsWith('/')) return "patterns are relative to the repo root, without a leading /";
            if (Text.StartsWith('!')) return "negated patterns are not supported";
            if (Text.Contains('\\', StringComparison.Ordinal)) return "use / between folders";
            if (Text.IndexOfAny(['[', ']', '{', '}']) >= 0) return "only **, * and ? are supported";
            return null;
        }
    }

    /// <summary>The regular expression it means, for a pattern with no Problem.</summary>
    public string Source
    {
        get
        {
            var segments = Normalized.Split('/');
            var last = segments.Length - 1;
            return string.Concat(segments.Select((segment, i) =>
            {
                // `a/**/b` also matches `a/b`: the folders, and the slash after them, are optional.
                if (segment == "**") return i == last ? ".*" : "(?:.*/)?";
                var source = string.Concat(segment.Select(SourceOf));
                return i == last ? source : $"{source}/";
            }));
        }
    }

    private static string SourceOf(char c) => c switch
    {
        '*' => "[^/]*",
        '?' => "[^/]",
        _ => Regex.Escape(c.ToString()),
    };
}
