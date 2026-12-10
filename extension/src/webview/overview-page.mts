/// <reference lib="dom" />
// The Overview panel's page, running in the webview: draws the figures vscode-overview.ts posts,
// and moves the ring, the number and the bars to new figures instead of redrawing them.
import type { Bucket, Overview } from "../overview.ts";
import type { Pulse } from "../pulse.ts";

interface Message {
	overview: Overview | null;
	pulse: Pulse | null;
}

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

const RADIUS = 34;
const CIRCLE = 2 * Math.PI * RADIUS;
const COUNT_MS = 600;
const TREND = { width: 300, height: 48, pad: 4 };

const format = (value: number) => value.toFixed(2).replace(/\.?0+$/, "");

function part<T extends Element>(id: string): T {
	const found = document.getElementById(id);
	if (!found) throw new Error(`The page has no #${id}`);
	return found as unknown as T;
}

const page = {
	root: part<HTMLElement>("overview"),
	empty: part<HTMLElement>("empty"),
	ring: part<SVGCircleElement>("ring-value"),
	score: part<HTMLElement>("score"),
	change: part<HTMLElement>("change"),
	summary: part<HTMLElement>("summary"),
	line: part<SVGPolylineElement>("trend-line"),
	baseLine: part<SVGLineElement>("trend-base"),
	trendNote: part<HTMLElement>("trend-note"),
	buckets: part<HTMLElement>("buckets"),
};

let shown = 0;

/** Counts the number up or down to `target`, as the ring fills to it. */
function countTo(target: number): void {
	const from = shown;
	const start = performance.now();
	const step = (now: number) => {
		const done = Math.min(1, (now - start) / COUNT_MS);
		shown = from + (target - from) * done;
		page.score.textContent = done < 1 ? shown.toFixed(1) : format(target);
		if (done < 1) requestAnimationFrame(step);
	};
	requestAnimationFrame(step);
}

function drawRing(score: number): void {
	page.ring.style.strokeDasharray = `${(score / 10) * CIRCLE} ${CIRCLE}`;
	countTo(score);
}

/** Maps scores to heights in the trend, with the lowest and highest at the edges. */
function scale(values: number[]): (value: number) => number {
	const low = Math.min(...values) - 0.05;
	const high = Math.max(...values) + 0.05;
	const usable = TREND.height - 2 * TREND.pad;
	return (value) => TREND.pad + ((high - value) / (high - low)) * usable;
}

function drawTrend(trend: number[], baseScore: number | null): void {
	const enough = trend.length > 1;
	page.trendNote.hidden = enough;
	page.line.parentElement?.toggleAttribute("hidden", !enough);
	if (!enough) return;
	const y = scale(baseScore === null ? trend : [...trend, baseScore]);
	const stepX = TREND.width / (trend.length - 1);
	const points = trend.map((value, i) => `${(i * stepX).toFixed(1)},${y(value).toFixed(1)}`);
	page.line.setAttribute("points", points.join(" "));
	page.baseLine.toggleAttribute("hidden", baseScore === null);
	const baseY = String(y(baseScore ?? 0));
	page.baseLine.setAttribute("y1", baseY);
	page.baseLine.setAttribute("y2", baseY);
}

function bucketRow(bucket: Bucket): HTMLElement {
	const row = document.createElement("div");
	row.className = "bucket";
	row.dataset.label = bucket.label;
	row.innerHTML =
		'<span class="label"></span><span class="track"><span class="bar"></span></span><span class="count"></span>';
	return row;
}

/** Keeps the rows when the bands are the same, so the bars slide to their new widths. */
function drawBuckets(buckets: Bucket[]): void {
	const labels = buckets.map((bucket) => bucket.label).join("|");
	if (page.buckets.dataset.labels !== labels) {
		page.buckets.replaceChildren(...buckets.map(bucketRow));
		page.buckets.dataset.labels = labels;
	}
	const total = Math.max(1, ...buckets.map((bucket) => bucket.count));
	buckets.forEach((bucket, i) => {
		const row = page.buckets.children[i] as HTMLElement;
		row.dataset.kind = bucket.kind;
		(row.querySelector(".label") as HTMLElement).textContent = bucket.label;
		(row.querySelector(".count") as HTMLElement).textContent = String(bucket.count);
		const bar = row.querySelector(".bar") as HTMLElement;
		bar.style.width = `${bucket.count ? Math.max(2, (bucket.count / total) * 100) : 0}%`;
	});
}

/** Restarts the flash animation, even when the last one was the same. */
function flash(pulse: Message["pulse"]): void {
	page.root.classList.remove("pulse-worse", "pulse-better");
	if (!pulse) return;
	void page.root.offsetWidth;
	page.root.classList.add(`pulse-${pulse}`);
}

function draw({ overview, pulse }: Message): void {
	page.empty.hidden = overview !== null;
	page.root.hidden = overview === null;
	if (!overview) return;
	page.root.dataset.tone = overview.tone;
	page.change.textContent = overview.change;
	page.change.hidden = overview.change === "";
	page.summary.textContent = overview.summary;
	drawRing(overview.score);
	drawTrend(overview.trend, overview.baseScore);
	drawBuckets(overview.buckets);
	flash(pulse);
}

window.addEventListener("message", (event: MessageEvent<Message>) => draw(event.data));
acquireVsCodeApi().postMessage({ ready: true });
