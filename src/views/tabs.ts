// The tab views. Each one is a function that returns { el, update }.
import {
  BATHROOM,
  BINS,
  CALENDARS,
  CLIMATES,
  ENERGY,
  FRIDGE,
  HOME_LIGHTS,
  LIGHTS,
  ROOM_ORDER,
  POWER,
  RADAR,
  REMINDERS,
  SCHEDULE_PREFIX,
  SPOTIFY,
  TRAINS,
  TRENDS,
  TV,
  VACUUM,
  WASHER,
  WATER,
} from "../config";
import { h, onPress } from "../dom";
import { hassAsset, type RoomMap } from "../ha";
import { icon } from "../icons";
import {
  barChart,
  createChanges,
  createTrend,
  dayLabel,
  fmt,
  fmtLitres,
  fmtWatts,
  hhmm,
  hourly,
  isUnavailable,
  midnightSec,
  num,
  parseHaDate,
  simpleTile,
  sumSince,
  type Ctx,
  type View,
} from "../ui";
import { createLightChip, createLightTile } from "./lightTile";
import { createThermostat } from "./thermostat";

const grid = (cls: string, ...children: Node[]) => h("div", { class: `grid ${cls}` }, ...children);

// ---- shared pieces -----------------------------------------------------------

/** Round the departure of an iRail sensor to a clock time that stays put between polls. */
function departure(entity?: { attributes: Record<string, unknown>; last_updated: string }) {
  const minutes = Number(entity?.attributes.departure_minutes);
  if (!entity || !Number.isFinite(minutes)) return null;
  const at = new Date(Math.round((Date.parse(entity.last_updated) + minutes * 60_000) / 60_000) * 60_000);
  return { at, left: Math.max(0, Math.round((at.getTime() - Date.now()) / 60_000)) };
}

/** Station names with a suffix ("City-Central") shrink to "City" on a small tile. */
const short = (name: string): string => name.split("-")[0];

const delayOf = (entity?: { attributes: Record<string, unknown> }): number => Number(entity?.attributes.delay_minutes) || 0;

/** Fetch something now and then, never twice at once. */
function every(ms: number, task: () => Promise<void>) {
  let last = 0;
  let busy = false;
  return (force = false) => {
    if (busy || (!force && Date.now() - last < ms)) return;
    busy = true;
    last = Date.now();
    void task().finally(() => {
      busy = false;
    });
  };
}

// ---- Home --------------------------------------------------------------------

