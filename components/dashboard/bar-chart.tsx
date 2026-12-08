"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import {
  BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip, type Plugin,
} from "chart.js";

// Chart.js is split into parts; register only the ones a horizontal bar chart needs.
Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

/** Colours for each theme (a canvas can't read our CSS variables, so they are listed here). */
const COLORS = {
  light: { bar: "#257de0", text: "#666666", value: "#191919", grid: "#e7e7e7" },
  dark: { bar: "#338ced", text: "#9c9c9c", value: "#efefef", grid: "#303030" },
};

type Props = {
  /** Category names, e.g. ["Available", "In use", ...]. */
  labels: string[];
  values: number[];
  /** "count" shows 12, "money" shows RM 1,234.00 (in the tooltip and at the bar end). */
  format: "count" | "money";
  currency?: string;
  /** Read by screen readers instead of the picture. */
  ariaLabel: string;
};

/**
 * A horizontal bar chart drawn with Chart.js on a <canvas>.
 * The data comes from the server (the dashboard page counts the assets); this
 * component only draws it. It redraws when the user switches light/dark mode.
 */
export function BarChart({ labels, values, format, currency = "MYR", ariaLabel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!canvasRef.current) return;
    const c = resolvedTheme === "dark" ? COLORS.dark : COLORS.light;
    const show = (n: number) => format === "money"
      ? new Intl.NumberFormat("en-MY", { style: "currency", currency, maximumFractionDigits: 0 }).format(n)
      : n.toLocaleString("en-MY");

    // Small plugin: writes each bar's value just past the end of the bar.
    const valueLabels: Plugin<"bar"> = {
      id: "valueLabels",
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        ctx.save();
        ctx.font = "500 12px system-ui, -apple-system, 'Segoe UI', sans-serif";
        ctx.fillStyle = c.value;
        ctx.textBaseline = "middle";
        chart.getDatasetMeta(0).data.forEach((bar, i) => {
          ctx.fillText(show(values[i]), bar.x + 6, bar.y);
        });
        ctx.restore();
      },
    };

    const chart = new Chart(canvasRef.current, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: c.bar,
          hoverBackgroundColor: c.bar,
          borderRadius: 4, // rounded at the value end...
          borderSkipped: "start", // ...square at the baseline
          maxBarThickness: 24,
        }],
      },
      options: {
        indexAxis: "y", // horizontal bars: long category names stay readable
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { right: format === "money" ? 90 : 36 } }, // room for the value labels
        plugins: {
          tooltip: { callbacks: { label: (item) => show(item.parsed.x ?? 0) } },
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: c.grid },
            border: { display: false },
            ticks: {
              color: c.text,
              precision: 0, // counts are whole numbers
              callback: (v) => format === "money"
                ? new Intl.NumberFormat("en-MY", { notation: "compact" }).format(Number(v))
                : v,
            },
          },
          y: { grid: { display: false }, ticks: { color: c.text } },
        },
      },
      plugins: [valueLabels],
    });
    return () => chart.destroy(); // clean up before redrawing (theme change) or leaving the page
  }, [labels, values, format, currency, resolvedTheme]);

  return (
    <div>
      <div style={{ height: Math.max(140, labels.length * 40) }}>
        <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
      </div>
      {/* The same numbers as a table, for screen readers and anyone who prefers text. */}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
        <table className="mt-2 w-full">
          <tbody>
            {labels.map((label, i) => (
              <tr key={label} className="border-b last:border-0">
                <td className="py-1">{label}</td>
                <td className="py-1 text-right tabular-nums">
                  {format === "money"
                    ? new Intl.NumberFormat("en-MY", { style: "currency", currency }).format(values[i])
                    : values[i]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
