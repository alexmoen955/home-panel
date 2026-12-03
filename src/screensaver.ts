// Screensaver: a black screen with only the things worth a glance from across the room.
// It starts after a while without touch or movement and fades away again as soon as
// someone touches the panel or walks by (a motion sensor from config.json, or the camera
// motion detection of Fully Kiosk when its JavaScript interface is on).
import { MOTION, OUTSIDE, ROOMS } from "./config";
import { h } from "./dom";
import type { Hub } from "./ha";
import { icon } from "./icons";
import { prefs } from "./prefs";
import { WEATHER, fmt, hhmm, num } from "./ui";

const FADE_IN_MS = 1400;
const FADE_OUT_MS = 280; // leaving has to feel instant; coming in can be slow
const CHECK_EVERY_MS = 5_000;

export interface Screensaver {
  el: HTMLElement;
  /** Redraw the content; also looks at the motion sensors. */
  update: () => void;
  /** Only look at the motion sensors (cheap enough to run on every Home Assistant update). */
  check: () => void;
  /** Where wake-ups can come from: how many motion sensors, and whether Fully's camera hook is there. */
  readonly sources: { sensors: number; fully: boolean };
  show: () => void;
  hide: () => void;
  readonly active: boolean;
  /** Something happened (touch, movement): wake up and restart the idle timer. */
  poke: () => void;
}

interface Options {
  /** True while something on the panel should keep the screensaver away (a sheet is open). */
  busy: () => boolean;
  /** Called when the screensaver has just closed. */
  onWake?: () => void;
}

export function createScreensaver(hub: Hub, options: Options): Screensaver {
  const time = h("div", { class: "ss-time" });
  const date = h("div", { class: "ss-date" });
  const facts = h("div", { class: "ss-facts" });
  const body = h("div", { class: "ss-body" }, time, date, facts);
  const el = h("div", { class: "screensaver", "aria-hidden": "true" }, body);
  el.hidden = true;

  let active = false;
  let lastActivity = Date.now();
  let hideTimer = 0;
  let wasMoving = false;

  function poke(): void {
    lastActivity = Date.now();
    if (active) hide();
  }

  function show(): void {
    if (active) return;
    window.clearTimeout(hideTimer);
    active = true;
    place();
    paint();
    el.hidden = false;
    // Two frames: the element must be laid out once before the fade can start.
    requestAnimationFrame(() => requestAnimationFrame(() => (el.dataset.on = "1")));
  }

  function hide(): void {
    if (!active) return;
    active = false;
    el.dataset.on = "";
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!active) el.hidden = true;
    }, FADE_OUT_MS + 50);
    options.onWake?.();
  }

  // The panel lies on a screen that stays on all night: the block of text wanders to a new
  // spot every minute so no pixel stays lit.
  function place(): void {
    body.style.setProperty("--ox", `${Math.round((Math.random() * 2 - 1) * 9)}rem`);
    body.style.setProperty("--oy", `${Math.round((Math.random() * 2 - 1) * 4)}rem`);
  }
  window.setInterval(() => active && place(), 60_000);

  function paint(): void {
    const now = new Date();
    const e = hub.entities;
    el.dataset.night = document.querySelector<HTMLElement>(".app")?.dataset.night ?? "";
    time.textContent = hhmm(now);
    date.textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    const items: HTMLElement[] = [];
    const outside = num(e[OUTSIDE.temp]) ?? (typeof e[OUTSIDE.weather]?.attributes.temperature === "number" ? (e[OUTSIDE.weather].attributes.temperature as number) : null);
    if (outside !== null) {
      const [iconName, label] = WEATHER[e[OUTSIDE.weather]?.state ?? ""] ?? ["cloud", ""];
      items.push(h("span", { class: "ss-fact" }, icon(iconName), `${fmt(outside)}°`, label ? h("span", { class: "ss-dim" }, label) : null));
    }
    const room = ROOMS[0];
    const inside = room ? num(e[room.temp]) : null;
    if (room && inside !== null) items.push(h("span", { class: "ss-fact" }, icon("thermo"), `${fmt(inside)}°`, h("span", { class: "ss-dim" }, room.label)));

    // Anything out of the ordinary is worth keeping on screen: lights left on, a running washer.
    const lightsOn = Object.keys(e).filter((id) => id.startsWith("light.") && e[id].state === "on").length;
    if (lightsOn > 0) items.push(h("span", { class: "ss-fact" }, icon("bulb"), `${lightsOn} on`));
    facts.replaceChildren(...items);
  }

  // ---- what counts as movement ------------------------------------------------------
  function sensorsActive(): boolean {
    return MOTION.some((id) => {
      const state = hub.entities[id]?.state;
      return state === "on" || state === "detected";
    });
  }

  // Touch anywhere. Capturing, so the very first tap only wakes the panel.
  const touch = (event: Event): void => {
    if (active) {
      event.stopPropagation();
      if (event.cancelable) event.preventDefault();
    }
    poke();
  };
  window.addEventListener("pointerdown", touch, true);
  window.addEventListener("keydown", () => poke(), true);

  // Camera motion detection of Fully Kiosk (needs its JavaScript interface switched on).
  // This one is the fastest: the event comes straight from the phone, no Zigbee or network.
  let fully = false;
  window.__panelMotion = () => poke();
  try {
    if (typeof window.fully?.bind === "function") {
      window.fully.bind("onMotion", "window.__panelMotion()");
      fully = true;
    }
  } catch {
    /* no Fully Kiosk, or its JavaScript interface is off: sensors and touch still work */
  }

  function check(): void {
    // A sensor that goes on, or stays on, counts as someone being there.
    const moving = sensorsActive();
    if (moving) lastActivity = Date.now();
    if (moving && !wasMoving && active) hide();
    wasMoving = moving;
  }

  function update(): void {
    check();
    if (active) paint();
  }

  window.setInterval(() => {
    update();
    if (active || prefs.saver <= 0 || options.busy()) return;
    if (Date.now() - lastActivity >= prefs.saver * 60_000) show();
  }, CHECK_EVERY_MS);

  return {
    el,
    update,
    show,
    hide,
    poke,
    check,
    get sources() {
      return { sensors: MOTION.length, fully };
    },
    get active() {
      return active;
    },
  };
}
