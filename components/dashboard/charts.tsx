"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import {
  ArcElement, BarController, BarElement, CategoryScale, Chart, DoughnutController, Filler, LinearScale,
  LineController, LineElement, PointElement, Tooltip, type ChartConfiguration, type Plugin,
} from "chart.js";
import { useDashboardGo } from "@/components/dashboard/dashboard-nav";
import { useT } from "@/components/i18n/language-provider";

/*
 * The three dashboard charts, drawn with Chart.js on a <canvas>:
 *   StatusDoughnut     - doughnut: share of assets per status
 *   DepartmentColumns  - column chart: number of assets per department
 *   ValueByYearLine    - line + shaded area: purchase value per year or month
 *                        (columns per day: single purchases read better as columns);
 *                        a click on a point opens that year / month (links)
 * The dashboard page (server) counts the assets and passes the totals in; these
 * components only draw them, and redraw when the user switches light/dark mode.
 */

// Chart.js is split into parts; register only the ones these three charts use.
Chart.register(
  ArcElement, BarController, BarElement, CategoryScale, DoughnutController, Filler, LinearScale,
  LineController, LineElement, PointElement, Tooltip,
);

type Mode = "light" | "dark";

/** Text and grid colours (a canvas can't read our CSS variables, so they are listed here). */
const INK = {
  light: { surface: "#ffffff", text: "#666666", value: "#191919", grid: "#e7e7e7" },
  dark: { surface: "#1e2129", text: "#9c9c9c", value: "#efefef", grid: "#303030" },
};

/**
 * One colour per category, always in this order (checked for colour-blind safety).
 * Light and dark mode use slightly different shades of the same colours.
 */
const CATEGORY_COLORS = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};

/** Same meaning as the status badges in the asset list. */
export const STATUS_COLORS: Record<string, { light: string; dark: string }> = {
  available: { light: "#0aac23", dark: "#0aac23" },
  in_use: { light: "#257de0", dark: "#338ced" },
  under_maintenance: { light: "#fbb315", dark: "#fbb315" },
  // Damaged sits between amber and red; violet is the shade that stays easy to tell
  // apart from both (checked with the palette validator, incl. colour blindness).
  damaged: { light: "#8b5cf6", dark: "#a855f7" },
  lost: { light: "#dc3c3d", dark: "#dc3c3d" },
  disposed: { light: "#a3a3a3", dark: "#6b6b6b" },
};

const VIOLET = { light: "#6a4ce2", dark: "#9887ef" };

/**
 * How the charts appear: in about 0.9 s, fast at first and slowing down at the end
 * (the doughnut sweeps round, the columns grow up, the line rises). Nothing moves
 * for people who ask their computer for less motion.
 */
function animation() {
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return reduce ? false : ({ duration: 900, easing: "easeOutQuart" } as const);
}
const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";

function formatMoney(n: number, currency: string, compact = false) {
  return new Intl.NumberFormat("en-MY", {
    style: "currency", currency, maximumFractionDigits: 0, notation: compact ? "compact" : "standard",
  }).format(n);
}

/**
 * Shared helper: creates the chart when the component appears, and destroys and
 * re-creates it when the data or the theme changes.
 */
function useChart(makeConfig: (mode: Mode) => ChartConfiguration, deps: unknown[]) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (!canvasRef.current) return;
    const chart = new Chart(canvasRef.current, makeConfig(resolvedTheme === "dark" ? "dark" : "light"));
    return () => chart.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- makeConfig is rebuilt every render; deps lists what it uses
  }, [resolvedTheme, ...deps]);
  return canvasRef;
}