export function createHomeTab(ctx: Ctx): View {
  const { hub } = ctx;
  const thermostats = CLIMATES.slice(0, 2).map((cfg) => createThermostat(hub, cfg));

  // rain radar
  const img = h("img", { class: "radar-img", alt: "", decoding: "async" });
  img.hidden = true;
  img.addEventListener("error", () => (img.hidden = true));
  img.addEventListener("load", () => {
    img.hidden = false;
    frameRadar();
  });
  const radarSub = h("span", { class: "t-sub" });
  const radar = h(
    "div",
    { class: "tile radar" },
    img,
    h("span", { class: "t-ico" }, icon("radar")),
    h("span", { class: "t-txt" }, h("span", { class: "t-name" }, "Rain radar"), radarSub),
  );
  let radarKey = "";

  // The picture is the map on top and a rain graph underneath. The tile is a wide strip, so
  // only part of the picture fits: aim that part at the middle of Belgium (the home marker
  // sits in its north-west) instead of the middle of the whole picture.
  const FOCUS = { x: 0.5, y: 0.3 };
  function frameRadar(): void {
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const w = radar.clientWidth;
    const hh = radar.clientHeight;
    if (!nw || !nh || !w || !hh) return;
    const scale = Math.max(w / nw, hh / nh);
    const vw = w / scale; // the part of the picture that is visible, in picture pixels
    const vh = hh / scale;
    const at = (focus: number, size: number, visible: number) => (size > visible ? Math.min(100, Math.max(0, ((focus * size - visible / 2) / (size - visible)) * 100)) : 50);
    img.style.objectPosition = `${at(FOCUS.x, nw, vw)}% ${at(FOCUS.y, nh, vh)}%`;
  }
  window.addEventListener("resize", frameRadar);

  // next trains and buses: one small row each, trains first
  const trainRows = TRAINS.map((train) => {
    const when = h("span", { class: "tr-time" });
    const late = h("span", { class: "tr-late" });
    const row = h(
      "div",
      { class: "tr-row" },
      h("span", { class: "tr-mark" }, icon("train")),
      h("span", { class: "tr-route" }, `${short(train.from)} → ${short(train.to)}`),
      when,
      late,
    );
    return { train, row, when, late };
  });
  const busRows = h("div", { class: "tr-buses" });
  const trains = h("button", { class: "tile trains", type: "button", "aria-label": "Transit" }, h("div", { class: "tr-list" }, ...trainRows.map((r) => r.row), busRows));
  onPress(trains, () => ctx.goTo("transit"));
  // As many bus rows as fit under the trains: four rows in all.
  const busSlots = Math.max(0, 4 - TRAINS.length);
  let busKey = "";

  function renderBuses(): void {
    const now = Date.now();
    const next = Object.values(hub.entities)
      .filter(isDeLijn)
      .map((e) => passagesOf(e)[0])
      .filter((p): p is Passage => p !== undefined && !p.cancelled)
      .sort((x, y) => x.at.getTime() - y.at.getTime())
      .slice(0, busSlots);
    const rows = next.map((p) => ({ p, mins: Math.max(0, Math.round((p.at.getTime() - now) / 60_000)) }));
    const key = rows.map(({ p, mins }) => `${p.line}|${p.to}|${mins}|${p.late}`).join(";");
    if (key !== busKey) {
      busKey = key;
      busRows.replaceChildren(
        ...rows.map(({ p, mins }) => {
          const badge = h("span", { class: "tr-line" }, p.line);
          badge.style.background = p.back;
          badge.style.color = p.front;
          return h(
            "div",
            { class: "tr-row bus" },
            badge,
            h("span", { class: "tr-route" }, p.to),
            h("span", { class: "tr-time" }, mins === 0 ? "Now" : String(mins), mins > 0 ? h("small", {}, "min") : null),
            h("span", { class: "tr-late" }, p.late > 0 ? `+${p.late}` : ""),
          );
        }),
      );
    }
    trains.hidden = TRAINS.length === 0 && rows.length === 0;
  }

  // power and water: both open the Energy tab
  const powerTrend = createTrend(hub, POWER);
  const powerVal = h("span", { class: "big-num" });
  const power = h(
    "button",
    { class: "tile power", type: "button", "aria-label": "Energy" },
    h("span", { class: "t-ico" }, icon("bolt")),
    powerTrend.el,
    h("span", { class: "t-txt" }, powerVal, h("span", { class: "t-sub" }, "Power now")),
  );
  onPress(power, () => ctx.goTo("energy"));

  const waterChart = h("div", { class: "trend" });
  const waterVal = h("span", { class: "big-num" });
  const waterSub = h("span", { class: "t-sub" }, "Water today");
  const water = h(
    "button",
    { class: "tile power", type: "button", "aria-label": "Water" },
    h("span", { class: "t-ico" }, icon("drop")),
    waterChart,
    h("span", { class: "t-txt" }, waterVal, waterSub),
  );
  onPress(water, () => ctx.goTo("energy"));
  let waterOk = false;
  const refreshWater = createChanges(hub, WATER.total, (points) => {
    waterOk = points.length > 0;
    if (!waterOk) return;
    waterVal.textContent = fmtLitres(sumSince(points, midnightSec()));
    waterSub.textContent = "Water today";
    waterChart.replaceChildren(barChart(hourly(points)));
  });

  // next bin collection
  const binsName = h("span", { class: "t-name" });
  const binsSub = h("span", { class: "t-sub wrap" });
  const bins = h(
    "button",
    { class: "tile", type: "button", "aria-label": "Bins" },
    h("span", { class: "t-ico" }, icon("trash")),
    h("span", { class: "t-txt" }, binsName, binsSub),
  );
  onPress(bins, () => ctx.goTo("agenda"));

  const lights = HOME_LIGHTS.map((id) => createLightTile(ctx, LIGHTS.find((l) => l.entity === id) ?? { entity: id, name: "" }));

  // A tile whose entities are not in config.json is left out instead of showing empty.
  radar.hidden = !RADAR;
  power.hidden = !POWER;
  water.hidden = !WATER.total;
  bins.hidden = BINS.length === 0;

  const el = grid("home-grid", ...thermostats.map((t) => t.el), radar, trains, power, water, bins, ...lights.map((l) => l.el));

  function update(): void {
    thermostats.forEach((t) => t.update());
    lights.forEach((l) => l.update());

    frameRadar();
    const cam = hub.entities[RADAR];
    const picture = typeof cam?.attributes.entity_picture === "string" ? cam.attributes.entity_picture : "";
    radarSub.textContent = typeof cam?.attributes.hint === "string" ? cam.attributes.hint : cam ? "No rain expected" : "";
    // The picture URL carries a token that Home Assistant rotates; reload every 3 minutes.
    const key = `${picture}|${Math.floor(Date.now() / 180_000)}`;
    if (picture && key !== radarKey) {
      radarKey = key;
      img.src = hassAsset(picture) + (picture.includes("?") ? "&" : "?") + `t=${Math.floor(Date.now() / 180_000)}`;
    }

    renderBuses();
    for (const r of trainRows) {
      const e = hub.entities[r.train.entity];
      const dep = departure(e);
      r.when.textContent = dep ? hhmm(dep.at) : "–";
      const late = delayOf(e);
      r.late.textContent = late > 0 ? `+${late}` : "";
      r.row.dataset.cancelled = e?.attributes.canceled ? "1" : "";
    }

    powerVal.textContent = fmtWatts(num(hub.entities[POWER]));
    powerTrend.refresh();

    refreshWater();
    if (!waterOk) {
      // No history yet (or none available): show the meter's own running total instead.
      const raw = num(hub.entities[WATER.total]);
      waterVal.textContent = fmtLitres(raw);
      waterSub.textContent = raw === null ? "Water" : "Water total";
    }

    const next = BINS.map((b) => ({ b, days: Number(hub.entities[b.entity]?.attributes.days) })).filter((x) => Number.isFinite(x.days));
    if (next.length) {
      const soonest = Math.min(...next.map((x) => x.days));
      binsName.textContent = dayLabel(new Date(Date.now() + soonest * 86_400_000));
      binsSub.textContent = next
        .filter((x) => x.days === soonest)
        .map((x) => x.b.short)
        .join(", ");
    } else {
      binsName.textContent = "Bins";
      binsSub.textContent = "";
    }
  }

  return { el, update };
}

// ---- Lights ------------------------------------------------------------------

const OTHER_LIGHTS = "Other lights";

/** A light group (a Home Assistant group or a Hue room) lists its member lights in its attributes. */
const isLightGroup = (e: { attributes: Record<string, unknown> }): boolean => Array.isArray(e.attributes.entity_id);

