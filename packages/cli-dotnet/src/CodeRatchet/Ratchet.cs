// The ratchet. A change may not make any file's score lower than it was where the branch left
// main, and a new file must reach the threshold. The base commit is the record, so there is no
// baseline file to update or forget.
using System.Globalization;
using System.Text.Json.Serialization;

namespace CodeRatchet;

/// <summary>
/// Penalty is what it takes off the score. A finding accepted with a `code-ratchet-ignore` comment
/// is Suppressed, with the comment's Reason: reported, but it takes nothing off.
/// </summary>
internal sealed record Finding(
    string Rule,
    int Line,
    string Message,
    double Penalty,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? Suppressed = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Reason = null);

internal sealed record Scored(double Score, IReadOnlyList<Finding> Findings);

/// <summary>A file now, and at the base under its old path if renamed; Base is null for a new file.</summary>
internal sealed record Change(string Path, Scored Now, Scored? Base);

internal sealed record Problem(string Path, string Message, IReadOnlyList<Finding> Findings);

internal static class Ratchet
{
    public static IReadOnlyList<Problem> Check(IEnumerable<Change> changes, double threshold) =>
        changes
            .Select(change => (change, message: ProblemWith(change, threshold)))
            .Where(item => item.message is not null)
            .Select(item => new Problem(item.change.Path, item.message!, item.change.Now.Findings))
            .OrderBy(problem => problem.Path, StringComparer.Ordinal)
            .ToList();

    private static string? ProblemWith(Change change, double threshold)
    {
        var now = Number(change.Now.Score);
        if (change.Base is null)
        {
            return change.Now.Score < threshold
                ? $"is new and scores {now}; new files must score {Number(threshold)}"
                : null;
        }
        return change.Now.Score < change.Base.Score
            ? $"scores {now}, down from {Number(change.Base.Score)} on main"
            : null;
    }

    /// <summary>A number as JavaScript prints it, so messages read the same from either CLI.</summary>
    public static string Number(double value) => value.ToString(CultureInfo.InvariantCulture);
}
