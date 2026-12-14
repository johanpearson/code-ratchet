// What a project tells code-ratchet: which folders to score, which files are source and which are
// tests, which to leave out, the rules it doesn't want, the score a new file must reach, and the
// ref to compare with. The file and its meaning are
// the npm CLI's; only the default patterns are C#'s.
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CodeRatchet;

/// <summary>
/// Which files are scored, and which of those are tests. Paths are relative to the repo root.
/// Exclude is the `exclude` globs (Glob), null when there are none, and Off the rules turned off.
/// </summary>
internal sealed record FileRules(Regex Source, Regex Test, Regex? Exclude = null, RulesOff? Off = null);

/// <summary>The rules a project turned off, in source files and in tests.</summary>
internal sealed record RulesOff(IReadOnlyList<string> Source, IReadOnlyList<string> Tests);

internal sealed record RatchetConfig(IReadOnlyList<string> Roots, FileRules Files, double Threshold, string Base);

/// <summary>A config file that cannot be used. The CLI reports it and exits 2.</summary>
internal sealed class ConfigException(string message) : Exception(message);

internal static class Config
{
    public const string FileName = "code-ratchet.config.json";

    public static readonly RatchetConfig Default = new(
        // "." is the whole repo: every file git tracks, plus untracked files it does not ignore.
        Roots: ["."],
        Files: new FileRules(
            Source: new Regex(@"\.cs$"),
            // test/ and tests/ folders, folders and projects named like UnitTests/, Shop.Tests/ or
            // Shop.Specs/, and files named like CartTests.cs or CartSpecs.cs.
            Test: new Regex(@"(^|/)(test|tests)/|(^|/)[^/]*(Tests?|Specs?)/|(Tests?|Specs?)\.cs$")),
        Threshold: 10,
        Base: "origin/main");

    private static readonly HashSet<string> Known = ["roots", "source", "test", "exclude", "rules", "threshold", "base"];

    /// <summary>Reads the config file at the repo root, if there is one. RATCHET_BASE wins over its base.</summary>
    public static RatchetConfig Load(string root, string? ratchetBase)
    {
        var config = Parse(Read(Path.Combine(root, FileName)));
        return string.IsNullOrEmpty(ratchetBase) ? config : config with { Base = ratchetBase };
    }

    private static string? Read(string path) => File.Exists(path) ? File.ReadAllText(path) : null;

    /// <summary>Fills the defaults in under the file's settings; throws a ConfigException if it is not valid.</summary>
    public static RatchetConfig Parse(string? text)
    {
        if (text is null) return Default;
        JsonElement json;
        try
        {
            using var document = JsonDocument.Parse(text);
            json = document.RootElement.Clone();
        }
        catch (JsonException error)
        {
            throw new ConfigException($"{FileName} is not valid JSON: {error.Message}");
        }
        var problems = new List<string>();
        var config = Read(json, problems);
        if (problems.Count > 0)
        {
            throw new ConfigException($"{FileName} is not valid:\n{string.Join('\n', problems.Select(p => $"✖ {p}"))}");
        }
        return config;
    }

    private static RatchetConfig Read(JsonElement json, List<string> problems)
    {
        if (json.ValueKind != JsonValueKind.Object)
        {
            problems.Add("expected an object");
            return Default;
        }
        foreach (var property in json.EnumerateObject().Where(p => !Known.Contains(p.Name)))
        {
            problems.Add($"unknown setting: {property.Name}");
        }
        return new RatchetConfig(
            Roots: Setting(json, "roots", problems, ReadRoots) ?? Default.Roots,
            Files: new FileRules(
                Setting(json, "source", problems, ReadPattern) ?? Default.Files.Source,
                Setting(json, "test", problems, ReadPattern) ?? Default.Files.Test,
                Setting(json, "exclude", problems, ReadExclude),
                Setting(json, "rules", problems, ReadRules)),
            Threshold: Setting<double?>(json, "threshold", problems, ReadThreshold) ?? Default.Threshold,
            Base: Setting(json, "base", problems, ReadBase) ?? Default.Base);
    }

