// The C# demo: Invoice.cs gains a deeply nested method on the branch, Report.cs was below 10 on
// main already, and Cart.cs scores 10. It runs the .NET tool packed from this repo, installed in
// the demo repo's tool manifest as a project installs it, so the extension finds it the same way.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Demo } from "./demo.ts";

const toolProject = resolve(__dirname, "../../../../cli-dotnet/src/CodeRatchet");

const INVOICE = `namespace Acme.Shop;

public sealed record Line(decimal Price, int Quantity, bool Taxable);

public static class Invoice
{
    public static decimal Subtotal(IEnumerable<Line> lines) =>
        lines.Sum(line => line.Price * line.Quantity);
`;

const TOTAL = `
    public static decimal Total(IEnumerable<Line> lines, string country)
    {
        var sum = 0m;
        foreach (var line in lines)
        {
            if (line.Quantity > 0)
            {
                if (line.Taxable)
                {
                    if (country == "SE")
                    {
                        sum += Subtotal([line]) * 1.25m;
                    }
                    else
                    {
                        sum += Subtotal([line]) * 1.2m;
                    }
                }
                else
                {
                    sum += Subtotal([line]);
                }
            }
        }
        return sum;
    }
`;

const REPORT = `namespace Acme.Shop;

public static class Report
{
    public static List<string> Summarize(
        IEnumerable<Dictionary<string, object?>> rows,
        IReadOnlyList<string> columns,
        Func<Dictionary<string, object?>, bool> filter,
        bool sort,
        int limit,
        string format)
    {
        var output = new List<string>();
        foreach (var row in rows)
        {
            if (filter(row))
            {
                foreach (var column in columns)
                {
                    if (row.TryGetValue(column, out var value) && value is not null)
                    {
                        output.Add(format == "csv" ? $"{value}" : System.Text.Json.JsonSerializer.Serialize(value));
                    }
                }
            }
        }
        return [.. (sort ? output.Order() : output).Take(limit)];
    }
}
`;

/** A clean file at 10, so the lines added to Invoice.cs don't lift the codebase score. */
const CART = `namespace Acme.Shop;

public sealed class Cart(string currency)
{
    private readonly List<Line> lines = [];

    public string Currency { get; } = currency;

    public void Add(Line line) => lines.Add(line);

    public void Remove(int index) => lines.RemoveAt(index);

    public int Count() => lines.Sum(line => line.Quantity);

    public bool IsEmpty() => lines.Count == 0;

    public IReadOnlyList<Line> Taxable() => [.. lines.Where(line => line.Taxable)];

    public Line? Largest() => lines.MaxBy(line => line.Price * line.Quantity);

    public void Clear() => lines.Clear();
}
`;

const rate = (body: string) => `namespace Acme.Shop;

public static class Rate
{
${body}
}
`;

const DRAFTS = [
	rate(`    public static int Of(int a, int b, int c, int d, int e, int f)
    {
        if (a > 0) { if (b > 0) { if (c > 0) { if (d > 0) { return e; } } } }
        return f;
    }`),
	rate(`    public static int Of(int a, int b)
    {
        if (a > 0) { if (b > 0) { return a * b; } }
        return 0;
    }`),
	rate("    public static int Of(int a, int b) => a > 0 && b > 0 ? a * b : 0;"),
];

/**
 * Packs the tool under a version of its own, so NuGet's cache can't hand back an older build, and
 * installs it in the repo's tool manifest.
 */
function install(root: string): void {
	const feed = mkdtempSync(join(tmpdir(), "ratchet-shot-nupkg-"));
	const version = `0.0.0-shot.${Date.now()}`;
	const dotnet = (cwd: string, ...args: string[]) =>
		execFileSync("dotnet", args, { cwd, stdio: "inherit" });
	dotnet(toolProject, "pack", "-c", "Release", "-o", feed, `-p:Version=${version}`);
	dotnet(root, "new", "tool-manifest");
	dotnet(root, "tool", "install", "code-ratchet", "--version", version, "--add-source", feed);
}

export const csharpDemo: Demo = {
	image: "vscode-csharp.png",
	base: { "src/Invoice.cs": `${INVOICE}}\n`, "src/Report.cs": REPORT, "src/Cart.cs": CART },
	changed: { "src/Invoice.cs": `${INVOICE}${TOTAL}}\n` },
	draft: { path: "src/Rate.cs", texts: DRAFTS },
	// The cursor on `Total`, whose nesting finding is reported on its name's line.
	hover: { file: "src/Invoice.cs", line: 10, column: 27 },
	settings: {},
	install,
};