/** Every light in the house, a block per room. Lights, rooms and names all come from Home Assistant. */
export function createLightsTab(ctx: Ctx): View {
  const { hub } = ctx;
  const names = new Map(LIGHTS.map((l) => [l.entity, l.name]));
  const cols = h("div", { class: "rooms-cols" });
  const el = h("div", { class: "rooms" }, cols);
  const orderIndex = (room: string): number => {
    const i = ROOM_ORDER.findIndex((r) => r.toLowerCase() === room.toLowerCase());
    return i < 0 ? ROOM_ORDER.length : i;
  };

  let rooms: RoomMap | null | undefined; // undefined: not asked yet; null: Home Assistant would not say
  let key = "";
  let blocks: { update: () => void }[] = [];

  const nameOf = (id: string): string => names.get(id) ?? String(hub.entities[id]?.attributes.friendly_name ?? id).trim();
  /** "Bedroom Spot" in the Bedroom reads better as "Spot". */
  const shownIn = (id: string, room: string): string => {
    const name = nameOf(id);
    const rest = name.slice(room.length).trim();
    return name.toLowerCase().startsWith(room.toLowerCase() + " ") && rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : name;
  };

  function room(name: string, ids: string[]) {
    ids.sort((a, b) => shownIn(a, name).localeCompare(shownIn(b, name)));
    const chips = ids.map((id) => createLightChip(ctx, { entity: id, name: nameOf(id) }, shownIn(id, name)));
    const count = h("span", { class: "rm-count" });
    const power = h("button", { class: "rm-power", type: "button", "aria-label": `${name}: all lights` }, icon("power"));
    onPress(power, () => {
      const anyOn = ids.some((id) => hub.entities[id]?.state === "on");
      void hub.callMany("light", anyOn ? "turn_off" : "turn_on", ids);
    });
    const block = h("section", { class: "room" }, h("header", { class: "rm-head" }, h("span", { class: "rm-name" }, name), count, power), h("div", { class: "rm-lights" }, ...chips.map((c) => c.el)));
    return {
      el: block,
      update: () => {
        const on = ids.filter((id) => hub.entities[id]?.state === "on").length;
        block.dataset.state = on > 0 ? "on" : "off";
        count.textContent = on === 0 ? "All off" : on === ids.length ? "All on" : `${on} of ${ids.length} on`;
        chips.forEach((c) => c.update());
      },
    };
  }

  /** Lay the rooms out again when a light or a room appears or goes; otherwise only repaint. */
  function layout(): void {
    const byRoom = new Map<string, string[]>();
    for (const e of Object.values(hub.entities)) {
      if (!e.entity_id.startsWith("light.") || isLightGroup(e) || rooms?.hidden.has(e.entity_id)) continue;
      const name = rooms === undefined || rooms === null ? "Lights" : (rooms.areaOf[e.entity_id] ?? OTHER_LIGHTS);
      byRoom.set(name, [...(byRoom.get(name) ?? []), e.entity_id]);
    }
    const sorted = [...byRoom].sort(([a, x], [b, y]) => {
      if ((a === OTHER_LIGHTS) !== (b === OTHER_LIGHTS)) return a === OTHER_LIGHTS ? 1 : -1;
      return orderIndex(a) - orderIndex(b) || y.length - x.length || a.localeCompare(b);
    });
    const next = JSON.stringify(sorted.map(([name, ids]) => [name, [...ids].sort()]));
    if (next === key) return;
    key = next;
    const made = sorted.map(([name, ids]) => room(name, ids));
    blocks = made;
    cols.replaceChildren(
      ...(made.length || Object.keys(hub.entities).length === 0
        ? made.map((b) => b.el)
        : [h("div", { class: "tile rooms-empty" }, icon("bulb"), h("span", { class: "t-name" }, "No lights found"))]),
    );
  }

  return {
    el,
    update: () => {
      void hub.rooms().then((map) => {
        if (map !== rooms) {
          rooms = map;
          layout();
          blocks.forEach((b) => b.update());
        }
      });
      layout();
      blocks.forEach((b) => b.update());
    },
  };
}

// ---- Climate -----------------------------------------------------------------

export function createClimateTab(ctx: Ctx): View {
  const { hub } = ctx;
  const thermostats = CLIMATES.map((cfg) => createThermostat(hub, cfg, true));
  const trends = TRENDS.map((cfg) => {
    const trend = createTrend(hub, cfg.temp);
    const temp = h("span", { class: "big-num sm" });
    const hum = h("span", { class: "t-sub" });
    const el = h("div", { class: "tile trendtile" }, trend.el, h("span", { class: "t-name" }, cfg.name), h("span", { class: "t-txt" }, temp, hum));
    return { cfg, el, temp, hum, trend };
  });
  const el = grid("climate-grid", ...thermostats.map((t) => t.el), ...trends.map((t) => t.el));

  function update(): void {
    thermostats.forEach((t) => t.update());
    for (const t of trends) {
      const temp = num(hub.entities[t.cfg.temp]);
      const hum = num(hub.entities[t.cfg.hum]);
      t.temp.textContent = temp === null ? "–" : `${fmt(temp)}°`;
      t.hum.textContent = hum === null ? "" : `${fmt(hum, 0)}% humidity`;
      t.trend.refresh();
    }
  }
  return { el, update };
}

// ---- Home Schedule -------------------------------------------------------------

const WEEK: [string, string][] = [
  ["mon", "M"],
  ["tue", "T"],
  ["wed", "W"],
  ["thu", "T"],
  ["fri", "F"],
  ["sat", "S"],
  ["sun", "S"],
];

