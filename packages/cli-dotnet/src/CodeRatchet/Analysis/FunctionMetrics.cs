namespace CodeRatchet.Analysis;

/// <summary>What is measured of one function: a method, accessor, local function or lambda.</summary>
internal sealed record FunctionMetrics(string Name, int Line, int MaxNesting);

internal sealed record FileMetrics(IReadOnlyList<FunctionMetrics> Functions);
