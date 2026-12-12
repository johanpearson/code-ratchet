// The few git questions the ratchet asks, through the git command line, as the npm CLI does.
using System.Diagnostics;
using System.Text;

namespace CodeRatchet;

internal sealed record Repo(string Root, IReadOnlyList<string> Roots);

/// <summary>A file that differs from the base. BasePath is its path there; null for a new file.</summary>
internal sealed record ChangedFile(string Path, string? BasePath);

/// <summary>A git command that failed.</summary>
internal sealed class GitException(string message) : Exception(message);

internal static class Git
{
    private static readonly UTF8Encoding Utf8 = new(encoderShouldEmitUTF8Identifier: false);

    /// <summary>The top of the working tree that holds `folder`.</summary>
    public static string FindRepoRoot(string folder) => Run(folder, ["rev-parse", "--show-toplevel"]).Trim();

    /// <summary>Where this branch left `reference`; null when `reference` is not available locally.</summary>
    public static string? MergeBase(Repo repo, string reference)
    {
        try
        {
            return Run(repo.Root, ["merge-base", "HEAD", reference]).Trim();
        }
        catch (GitException)
        {
            return null;
        }
    }

    /// <summary>Tracked and untracked files under the repo's roots, as they are in the working tree.</summary>
    public static IReadOnlyList<string> ListFiles(Repo repo) =>
        Lines(Run(repo.Root, ["ls-files", "--cached", "--others", "--exclude-standard", "--", .. repo.Roots]))
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal)
            .ToList();

    /// <summary>Tracked files under the repo's roots as they were at `commit`.</summary>
    public static IReadOnlyList<string> ListFilesAt(Repo repo, string commit) =>
        Lines(Run(repo.Root, ["ls-tree", "-r", "--name-only", commit, "--", .. repo.Roots]))
            .Order(StringComparer.Ordinal)
            .ToList();

    /// <summary>
    /// Files that differ between `commit` and the working tree. A rename keeps its old path, so moving
    /// a file keeps its score; deleted files are left out; untracked files count as new.
    /// </summary>
    public static IReadOnlyList<ChangedFile> ChangedFiles(Repo repo, string commit)
    {
        var diff = Run(repo.Root, ["diff", "--name-status", "-M", "-z", commit, "--", .. repo.Roots]);
        var untracked = Run(repo.Root, ["ls-files", "--others", "--exclude-standard", "--", .. repo.Roots]);
        return [.. ParseNameStatus(diff), .. Lines(untracked).Select(path => new ChangedFile(path, null))];
    }

    /// <summary>Parses `git diff --name-status -z`: a status, then one path, or two for renames and copies.</summary>
    public static IEnumerable<ChangedFile> ParseNameStatus(string output)
    {
        var fields = output.Split('\0');
        var i = 0;
        while (i < fields.Length - 1)
        {
            var status = fields[i];
            var twoPaths = status.StartsWith('R') || status.StartsWith('C');
            var from = fields[i + 1];
            var to = twoPaths ? fields[i + 2] : from;
            i += twoPaths ? 3 : 2;
            // A deleted file has nothing to score; an added file, or a copy, has no score of its own to keep.
            if (status == "D") continue;
            yield return status == "A" || status.StartsWith('C') ? new ChangedFile(to, null) : new ChangedFile(to, from);
        }
    }

    /// <summary>
    /// Many files at `commit`, read by one `git cat-file --batch` process rather than one each,
    /// since starting a process is slow. A path missing at `commit` is left out.
    /// </summary>
    public static Dictionary<string, string> ReadAllAt(Repo repo, string commit, IReadOnlyList<string> paths)
    {
        var input = string.Concat(paths.Select(path => $"{commit}:{path}\n"));
        return ParseBatch(RunBytes(repo.Root, ["cat-file", "--batch"], input), paths);
    }

    /// <summary>Reads `oid type size\ncontent\n`, or `name missing\n`, once per path in order.</summary>
    public static Dictionary<string, string> ParseBatch(byte[] output, IReadOnlyList<string> paths)
    {
        var files = new Dictionary<string, string>(StringComparer.Ordinal);
        var at = 0;
        foreach (var path in paths)
        {
            var end = Array.IndexOf(output, (byte)'\n', at);
            var header = Encoding.UTF8.GetString(output, at, end - at).Split(' ');
            at = end + 1;
            if (header[^1] == "missing") continue;
            var size = int.Parse(header[2], System.Globalization.CultureInfo.InvariantCulture);
            files[path] = Encoding.UTF8.GetString(output, at, size);
            at += size + 1;
        }
        return files;
    }

    /// <summary>The file at `commit`, or null when it did not exist there.</summary>
    public static string? ReadIfAt(Repo repo, string commit, string path) =>
        ReadAllAt(repo, commit, [path]).GetValueOrDefault(path);

    private static string[] Lines(string output) =>
        output.Split('\n', StringSplitOptions.RemoveEmptyEntries);

    private static string Run(string folder, IReadOnlyList<string> args) => Utf8.GetString(RunBytes(folder, args, null));

    private static byte[] RunBytes(string folder, IReadOnlyList<string> args, string? input)
    {
        var start = new ProcessStartInfo("git")
        {
            WorkingDirectory = folder,
            RedirectStandardInput = input is not null,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            StandardOutputEncoding = Utf8,
            StandardErrorEncoding = Utf8,
        };
        foreach (var arg in args) start.ArgumentList.Add(arg);
        using var process = Process.Start(start) ?? throw new GitException("Could not start git.");
        // Write, read and drain stderr at once, so neither side waits on a full pipe.
        var writing = input is null ? Task.CompletedTask : WriteAndClose(process, input);
        var errors = process.StandardError.ReadToEndAsync();
        using var output = new MemoryStream();
        process.StandardOutput.BaseStream.CopyTo(output);
        writing.GetAwaiter().GetResult();
        process.WaitForExit();
        if (process.ExitCode != 0)
        {
            throw new GitException($"git {string.Join(' ', args)} failed: {errors.GetAwaiter().GetResult().Trim()}");
        }
        return output.ToArray();
    }

    private static async Task WriteAndClose(Process process, string input)
    {
        var bytes = Utf8.GetBytes(input);
        await process.StandardInput.BaseStream.WriteAsync(bytes).ConfigureAwait(false);
        process.StandardInput.Close();
    }
}
