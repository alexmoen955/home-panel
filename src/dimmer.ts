// Automatic dimming for the AMOLED screen: the darker the room, the darker the panel.
// A black layer above everything lowers the brightness (black pixels are simply off on an
// OLED), so it works in any browser. The light level comes from a Home Assistant sensor
// ("lux" in config.json) or, without one, from the phone's own light sensor through Fully
// Kiosk's JavaScript interface.
import { LUX } from "./config";
import { h } from "./dom";
import type { Hub } from "./ha";
import { AUTODIM_CHOICES, prefs } from "./prefs";

/** At and above this many lux the panel is at full brightness (a normally lit room). */
const BRIGHT_LUX = 60;
/** At and below this many lux it is as dark as the chosen strength allows (a dark room). */
const DARK_LUX = 2;
/** Android's sensor type for ambient light, as Fully Kiosk's getSensorValue wants it. */
const ANDROID_LIGHT_SENSOR = 5;
const POLL_MS = 3_000;
/** How fast the smoothed reading follows the real one (per reading): stops flicker from a passing hand. */
const FOLLOW = 0.3;

export type LuxSource = "sensor" | "fully" | "mock" | "";

export interface Dimmer {
  el: HTMLElement;
  /** Read the light sensor and set the dimming. Cheap; call it as often as you like. */
  update: () => void;
  /** What the dimmer knows right now, for the settings page. */
  readonly status: { source: LuxSource; lux: number | null; brightness: number };
  /** Mock mode: pretend the room has this many lux. */
  fake: (lux: number | null) => void;
}

/** Screen brightness (0-1) for a room this bright; `floor` is the darkest the screen may get. */
export function brightnessFor(lux: number, floor: number): number {
  if (lux >= BRIGHT_LUX) return 1;
  if (lux <= DARK_LUX) return floor;
  // Eyes judge light on a log scale: halving the light is the same step at any level.
  const t = (Math.log(lux) - Math.log(DARK_LUX)) / (Math.log(BRIGHT_LUX) - Math.log(DARK_LUX));
  return floor + (1 - floor) * t;
}

export function createDimmer(hub: Hub): Dimmer {
  const el = h("div", { class: "dimmer", "aria-hidden": "true" });
  let faked: number | null = null;
  let smooth: number | null = null;
  let source: LuxSource = "";
  let lux: number | null = null;
  let brightness = 1;
  let lastRead = 0;

  function read(): { value: number | null; from: LuxSource } {
    if (faked !== null) return { value: faked, from: "mock" };
    if (LUX) {
      const raw = Number.parseFloat(hub.entities[LUX]?.state ?? "");
      if (Number.isFinite(raw) && raw >= 0) return { value: raw, from: "sensor" };
    }
    try {
      const value = window.fully?.getSensorValue?.(ANDROID_LIGHT_SENSOR);
      // Fully answers with a negative number or nothing when the phone has no such sensor.
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) return { value, from: "fully" };
    } catch {
      /* no Fully Kiosk, or its JavaScript interface is off */
    }
    return { value: null, from: "" };
  }

  function apply(): void {
    const choice = AUTODIM_CHOICES.find(([id]) => id === prefs.autoDim) ?? AUTODIM_CHOICES[0];
    brightness = lux === null || choice[0] === 0 ? 1 : brightnessFor(smooth ?? lux, choice[2]);
    // Fewer, bigger steps: the layer fades over a couple of seconds, so tiny changes are not worth a repaint.
    const opacity = Math.round((1 - brightness) * 50) / 50;
    if (el.style.opacity !== String(opacity)) el.style.opacity = String(opacity);
  }

  function update(): void {
    // Home Assistant sensors can change several times a second; the phone's sensor is asked every few seconds.
    if (Date.now() - lastRead < 1_000) return apply();
    lastRead = Date.now();
    const now = read();
    source = now.from;
    lux = now.value;
    if (lux === null) smooth = null;
    else smooth = smooth === null ? lux : smooth + (lux - smooth) * FOLLOW;
    apply();
  }

  window.setInterval(update, POLL_MS);

  return {
    el,
    update,
    get status() {
      return { source, lux: smooth ?? lux, brightness };
    },
    fake(value) {
      faked = value;
      smooth = null;
      lastRead = 0;
      update();
    },
  };
}
