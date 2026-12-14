// One run of the ratchet as data: what changed, what failed, and the codebase figures. Printing is
// left to Output, so the same report serves people, CI annotations and other tools.
namespace CodeRatchet;

internal enum Scope { Changes, Files }

internal sealed record FileBelow(string Path, double Score);

/// <summary>Codebase is null for given files; CodebaseAtBase is there only with --list.</summary>
internal sealed record RatchetReport(
    string Base,
    string MergeBase,
    double Threshold,
    Scope Scope,
    IReadOnlyList<Change> Changes,
    IReadOnlyList<Problem> Problems,
    IReadOnlyList<FileBelow> Below,
    CodebaseScores? Codebase,
    CodebaseScores? CodebaseAtBase);

/// <summary>The base ref is not in the local repository, so there is nothing to compare with.</summary>
internal sealed class BaseNotFoundException(string message) : Exception(message);

internal sealed class Runner(Repo repo, FileRules rules)
{
    /// <summary>Scores the working tree against the base; only `files`, when given, without codebase figures.</summary>
    public static RatchetReport Run(string root, RatchetConfig config, bool list, IReadOnlyList<string>? files)
    {
        var repo = new Repo(root, config.Roots);
        var commit = Git.MergeBase(repo, config.Base)
            ?? throw new BaseNotFoundException($"Cannot find {config.Base} to compare with.");
        var runner = new Runner(repo, config.Files);
        if (files is not null)
        {
            var given = runner.GivenFiles(commit, files);
            return new RatchetReport(config.Base, commit, config.Threshold, Scope.Files, given,
                Ratchet.Check(given, config.Threshold), BelowAmong(given, config.Threshold), null, null);
        }
        var changes = runner.ChangesSince(commit);
        var now = runner.ScoreAllNow();
        return new RatchetReport(config.Base, commit, config.Threshold, Scope.Changes, changes,
            Ratchet.Check(changes, config.Threshold),
            Below(now.Select(f => new FileBelow(f.Path, f.Score)), config.Threshold),
            Codebase.Summarize(now, config.Files),
            list ? runner.CodebaseAt(commit) : null);
    }

    private string? ReadNow(string path)
    {
        var full = System.IO.Path.Combine(repo.Root, path);
        // Listed by git but deleted in the working tree.
        return File.Exists(full) ? File.ReadAllText(full) : null;
    }

    private Scored? ScoreNow(string path) =>
        ReadNow(path) is { } text ? Source.ScoreOf(new SourceFile(path, text), rules) : null;

    private List<Change> ChangesSince(string commit)
    {
        var files = Git.ChangedFiles(repo, commit).Where(f => Source.IsScored(f.Path, rules)).ToList();
        var atBase = Git.ReadAllAt(repo, commit, files.Where(f => f.BasePath is not null).Select(f => f.BasePath!).ToList());
        var changes = new List<Change>();
        foreach (var file in files)
        {
            if (ScoreNow(file.Path) is not { } now) continue;
            // An empty file at the base still has a score; only a missing one is new.
            var before = ComparedPath(file.BasePath) is { } basePath && atBase.TryGetValue(basePath, out var text)
                ? Source.ScoreOf(new SourceFile(basePath, text), rules)
                : null;
            changes.Add(new Change(file.Path, now, before));
        }
        return changes;
    }

    /// <summary>
    /// The given files now and at the base, changed or not; a renamed file is compared with its old path.
    /// Only files a full run would score are scored: an editor also opens files that git ignores, such as build output.
    /// </summary>
    private List<Change> GivenFiles(string commit, IReadOnlyList<string> paths)
    {
        var changed = Git.ChangedFiles(repo, commit).ToDictionary(f => f.Path, StringComparer.Ordinal);
        var scored = ScoredPaths().ToHashSet(StringComparer.Ordinal);
        var changes = new List<Change>();
        foreach (var path in paths.Where(scored.Contains))
        {
            if (ScoreNow(path) is not { } now) continue;
            var basePath = ComparedPath(changed.TryGetValue(path, out var file) ? file.BasePath : path);
            var text = basePath is null ? null : Git.ReadIfAt(repo, commit, basePath);
            var before = string.IsNullOrEmpty(text) ? null : Source.ScoreOf(new SourceFile(basePath!, text), rules);
            changes.Add(new Change(path, now, before));
        }
        return changes;
    }

    /// <summary>
    /// The path to compare a file with at the base. A file moved out of an excluded folder was
    /// never scored there, so it is new.
    /// </summary>
    private string? ComparedPath(string? basePath) =>
        basePath is not null && Source.IsScored(basePath, rules) ? basePath : null;

    /// <summary>Every scored file as it is now, each parsed once for both the list and the codebase score.</summary>
    private List<SizedFile> ScoreAllNow() =>
        ScoredPaths()
            .Select(path => ReadNow(path) is { } text ? Codebase.Sized(new SourceFile(path, text), rules) : null)
            .OfType<SizedFile>()
            .ToList();

    private IEnumerable<string> ScoredPaths() => Git.ListFiles(repo).Where(path => Source.IsScored(path, rules));

    private CodebaseScores CodebaseAt(string commit)
    {
        var paths = Git.ListFilesAt(repo, commit).Where(path => Source.IsScored(path, rules)).ToList();
        var texts = Git.ReadAllAt(repo, commit, paths);
        return Codebase.Score(texts.Select(pair => new SourceFile(pair.Key, pair.Value)), rules);
    }

    private static List<FileBelow> BelowAmong(IEnumerable<Change> changes, double threshold) =>
        Below(changes.Select(c => new FileBelow(c.Path, c.Now.Score)), threshold);

    /// <summary>The files below the threshold, worst first; files that score the same keep their order.</summary>
    private static List<FileBelow> Below(IEnumerable<FileBelow> files, double threshold) =>
        files.Where(f => f.Score < threshold).OrderBy(f => f.Score).ToList();
}
