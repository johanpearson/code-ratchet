// Finds items with the same shape as an earlier item: copied functions, copied assertion blocks.
using Microsoft.CodeAnalysis;

namespace CodeRatchet.Analysis;

/// <summary>What to compare: the nodes of each item, what to blank out, how deep, and an extra key such as a size band.</summary>
internal sealed record Shape<T>(Func<T, IReadOnlyList<SyntaxNode>> Of, Blanking Blank, int Depth = int.MaxValue, Func<T, string>? Band = null);

internal sealed record Copy<T>(T Item, T Original, int Nodes);

internal static class Copies
{
    /// <summary>Each item with the same shape as an earlier item, paired with the first item of that shape.</summary>
    public static List<Copy<T>> Find<T>(IEnumerable<T> items, Shape<T> shape)
        where T : notnull
    {
        var shaper = new Shaper(shape.Blank, shape.Depth);
        var firsts = new Dictionary<string, T>(StringComparer.Ordinal);
        var copies = new List<Copy<T>>();
        foreach (var item in items)
        {
            var shaped = shape.Of(item).Select(shaper.Of).ToList();
            var key = string.Join(',', shaped.Select(s => s.Id.ToString(System.Globalization.CultureInfo.InvariantCulture)).Append(shape.Band?.Invoke(item) ?? ""));
            if (firsts.TryGetValue(key, out var original)) copies.Add(new Copy<T>(item, original, shaped.Sum(s => s.Nodes)));
            else firsts[key] = item;
        }
        return copies;
    }
}