/** The same numbers as a small table, for screen readers and anyone who prefers text. */
function TableView({ rows }: { rows: [string, string][] }) {
  const t = useT();
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground">{t("Show as table")}</summary>
      <table className="mt-2 w-full">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b last:border-0">
              <td className="py-1">{label}</td>
              <td className="py-1 text-right tabular-nums">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

// ---------------------------------------------------------------------------
// 1. Doughnut: assets per status
// ---------------------------------------------------------------------------
type StatusSlice = { key: string; label: string; count: number };

export function StatusDoughnut({ slices }: { slices: StatusSlice[] }) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  const pct = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : "0%");
  const { resolvedTheme } = useTheme();
  const mode: Mode = resolvedTheme === "dark" ? "dark" : "light";
  const assetsWord = useT()("assets"); // the word under the total, in the chosen language

  // Writes the total in the hole of the doughnut.
  const centerText: Plugin<"doughnut"> = {
    id: "centerText",
    afterDraw(chart) {
      const { ctx, chartArea: a } = chart;
      const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
      const ink = INK[mode];
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = ink.value;
      ctx.font = `600 26px ${FONT}`;
      ctx.fillText(String(total), x, y + 4);
      ctx.fillStyle = ink.text;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(assetsWord, x, y + 22);
      ctx.restore();
    },
  };

  const canvasRef = useChart((m) => ({
    type: "doughnut",
    data: {
      labels: slices.map((s) => s.label),
      datasets: [{
        data: slices.map((s) => s.count),
        backgroundColor: slices.map((s) => STATUS_COLORS[s.key][m]),
        borderColor: INK[m].surface, // a 2px gap in the card colour between slices
        borderWidth: 2,
        hoverOffset: 6,
      }],
    },
    options: {
      maintainAspectRatio: false,
      animation: animation(),
      cutout: "68%",
      plugins: {
        tooltip: { callbacks: { label: (item) => ` ${item.parsed} (${pct(Number(item.parsed))})` } },
      },
    },
    plugins: [centerText as Plugin],
  }), [slices, mode]);

  return (
    <div>
      <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
        <div className="relative mx-auto h-[200px] w-[200px]">
          <canvas ref={canvasRef} role="img" aria-label={`Doughnut chart: ${total} assets by status`} />
        </div>
        {/* Legend: colour dot + name + number, so the colour never has to be guessed. */}
        <ul className="grid gap-2 text-sm">
          {slices.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.key][mode] }} />
              <span className="flex-1">{s.label}</span>
              <span className="font-medium tabular-nums">{s.count}</span>
              <span className="w-10 text-right text-muted-foreground tabular-nums">{pct(s.count)}</span>
            </li>
          ))}
        </ul>
      </div>
      <TableView rows={slices.map((s) => [s.label, `${s.count} (${pct(s.count)})`])} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Column chart: assets per department (one colour per department)
