import "@fontsource/barlow-semi-condensed/latin-300.css";
import "@fontsource/barlow-semi-condensed/latin-400.css";
import "@fontsource/barlow-semi-condensed/latin-600.css";
import "./style.css";
import example from "../config.example.json";
import { loadConfig } from "./config";
import { h } from "./dom";
import { Hub, LiveHub } from "./ha";
import { startCritters, KINDS, type Kind } from "./critters";
import { MockHub } from "./mock";
import { prefs } from "./prefs";
import { createDimmer } from "./dimmer";
import { createScreensaver } from "./screensaver";
import { updater } from "./update";
import { createShell } from "./views/shell";
import type { View } from "./ui";
import { createSettings } from "./views/settings";

const params = new URLSearchParams(location.search);
const mock = params.has("mock");
const app = document.getElementById("app") as HTMLElement;

/** config.json: from the loader when there is one, otherwise from next to index.html. */
async function readConfig(): Promise<unknown | null> {
  const fromLoader = window.__PANEL__?.config;
  if (fromLoader) return fromLoader;
  if (mock) return example;
  try {
    const response = await fetch("./config.json", { cache: "no-store" });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

function showMissingConfig(): void {
  app.replaceChildren(
    h(
      "div",
      { class: "app setup" },
      h("div", { class: "wall" }),
      h(
        "div",
        { class: "setup-card" },
        h("h1", { class: "s-title" }, "config.json is missing"),
        h("p", {}, "Put a config.json next to index.html. Start from config.example.json and replace the entity IDs with your own."),
        h("button", { class: "btn", type: "button", onclick: () => location.reload() }, "Try again"),
      ),
    ),
  );
}

async function boot(): Promise<void> {
  const config = await readConfig();
  if (config === null) {
    showMissingConfig();
    window.__PANEL__?.ok(); // the app itself started fine; only the config is missing
    return;
  }
  loadConfig(config);

  const hub: Hub = mock ? new MockHub() : new LiveHub();
  if (mock) (window as unknown as { __hub: Hub }).__hub = hub; // for layout checks
  let view: View | null = null;

  function route(): void {
    view =
      location.hash === "#/settings"
        ? createSettings(
            hub,
            () => {
              location.hash = "";
            },
            { saver, dimmer },
          )
        : createShell(hub, () => {
            location.hash = "#/settings";
          });
    app.replaceChildren(view.el);
    view.update();
  }

  // Home Assistant reports every entity change in the house (the power meter alone is
  // once a second), so redraw at most a few times per second.
  let queued = false;
  const redraw = () => {
    if (queued) return;
    queued = true;
    window.setTimeout(() => {
      queued = false;
      view?.update();
      saver.update(); // movement can wake the screensaver at once
    }, 150);
  };
  // The screensaver and the wandering figures live above whichever page is showing.
  const settingsOpen = () => location.hash === "#/settings";
  const sheetOpen = () => document.querySelector(".backdrop:not([hidden])") !== null;
  const saver = createScreensaver(hub, {
    busy: () => settingsOpen() || sheetOpen(),
    onWake: () => {
      updater.checkIfStale();
      view?.update();
    },
  });
  document.body.append(saver.el);
  // The dimming layer goes last, above the screensaver and the sheets.
  const dimmer = createDimmer(hub);
  document.body.append(dimmer.el);
  const critters = startCritters({
    host: document.body,
    allowed: () => prefs.fun && !saver.active && !settingsOpen() && !sheetOpen(),
    night: () => document.querySelector(".app")?.getAttribute("data-night") === "1",
  });
  window.addEventListener("panel:critter", () => critters.play());
  if (mock) {
    const w = window as unknown as Record<string, unknown>;
    w.__saver = saver; // for layout checks
    w.__dimmer = dimmer;
    const lux = params.get("lux");
    if (lux !== null) dimmer.fake(Number(lux));
    w.__critters = critters;
    const kind = params.get("critter") as Kind | null;
    if (kind && KINDS.includes(kind)) window.setTimeout(() => critters.play(kind), 1200);
    if (params.has("saver")) window.setTimeout(() => saver.show(), 600);
  }

  // A motion sensor must wake the panel at once, not after the redraw delay.
  hub.onChange(() => {
    saver.check();
    dimmer.update();
    redraw();
  });
  updater.subscribe(redraw);
  window.addEventListener("hashchange", route);
  route();
  window.setInterval(() => {
    view?.update();
    saver.update();
  }, 15_000); // keeps the clock moving

  if (hub instanceof LiveHub) void hub.start();

  // Burn-in care for the AMOLED screen: nudge the whole panel a few pixels now and then.
  window.setInterval(() => {
    const r = 3;
    const root = document.documentElement.style;
    root.setProperty("--sx", `${Math.round((Math.random() * 2 - 1) * r)}px`);
    root.setProperty("--sy", `${Math.round((Math.random() * 2 - 1) * r)}px`);
  }, 180_000);

  updater.start();
  // ?mock&update=v9.9.9 shows the update pill without a network.
  const fake = mock ? params.get("update") : null;
  if (fake) {
    updater.state.enabled = true;
    updater.state.latest = fake;
    updater.state.notes = "Faster Energy tab\nNew night wallpaper\nFixes for the thermostat tiles";
    updater.state.checkedAt = Date.now();
  }

  // Opened straight from dist/ (no loader): a new build changes version.json, so reload.
  if (!mock && !window.__PANEL__) {
    window.setInterval(async () => {
      try {
        const response = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) return;
        const { build } = (await response.json()) as { build?: string };
        if (build && build !== __BUILD__) location.reload();
      } catch {
        /* offline or dev server: try again next time */
      }
    }, 60_000);
  }

  window.__PANEL__?.ok();
}

void boot();
