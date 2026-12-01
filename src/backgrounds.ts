import type { Background } from "./prefs";

interface Palette {
  base: string;
  blobs: [string, string, string, string];
}

export interface Preset {
  id: string;
  name: string;
  palette?: Palette; // missing for "custom", which is computed from a hue
}

const NONE = "transparent";

export const PRESETS: Preset[] = [
  { id: "aurora", name: "Aurora", palette: { base: "#1b0f40", blobs: ["#7a3df0", "#e8479b", "#12a3c6", "#f27d3a"] } },
  { id: "ocean", name: "Ocean", palette: { base: "#061a33", blobs: ["#1469d9", "#12b5c9", "#5b3df0", "#1f9d8a"] } },
  { id: "sunset", name: "Sunset", palette: { base: "#2b0d2a", blobs: ["#e8479b", "#f27d3a", "#ffb25c", "#7a3df0"] } },
  { id: "forest", name: "Forest", palette: { base: "#07211b", blobs: ["#1f9d6a", "#8fc13a", "#12a3a3", "#3d7af0"] } },
  { id: "graphite", name: "Graphite", palette: { base: "#14151b", blobs: ["#3a3f58", "#5b4a7a", "#2f5a6a", "#4a403c"] } },
  { id: "black", name: "Black", palette: { base: "#000000", blobs: [NONE, NONE, NONE, NONE] } },
  { id: "custom", name: "Custom" },
];

/** A whole palette from one hue: four blobs spread around the colour wheel. */
function fromHue(hue: number, solid: boolean): Palette {
  const h = (offset: number) => (((hue + offset) % 360) + 360) % 360;
  if (solid) return { base: `hsl(${h(0)} 55% 26%)`, blobs: [NONE, NONE, NONE, NONE] };
  return {
    base: `hsl(${h(0)} 55% 13%)`,
    blobs: [`hsl(${h(0)} 78% 52%)`, `hsl(${h(55)} 80% 55%)`, `hsl(${h(170)} 75% 46%)`, `hsl(${h(215)} 80% 56%)`],
  };
}

export function paletteFor(bg: Background): Palette {
  const preset = PRESETS.find((p) => p.id === bg.preset);
  return preset?.palette ?? fromHue(bg.hue, bg.solid);
}

/** The same radial-gradient stack the wallpaper uses, for the little swatches. */
export function swatchCss(bg: Background): string {
  const { base, blobs } = paletteFor(bg);
  return (
    `radial-gradient(60% 80% at 15% 20%, ${blobs[0]} 0%, transparent 70%),` +
    `radial-gradient(55% 75% at 90% 15%, ${blobs[1]} 0%, transparent 70%),` +
    `radial-gradient(70% 80% at 80% 100%, ${blobs[2]} 0%, transparent 70%),` +
    `radial-gradient(50% 70% at 5% 100%, ${blobs[3]} 0%, transparent 70%), ${base}`
  );
}

/** Pushes a palette into the CSS variables the wallpaper reads. */
export function applyBackground(bg: Background, night: boolean, dim: number): void {
  const { base, blobs } = paletteFor(bg);
  const root = document.documentElement.style;
  root.setProperty("--wbase", base);
  blobs.forEach((color, i) => root.setProperty(`--w${i + 1}`, color));
  root.setProperty("--dim", String(night ? dim / 100 : 0));
}
