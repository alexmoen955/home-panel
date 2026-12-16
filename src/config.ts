// Everything the panel shows comes from config.json (next to index.html on your Home
// Assistant). Nothing personal lives in this repository: see config.example.json for the
// shape and loadConfig() below for what each key does. Missing keys just leave that part
// of the panel empty.
import { isHidden } from "./prefs";

export interface Named {
  entity: string;
  name: string;
}
export interface Room {
  label: string;
  temp: string;
  hum: string;
  heater?: string;
}
export interface Trend {
  name: string;
  temp: string;
  hum: string;
}
export interface Train {
  entity: string;
  from: string;
  to: string;
}
export interface Bin {
  entity: string;
  name: string;
  short: string;
  color: string;
}

/** GitHub "owner/name" that publishes the panel's releases. Empty: updates are off. */
export let REPO = "";

/**
 * Names for lights. The Lights tab finds every light by itself (and sorts them by room);
 * an entry here only gives one of them a shorter or nicer name.
 */
export let LIGHTS: Named[] = [];
/** Rooms of the Lights tab that go first, by their name in Home Assistant. The rest follow, biggest room first. */
export let ROOM_ORDER: string[] = [];
/**
 * A light that switches other entities off with it: tap "Living room" and the lamps listed
 * for it go off too (they count as on while any of them is on).
 */
export let LIGHT_LINKS: Record<string, string[]> = {};
/** The lights that also sit on the Home tab. */
export let HOME_LIGHTS: string[] = [];
/** A script that switches every light off (the "All lights off" button). */
export let ALL_LIGHTS_OFF = "";
/** Extra lamps or plugs the "All lights off" button switches off after the script (switches, lights). */
export let ALSO_OFF: string[] = [];

/** First name for the greeting above the clock ("Good morning, Alex"). Empty: no name. */
export let NAME = "";
/** Motion or occupancy sensors that wake the screensaver. Empty: touch only (plus Fully Kiosk's camera). */
export let MOTION: string[] = [];
/** A light sensor (lux) near the panel for the automatic dimming. Empty: the phone's own sensor through Fully Kiosk. */
export let LUX = "";

// ---- left column (Home tab) --------------------------------------------------

export let OUTSIDE = { temp: "", weather: "" };
export let ROOMS: Room[] = [];
export let AIR = { co2: "", pm25: "" };

// ---- climate -----------------------------------------------------------------

export let CLIMATES: Named[] = [];
/** Trend tiles on the Climate tab: temperature, humidity and a 24 h line. */
export let TRENDS: Trend[] = [];

// ---- home tab extras ---------------------------------------------------------

export let POWER = "";
export let RADAR = "";

// ---- energy and water ----------------------------------------------------------

/** The water meter is a litre counter that only goes up; "today" is worked out from history. */
export let WATER = { total: "" };
export let ENERGY = { power: "", total: "", peak: "", avg: "" };

// ---- schedules ---------------------------------------------------------------

/** Every switch whose id starts with this is listed as a schedule (Scheduler card). */
export let SCHEDULE_PREFIX = "switch.schedule_";

// ---- appliances --------------------------------------------------------------

export let VACUUM: Named = { entity: "", name: "Vacuum" };
export let WASHER = { state: "", done: "" };
export let TV = "";
export let SPOTIFY = "";
export let FRIDGE = { temp: "", hum: "" };
export let BATHROOM = { temp: "", hum: "" };

// ---- transit -----------------------------------------------------------------

export let TRAINS: Train[] = [];

// ---- agenda ------------------------------------------------------------------

/** Bin collections. The colour is the one the collection calendar itself uses. */
export let BINS: Bin[] = [];
export let CALENDARS: string[] = [];
export let REMINDERS = "";

// ---- video calls ---------------------------------------------------------------

/**
 * Two-way video calls between the panel and phones (see README, "Video calls").
 * `enabled` is true when config.json has a "call" block.
 */
export let CALL = {
  enabled: false,
  /** How the panel calls itself on the phone: "Home panel is calling". */
  name: "Home panel",
  /** notify actions that ring the phones when the panel calls (notify.mobile_app_...). */
  notify: [] as string[],
  /** The address phones open the call page on, e.g. your Nabu Casa URL. Empty: the panel's own address. */
  url: "",
};