// ---------------------------------------------------------------------------
export function DepartmentColumns({ labels, values }: { labels: string[]; values: number[] }) {
  const t = useT();
  // Writes each column's number just above the column.
  const valueOnTop = (m: Mode): Plugin<"bar"> => ({
    id: "valueOnTop",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = INK[m].value;
      ctx.textAlign = "center";
      chart.getDatasetMeta(0).data.forEach((bar, i) => ctx.fillText(String(values[i]), bar.x, bar.y - 6));
      ctx.restore();
    },
  });

  // Long names ("Information Technology") are split into one word per line so they don't overlap.
  const axisLabels = labels.map((l) => (l.length > 10 ? l.split(" ") : l));

  const canvasRef = useChart((m) => ({
    type: "bar",
    data: {
      labels: axisLabels,
      datasets: [{
        data: values,
        backgroundColor: labels.map((_, i) => CATEGORY_COLORS[m][i % 8]),
        borderRadius: { topLeft: 4, topRight: 4 }, // rounded top, square at the baseline
        borderSkipped: "bottom",
        maxBarThickness: 40,
      }],
    },
    options: {
      maintainAspectRatio: false,
      animation: animation(),
      layout: { padding: { top: 20 } }, // room for the numbers above the columns
      scales: {
        // Tilt the names (up to 45°) only when there is not enough room for them side by side.
        x: { grid: { display: false }, ticks: { color: INK[m].text, autoSkip: false, maxRotation: 45 } },
        y: {
          beginAtZero: true,
          grid: { color: INK[m].grid },
          border: { display: false },
          ticks: { color: INK[m].text, precision: 0 },
        },
      },
    },
    plugins: [valueOnTop(m) as Plugin],
  }), [labels, values]);

  return (
    <div>
      <div className="h-[260px]">
        <canvas ref={canvasRef} role="img" aria-label={t("Column chart: number of assets per department")} />
      </div>
      <TableView rows={labels.map((l, i) => [l, String(values[i])])} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Line with shaded area: purchase value per year, or per month when the
//    dashboard is filtered on one year (labels = "2024"… or "Jan"…)
// ---------------------------------------------------------------------------
export function ValueByYearLine({ labels, values, currency, links, columns = false }: {
  labels: string[]; values: number[]; currency: string;
  /** Optional: the dashboard address to open for each point (click a year -> its months). */
  links?: string[];
  /** Draw columns instead of a line (the days of one month). */
  columns?: boolean;
}) {
  const go = useDashboardGo();
  // Only the last point gets a label; the tooltip and the table show the rest.
  const lastLabel = (m: Mode): Plugin<"line"> => ({
    id: "lastLabel",
    afterDatasetsDraw(chart) {
      const points = chart.getDatasetMeta(0).data;
      const last = points.at(-1);
      if (!last || !values.at(-1)) return; // nothing to say about an empty last month
      const { ctx } = chart;
      ctx.save();
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = INK[m].value;
      ctx.textAlign = "right";
      ctx.fillText(formatMoney(values.at(-1) ?? 0, currency, true), last.x, last.y - 12);
      ctx.restore();
    },
  });

  const canvasRef = useChart((m) => ({
    type: columns ? "bar" : "line",
    data: {
      labels,
      datasets: [columns ? {
        // Days: one column per day, rounded at the top, square at the baseline.
        data: values,
        backgroundColor: VIOLET[m],
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: "bottom",
        maxBarThickness: 18,
      } : {
        data: values,
        borderColor: VIOLET[m],
        borderWidth: 2,
        backgroundColor: `${VIOLET[m]}1a`, // the same violet at 10% opacity: a light wash under the line
        fill: "origin",
        cubicInterpolationMode: "monotone", // smooth, but never curves past the real values
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: VIOLET[m],
        pointBorderColor: INK[m].surface, // ring in the card colour around each dot
        pointBorderWidth: 2,
      }],
    },
    options: {
      maintainAspectRatio: false,
      animation: animation(),
      interaction: { mode: "index", intersect: false }, // hover anywhere above a year
      layout: { padding: { top: 20 } },
      plugins: { tooltip: { callbacks: { label: (item) => ` ${formatMoney(Number(item.parsed.y), currency)}` } } },
      // With links: the pointer becomes a hand above a point, and a click opens it.
      onHover: (event, elements) => {
        const canvas = event.native?.target as HTMLCanvasElement | undefined;
        if (canvas) canvas.style.cursor = links && elements.length ? "pointer" : "default";
      },
      onClick: (_event, elements) => {
        const index = elements[0]?.index;
        if (links && index !== undefined && links[index]) go(links[index]);
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: INK[m].text } },
        y: {
          beginAtZero: true,
          grid: { color: INK[m].grid },
          border: { display: false },
          ticks: { color: INK[m].text, callback: (v) => formatMoney(Number(v), currency, true) },
        },
      },
    },
    plugins: columns ? [] : [lastLabel(m) as Plugin],
  }) as ChartConfiguration, [labels, values, currency, links, columns]);

  return (
    <div>
      <div className="h-[260px]">
        <canvas ref={canvasRef} role="img" aria-label={columns ? "Column chart: purchase value per day" : "Line chart: purchase value over time"} />
      </div>
      <TableView rows={labels.map((l, i) => [l, formatMoney(values[i], currency)])} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// More charts (2026-12-23). Small, reusable shapes fed with ready-made totals.
// ---------------------------------------------------------------------------

/** "12" or "RM 4,500" (compact on the axis: "RM 4.5K"). */
function show(n: number, currency?: string, compact = false) {
  return currency ? formatMoney(n, currency, compact) : new Intl.NumberFormat("en-MY").format(n);
}

/**
 * 4. Horizontal bars, longest first, one colour for all (it is one measure),
 *    the number at the end of each bar. Used for: value per asset group, assets per room.
 */
export function HorizontalBars({ labels, values, currency, ariaLabel, colorIndex = 0 }: {
  labels: string[]; values: number[]; currency?: string; ariaLabel: string;
  /** Which colour of the series palette (0 = blue). */
  colorIndex?: number;
}) {
  const valueAtEnd = (m: Mode): Plugin<"bar"> => ({
    id: "valueAtEnd",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = INK[m].value;
      ctx.textBaseline = "middle";
      chart.getDatasetMeta(0).data.forEach((bar, i) => ctx.fillText(show(values[i], currency, true), bar.x + 6, bar.y));
      ctx.restore();
    },
  });
  const canvasRef = useChart((m) => ({
    type: "bar",
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: CATEGORY_COLORS[m][colorIndex % 8],
        borderRadius: { topRight: 4, bottomRight: 4 }, // rounded end, square at the baseline
        borderSkipped: "left",
        maxBarThickness: 22,
      }],
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      animation: animation(),
      layout: { padding: { right: 64 } }, // room for the numbers after the bars
      plugins: { tooltip: { callbacks: { label: (item) => ` ${show(Number(item.parsed.x), currency)}` } } },
      scales: {
        x: { display: false, beginAtZero: true, grid: { display: false } },
        y: { grid: { display: false }, border: { display: false }, ticks: { color: INK[m].text } },
      },
    },
    plugins: [valueAtEnd(m) as Plugin],
  }), [labels, values, currency, colorIndex]);

  return (
    <div>
      <div style={{ height: Math.max(140, labels.length * 34 + 20) }}>
        <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
      </div>
      <TableView rows={labels.map((l, i) => [l, show(values[i], currency)])} />
    </div>
  );
}

