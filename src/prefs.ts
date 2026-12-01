// Panel settings live in this browser (localStorage), so nothing has to be created in
// Home Assistant. The trade-off: each device keeps its own settings.

export type Mode = "auto" | "day" | "night";

/** One wallpaper choice. `hue` and `solid` only matter for the "custom" preset. */
export interface Background {
  preset: string;
  hue: number;
  solid: boolean;
}

export interface Prefs {
  hidden: string[]; // section ids switched off, e.g. "transit"
  mode: Mode;
  day: Background;
  night: Background;
  dim: number; // how far night mode darkens the wallpaper, 0-90 (%)
  saver: number; // minutes without touch or movement before the screensaver; 0 = never
  fun: boolean; // little figures that wander across the screen now and then
}

const KEY = "panelPrefs";

const DEFAULTS: Prefs = {
  hidden: [],
  mode: "auto",
  day: { preset: "aurora", hue: 265, solid: false },
  night: { preset: "aurora", hue: 265, solid: false },
  dim: 60,
  saver: 5,
  fun: true,
};

/** Choices on the settings page: minutes (0 = never) and their labels. */
export const SAVER_CHOICES: [number, string][] = [
  [0, "Never"],
  [2, "2 min"],
  [5, "5 min"],
  [15, "15 min"],
];

function load(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>;
    return {
      ...DEFAULTS,
      ...saved,
      day: { ...DEFAULTS.day, ...saved.day },
      night: { ...DEFAULTS.night, ...saved.night },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export const prefs: Prefs = load();

export function savePrefs(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* private mode or full storage: the choice just lasts until the next reload */
  }
}

export const isHidden = (id: string): boolean => prefs.hidden.includes(id);

export function toggleHidden(id: string): void {
  prefs.hidden = isHidden(id) ? prefs.hidden.filter((x) => x !== id) : [...prefs.hidden, id];
  savePrefs();
}

export const MODES: { id: Mode; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "day", label: "Day" },
  { id: "night", label: "Night" },
];

export function nextMode(): Mode {
  const order = MODES.map((m) => m.id);
  prefs.mode = order[(order.indexOf(prefs.mode) + 1) % order.length];
  savePrefs();
  return prefs.mode;
}

/** Is it night right now? Manual mode wins; Auto follows the sun, then the clock. */
export function isNight(sun: string | undefined, now = new Date()): boolean {
  if (prefs.mode !== "auto") return prefs.mode === "night";
  if (sun) return sun === "below_horizon";
  return now.getHours() < 7 || now.getHours() >= 18;
}