/** Every schedule of the house (Scheduler card), soonest first. A new one appears by itself. */
export function createScheduleTab(ctx: Ctx): View {
  const { hub } = ctx;
  const el = h("div", { class: "sched-grid" });
  const cards = new Map<string, { el: HTMLElement; update: () => void }>();
  let order: string | null = null; // null: nothing drawn yet, so an empty list still gets its message

  function scheduleCard(entity: string, fallback: string) {
    const name = h("span", { class: "t-name" });
    const when = h("span", { class: "t-sub" });
    const days = h("div", { class: "days" }, ...WEEK.map(([key, letter]) => h("span", { class: "day", "data-day": key }, letter)));
    const knob = h("span", { class: "knob" });
    const sw = h("span", { class: "switch", role: "switch" }, knob);
    const button = h(
      "button",
      { class: "tile sched", type: "button", "aria-label": fallback },
      h("span", { class: "t-ico" }, icon("clock")),
      sw,
      h("span", { class: "t-txt" }, name, when, days),
    );
    onPress(button, () => void hub.call("switch", "toggle", entity));
    return {
      el: button,
      update: () => {
        const e = hub.entities[entity];
        if (!e) {
          button.dataset.state = "missing";
          name.textContent = fallback;
          when.textContent = "Not found";
          return;
        }
        const on = e.state === "on";
        button.dataset.state = e.state === "unavailable" ? "unavailable" : on ? "on" : "off";
        sw.setAttribute("aria-checked", String(on));
        name.textContent = String(e.attributes.friendly_name ?? fallback).replace(/^Scheduler\s+/i, "");
        const weekdays = (e.attributes.weekdays as string[] | undefined) ?? [];
        days.hidden = weekdays.length === 0;
        days.querySelectorAll<HTMLElement>(".day").forEach((d) => d.classList.toggle("on", weekdays.includes(d.dataset.day ?? "")));
        const slots = (e.attributes.timeslots as string[] | undefined) ?? [];
        const next = parseHaDate(e.attributes.next_trigger);
        const times = slots.map((s) => s.slice(0, 5)).join(", ");
        when.textContent = !on
          ? times
            ? `Paused · ${times}`
            : "Off"
          : next
            ? `Next ${dayLabel(next.date)} ${hhmm(next.date)}`
            : times || "Active";
      },
    };
  }

  const empty = h(
    "div",
    { class: "tile sched-empty" },
    h("span", { class: "t-ico" }, icon("clock")),
    h("span", { class: "t-txt" }, h("span", { class: "t-name" }, "No schedules yet"), h("span", { class: "t-sub wrap" }, "Make one with the Scheduler card in Home Assistant and it shows up here.")),
  );

  const nextAt = (id: string): number => {
    const e = hub.entities[id];
    const next = e && e.state === "on" ? parseHaDate(e.attributes.next_trigger) : null;
    return next ? next.date.getTime() : Infinity;
  };

  function sync(): void {
    const ids = Object.keys(hub.entities)
      .filter((id) => id.startsWith(SCHEDULE_PREFIX))
      .sort((a, b) => nextAt(a) - nextAt(b) || a.localeCompare(b));
    const next = ids.join();
    if (next === order) return;
    order = next;
    for (const id of ids) if (!cards.has(id)) cards.set(id, scheduleCard(id, id));
    for (const id of [...cards.keys()]) if (!ids.includes(id)) cards.delete(id);
    const loading = Object.keys(hub.entities).length === 0;
    el.replaceChildren(...(ids.length || loading ? ids.map((id) => (cards.get(id) as { el: HTMLElement }).el) : [empty]));
  }

  return {
    el,
    update: () => {
      sync();
      cards.forEach((c) => c.update());
    },
  };
}

// ---- Appliances --------------------------------------------------------------

const VACUUM_STATE: Record<string, string> = {
  docked: "Docked",
  cleaning: "Cleaning",
  returning: "Returning to dock",
  paused: "Paused",
  idle: "Idle",
  error: "Needs attention",
};

const WASHER_STATE: Record<string, string> = {
  none: "Idle",
  wash: "Washing",
  rinse: "Rinsing",
  spin: "Spinning",
  pre_wash: "Pre-wash",
  drying: "Drying",
  cooling: "Cooling down",
  finish: "Finished",
  delay_wash: "Delayed start",
  weight_sensing: "Weighing",
  ai_wash: "Washing",
  ai_rinse: "Rinsing",
  ai_spin: "Spinning",
};

function tvApp(raw: unknown): string {
  const id = String(raw ?? "").toLowerCase();
  if (!id) return "";
  if (id.includes("vtm")) return "VTM GO";
  if (id.includes("netflix")) return "Netflix";
  if (id.includes("youtube")) return "YouTube";
  if (id.includes("disney")) return "Disney+";
  if (id.includes("vrt")) return "VRT MAX";
  return "";
}

