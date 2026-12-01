import type { HassEntity } from "home-assistant-js-websocket";
import { h } from "./dom";
import type { Hub, Point } from "./ha";
import type { Named, TabId } from "./config";

/** What every tab gets from the shell. */
export interface Ctx {
  hub: Hub;
  goTo: (tab: TabId) => void;
  openSheet: (cfg: Named) => void;
}

export interface View {
  el: HTMLElement;
  update: () => void;
}

export type RGB = [number, number, number];

export const num = (entity?: HassEntity): number | null => {
  if (!entity) return null;
  const value = parseFloat(entity.state);
  return Number.isFinite(value) ? value : null;
};

export const fmt = (value: number | null, digits = 1): string => (value === null ? "–" : value.toFixed(digits));

export const isUnavailable = (entity?: HassEntity): boolean =>
  !entity || entity.state === "unavailable" || entity.state === "unknown";

const clamp255 = (v: number) => Math.max(0, Math.min(255, v));

/** Colour temperature to RGB (Tanner Helland's approximation). */
export function kelvinToRgb(kelvin: number): RGB {
  const t = Math.min(Math.max(kelvin, 1000), 40000) / 100;
  const r = t <= 66 ? 255 : clamp255(329.698727446 * Math.pow(t - 60, -0.1332047592));
  const g = t <= 66 ? clamp255(99.4708025861 * Math.log(t) - 161.1195681661) : clamp255(288.1221695283 * Math.pow(t - 60, -0.0755148492));
  const b = t >= 66 ? 255 : t <= 19 ? 0 : clamp255(138.5177312231 * Math.log(t - 10) - 305.0447927307);
  return [Math.round(r), Math.round(g), Math.round(b)];
}

export function lightColor(light: HassEntity): RGB {
  const a = light.attributes;
  if (Array.isArray(a.rgb_color) && a.color_mode !== "color_temp") return a.rgb_color as RGB;
  if (typeof a.color_temp_kelvin === "number") return kelvinToRgb(a.color_temp_kelvin);
  return [255, 196, 107]; // plain on/off lights glow lamp-warm
}