/** 5. Columns in one colour with the number on top. Used for: asset age, maintenance cost per month. */
export function SimpleColumns({ labels, values, currency, ariaLabel, colorIndex = 0 }: {
  labels: string[]; values: number[]; currency?: string; ariaLabel: string; colorIndex?: number;
}) {
  const valueOnTop = (m: Mode): Plugin<"bar"> => ({
    id: "valueOnTop",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      ctx.save();
      ctx.font = `600 11px ${FONT}`;
      ctx.fillStyle = INK[m].value;
      ctx.textAlign = "center";
      chart.getDatasetMeta(0).data.forEach((bar, i) => {
        if (values[i]) ctx.fillText(show(values[i], currency, true), bar.x, bar.y - 6);
      });
      ctx.restore();
    },
  });
  // Many columns (e.g. 12 months "Jan 26"): put the year on a second line so the names never overlap.
  const axisLabels = labels.length > 8 ? labels.map((l) => l.split(" ")) : labels;
  const canvasRef = useChart((m) => ({
    type: "bar",
    data: {
      labels: axisLabels,
      datasets: [{
        data: values,
        backgroundColor: CATEGORY_COLORS[m][colorIndex % 8],
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: "bottom",
        maxBarThickness: 36,
      }],
    },
    options: {
      maintainAspectRatio: false,
      animation: animation(),
      layout: { padding: { top: 20 } },
      plugins: { tooltip: { callbacks: { label: (item) => ` ${show(Number(item.parsed.y), currency)}` } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: INK[m].text, autoSkip: false, maxRotation: 0 } },
        y: {
          beginAtZero: true, grid: { color: INK[m].grid }, border: { display: false },
          ticks: { color: INK[m].text, precision: 0, callback: (v) => show(Number(v), currency, true) },
        },
      },
    },
    plugins: [valueOnTop(m) as Plugin],
  }), [labels, values, currency, colorIndex]);

  return (
    <div>
      <div className="h-[240px]"><canvas ref={canvasRef} role="img" aria-label={ariaLabel} /></div>
      <TableView rows={labels.map((l, i) => [l, show(values[i], currency)])} />
    </div>
  );
}

/**
 * 6. Two columns side by side per group (e.g. what we paid vs. what it is worth now),
 *    with a legend, because two colours must be explained.
 */