export function createAppliancesTab(ctx: Ctx): View {
  const { hub } = ctx;

  // vacuum (2 x 2)
  const vName = h("span", { class: "t-name" }, VACUUM.name);
  const vState = h("span", { class: "t-sub" });
  const vBattery = h("span", { class: "big-num" });
  const start = h("button", { class: "pill", type: "button" }, icon("play"), "Start");
  const dock = h("button", { class: "pill", type: "button" }, icon("dock"), "Dock");
  onPress(start, () => void hub.call("vacuum", "start", VACUUM.entity));
  onPress(dock, () => void hub.call("vacuum", "return_to_base", VACUUM.entity));
  const vacuum = h(
    "div",
    { class: "tile vacuum" },
    h("span", { class: "t-ico" }, icon("vacuum")),
    h("div", { class: "vac-main" }, vBattery, h("span", { class: "t-sub" }, "battery")),
    h("span", { class: "t-txt" }, vName, vState),
    h("div", { class: "vac-actions" }, start, dock),
  );

  // consumables (2 x 1)
  const filter = h("span", { class: "wear-v" });
  const brush = h("span", { class: "wear-v" });
  const filterBar = h("i", {});
  const brushBar = h("i", {});
  const wear = h(
    "div",
    { class: "tile wear" },
    h("div", { class: "wear-row" }, h("span", { class: "t-name" }, "Filter"), filter, h("span", { class: "t-bar" }, filterBar)),
    h("div", { class: "wear-row" }, h("span", { class: "t-name" }, "Brush"), brush, h("span", { class: "t-bar" }, brushBar)),
  );

  // washer
  const washer = simpleTile(icon("washer"), "Washer");
  // TV
  const tvTile = simpleTile(icon("tv"), "TV");
  const tv = h("button", { class: "tile", type: "button", "aria-label": "TV" }, ...Array.from(tvTile.el.childNodes));
  onPress(tv, () => {
    const e = hub.entities[TV];
    void hub.call("media_player", e?.state === "off" ? "turn_on" : "turn_off", TV);
  });

  // music (2 x 1)
  const mTitle = h("span", { class: "t-name" }, "Spotify");
  const mSub = h("span", { class: "t-sub" });
  const mPrev = h("button", { class: "round", type: "button", "aria-label": "Previous" }, icon("prev"));
  const mPlay = h("button", { class: "round big", type: "button", "aria-label": "Play or pause" }, icon("play"));
  const mNext = h("button", { class: "round", type: "button", "aria-label": "Next" }, icon("next"));
  onPress(mPrev, () => void hub.call("media_player", "media_previous_track", SPOTIFY));
  onPress(mPlay, () => void hub.call("media_player", "media_play_pause", SPOTIFY));
  onPress(mNext, () => void hub.call("media_player", "media_next_track", SPOTIFY));
  const music = h(
    "div",
    { class: "tile music" },
    h("span", { class: "t-ico" }, icon("music")),
    h("div", { class: "m-ctl" }, mPrev, mPlay, mNext),
    h("span", { class: "t-txt" }, mTitle, mSub),
  );

  // fridge + bathroom
  const fridge = simpleTile(icon("fridge"), "Fridge");
  const bath = simpleTile(icon("drop"), "Bathroom");

  const el = grid("appliances-grid", vacuum, washer.el, tv, music, wear, fridge.el, bath.el);

  function update(): void {
    const v = hub.entities[VACUUM.entity];
    const vs = v?.state ?? "";
    vacuum.dataset.state = vs === "cleaning" || vs === "returning" ? "on" : vs === "error" ? "bad" : "off";
    vState.textContent = !v ? "Not found" : (VACUUM_STATE[vs] ?? vs);
    const battery = Number(v?.attributes.battery_level);
    vBattery.textContent = Number.isFinite(battery) ? `${battery}%` : "–";
    start.disabled = vs === "cleaning";
    dock.disabled = vs === "docked" || vs === "returning";
    const f = Number(v?.attributes["filter.filter_life_level"]);
    const b = Number(v?.attributes["brush_cleaner.brush_life_level"]);
    filter.textContent = Number.isFinite(f) ? `${f}% left` : "–";
    brush.textContent = Number.isFinite(b) ? `${b}% left` : "–";
    filterBar.style.width = `${Number.isFinite(f) ? f : 0}%`;
    brushBar.style.width = `${Number.isFinite(b) ? b : 0}%`;
    wear.dataset.low = (Number.isFinite(f) && f < 20) || (Number.isFinite(b) && b < 20) ? "1" : "";

    const w = hub.entities[WASHER.state];
    const job = w?.state ?? "";
    const running = !!w && job !== "none" && job !== "finish" && !isUnavailable(w);
    washer.el.dataset.state = running ? "on" : "off";
    if (!w) washer.sub.textContent = "Not found";
    else if (running) {
      const done = parseHaDate(hub.entities[WASHER.done]?.state);
      washer.sub.textContent = `${WASHER_STATE[job] ?? job}${done && done.date.getTime() > Date.now() ? ` · done ${hhmm(done.date)}` : ""}`;
    } else washer.sub.textContent = WASHER_STATE[job] ?? "Idle";

    const t = hub.entities[TV];
    tv.dataset.state = !t ? "missing" : t.state === "on" || t.state === "playing" || t.state === "paused" ? "on" : "off";
    tvTile.sub.textContent = !t ? "Not found" : t.state === "off" ? "Off" : tvApp(t.attributes.app_name ?? t.attributes.app_id) || "On";

    const m = hub.entities[SPOTIFY];
    const playing = m?.state === "playing";
    music.dataset.state = playing ? "on" : "off";
    mTitle.textContent = typeof m?.attributes.media_title === "string" ? m.attributes.media_title : "Spotify";
    mSub.textContent = !m ? "Not found" : playing || m.state === "paused" ? String(m.attributes.media_artist ?? "") : "Nothing playing";
    mPlay.replaceChildren(icon(playing ? "pause" : "play"));
    const controllable = !!m && (playing || m.state === "paused");
    mPrev.disabled = !controllable;
    mNext.disabled = !controllable;
    mPlay.disabled = !controllable;

    const ft = num(hub.entities[FRIDGE.temp]);
    const fh = num(hub.entities[FRIDGE.hum]);
    fridge.el.dataset.state = ft !== null && ft > 8 ? "bad" : "off";
    fridge.sub.textContent = ft === null ? "–" : `${fmt(ft)}°${fh === null ? "" : ` · ${fmt(fh, 0)}%`}`;
    const bt = num(hub.entities[BATHROOM.temp]);
    const bh = num(hub.entities[BATHROOM.hum]);
    bath.el.dataset.state = bh !== null && bh > 70 ? "warn" : "off";
    bath.sub.textContent = bt === null ? "–" : `${fmt(bt)}°${bh === null ? "" : ` · ${fmt(bh, 0)}%`}`;
  }

  return { el, update };
}