export function luminance([r, g, b]: RGB): number {
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export const WEATHER: Record<string, [string, string]> = {
  "clear-night": ["moon", "Clear"],
  sunny: ["sun", "Sunny"],
  cloudy: ["cloud", "Cloudy"],
  partlycloudy: ["cloud", "Partly cloudy"],
  fog: ["fog", "Fog"],
  hail: ["snow", "Hail"],
  lightning: ["bolt", "Thunder"],
  "lightning-rainy": ["bolt", "Thunderstorm"],
  pouring: ["rain", "Pouring"],
  rainy: ["rain", "Rain"],
  snowy: ["snow", "Snow"],
  "snowy-rainy": ["snow", "Sleet"],
  windy: ["wind", "Windy"],
  "windy-variant": ["wind", "Windy"],
  exceptional: ["bolt", "Alert"],
};

// ---- dates -------------------------------------------------------------------

export const pad2 = (n: number): string => String(n).padStart(2, "0");

export const hhmm = (d: Date): string => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** "Today", "Tomorrow", "Wed 3 Dec" for a date, counted in calendar days. */
export function dayLabel(d: Date, now = new Date()): string {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((a - b) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

/** Home Assistant sends "2026-12-05" for all-day events and a full timestamp otherwise. */
export function parseHaDate(value: unknown): { date: Date; allDay: boolean } | null {
  if (typeof value !== "string" || !value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return { date: new Date(y, m - 1, d), allDay: true };
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : { date, allDay: false };
}

// ---- tiles -------------------------------------------------------------------

/** Standard tile: icon top-left, bold title and dim subtitle at the bottom. */
export function simpleTile(iconEl: Node, name: string): { el: HTMLElement; sub: HTMLElement; name: HTMLElement } {
  const nameEl = h("span", { class: "t-name" }, name);
  const sub = h("span", { class: "t-sub" });
  const el = h("div", { class: "tile" }, h("span", { class: "t-ico" }, iconEl), h("span", { class: "t-txt" }, nameEl, sub));
  return { el, sub, name: nameEl };
}

// ---- sparklines --------------------------------------------------------------

/** Line chart of the last day, no axes: the shape is the information. */
export function sparkline(points: Point[], width = 100, height = 32): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("class", "spark");
  svg.setAttribute("aria-hidden", "true");
  if (points.length < 2) return svg;

  // Keep at most ~60 samples: one per ~24 min over a day is plenty for a shape.
  const step = Math.max(1, Math.floor(points.length / 60));
  const shown = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const t0 = shown[0].t;
  const t1 = shown[shown.length - 1].t;
  let lo = Math.min(...shown.map((p) => p.v));
  let hi = Math.max(...shown.map((p) => p.v));
  if (hi - lo < 0.5) {
    const mid = (hi + lo) / 2;
    lo = mid - 0.25;
    hi = mid + 0.25;
  }
  const pad = 2;
  const x = (t: number) => (t1 === t0 ? 0 : ((t - t0) / (t1 - t0)) * width);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const line = shown.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join("");

  const area = document.createElementNS(ns, "path");
  area.setAttribute("d", `${line}L${width} ${height}L0 ${height}Z`);
  area.setAttribute("class", "spark-area");
  const stroke = document.createElementNS(ns, "path");
  stroke.setAttribute("d", line);
  stroke.setAttribute("class", "spark-line");
  stroke.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(area, stroke);
  return svg;
}

/** A sparkline that loads its own data and redraws at most every ten minutes. */
export function createTrend(hub: Hub, entity: string, hours = 24) {
  const el = h("div", { class: "trend" });
  let drawn = "";
  function refresh(): void {
    void hub.history(entity, hours).then((points) => {
      const key = `${points.length}:${points[points.length - 1]?.t ?? 0}`;
      if (key === drawn) return;
      drawn = key;
      el.replaceChildren(sparkline(points));
    });
  }
  return { el, refresh };
}

// ---- counters (water, electricity) ---------------------------------------------

/** Unix seconds at local midnight today. */
export function midnightSec(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 1000;
}

/** Add up the slots that start at or after `sinceSec`. */
export function sumSince(points: Point[], sinceSec: number): number {
  return points.reduce((total, p) => (p.t >= sinceSec ? total + p.v : total), 0);
}

/** The last `hours` clock hours, oldest first, each the sum of the slots inside it. */
export function hourly(points: Point[], hours = 24, now = new Date()): number[] {
  const top = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours()).getTime() / 1000;
  const first = top - (hours - 1) * 3600;
  const out = new Array<number>(hours).fill(0);
  for (const p of points) {
    const i = Math.floor((p.t - first) / 3600);
    if (i >= 0 && i < hours) out[i] += p.v;
  }
  return out;
}

/** Column chart, one bar per value. Empty slots stay as a thin baseline so the time axis reads. */
export function barChart(values: number[], width = 100, height = 32): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("class", "bars");
  svg.setAttribute("aria-hidden", "true");
  const max = Math.max(...values, 0);
  const slot = width / values.length;
  values.forEach((value, i) => {
    const bar = document.createElementNS(ns, "rect");
    const barHeight = value > 0 && max > 0 ? Math.max(2, (value / max) * (height - 1)) : 1;
    bar.setAttribute("x", String(i * slot + slot * 0.14));
    bar.setAttribute("width", String(slot * 0.72));
    bar.setAttribute("y", String(height - barHeight));
    bar.setAttribute("height", String(barHeight));
    bar.setAttribute("rx", "0.6");
    bar.setAttribute("class", value > 0 ? "bar-on" : "bar-off");
    svg.append(bar);
  });
  return svg;
}

/** Loads a counter's 5-minute increases (cached by the hub) and hands them to `render`. */
export function createChanges(hub: Hub, entity: string, render: (points: Point[]) => void) {
  let drawn = "";
  return function refresh(): void {
    void hub.changes(entity, 24).then((points) => {
      const key = `${points.length}:${points[points.length - 1]?.t ?? 0}:${new Date().getHours()}`;
      if (key === drawn) return;
      drawn = key;
      render(points);
    });
  };
}

/** 1234 -> "1.23 kW", 617 -> "617 W". */
export const fmtWatts = (watts: number | null): string =>
  watts === null ? "–" : Math.abs(watts) >= 1000 ? `${fmt(watts / 1000, 2)} kW` : `${fmt(watts, 0)} W`;

/** 56 -> "56 L", 1250 -> "1.25 m³". */
export const fmtLitres = (litres: number | null): string =>
  litres === null ? "–" : litres >= 1000 ? `${fmt(litres / 1000, 2)} m³` : `${fmt(litres, 0)} L`;
