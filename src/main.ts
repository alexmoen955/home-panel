import "@fontsource/barlow-semi-condensed/latin-300.css";
import "@fontsource/barlow-semi-condensed/latin-400.css";
import "@fontsource/barlow-semi-condensed/latin-600.css";
import "./style.css";
import example from "../config.example.json";
import { CallManager } from "./call";
import { CALL, loadConfig } from "./config";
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
import { createCallPage, createCallScreen } from "./views/call";

const params = new URLSearchParams(location.search);
const mock = params.has("mock");
/** index.html?call is the phone's page for video calls with the panel. */
const callPage = params.has("call");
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
  if (callPage) return bootCallPage(hub);
  let view: View | null = null;

  // ---- video calls --------------------------------------------------------------
  const calls = CALL.enabled ? new CallManager(hub, "panel", () => CALL.name) : null;
  const callScreen = calls ? createCallScreen(calls, phonesLabel()) : null;
  let startCall: (() => void) | undefined;
  if (calls && callScreen) {
    let lastState = calls.state;
    let ringing = ""; // the call the phones have a notification for
    calls.subscribe(() => {
      const state = calls.state;
      if (state === "incoming" && lastState !== "incoming") {
        saver.poke(); // a call wakes the panel
        try {
          window.fully?.turnScreenOn?.();
        } catch {
          /* no Fully Kiosk */
        }
      }
      if (ringing && state !== "outgoing") {
        notifyPhones(hub, ringing, false); // answered, declined or given up: take the notification away
        ringing = "";
      }
      lastState = state;
    });
    startCall = (): void => {
      if (calls.busy) return;
      ringing = calls.start();
      notifyPhones(hub, ringing, true);
    };
    void hub.listenForCalls().catch((error) => console.error("panel: cannot receive calls (the panel's Home Assistant user must be an administrator)", error));
  }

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
        : createShell(
            hub,
            () => {
              location.hash = "#/settings";
            },
            startCall,
          );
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
    busy: () => settingsOpen() || sheetOpen() || !!calls?.busy,
    onWake: () => {
      updater.checkIfStale();
      view?.update();
    },
  });
  document.body.append(saver.el);
  // The dimming layer goes last, above the screensaver and the sheets.
  const dimmer = createDimmer(hub);
  document.body.append(dimmer.el);
  // A call goes above everything, dimming included: faces should not be dimmed away.
  if (callScreen) document.body.append(callScreen.el);
  const critters = startCritters({
    host: document.body,
    allowed: () => prefs.fun && !saver.active && !settingsOpen() && !sheetOpen() && !calls?.busy,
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
    w.__calls = calls;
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

/** What the panel shows while it rings the phones. */
function phonesLabel(): string {
  return CALL.notify.length === 1 ? "Your phone" : "Your phones";
}

/** Address of the phone's call page; with `answer`, opening it answers that call. */
function callPageUrl(answer?: string): string {
  const base = CALL.url || location.origin + location.pathname;
  const url = new URL(base, location.href);
  url.hash = "";
  url.searchParams.delete("mock");
  let link = url.href + (url.search ? "&call" : "?call");
  if (answer) link += `&answer=${encodeURIComponent(answer)}`;
  return link;
}

/**
 * The panel calls: a push notification on every phone in config.json, so it rings even
 * when the call page is not open. Tapping it opens the call page, which answers at once.
 */
function notifyPhones(hub: Hub, callId: string, ring: boolean): void {
  const tag = "home-panel-call";
  for (const id of CALL.notify) {
    const service = id.slice("notify.".length);
    const link = callPageUrl(callId);
    const data = ring
      ? {
          title: `${CALL.name} is calling`,
          message: "Tap to answer with video",
          data: {
            tag,
            url: link, // iPhone
            clickAction: link, // Android
            priority: "high",
            ttl: 0,
            channel: "Panel calls",
            importance: "high",
            push: { "interruption-level": "time-sensitive" },
          },
        }
      : { message: "clear_notification", data: { tag } };
    void hub.action("notify", service, data);
  }
}

/** index.html?call on a phone: a big call button and the call layer, nothing else. */
async function bootCallPage(hub: Hub): Promise<void> {
  document.documentElement.classList.add("call-page");
  document.title = `Call ${CALL.name}`;
  let me = "";
  const calls = new CallManager(hub, "phone", () => me || "Phone");
  const page = createCallPage(hub, calls);
  app.replaceChildren(page.el);
  hub.onChange(() => page.update());
  calls.subscribe(() => page.update());
  page.update();
  window.__PANEL__?.ok();

  // Opened from the "is calling" notification: answer that call as soon as its ring comes in.
  // The call id is kept for a minute in sessionStorage, so it survives the reloads that can
  // come first (logging in, or switching to the newest release below).
  const ANSWER_KEY = "panelAnswer";
  let answer = params.get("answer");
  if (answer) {
    sessionStorage.setItem(ANSWER_KEY, JSON.stringify({ id: answer, at: Date.now() }));
    params.delete("answer");
    const search = params.toString().replace(/=(&|$)/g, "$1");
    history.replaceState(null, "", location.pathname + (search ? `?${search}` : "") + location.hash);
  } else {
    try {
      const saved = JSON.parse(sessionStorage.getItem(ANSWER_KEY) ?? "null") as { id?: string; at?: number } | null;
      if (saved?.id && Date.now() - (saved.at ?? 0) < 60_000) answer = saved.id;
    } catch {
      /* nothing saved */
    }
  }
  if (answer) calls.expect(answer);
  calls.subscribe(() => {
    if (calls.state !== "idle" && calls.state !== "incoming") sessionStorage.removeItem(ANSWER_KEY);
  });

  // A phone that opens this page for the first time runs the copy bundled on Home Assistant,
  // which can be old. The call page has no update button, so it moves to the newest release
  // by itself (not in the middle of a call).
  updater.start();
  void updater.check();
  let installing = false;
  updater.subscribe(() => {
    const u = updater.state;
    if (installing || !u.latest || u.error || u.status !== "idle" || calls.busy) return;
    installing = true;
    void updater.install();
  });

  if (hub instanceof LiveHub) void hub.start();
  void hub.userName().then((name) => (me = name.split(" ")[0] || name));
  try {
    await hub.listenForCalls();
  } catch (error) {
    console.error("panel: cannot receive calls", error);
  }
  if (mock) (window as unknown as Record<string, unknown>).__calls = calls;
}

void boot();