// ---- Energy ------------------------------------------------------------------

/** A small figure tile: big number, label underneath. */
function statTile(iconName: string, label: string) {
  const value = h("span", { class: "big-num sm" });
  const sub = h("span", { class: "t-sub" }, label);
  const el = h("div", { class: "tile" }, h("span", { class: "t-ico" }, icon(iconName)), h("span", { class: "t-txt" }, value, sub));
  return { el, value, sub };
}

export function createEnergyTab(ctx: Ctx): View {
  const { hub } = ctx;
  const axis = () => h("div", { class: "axis" }, h("span", {}, "24 h ago"), h("span", {}, "now"));

  // power: live number, 24 h line
  const powerTrend = createTrend(hub, ENERGY.power);
  const powerVal = h("span", { class: "big-num xl" });
  const power = h(
    "div",
    { class: "tile energycard" },
    h("div", { class: "ec-head" }, icon("bolt"), h("span", { class: "t-name" }, "Power")),
    powerVal,
    h("span", { class: "t-sub" }, "Right now"),
    h("div", { class: "ec-chart" }, powerTrend.el, axis()),
  );

  // water: today's litres, hourly bars
  const waterChart = h("div", { class: "trend" });
  const waterVal = h("span", { class: "big-num xl" });
  const waterSub = h("span", { class: "t-sub" }, "Today");
  const water = h(
    "div",
    { class: "tile energycard water" },
    h("div", { class: "ec-head" }, icon("drop"), h("span", { class: "t-name" }, "Water")),
    waterVal,
    waterSub,
    h("div", { class: "ec-chart" }, waterChart, axis()),
  );

  const today = statTile("bolt", "Electricity today");
  const peak = statTile("up", "Peak this month");
  const avg = statTile("clock", "Quarter-hour average");
  const hour = statTile("drop", "Water, last hour");

  let waterOk = false;
  const refreshWater = createChanges(hub, WATER.total, (points) => {
    waterOk = points.length > 0;
    waterVal.textContent = waterOk ? fmtLitres(sumSince(points, midnightSec())) : "–";
    waterSub.textContent = waterOk ? "Today" : "No history available yet";
    hour.value.textContent = waterOk ? fmtLitres(sumSince(points, Date.now() / 1000 - 3600)) : "–";
    waterChart.replaceChildren(barChart(hourly(points)));
  });
  const refreshElectricity = createChanges(hub, ENERGY.total, (points) => {
    today.value.textContent = points.length ? `${fmt(sumSince(points, midnightSec()), 1)} kWh` : "–";
  });

  const el = grid("energy-grid", power, water, today.el, peak.el, avg.el, hour.el);

  function update(): void {
    powerVal.textContent = fmtWatts(num(hub.entities[ENERGY.power]));
    powerTrend.refresh();
    refreshWater();
    refreshElectricity();

    const peakW = num(hub.entities[ENERGY.peak]);
    const avgW = num(hub.entities[ENERGY.avg]);
    peak.value.textContent = fmtWatts(peakW);
    avg.value.textContent = fmtWatts(avgW);
    // Belgium bills on the highest quarter-hour of the month: flag when this one is on top.
    const record = peakW !== null && avgW !== null && peakW > 0 && avgW >= peakW;
    avg.el.dataset.state = record ? "warn" : "off";
    avg.sub.textContent = record ? "New monthly peak" : "Quarter-hour average";
  }

  return { el, update };
}

// ---- Transit -----------------------------------------------------------------

/** A De Lijn stop sensor: the integration puts the stop and the next passages in its attributes. */
const isDeLijn = (e: { entity_id: string; attributes: Record<string, unknown> }): boolean =>
  e.entity_id.startsWith("sensor.") && e.attributes.stopname !== undefined && e.attributes.line_number_public !== undefined;

interface Passage {
  line: string;
  to: string;
  at: Date;
  late: number;
  live: boolean;
  cancelled: boolean;
  back: string;
  front: string;
}

const hex = (value: unknown, fallback: string): string => (typeof value === "string" && /^[0-9a-f]{6}$/i.test(value) ? `#${value}` : fallback);

function passagesOf(e: { state: string; attributes: Record<string, unknown> }): Passage[] {
  const raw = Array.isArray(e.attributes.next_passages) ? (e.attributes.next_passages as Record<string, unknown>[]) : [];
  const list = raw.length ? raw : [e.attributes];
  const out: Passage[] = [];
  for (const p of list) {
    const real = Date.parse(String(p.due_at_realtime ?? p.due_at_schedule ?? e.state));
    const plan = Date.parse(String(p.due_at_schedule ?? p.due_at_realtime ?? e.state));
    if (!Number.isFinite(real)) continue;
    out.push({
      line: String(p.line_number_public ?? ""),
      to: String(p.final_destination ?? ""),
      at: new Date(real),
      late: Number.isFinite(plan) ? Math.round((real - plan) / 60_000) : 0,
      live: p.is_realtime === true,
      cancelled: p.cancelled === true,
      back: hex(p.line_number_colourBackHex, "#ffd24d"),
      front: hex(p.line_number_colourFrontHex, "#1d1d1d"),
    });
  }
  return out.filter((p) => p.at.getTime() > Date.now() - 60_000).sort((x, y) => x.at.getTime() - y.at.getTime());
}

