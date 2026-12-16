// Fake Home Assistant for working on the layout without a connection: open the
// page with ?mock (add &day for the daytime wallpaper). The values are made up.
import type { HassEntities, HassEntity } from "home-assistant-js-websocket";
import { Hub, type Point, type RoomMap, type Signal, type Target } from "./ha";

function ent(id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity {
  const now = new Date().toISOString();
  return {
    entity_id: id,
    state,
    attributes,
    last_changed: now,
    last_updated: now,
    context: { id: "mock", parent_id: null, user_id: null },
  };
}

function inMinutes(minutes: number): number {
  return minutes;
}

/** A De Lijn stop sensor the way the integration reports it: the next departures sit in an attribute. */
function stop(id: string, stopname: string, line: string, to: string, minutes: number, type: "BUS" | "TRAM", back: string, late = 0): HassEntity {
  const at = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
  const passages = [minutes, minutes + 19, minutes + 41].map((m, i) => ({
    cancelled: false,
    direction: "HEEN",
    due_at_realtime: at(m + (i === 0 ? late : 0)),
    due_at_schedule: at(m),
    due_in_min: m,
    final_destination: to,
    is_realtime: true,
    line_number_public: line,
    line_transport_type: type,
    line_number_colourBackHex: back,
    line_number_colourFrontHex: "FFFFFF",
    passage: i,
  }));
  return ent(id, at(minutes + late), {
    stopname,
    line_number_public: line,
    line_transport_type: type,
    final_destination: to,
    due_at_schedule: at(minutes),
    due_at_realtime: at(minutes + late),
    is_realtime: true,
    next_passages: passages,
    device_class: "timestamp",
    friendly_name: stopname,
  });
}

function build(day: boolean): HassEntities {
  const bins = (id: string, name: string, days: number) => {
    const when = new Date(Date.now() + days * 86_400_000);
    const dd = String(when.getDate()).padStart(2, "0");
    const mm = String(when.getMonth() + 1).padStart(2, "0");
    return ent(id, `${dd}-${mm}-${when.getFullYear()}`, { days, device_class: "date", friendly_name: name });
  };
  const list: HassEntity[] = [
    // Light groups list their members in entity_id; the Lights tab skips them and lists the members by room.
    ent("light.living_room", "on", { brightness: 190, color_mode: "hs", rgb_color: [176, 96, 255], supported_color_modes: ["hs", "color_temp"], entity_id: ["light.floor_lamp", "light.table_lamp", "light.window"] }),
    ent("light.hallway", "on", { brightness: 140, color_mode: "color_temp", color_temp_kelvin: 2700, supported_color_modes: ["color_temp"], entity_id: ["light.hall_spot_1", "light.hall_spot_2"] }),
    ent("light.bedroom", "on", { brightness: 90, color_mode: "hs", rgb_color: [255, 140, 60], supported_color_modes: ["hs"], entity_id: ["light.bed_spot", "light.moon_bulb"] }),
    ent("light.kitchen", "off", { supported_color_modes: ["color_temp"], entity_id: ["light.kitchen_spot"] }),
    ent("light.floor_lamp", "on", { friendly_name: "Floor lamp ", brightness: 255, color_mode: "color_temp", color_temp_kelvin: 2400, supported_color_modes: ["color_temp"] }),
    ent("light.table_lamp", "on", { friendly_name: "Table Lamp", brightness: 120, color_mode: "hs", rgb_color: [64, 200, 190], supported_color_modes: ["hs"] }),
    ent("light.window", "off", { friendly_name: "Window bulb", supported_color_modes: ["brightness"] }),
    ent("light.decoration", "on", { friendly_name: "Decoration lights", color_mode: "onoff", supported_color_modes: ["onoff"] }),
    ent("light.vinyl_spot", "off", { friendly_name: "Vinyl Spot", supported_color_modes: ["brightness"] }),
    ent("light.tv_strip", "on", { friendly_name: "TV led strip", brightness: 120, color_mode: "hs", rgb_color: [90, 140, 255], supported_color_modes: ["hs"] }),
    ent("light.bed_spot", "off", { friendly_name: "Bedroom Spot", supported_color_modes: ["brightness"] }),
    ent("light.moon_bulb", "on", { friendly_name: "Moon bulb", brightness: 60, color_mode: "color_temp", color_temp_kelvin: 2200, supported_color_modes: ["color_temp"] }),
    ent("light.night_lamp", "off", { friendly_name: "night lamp", supported_color_modes: ["hs"] }),
    ent("light.hall_spot_1", "off", { friendly_name: "Hallway Spot 1", supported_color_modes: ["brightness"] }),
    ent("light.hall_spot_2", "on", { friendly_name: "Hallway Spot 2", brightness: 140, color_mode: "color_temp", color_temp_kelvin: 2700, supported_color_modes: ["color_temp"] }),
    ent("light.kitchen_spot", "off", { friendly_name: "Kitchen Spot", supported_color_modes: ["color_temp"] }),
    ent("light.shed", "off", { friendly_name: "Shed light", supported_color_modes: ["onoff"] }),
    ent("script.all_lights_off", "off"),
    ent("sun.sun", day ? "above_horizon" : "below_horizon"),
    ent("sensor.outside_temp", "6.43", { unit_of_measurement: "°C" }),
    ent("sensor.outside_hum", "89.29", { unit_of_measurement: "%" }),
    ent("weather.home", "rainy", { temperature: 6.0 }),
    ent("sensor.living_temperature", "17.55", { unit_of_measurement: "°C" }),
    ent("sensor.living_humidity", "58.85", { unit_of_measurement: "%" }),
    ent("sensor.bedroom_temperature", "18.81", { unit_of_measurement: "°C" }),
    ent("sensor.bedroom_humidity", "54.55", { unit_of_measurement: "%" }),
    ent("sensor.bathroom_temperature", "16.5", { unit_of_measurement: "°C" }),
    ent("sensor.bathroom_humidity", "71.5", { unit_of_measurement: "%" }),
    ent("sensor.living_co2", "950", { unit_of_measurement: "ppm" }),
    ent("sensor.living_pm25", "0.0", { unit_of_measurement: "µg/m³" }),
    ent("climate.bedroom", "heat", {
      hvac_modes: ["off", "heat", "cool", "dry", "fan_only", "heat_cool"],
      min_temp: 16,
      max_temp: 31,
      target_temp_step: 1,
      current_temperature: 17,
      temperature: 21,
      hvac_action: "heating",
      fan_mode: "high",
    }),
    ent("climate.living", "off", {
      hvac_modes: ["off", "heat"],
      min_temp: 5,
      max_temp: 30,
      target_temp_step: 1,
      current_temperature: 16,
      temperature: 23,
    }),
    ent("sensor.grid_power", "778", { unit_of_measurement: "W" }),
    ent("camera.rain_radar", "idle", { hint: "Light rain for 1:40" }),
    ent("switch.schedule_example", "on", {
      friendly_name: "Scheduler Vacuum Schedule",
      weekdays: ["mon", "wed", "fri"],
      timeslots: ["17:30:00"],
      next_trigger: new Date(Date.now() + 20 * 3_600_000).toISOString(),
    }),
    ent("switch.schedule_heating", "on", {
      friendly_name: "Scheduler Heating morning",
      weekdays: ["mon", "tue", "wed", "thu", "fri"],
      timeslots: ["06:30:00"],
      next_trigger: new Date(Date.now() + 7 * 3_600_000).toISOString(),
    }),
    ent("switch.schedule_plants", "off", {
      friendly_name: "Scheduler Plant watering",
      weekdays: ["sun"],
      timeslots: ["10:00:00", "19:00:00"],
    }),
    ent("switch.plug_a", "on", { friendly_name: "Plug A" }),
    ent("vacuum.robot", "docked", {
      battery_level: 100,
      fan_speed: "Strong",
      "filter.filter_life_level": 57,
      "brush_cleaner.brush_life_level": 79,
    }),
    ent("sensor.washer_job_state", "none"),
    ent("sensor.washer_completion_time", "2026-12-01T03:44:41+00:00"),
    ent("media_player.tv", "on", { app_name: "streaming.app" }),
    ent("media_player.spotify", "idle"),
    ent("sensor.fridge_temperature", "1.4", { unit_of_measurement: "°C" }),
    ent("sensor.fridge_humidity", "51.1", { unit_of_measurement: "%" }),
    ent("sensor.train_a_to_b", "29", {
      direction: "Central",
      platform_departing: "4",
      departure_minutes: inMinutes(47),
      delay_minutes: 0,
      canceled: false,
    }),
    ent("sensor.train_b_to_a", "27", {
      direction: "Harbour",
      platform_departing: "2",
      departure_minutes: inMinutes(37),
      delay_minutes: 4,
      canceled: false,
    }),
    stop("sensor.stop_town_hall", "Town Hall, Springfield", "T1", "North Depot", 4, "TRAM", "229922"),
    stop("sensor.stop_harbour_road", "Harbour Road, Springfield", "12", "Central Station", 11, "BUS", "0a6fb5", 2),
    stop("sensor.stop_park_lane", "Park Lane, Springfield", "5a", "Airport", 17, "BUS", "b5330a"),
    stop("sensor.stop_station", "Station, Springfield", "T1", "South Park", 26, "TRAM", "229922"),
    ent("binary_sensor.hall_motion", "off", { device_class: "occupancy" }),
    bins("sensor.bin_general", "General waste", 6),
    bins("sensor.bin_plastic", "Plastic & cans", 6),
    bins("sensor.bin_organic", "Organic", 13),
    bins("sensor.bin_glass", "Glass", 6),
    bins("sensor.bin_paper", "Paper", 6),
    ent("calendar.personal", "on", { message: "Recycling drop-off" }),
    ent("todo.reminders", "4"),
    ent("sensor.water_total", "56.0", { unit_of_measurement: "L", device_class: "water" }),
    ent("sensor.grid_energy_total", "10022.047", { unit_of_measurement: "kWh" }),
    ent("sensor.grid_peak_demand", "2213", { unit_of_measurement: "W" }),
    ent("sensor.grid_average_demand", "24", { unit_of_measurement: "W" }),
  ];
  return Object.fromEntries(list.map((e) => [e.entity_id, e]));
}

const isoDay = (offset: number, hour?: number): string => {
  const d = new Date(Date.now() + offset * 86_400_000);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return hour === undefined ? day : `${day}T${String(hour).padStart(2, "0")}:00:00+01:00`;
};

export class MockHub extends Hub {
  private todos = [
    { uid: "1", summary: "Order Christmas tree stand", status: "needs_action", due: isoDay(0, 20) },
    { uid: "2", summary: "Call the plumber", status: "needs_action", due: isoDay(0) },
    { uid: "3", summary: "Buy a gift", status: "needs_action", due: isoDay(1, 10) },
    { uid: "4", summary: "Replace vacuum filter", status: "needs_action" },
    { uid: "5", summary: "Book the dentist", status: "needs_action", due: isoDay(3, 9) },
  ];

  // Calls between two mock tabs of the same browser (a panel and ?mock&call) go over a
  // BroadcastChannel instead of Home Assistant events. Like HA, it hands every message to
  // every other tab; unlike HA, a tab does not hear its own messages.
  private channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("home-panel-call") : null;

  constructor() {
    super();
    this.entities = build(new URLSearchParams(location.search).has("day"));
    this.status = "online";
  }

  override async listenForCalls(): Promise<void> {
    if (this.channel) this.channel.onmessage = (event: MessageEvent) => this.receiveSignal(event.data);
  }

  override async sendSignal(signal: Signal): Promise<void> {
    this.channel?.postMessage(signal);
  }

  override async iceServers(): Promise<RTCIceServer[]> {
    return []; // both tabs are on this machine
  }

  override async userName(): Promise<string> {
    return "Alex";
  }

  override async call(
    domain: string,
    service: string,
    entityId: string,
    data: Record<string, unknown> = {},
  ): Promise<void> {
    const current = this.entities[entityId];
    if (!current) return;
    let state = current.state;
    const attributes = { ...current.attributes };
    const switchy = domain === "light" || domain === "input_boolean" || domain === "switch" || domain === "binary_sensor";
    if (switchy) {
      if (service === "toggle") state = state === "on" ? "off" : "on";
      if (service === "turn_off") state = "off";
      if (service === "turn_on") {
        state = "on";
        if (typeof data.brightness_pct === "number") {
          attributes.brightness = Math.round((data.brightness_pct / 100) * 255);
        }
      }
    }
    if (domain === "climate") {
      if (service === "set_temperature" && typeof data.temperature === "number") attributes.temperature = data.temperature;
      if (service === "turn_off") state = "off";
      if (service === "turn_on") state = "heat";
      if (service === "set_hvac_mode" && typeof data.hvac_mode === "string") state = data.hvac_mode;
      attributes.hvac_action = state === "heat" ? "heating" : state === "off" ? "off" : "idle";
    }
    if (domain === "vacuum") {
      if (service === "start") state = "cleaning";
      if (service === "return_to_base") state = "returning";
    }
    if (domain === "media_player") {
      if (service === "turn_off") state = "off";
      if (service === "turn_on") state = "on";
      if (service === "toggle") state = state === "off" ? "on" : "off";
    }
    if (domain === "todo" && service === "update_item") {
      this.todos = this.todos.filter((item) => item.uid !== data.item);
      state = String(this.todos.length);
    }
    this.setEntities({ ...this.entities, [entityId]: { ...current, state, attributes } });
  }

  override async callMany(domain: string, service: string, entityIds: string[], data: Record<string, unknown> = {}): Promise<void> {
    for (const id of entityIds) await this.call(domain, service, id, data);
  }

  /** Which room each mock light is in; the light without an entry lands under "Other lights". */
  override rooms(): Promise<RoomMap | null> {
    const living = ["light.floor_lamp", "light.table_lamp", "light.window", "light.decoration", "light.vinyl_spot", "light.tv_strip"];
    const areaOf: Record<string, string> = {};
    for (const id of living) areaOf[id] = "Living Room";
    for (const id of ["light.bed_spot", "light.moon_bulb", "light.night_lamp"]) areaOf[id] = "Bedroom";
    areaOf["light.hall_spot_1"] = "Hallway";
    areaOf["light.hall_spot_2"] = "Hallway";
    areaOf["light.kitchen_spot"] = "Kitchen";
    return Promise.resolve({ areaOf, hidden: new Set<string>() });
  }

  override async service(
    domain: string,
    service: string,
    _data: Record<string, unknown> = {},
    target?: Target,
  ): Promise<Record<string, unknown>> {
    const ids = [target?.entity_id ?? []].flat();
    if (domain === "calendar" && service === "get_events") {
      return Object.fromEntries(
        ids.map((id) => [
          id,
          {
            events:
              id === "calendar.personal"
                ? [
                    { start: isoDay(0), end: isoDay(1), summary: "Recycling drop-off" },
                    { start: isoDay(0, 19), end: isoDay(0, 21), summary: "Dinner with Sam" },
                    { start: isoDay(1, 8), end: isoDay(1, 9), summary: "Dentist" },
                    { start: isoDay(2, 19), end: isoDay(2, 21), summary: "Concert" },
                    { start: isoDay(6), end: isoDay(7), summary: "Christmas market" },
                  ]
                : [{ start: isoDay(4, 9), end: isoDay(4, 10), summary: "Boiler service" }],
          },
        ]),
      );
    }
    if (domain === "todo" && service === "get_items") {
      return Object.fromEntries(ids.map((id) => [id, { items: this.todos }]));
    }
    return {};
  }

  /** Fake 5-minute increases: a few showers and kitchen taps, or steady electricity use. */
  protected override async fetchChanges(entityId: string, hours: number): Promise<Point[]> {
    const now = Math.floor(Date.now() / 1000 / 300) * 300;
    const water = entityId.includes("water");
    const points: Point[] = [];
    for (let i = hours * 12; i >= 0; i--) {
      const t = now - i * 300;
      const hour = new Date(t * 1000).getHours();
      const burst = (hour === 7 || hour === 19 || hour === 20) && (t / 300) % 3 === 0;
      points.push({ t, v: water ? (burst ? 9 : (t / 300) % 17 === 0 ? 2 : 0) : 0.04 + 0.03 * Math.sin(t / 2000) + (hour >= 17 && hour <= 21 ? 0.05 : 0) });
    }
    return points;
  }

  protected override async fetchHistory(entityId: string, hours: number): Promise<Point[]> {
    const now = Date.now() / 1000;
    const base = parseFloat(this.entities[entityId]?.state ?? "0") || 0;
    const swing = Math.max(Math.abs(base) * 0.06, 0.6);
    const power = entityId.includes("grid_power");
    const points: Point[] = [];
    for (let i = 0; i <= hours * 4; i++) {
      const x = i / (hours * 4);
      const wave = Math.sin(x * Math.PI * 3 + base) + 0.4 * Math.sin(x * Math.PI * 11);
      const spike = power && Math.sin(x * 40) > 0.85 ? 1800 : 0;
      points.push({ t: now - (1 - x) * hours * 3600, v: power ? Math.max(120, base * 0.7 + wave * 260 + spike) : base + wave * swing });
    }
    return points;
  }
}
