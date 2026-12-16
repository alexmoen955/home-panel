import { applyBackground } from "../backgrounds";
import { AIR, ALL_LIGHTS_OFF, ALSO_OFF, CALL, NAME, OUTSIDE, ROOMS, TABS, isVisible, tabVisible, type Named, type TabId } from "../config";
import { isNight, nextMode, prefs } from "../prefs";
import { h, onPress } from "../dom";
import type { Hub } from "../ha";
import { icon } from "../icons";
import { WEATHER, fmt, hhmm, lightColor, num, type Ctx, type View } from "../ui";
import { updater } from "../update";
import {
  createAgendaTab,
  createAppliancesTab,
  createClimateTab,
  createEnergyTab,
  createHomeTab,
  createLightsTab,
  createScheduleTab,
  createTransitTab,
} from "./tabs";

const IDLE_BACK_TO_HOME_MS = 90_000;

/** "Good morning, Alex": by the hour; the name comes from config.json. */
export function greet(now: Date): string {
  const hour = now.getHours();
  const word = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : hour >= 18 && hour < 23 ? "Good evening" : "Good night";
  return NAME ? `${word}, ${NAME}` : word;
}

/** The whole panel: left column (Home only), the active tab, and the tab bar. */
export function createShell(hub: Hub, openSettings: () => void, startCall?: () => void): View {
  let active: TabId = "home";
  let idleTimer = 0;

  // ---- left column: time, weather, rooms, air ----------------------------------
  const greeting = h("div", { class: "greeting" });
  const clock = h("div", { class: "clock" });
  const date = h("div", { class: "date" });
  const weather = h("div", { class: "weather" });
  const rooms = h("div", { class: "rows" });
  const air = h("div", { class: "rows" });
  const status = h("div", { class: "status" });
  const left = h("aside", { class: "left" }, greeting, clock, date, weather, rooms, air, status);

  // Tap the big clock to cycle Auto / Day / Night; the date line says which one it is for a moment.
  let noteUntil = 0;
  let noteText = "";
  onPress(clock, () => {
    const mode = nextMode();
    noteText = mode === "auto" ? "Auto: follows the sun" : `${mode === "day" ? "Day" : "Night"} mode`;
    noteUntil = Date.now() + 2500;
    update();
    window.setTimeout(update, 2600);
  });

  // Tap the date three times in a row to see a wandering figure right now.
  let dateTaps: number[] = [];
  onPress(date, () => {
    const now = Date.now();
    dateTaps = [...dateTaps.filter((t) => now - t < 1500), now];
    if (dateTaps.length >= 3) {
      dateTaps = [];
      window.dispatchEvent(new CustomEvent("panel:critter"));
    }
  });

  // ---- brightness sheet ----------------------------------------------------------
  const backdrop = h("div", { class: "backdrop" });
  backdrop.hidden = true;
  let sheetKind: "" | "update" = "";
  const closeSheet = () => {
    sheetKind = "";
    backdrop.hidden = true;
    backdrop.replaceChildren();
  };
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) closeSheet();
  });

  function openSheet(cfg: Named): void {
    sheetKind = "";
    const light = hub.entities[cfg.entity];
    if (!light || light.state === "unavailable") return;
    const modes = (light.attributes.supported_color_modes ?? []) as string[];
    if (!modes.some((mode) => mode !== "onoff")) {
      void hub.call("light", "toggle", cfg.entity); // nothing to dim: a hold just toggles
      return;
    }
    const current =
      light.state !== "on" ? 0 : typeof light.attributes.brightness === "number" ? Math.round((light.attributes.brightness / 255) * 100) : 100;
    const value = h("div", { class: "sheet-val" });
    const range = h("input", { class: "slider", type: "range", min: "0", max: "100", step: "1", value: String(current), "aria-label": `${cfg.name} brightness` });
    const [r, g, b] = lightColor(light);
    const sheet = h(
      "div",
      { class: "sheet" },
      h("div", { class: "sheet-title" }, cfg.name),
      value,
      range,
      h("button", { class: "btn", type: "button", onclick: closeSheet }, "Done"),
    );
    sheet.style.setProperty("--c", `${r} ${g} ${b}`);
    const paint = () => {
      range.style.setProperty("--p", `${range.value}%`);
      value.textContent = `${range.value}%`;
    };
    let timer = 0;
    range.addEventListener("input", () => {
      paint();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const pct = Number(range.value);
        if (pct === 0) void hub.call("light", "turn_off", cfg.entity);
        else void hub.call("light", "turn_on", cfg.entity, { brightness_pct: pct });
      }, 150);
    });
    paint();
    backdrop.replaceChildren(sheet);
    backdrop.hidden = false;
  }

  // ---- update notice ---------------------------------------------------------------
  // A small pill on the Home tab; tapping it opens the details with Update / Later.
  const pillText = h("span", {});
  const pill = h("button", { class: "update-pill", type: "button", "aria-label": "Panel update available" }, icon("dock"), pillText);
  pill.hidden = true;

  function renderUpdateSheet(): void {
    const u = updater.state;
    if (!u.latest) {
      closeSheet();
      return;
    }
    const busy = u.status === "downloading";
    const notes = u.notes
      .replace(/[#*`>_]/g, "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join("\n");
    const install = h("button", { class: "btn primary", type: "button" }, busy ? "Downloading…" : u.error ? "Try again" : "Update now");
    onPress(install, () => void updater.install());
    const later = h("button", { class: "btn quiet", type: "button" }, "Later");
    onPress(later, () => {
      updater.later();
      closeSheet();
    });
    backdrop.replaceChildren(
      h(
        "div",
        { class: "sheet update-sheet" },
        h("div", { class: "sheet-title" }, `Update to ${u.latest}`),
        h("div", { class: "u-sub" }, `This panel runs ${u.current}. The panel restarts when the update is installed.`),
        notes ? h("p", { class: "u-notes" }, notes) : null,
        u.error ? h("p", { class: "u-error" }, u.error) : null,
        h("div", { class: "u-actions" }, later, install),
      ),
    );
    backdrop.hidden = false;
    sheetKind = "update";
  }
  onPress(pill, renderUpdateSheet);
  const stopWatching = updater.subscribe(() => {
    if (!el.isConnected) stopWatching();
    else if (sheetKind === "update") renderUpdateSheet();
  });

  // ---- tabs ----------------------------------------------------------------------
  const ctx: Ctx = { hub, goTo: (tab) => select(tab), openSheet };
  const views: Record<TabId, View> = {
    home: createHomeTab(ctx),
    lights: createLightsTab(ctx),
    climate: createClimateTab(ctx),
    schedule: createScheduleTab(ctx),
    appliances: createAppliancesTab(ctx),
    energy: createEnergyTab(ctx),
    transit: createTransitTab(ctx),
    agenda: createAgendaTab(ctx),
  };
  const pages = TABS.map((tab) => h("section", { class: "tabpage", "data-tab": tab.id }, views[tab.id].el));
  const page = h("main", { class: "page" }, ...pages);

  // ---- bottom bar ----------------------------------------------------------------
  const barClock = h("span", { class: "bar-clock" });
  const tabButtons = TABS.map((tab) => {
    const button = h("button", { class: "tab", type: "button", "aria-label": tab.label }, icon(tab.icon), h("span", {}, tab.label));
    onPress(button, () => select(tab.id));
    return button;
  });
  const allOff = h("button", { class: "alloff", type: "button" }, icon("power"), "All lights off");
  allOff.hidden = !ALL_LIGHTS_OFF && ALSO_OFF.length === 0;
  onPress(allOff, () => {
    if (ALL_LIGHTS_OFF) void hub.call("script", "turn_on", ALL_LIGHTS_OFF);
    // Lamps on smart plugs are not lights to the script: switch them off one by one.
    for (const id of ALSO_OFF) void hub.call(id.split(".")[0], "turn_off", id);
  });
  const gear = h("button", { class: "gear", type: "button", "aria-label": "Panel settings" }, icon("sliders"));
  onPress(gear, openSettings);
  // Video call to the phones (only with a "call" block in config.json).
  const callBtn = h("button", { class: "gear call-start", type: "button", "aria-label": "Video call" }, icon("cam"));
  callBtn.hidden = !CALL.enabled || !startCall;
  onPress(callBtn, () => startCall?.());
  const bar = h("nav", { class: "bar" }, barClock, h("div", { class: "tabs" }, ...tabButtons), allOff, callBtn, gear);

  const el = h("div", { class: "app" }, h("div", { class: "wall" }), h("div", { class: "stage" }, left, page), pill, bar, backdrop);

  function select(tab: TabId): void {
    if (!tabVisible(tab)) return;
    active = tab;
    refresh();
    resetIdle();
  }

  // A wall panel should drift back to Home so the next person starts in a known place.
  function resetIdle(): void {
    window.clearTimeout(idleTimer);
    if (active === "home") return;
    idleTimer = window.setTimeout(() => {
      if (backdrop.hidden) select("home");
      else resetIdle();
    }, IDLE_BACK_TO_HOME_MS);
  }
  el.addEventListener("pointerdown", resetIdle, true);

  function refresh(): void {
    if (!tabVisible(active)) active = "home";
    TABS.forEach((tab, i) => {
      const visible = tabVisible(tab.id);
      tabButtons[i].hidden = !visible;
      tabButtons[i].setAttribute("aria-current", String(tab.id === active));
      pages[i].hidden = tab.id !== active;
    });
    el.dataset.tab = active;
    left.hidden = active !== "home";
    views[active].update();
  }

  // ---- updating ------------------------------------------------------------------
  function update(): void {
    const e = hub.entities;
    const now = new Date();
    greeting.textContent = greet(now);
    clock.textContent = hhmm(now);
    barClock.textContent = hhmm(now);
    date.textContent = Date.now() < noteUntil ? noteText : now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    // Day or night: manual choice first, otherwise the sun (the clock if there is no sun entity).
    const night = isNight(e["sun.sun"]?.state, now);
    el.dataset.night = night ? "1" : "";
    applyBackground(night ? prefs.night : prefs.day, night, prefs.dim);

    weather.hidden = !isVisible("weather");
    const outside = num(e[OUTSIDE.temp]) ?? (typeof e[OUTSIDE.weather]?.attributes.temperature === "number" ? (e[OUTSIDE.weather].attributes.temperature as number) : null);
    const [iconName, label] = WEATHER[e[OUTSIDE.weather]?.state ?? ""] ?? ["cloud", ""];
    weather.replaceChildren(icon(iconName), h("span", {}, `${fmt(outside)}°`), h("span", { class: "cond" }, label));

    rooms.hidden = !isVisible("rooms");
    rooms.replaceChildren(
      ...ROOMS.map((room) => {
        const heating = "heater" in room && e[room.heater as string]?.attributes.hvac_action === "heating";
        const hum = num(e[room.hum]);
        return h(
          "div",
          { class: heating ? "row heating" : "row" },
          h("span", { class: "k" }, room.label),
          h("span", { class: "v" }, `${fmt(num(e[room.temp]))}°`, hum === null ? null : h("span", { class: "m" }, `${fmt(hum, 0)}%`)),
        );
      }),
    );

    air.hidden = !isVisible("air");
    const co2 = num(e[AIR.co2]);
    const level = co2 === null ? "" : co2 >= 1500 ? " bad" : co2 >= 1000 ? " warn" : "";
    air.replaceChildren(
      h("div", { class: `row${level}` }, h("span", { class: "k" }, "CO₂"), h("span", { class: "v" }, fmt(co2, 0), h("span", { class: "m" }, "ppm"))),
      h("div", { class: "row" }, h("span", { class: "k" }, "Fine dust"), h("span", { class: "v" }, fmt(num(e[AIR.pm25])), h("span", { class: "m" }, "µg/m³"))),
    );

    const u = updater.state;
    pill.hidden = !(active === "home" && u.latest && !u.snoozed);
    pillText.textContent = u.latest ? `Update ${u.latest}` : "";
    gear.dataset.badge = u.latest ? "1" : "";

    status.textContent = hub.status === "online" ? "" : hub.status === "connecting" ? "Connecting…" : "Reconnecting…";
    callBtn.disabled = hub.status !== "online";
    status.dataset.on = hub.status === "online" ? "" : "1";

    refresh();
  }

  return { el, update };
}