    /// <summary>The setting read by `read`, or default when it is absent; a reason in `problems` when it is wrong.</summary>
    private static T? Setting<T>(JsonElement json, string name, List<string> problems, Func<JsonElement, (T? Value, string? Problem)> read)
    {
        if (!json.TryGetProperty(name, out var value)) return default;
        var (result, problem) = read(value);
        if (problem is not null) problems.Add($"{name}: {problem}");
        return result;
    }

    private static (IReadOnlyList<string>?, string?) ReadRoots(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Array) return (null, "expected an array of folders");
        var roots = value.EnumerateArray()
            .Select(item => item.ValueKind == JsonValueKind.String ? item.GetString() : null)
            .ToList();
        if (roots.Count == 0 || roots.Any(string.IsNullOrEmpty)) return (null, "expected one or more folder names");
        return (roots!, null);
    }

    private static (Regex?, string?) ReadPattern(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.String) return (null, "expected a regular expression as a string");
        var pattern = value.GetString()!;
        try
        {
            return (new Regex(pattern), null);
        }
        catch (ArgumentException)
        {
            return (null, $"not a valid regular expression: {pattern}");
        }
    }

    private static (Regex?, string?) ReadExclude(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Array || value.EnumerateArray().Any(item => item.ValueKind != JsonValueKind.String))
        {
            return (null, "expected an array of glob patterns");
        }
        var patterns = value.EnumerateArray().Select(item => item.GetString()!).ToList();
        if (patterns.Count == 0) return (null, null);
        var compiled = Glob.Compile(patterns);
        return (compiled.Matcher, compiled.Problems.Count == 0 ? null : string.Join("; ", compiled.Problems));
    }

    /// <summary>`"off"`, or `{ "source": "off" }` and `{ "tests": "off" }` for one kind of file.</summary>
    private static (RulesOff?, string?) ReadRules(JsonElement value)
    {
        if (value.ValueKind != JsonValueKind.Object) return (null, "expected an object of rule ids");
        var settings = value.EnumerateObject().ToList();
        var unknown = settings.Where(p => !Analysis.Score.RuleIds.Contains(p.Name)).Select(p => p.Name).ToList();
        if (unknown.Count > 0) return (null, $"unknown rule: {string.Join(", ", unknown)}");
        var wrong = settings.Where(p => !IsOffSetting(p.Value)).Select(p => p.Name).ToList();
        if (wrong.Count > 0) return (null, $"{string.Join(", ", wrong)}: expected \"off\", or {{ \"source\": \"off\" }} or {{ \"tests\": \"off\" }}");
        List<string> OffIn(string kind) =>
            [.. settings.Where(p => IsOff(p.Value) || (p.Value.ValueKind == JsonValueKind.Object && p.Value.TryGetProperty(kind, out var v) && IsOff(v))).Select(p => p.Name)];
        var off = new RulesOff(OffIn("source"), OffIn("tests"));
        return (off.Source.Count + off.Tests.Count > 0 ? off : null, null);
    }

    private static bool IsOff(JsonElement value) => value.ValueKind == JsonValueKind.String && value.GetString() == "off";

    private static bool IsOffSetting(JsonElement value) =>
        IsOff(value)
        || (value.ValueKind == JsonValueKind.Object
            && value.EnumerateObject().All(p => p.Name is "source" or "tests" && IsOff(p.Value)));

    private static (double?, string?) ReadThreshold(JsonElement value) =>
        value.ValueKind == JsonValueKind.Number && value.GetDouble() is >= 1 and <= 10
            ? (value.GetDouble(), null)
            : (null, "expected a number from 1 to 10");

    private static (string?, string?) ReadBase(JsonElement value) =>
        value.ValueKind == JsonValueKind.String && value.GetString() is { Length: > 0 } text
            ? (text, null)
            : (null, "expected a git ref, such as origin/main");
}