export function createTransitTab(ctx: Ctx): View {
  const { hub } = ctx;
  const cards = TRAINS.map((train) => {
    const route = h("span", { class: "t-name" }, `${train.from} → ${train.to}`);
    const left = h("span", { class: "big-num xl" });
    const unit = h("span", { class: "t-sub" });
    const at = h("span", { class: "tc-at" });
    const dir = h("span", { class: "chip" });
    const plat = h("span", { class: "chip" });
    const status = h("span", { class: "chip" });
    const bar = h("i", {});
    const el = h(
      "div",
      { class: "tile traincard" },
      h("span", { class: "t-ico" }, icon("train")),
      route,
      h("div", { class: "tc-main" }, left, unit),
      at,
      h("span", { class: "t-bar" }, bar),
      h("div", { class: "chips" }, dir, plat, status),
    );
    return { train, el, left, unit, at, dir, plat, status, bar };
  });

  // Every De Lijn stop sensor is picked up on its own, so a stop added in Home Assistant shows here too.
  const stops = h("div", { class: "dl-list" });
  const bus = h("div", { class: "tile panelcard delijn" }, h("div", { class: "pc-head" }, icon("bus"), h("span", { class: "t-name" }, "De Lijn")), stops);
  bus.hidden = true;

  const el = grid("transit-grid", ...cards.map((c) => c.el), bus);

  function renderStops(): void {
    const found = Object.values(hub.entities)
      .filter(isDeLijn)
      .map((e) => ({ e, next: passagesOf(e) }))
      .sort((x, y) => (x.next[0]?.at.getTime() ?? Infinity) - (y.next[0]?.at.getTime() ?? Infinity));
    bus.hidden = found.length === 0;
    el.style.gridTemplateColumns = `${"minmax(0,1fr) ".repeat(cards.length)}minmax(0,${cards.length ? 1.7 : 1}fr)`.trim();
    const now = Date.now();
    stops.replaceChildren(
      ...found.map(({ e, next }) => {
        const first = next[0];
        const mins = first ? Math.max(0, Math.round((first.at.getTime() - now) / 60_000)) : null;
        const badge = h("span", { class: "dl-badge" }, first?.line ?? String(e.attributes.line_number_public ?? "?"));
        if (first) {
          badge.style.background = first.back;
          badge.style.color = first.front;
        }
        const later = next.slice(1, 3).map((p) => hhmm(p.at));
        return h(
          "div",
          { class: "dl-row", "data-state": first?.cancelled ? "bad" : first && first.late >= 2 ? "warn" : "" },
          badge,
          h("span", { class: "dl-main" }, h("span", { class: "dl-stop" }, String(e.attributes.stopname ?? e.attributes.friendly_name ?? e.entity_id)), h("span", { class: "dl-to" }, first ? `→ ${first.to}` : "No departures")),
          h(
            "span",
            { class: "dl-when" },
            h("span", { class: "dl-min" }, mins === null ? "–" : mins === 0 ? "Now" : String(mins), mins ? h("small", {}, "min") : null),
            h("span", { class: "dl-later" }, first?.cancelled ? "Cancelled" : first && first.late >= 1 ? `+${first.late} · ${later.join("  ")}` : later.join("  ")),
          ),
        );
      }),
    );
  }

  function update(): void {
    for (const c of cards) {
      const e = hub.entities[c.train.entity];
      const dep = departure(e);
      const late = delayOf(e);
      const cancelled = !!e?.attributes.canceled;
      c.el.dataset.state = cancelled ? "bad" : late > 0 ? "warn" : "off";
      c.left.textContent = dep ? String(dep.left) : "–";
      c.unit.textContent = dep ? (dep.left === 1 ? "minute" : "minutes") : e ? "" : "Not found";
      c.at.textContent = dep ? `Departs ${hhmm(dep.at)}` : "";
      c.dir.textContent = e?.attributes.direction ? `Towards ${e.attributes.direction}` : "";
      c.plat.textContent = e?.attributes.platform_departing ? `Platform ${e.attributes.platform_departing}` : "";
      c.plat.hidden = !c.plat.textContent;
      c.status.textContent = cancelled ? "Cancelled" : late > 0 ? `${late} min late` : "On time";
      c.status.dataset.tone = cancelled ? "bad" : late > 0 ? "warn" : "good";
      c.bar.style.width = dep ? `${Math.max(4, Math.min(100, 100 - (dep.left / 60) * 100))}%` : "0";
    }
    renderStops();
  }
  return { el, update };
}

// ---- Agenda ------------------------------------------------------------------

interface AgendaEvent {
  when: Date;
  allDay: boolean;
  title: string;
}

interface TodoItem {
  uid: string;
  summary: string;
  due?: string;
}

