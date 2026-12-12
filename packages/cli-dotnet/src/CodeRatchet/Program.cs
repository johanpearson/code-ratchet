// `code-ratchet`: checks that this change makes no file's score worse. Exits 1 when a file got
// worse or a new file is below the threshold, and 2 when it cannot run (usage, config, base ref).
// Settings come from `code-ratchet.config.json` at the repo root, if there is one.
using System.Text;
using CodeRatchet;

Console.OutputEncoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);

try
{
    return Check(args);
}
catch (UsageException error)
{
    return Fail($"{error.Message}\n\n{Args.Usage}");
}
catch (ConfigException error)
{
    return Fail(error.Message);
}
catch (BaseNotFoundException error)
{
    return Fail($"{error.Message} Fetch it (in CI, check out the full history), or set `base` in {Config.FileName} or RATCHET_BASE.");
}
catch (GitException error)
{
    return Fail(error.Message);
}

static int Check(string[] argv)
{
    var options = Args.Parse(argv);
    if (options.Help)
    {
        Console.Out.WriteLine(Args.Usage);
        return 0;
    }
    var root = Git.FindRepoRoot(Environment.CurrentDirectory);
    var config = Config.Load(root, Environment.GetEnvironmentVariable("RATCHET_BASE"));
    var files = options.Files.Select(file => RepoPath(root, file)).ToList();
    var report = Runner.Run(root, config, options.List, files.Count > 0 ? files : null);
    foreach (var line in Output.Format(report, options))
    {
        (line.Stream == CodeRatchet.Stream.Stderr ? Console.Error : Console.Out).WriteLine(line.Text);
    }
    return report.Problems.Count > 0 ? 1 : 0;
}

static int Fail(string message)
{
    Console.Error.WriteLine(message);
    return 2;
}

/// A path as typed on the command line or sent by an editor, relative to the repo root.
static string RepoPath(string root, string input) =>
    Path.GetRelativePath(root, Path.GetFullPath(input)).Replace('\\', '/');