export function PairedColumns({ labels, first, second, currency, ariaLabel }: {
  labels: string[];
  first: { label: string; values: number[] };
  second: { label: string; values: number[] };
  currency: string; ariaLabel: string;
}) {
  const { resolvedTheme } = useTheme();
  const mode: Mode = resolvedTheme === "dark" ? "dark" : "light";
  const colors = [CATEGORY_COLORS[mode][0], CATEGORY_COLORS[mode][1]];
  const canvasRef = useChart((m) => ({
    type: "bar",
    data: {
      labels: labels.map((l) => (l.length > 12 ? l.split(" ") : l)),
      datasets: [first, second].map((s, i) => ({
        label: s.label,
        data: s.values,
        backgroundColor: CATEGORY_COLORS[m][i],
        borderColor: INK[m].surface, // 2px gap between the two columns of a pair
        borderWidth: { left: 1, right: 1 },
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: "bottom" as const,
        maxBarThickness: 28,
      })),
    },
    options: {
      maintainAspectRatio: false,
      animation: animation(),
      interaction: { mode: "index", intersect: false },
      plugins: { tooltip: { callbacks: { label: (item) => ` ${item.dataset.label}: ${show(Number(item.parsed.y), currency)}` } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: INK[m].text, autoSkip: false, maxRotation: 0 } },
        y: {
          beginAtZero: true, grid: { color: INK[m].grid }, border: { display: false },
          ticks: { color: INK[m].text, callback: (v) => show(Number(v), currency, true) },
        },
      },
    },
  }), [labels, first, second, currency]);

  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-4 text-sm">
        {[first, second].map((s, i) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="size-3 rounded-sm" style={{ backgroundColor: colors[i] }} /> {s.label}
          </li>
        ))}
      </ul>
      <div className="h-[240px]"><canvas ref={canvasRef} role="img" aria-label={ariaLabel} /></div>
      <TableView rows={labels.map((l, i) => [l, `${show(first.values[i], currency)} / ${show(second.values[i], currency)}`])} />
    </div>
  );
}

/** Status-like colours for slices that mean good / warning / bad / unknown. */
export const STATE_COLORS = {
  good: { light: "#0aac23", dark: "#0aac23" },
  warning: { light: "#fbb315", dark: "#fbb315" },
  bad: { light: "#dc3c3d", dark: "#dc3c3d" },
  none: { light: "#a3a3a3", dark: "#6b6b6b" },
};

/** 7. Doughnut with a legend list, colours chosen by the caller (e.g. warranty state). */
export function LegendDoughnut({ slices, centerLabel, ariaLabel }: {
  slices: { label: string; count: number; color: keyof typeof STATE_COLORS }[];
  centerLabel: string; ariaLabel: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  const pct = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : "0%");
  const { resolvedTheme } = useTheme();
  const mode: Mode = resolvedTheme === "dark" ? "dark" : "light";
  const centerText: Plugin<"doughnut"> = {
    id: "centerText",
    afterDraw(chart) {
      const { ctx, chartArea: a } = chart;
      const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = INK[mode].value;
      ctx.font = `600 24px ${FONT}`;
      ctx.fillText(String(total), x, y + 4);
      ctx.fillStyle = INK[mode].text;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(centerLabel, x, y + 20);
      ctx.restore();
    },
  };
  const canvasRef = useChart((m) => ({
    type: "doughnut",
    data: {
      labels: slices.map((s) => s.label),
      datasets: [{
        data: slices.map((s) => s.count),
        backgroundColor: slices.map((s) => STATE_COLORS[s.color][m]),
        borderColor: INK[m].surface, borderWidth: 2, hoverOffset: 6,
      }],
    },
    options: { maintainAspectRatio: false, animation: animation(), cutout: "68%" },
    plugins: [centerText as Plugin],
  }), [slices, mode, centerLabel]);

  return (
    <div>
      <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
        <div className="relative mx-auto h-[180px] w-[180px]">
          <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
        </div>
        <ul className="grid gap-2 text-sm">
          {slices.map((s) => (
            <li key={s.label} className="flex items-center gap-2">
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: STATE_COLORS[s.color][mode] }} />
              <span className="flex-1">{s.label}</span>
              <span className="font-medium tabular-nums">{s.count}</span>
              <span className="w-10 text-right text-muted-foreground tabular-nums">{pct(s.count)}</span>
            </li>
          ))}
        </ul>
      </div>
      <TableView rows={slices.map((s) => [s.label, `${s.count} (${pct(s.count)})`])} />
    </div>
  );
}