export function createAgendaTab(ctx: Ctx): View {
  const { hub } = ctx;

  // bins: always from the sensors, no extra calls
  const binsList = h("div", { class: "list" });
  const bins = h("div", { class: "tile panelcard" }, h("div", { class: "pc-head" }, icon("trash"), h("span", { class: "t-name" }, "Bins")), binsList);

  // events
  const eventsList = h("div", { class: "list" });
  const events = h("div", { class: "tile panelcard" }, h("div", { class: "pc-head" }, icon("calendar"), h("span", { class: "t-name" }, "Coming up")), eventsList);
  let eventData: AgendaEvent[] = [];
  let eventsLoaded = false;

  // reminders
  const todoList = h("div", { class: "list" });
  const todoCount = h("span", { class: "t-sub" });
  const todos = h("div", { class: "tile panelcard" }, h("div", { class: "pc-head" }, icon("bell"), h("span", { class: "t-name" }, "Reminders"), todoCount), todoList);
  let todoData: TodoItem[] = [];
  let todosLoaded = false;

  // "Coming up" is today and tomorrow: from midnight this morning to midnight after tomorrow.
  const loadEvents = every(10 * 60_000, async () => {
    const t = new Date();
    const start = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const end = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 2);
    const response = await hub.service("calendar", "get_events", { start_date_time: start.toISOString(), end_date_time: end.toISOString() }, { entity_id: CALENDARS });
    const found: AgendaEvent[] = [];
    for (const key of Object.keys(response)) {
      const list = ((response[key] as { events?: Record<string, unknown>[] })?.events ?? []) as Record<string, unknown>[];
      for (const ev of list) {
        const s = parseHaDate(ev.start);
        if (s) found.push({ when: s.date, allDay: s.allDay, title: String(ev.summary ?? "Event") });
      }
    }
    found.sort((a, b) => a.when.getTime() - b.when.getTime());
    eventData = found;
    eventsLoaded = true;
    renderEvents();
  });

  const loadTodos = every(5 * 60_000, async () => {
    const response = await hub.service("todo", "get_items", { status: "needs_action" }, { entity_id: REMINDERS });
    const items = ((response[REMINDERS] as { items?: Record<string, unknown>[] })?.items ?? []) as Record<string, unknown>[];
    todoData = items.map((i) => ({ uid: String(i.uid ?? i.summary), summary: String(i.summary ?? ""), due: typeof i.due === "string" ? i.due : undefined }));
    todosLoaded = true;
    renderTodos();
  });

  function renderEvents(): void {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const upcoming = eventData
      .filter((ev) => ev.when.getTime() < today + 2 * 86_400_000)
      .filter((ev) => ev.allDay || ev.when.getTime() > now.getTime() - 3_600_000)
      .slice(0, 7);
    eventsList.replaceChildren(
      ...(upcoming.length
        ? upcoming.map((ev) => {
            // An all-day event that started before today is still going: it counts as today.
            const day = ev.when.getTime() < today ? now : ev.when;
            return h("div", { class: "li" }, h("span", { class: "li-main" }, ev.title), h("span", { class: "li-meta" }, `${dayLabel(day, now)}${ev.allDay ? "" : ` · ${hhmm(ev.when)}`}`));
          })
        : [h("div", { class: "empty" }, eventsLoaded ? "Nothing today or tomorrow" : "Loading…")]),
    );
  }

  /** Reminders that are due today, earliest first. Anything without a date, or due another day, stays out. */
  function dueToday(): TodoItem[] {
    const now = new Date();
    const same = (d: Date) => d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    return todoData
      .map((item) => ({ item, due: parseHaDate(item.due) }))
      .filter((x): x is { item: TodoItem; due: { date: Date; allDay: boolean } } => x.due !== null && same(x.due.date))
      .sort((p, q) => p.due.date.getTime() - q.due.date.getTime())
      .map((x) => x.item);
  }

  function renderTodos(): void {
    const today = dueToday();
    todoCount.textContent = todosLoaded ? String(today.length) : "";
    todoList.replaceChildren(
      ...(today.length
        ? today.slice(0, 7).map((item) => {
            const row = h(
              "button",
              { class: "li check", type: "button", "aria-label": `Done: ${item.summary}` },
              h("span", { class: "tick" }, icon("check")),
              h("span", { class: "li-main" }, item.summary),
              h("span", { class: "li-meta" }, (() => {
                const due = parseHaDate(item.due);
                return due && !due.allDay ? hhmm(due.date) : "";
              })()),
            );
            onPress(row, () => {
              row.classList.add("done");
              todoData = todoData.filter((t) => t.uid !== item.uid);
              void hub.call("todo", "update_item", REMINDERS, { item: item.uid, status: "completed" }).then(() => window.setTimeout(() => loadTodos(true), 800));
              window.setTimeout(renderTodos, 350);
            });
            return row;
          })
        : [h("div", { class: "empty" }, todosLoaded ? "Nothing for today" : "Loading…")]),
    );
  }

  function renderBins(): void {
    const rows = BINS.map((b) => ({ b, days: Number(hub.entities[b.entity]?.attributes.days) }))
      .filter((x) => Number.isFinite(x.days))
      .sort((a, c) => a.days - c.days);
    binsList.replaceChildren(
      ...(rows.length
        ? rows.map(({ b, days }) =>
            h(
              "div",
              { class: days <= 1 ? "li soon" : "li" },
              h("span", { class: "dot" }),
              h("span", { class: "li-main" }, b.name),
              h("span", { class: "li-meta" }, dayLabel(new Date(Date.now() + days * 86_400_000))),
            ),
          )
        : [h("div", { class: "empty" }, "No collection dates")]),
    );
    binsList.querySelectorAll<HTMLElement>(".dot").forEach((dot, i) => dot.style.setProperty("--dot", rows[i].b.color));
  }

  const el = grid("agenda-grid", bins, events, todos);
  renderEvents();
  renderTodos();

  return {
    el,
    update: () => {
      renderBins();
      if (hub.status === "online" && Object.keys(hub.entities).length) {
        loadEvents();
        loadTodos();
      }
      renderEvents(); // re-filters past events as time moves on
      renderTodos(); // and moves on to the next day's reminders at midnight
    },
  };
}
