// The command line. Unknown options fail loudly, because a misspelt flag that is ignored would
// silently change what CI checks. The options and usage match the npm CLI's.
namespace CodeRatchet;

internal enum Format { Text, Json, Github, Badge }

internal sealed record CliOptions(bool List, Format Format, bool Help, IReadOnlyList<string> Files);

/// <summary>A command line that cannot be run. The CLI prints it with the usage and exits 2.</summary>
internal sealed class UsageException(string message) : Exception(message);

internal static class Args
{
    public const string Usage = """
        Usage: code-ratchet [--list] [--format text|json|github|badge] [--file <path>]...

          --list            also list every file below the threshold, worst first
          --format <name>   text (default), json, github (annotations for GitHub Actions), or badge
                            (shields.io endpoint JSON for the codebase score)
          --file <path>     score only this file against the base, changed or not; repeatable
          --help            show this message

        Exit codes: 0 no file got worse, 1 a file got worse or a new file is below the threshold,
        2 usage, config or base ref error. Settings: code-ratchet.config.json at the repo root.
        """;

    private static readonly Dictionary<string, Format> Formats = new(StringComparer.Ordinal)
    {
        ["text"] = Format.Text,
        ["json"] = Format.Json,
        ["github"] = Format.Github,
        ["badge"] = Format.Badge,
    };

    public static CliOptions Parse(IReadOnlyList<string> argv)
    {
        var list = false;
        var help = false;
        string? format = null;
        var files = new List<string>();
        for (var i = 0; i < argv.Count; i++)
        {
            var (name, inline) = Split(argv[i]);
            switch (name)
            {
                // A `--` separator, as some runners pass through, carries no meaning here.
                case "--":
                    break;
                case "--list":
                    list = Flag(name, inline);
                    break;
                case "--help" or "-h":
                    help = Flag(name, inline);
                    break;
                case "--format":
                    format = inline ?? ValueAfter(argv, ref i, name);
                    break;
                case "--file":
                    files.Add(inline ?? ValueAfter(argv, ref i, name));
                    break;
                default:
                    throw new UsageException(name.StartsWith('-')
                        ? $"Unknown option '{name}'"
                        : $"Unexpected argument '{name}'");
            }
        }
        return new CliOptions(list, FormatNamed(format ?? "text", files), help, files);
    }

    private static Format FormatNamed(string name, List<string> files)
    {
        if (!Formats.TryGetValue(name, out var format)) throw new UsageException($"Unknown format: {name}");
        if (format == Format.Badge && files.Count > 0)
        {
            throw new UsageException("--format badge scores the whole codebase, so it can't take --file.");
        }
        return format;
    }

    /// <summary>`--name=value` as the name and the value; otherwise the argument and null.</summary>
    private static (string Name, string? Inline) Split(string arg)
    {
        var equals = arg.IndexOf('=', StringComparison.Ordinal);
        return arg.StartsWith("--", StringComparison.Ordinal) && equals > 2
            ? (arg[..equals], arg[(equals + 1)..])
            : (arg, null);
    }

    private static bool Flag(string name, string? inline) =>
        inline is null ? true : throw new UsageException($"Option '{name}' does not take a value");

    private static string ValueAfter(IReadOnlyList<string> argv, ref int i, string name)
    {
        if (i + 1 >= argv.Count) throw new UsageException($"Option '{name} <value>' needs a value");
        return argv[++i];
    }
}
