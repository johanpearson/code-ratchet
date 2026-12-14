// The TypeScript demo: invoice.ts gains a deeply nested function on the branch, report.js was
// below 10 on main already, and cart.ts scores 10. It runs the npm CLI built in this repo.
import { join, resolve } from "node:path";
import type { Demo } from "./demo.ts";

const repoRoot = resolve(__dirname, "../../../../..");

const INVOICE = `export interface Line {
	price: number;
	quantity: number;
	taxable: boolean;
}

export function subtotal(lines: Line[]): number {
	return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}
`;

const TOTAL = `
export function total(lines: Line[], country: string): number {
	let sum = 0;
	for (const line of lines) {
		if (line.quantity > 0) {
			if (line.taxable) {
				if (country === "SE") {
					sum += subtotal([line]) * 1.25;
				} else {
					sum += subtotal([line]) * 1.2;
				}
			} else {
				sum += subtotal([line]);
			}
		}
	}
	return sum;
}
`;

const REPORT = `export function summarize(rows, columns, filter, sort, limit, format) {
	const out = [];
	for (const row of rows) {
		if (filter(row)) {
			for (const column of columns) {
				if (row[column] !== undefined) {
					out.push(format === "csv" ? String(row[column]) : JSON.stringify(row[column]));
				}
			}
		}
	}
	return sort ? out.sort().slice(0, limit) : out.slice(0, limit);
}
`;

/**
 * A clean file at 10. The codebase score is weighted by lines, so without it the lines added to
 * invoice.ts would lift the average above report.js and the picture would show a rise.
 */
const CART = `import type { Line } from "./invoice";

export class Cart {
	private readonly lines: Line[] = [];

	constructor(readonly currency: string) {}

	add(line: Line): void {
		this.lines.push(line);
	}

	remove(index: number): void {
		this.lines.splice(index, 1);
	}

	count(): number {
		return this.lines.reduce((count, line) => count + line.quantity, 0);
	}

	isEmpty(): boolean {
		return this.lines.length === 0;
	}

	taxable(): Line[] {
		return this.lines.filter((line) => line.taxable);
	}

	largest(): Line | undefined {
		const cost = (line: Line) => line.price * line.quantity;
		return [...this.lines].sort((a, b) => cost(b) - cost(a))[0];
	}

	clear(): void {
		this.lines.length = 0;
	}
}
`;

const DRAFTS = [
	`export function rate(a, b, c, d, e, f) {
	if (a) { if (b) { if (c) { if (d) { return e; } } } }
	return f;
}
`,
	`export function rate(a: number, b: number): number {
	if (a > 0) { if (b > 0) { return a * b; } }
	return 0;
}
`,
	`export function rate(a: number, b: number): number {
	return a > 0 && b > 0 ? a * b : 0;
}
`,
];

export const typescriptDemo: Demo = {
	image: "vscode.png",
	base: { "src/invoice.ts": INVOICE, "src/report.js": REPORT, "src/cart.ts": CART },
	changed: { "src/invoice.ts": INVOICE + TOTAL },
	draft: { path: "src/rate.ts", texts: DRAFTS },
	// The cursor on `total`, whose nesting finding is reported on its first line.
	hover: { file: "src/invoice.ts", line: 11, column: 17 },
	settings: { "codeRatchet.cliPath": join(repoRoot, "packages", "cli-js", "dist", "cli.js") },
};