// ---- reading config.json ---------------------------------------------------------

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const obj = (v: unknown): Raw => (isObj(v) ? v : {});
const list = <T>(v: unknown, read: (item: Raw) => T): T[] => (Array.isArray(v) ? v.filter(isObj).map(read) : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const named = (v: unknown, fallbackName: string): Named => {
  const o = obj(v);
  return { entity: str(o.entity), name: str(o.name, fallbackName) };
};

/** Fills in everything above from the parsed config.json. Call once, before the first draw. */
export function loadConfig(input: unknown): void {
  const c = obj(input);
  REPO = str(c.repo).trim();

  LIGHTS = list(c.lights, (o) => named(o, str(o.entity)));
  ROOM_ORDER = strings(c.roomOrder);
  LIGHT_LINKS = Object.fromEntries(Object.entries(obj(c.lightLinks)).map(([id, ids]) => [id, strings(ids)]));
  HOME_LIGHTS = strings(c.homeLights);
  ALL_LIGHTS_OFF = str(c.allLightsOff);
  ALSO_OFF = strings(c.alsoOff);
  NAME = str(c.name).trim();
  MOTION = strings(c.motion);
  LUX = str(c.lux).trim();

  const outside = obj(c.outside);
  OUTSIDE = { temp: str(outside.temp), weather: str(outside.weather) };
  ROOMS = list(c.rooms, (o) => ({ label: str(o.label), temp: str(o.temp), hum: str(o.hum), ...(o.heater ? { heater: str(o.heater) } : {}) }));
  const air = obj(c.air);
  AIR = { co2: str(air.co2), pm25: str(air.pm25) };

  CLIMATES = list(c.climates, (o) => named(o, str(o.entity)));
  TRENDS = list(c.trends, (o) => ({ name: str(o.name), temp: str(o.temp), hum: str(o.hum) }));

  POWER = str(c.power);
  RADAR = str(c.radar);
  WATER = { total: str(obj(c.water).total) };
  const energy = obj(c.energy);
  ENERGY = { power: POWER, total: str(energy.total), peak: str(energy.peak), avg: str(energy.avg) };

  SCHEDULE_PREFIX = str(c.schedulePrefix, "switch.schedule_");

  VACUUM = named(c.vacuum, "Vacuum");
  const washer = obj(c.washer);
  WASHER = { state: str(washer.state), done: str(washer.done) };
  TV = str(c.tv);
  SPOTIFY = str(c.spotify);
  const fridge = obj(c.fridge);
  FRIDGE = { temp: str(fridge.temp), hum: str(fridge.hum) };
  const bathroom = obj(c.bathroom);
  BATHROOM = { temp: str(bathroom.temp), hum: str(bathroom.hum) };

  TRAINS = list(c.trains, (o) => ({ entity: str(o.entity), from: str(o.from), to: str(o.to) }));

  BINS = list(c.bins, (o) => ({ entity: str(o.entity), name: str(o.name), short: str(o.short, str(o.name)), color: str(o.color, "#9aa7ab") }));
  CALENDARS = strings(c.calendars);
  REMINDERS = str(c.reminders);

  const call = isObj(c.call) ? c.call : null;
  CALL = {
    enabled: call !== null,
    name: str(call?.name).trim() || "Home panel",
    notify: strings(call?.notify).map((id) => id.trim()).filter((id) => /^notify\.\w+$/.test(id)),
    url: str(call?.url).trim(),
  };
}

// ---- tabs and settings -------------------------------------------------------

export const TABS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "lights", label: "Lights", icon: "bulb" },
  { id: "climate", label: "Climate", icon: "thermo" },
  { id: "schedule", label: "Home Schedule", icon: "clock" },
  { id: "appliances", label: "Appliances", icon: "washer" },
  { id: "energy", label: "Energy", icon: "bolt" },
  { id: "transit", label: "Transit", icon: "train" },
  { id: "agenda", label: "Agenda", icon: "calendar" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

/**
 * Parts the settings page can switch on and off. They are stored in this browser
 * (see prefs.ts), so nothing has to exist in Home Assistant. The Home tab is always on.
 */
export const SECTIONS = [
  { id: "weather", label: "Weather", hint: "Left column" },
  { id: "rooms", label: "Room temperatures", hint: "Left column" },
  { id: "air", label: "Air quality", hint: "Left column" },
  { id: "lights", label: "Lights", hint: "Tab" },
  { id: "climate", label: "Climate", hint: "Tab" },
  { id: "schedule", label: "Home Schedule", hint: "Tab" },
  { id: "appliances", label: "Appliances", hint: "Tab" },
  { id: "energy", label: "Energy", hint: "Tab" },
  { id: "transit", label: "Transit", hint: "Tab" },
  { id: "agenda", label: "Agenda", hint: "Tab" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export const isVisible = (id: SectionId): boolean => !isHidden(id);

export const tabVisible = (id: TabId): boolean => id === "home" || isVisible(id as SectionId);
