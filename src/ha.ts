import {
  ERR_INVALID_AUTH,
  callService,
  createConnection,
  getAuth,
  getUser,
  subscribeEntities,
  type AuthData,
  type Connection,
  type HassEntities,
} from "home-assistant-js-websocket";

export type Status = "connecting" | "online" | "offline";

/** One history sample: t is unix seconds, v the numeric value. */
export interface Point {
  t: number;
  v: number;
}

export type Target = { entity_id: string | string[] };

/** Where things are in the house, from Home Assistant's registries. */
export interface RoomMap {
  /** Area name of every entity that sits in an area (directly or through its device). */
  areaOf: Record<string, string>;
  /** Entities that are hidden or only diagnostic: the Lights tab leaves them out. */
  hidden: Set<string>;
}

/**
 * One message between the two ends of a video call. They travel as Home Assistant events
 * of type CALL_EVENT; the video itself goes straight between the devices (WebRTC).
 */
export interface Signal {
  /** Id of the call this belongs to. */
  call: string;
  kind: "ring" | "accept" | "decline" | "end" | "offer" | "answer" | "ice";
  /** Id of the device that sent it. */
  from: string;
  /** Id of the one device it is for; missing means every device. */
  to?: string;
  /** Which kind of device a ring is for: a phone calls the panel, the panel calls the phones. */
  callee?: "panel" | "phone";
  /** Who is calling or answering, for the screen ("Home panel", "Alex"). */
  name?: string;
  sdp?: string;
  candidate?: RTCIceCandidateInit;
}

export const CALL_EVENT = "home_panel_call";

/** Used when Home Assistant cannot tell us its ICE servers (versions before 2024.11). */
const FALLBACK_ICE: RTCIceServer[] = [{ urls: "stun:stun.home-assistant.io:3478" }];

const TREND_TTL = 10 * 60_000;

/** What the views talk to. LiveHub is real Home Assistant, MockHub is for layout work. */
export class Hub {
  entities: HassEntities = {};
  status: Status = "connecting";
  private listeners = new Set<() => void>();
  private trends = new Map<string, { at: number; points: Promise<Point[]> }>();

  onChange(listener: () => void): void {
    this.listeners.add(listener);
  }

  protected emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  setEntities(entities: HassEntities): void {
    this.entities = entities;
    this.emit();
  }

  setStatus(status: Status): void {
    if (status === this.status) return;
    this.status = status;
    this.emit();
  }

  /** Call a Home Assistant action on one entity, e.g. call("light", "toggle", "light.hallway"). */
  async call(
    _domain: string,
    _service: string,
    _entityId: string,
    _data: Record<string, unknown> = {},
  ): Promise<void> {}

  /** An action without a target and without an answer, e.g. notify.mobile_app_phone. */
  async action(_domain: string, _service: string, _data: Record<string, unknown> = {}): Promise<void> {}

  // ---- video call signalling -------------------------------------------------------
  private signalListeners = new Set<(signal: Signal) => void>();

  /** Listen for call messages from other devices. Returns a function that stops listening. */
  onSignal(listener: (signal: Signal) => void): () => void {
    this.signalListeners.add(listener);
    return () => this.signalListeners.delete(listener);
  }

  protected receiveSignal(data: unknown): void {
    const signal = data as Partial<Signal> | null;
    if (!signal || typeof signal.call !== "string" || typeof signal.kind !== "string" || typeof signal.from !== "string") return;
    this.signalListeners.forEach((listener) => listener(signal as Signal));
  }

  /** Send a call message to the other devices. Throws when it could not be sent. */
  async sendSignal(_signal: Signal): Promise<void> {}

  /** Start receiving call messages. Needs an administrator login on Home Assistant. */
  async listenForCalls(): Promise<void> {}

  /** STUN and TURN servers for calls. With Nabu Casa this includes its TURN relay. */
  async iceServers(): Promise<RTCIceServer[]> {
    return FALLBACK_ICE;
  }

  /** Name of the Home Assistant user this browser is logged in as. */
  async userName(): Promise<string> {
    return "";
  }

  /** One action for several entities at once, e.g. everything in a room. */
  async callMany(
    _domain: string,
    _service: string,
    _entityIds: string[],
    _data: Record<string, unknown> = {},
  ): Promise<void> {}

  /** Rooms of all entities. null when Home Assistant does not let this user read its registries. */
  rooms(): Promise<RoomMap | null> {
    return Promise.resolve(null);
  }

  /** Call an action that answers with data (calendar.get_events, todo.get_items). */
  async service(
    _domain: string,
    _service: string,
    _data: Record<string, unknown> = {},
    _target?: Target,
  ): Promise<Record<string, unknown>> {
    return {};
  }

  /**
   * Numeric history for a sensor, newest last. Cached for 10 minutes so views can ask
   * on every update without hammering Home Assistant. An empty answer (not connected
   * yet, or no data) is retried after a minute.
   */
  history(entityId: string, hours = 24): Promise<Point[]> {
    return this.cached(`level:${entityId}:${hours}`, () => this.fetchHistory(entityId, hours));
  }

  /**
   * For counters that only go up (water litres, electricity kWh): how much was added in
   * each 5-minute slot. Sum the slots you care about to get "today" or "last hour".
   */
  changes(entityId: string, hours = 24): Promise<Point[]> {
    return this.cached(`change:${entityId}:${hours}`, () => this.fetchChanges(entityId, hours));
  }

  private cached(key: string, load: () => Promise<Point[]>): Promise<Point[]> {
    const hit = this.trends.get(key);
    if (hit && Date.now() - hit.at < TREND_TTL) return hit.points;
    const points = load().catch(() => [] as Point[]);
    const entry = { at: Date.now(), points };
    this.trends.set(key, entry);
    void points.then((list) => {
      if (!list.length) entry.at = Date.now() - TREND_TTL + 60_000;
    });
    return points;
  }

  protected async fetchHistory(_entityId: string, _hours: number): Promise<Point[]> {
    return [];
  }

  protected async fetchChanges(_entityId: string, _hours: number): Promise<Point[]> {
    return [];
  }
}

function hassUrl(): string {
  // ?hass=http://homeassistant.local:8123 is only for trying the app from another origin.
  const fromQuery = new URLSearchParams(location.search).get("hass");
  if (fromQuery) {
    localStorage.setItem("panelHassUrl", fromQuery);
    return fromQuery;
  }
  return localStorage.getItem("panelHassUrl") ?? location.origin;
}

/** Absolute URL for things Home Assistant serves itself, like camera snapshots. */
export function hassAsset(path: string): string {
  return /^https?:/.test(path) ? path : hassUrl() + path;
}

const TOKENS_KEY = "hassTokens";
/** sessionStorage: the #part of the address while the login page is open. */
const RETURN_KEY = "panelReturnHash";

/** Keeps the login in this browser, so the panel does not ask for it after every reload. */
function saveTokens(tokens: AuthData | null): void {
  try {
    if (tokens) localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
    else localStorage.removeItem(TOKENS_KEY);
  } catch {
    /* storage full or blocked: the panel just asks again next time */
  }
}

async function loadTokens(): Promise<AuthData | null | undefined> {
  try {
    const raw = localStorage.getItem(TOKENS_KEY);
    const tokens = raw ? (JSON.parse(raw) as AuthData) : null;
    // Tokens from another Home Assistant address (e.g. local vs Nabu Casa) do not count.
    return tokens && tokens.hassUrl === hassUrl() ? tokens : null;
  } catch {
    return null;
  }
}

/**
 * The connection of the Home Assistant page this one is embedded in, when it is embedded
 * in one on the same address. null otherwise (not in a frame, another address, or a
 * parent page that is not Home Assistant).
 */
async function dashboardConnection(): Promise<Connection | null> {
  try {
    if (window.parent === window) return null;
    const shared = (window.parent as unknown as { hassConnection?: Promise<{ conn: Connection }> }).hassConnection;
    if (!shared) return null;
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 15_000));
    const result = await Promise.race([shared, timeout]);
    return result?.conn ?? null;
  } catch {
    return null; // another address: the browser does not let us look at the parent page
  }
}

export class LiveHub extends Hub {
  private connection?: Connection;

  /** Connects, and keeps retrying while Home Assistant is unreachable at startup. */
  async start(): Promise<void> {
    for (;;) {
      try {
        await this.connect();
        return;
      } catch (error) {
        console.error("panel: could not connect, retrying in 10 s", error);
        this.setStatus("offline");
        await new Promise((resolve) => window.setTimeout(resolve, 10_000));
      }
    }
  }

  private async connect(): Promise<void> {
    // Inside a Home Assistant dashboard (a Webpage card, e.g. in the phone app) the page
    // runs on Home Assistant's own address: borrow the dashboard's connection instead of
    // logging in again. The app's own login cannot be repeated inside such a frame.
    const borrowed = await dashboardConnection();
    if (borrowed) return this.use(borrowed);

    // First visit: Home Assistant's own login page opens, then sends the browser back
    // here. The tokens are kept in this browser (localStorage), so that is the only time:
    // the access token is renewed by itself with the refresh token. Revoke it under your
    // HA profile, Security, to log the panel out.
    // The login page sends the browser back without the #part of the address, so remember
    // it (e.g. #/settings) and go there again afterwards.
    const returning = location.search.includes("auth_callback");
    if (!returning) sessionStorage.setItem(RETURN_KEY, location.hash);
    const auth = await getAuth({ hassUrl: hassUrl(), loadTokens, saveTokens });
    if (returning) {
      // Drop the login parameters but keep our own, like ?call for the phone's call page.
      const params = new URLSearchParams(location.search);
      for (const key of ["auth_callback", "code", "state"]) params.delete(key);
      const search = params.toString().replace(/=(&|$)/g, "$1");
      history.replaceState(null, "", location.pathname + (search ? `?${search}` : "") + location.hash);
      const back = sessionStorage.getItem(RETURN_KEY);
      sessionStorage.removeItem(RETURN_KEY);
      if (back && back !== location.hash) location.hash = back; // fires hashchange: the page follows
    }
    let connection: Connection;
    try {
      connection = await createConnection({ auth });
    } catch (error) {
      // The saved login was revoked or has expired: forget it and log in again.
      if (error === ERR_INVALID_AUTH) {
        saveTokens(null);
        location.reload();
        await new Promise(() => {}); // wait for the reload
      }
      throw error;
    }
    this.use(connection);
  }

  private use(connection: Connection): void {
    this.connection = connection;
    connection.addEventListener("ready", () => this.setStatus("online"));
    connection.addEventListener("disconnected", () => this.setStatus("offline"));
    connection.addEventListener("reconnect-error", (_conn, error) => {
      if (error === ERR_INVALID_AUTH) {
        saveTokens(null);
        location.reload();
      }
    });
    subscribeEntities(connection, (entities) => this.setEntities(entities));
    this.setStatus("online");
    this.ready?.();
  }

  private ready?: () => void;
  private connected = new Promise<void>((resolve) => (this.ready = resolve));

  override async action(domain: string, service: string, data: Record<string, unknown> = {}): Promise<void> {
    if (!this.connection) return;
    try {
      await callService(this.connection, domain, service, data);
    } catch (error) {
      console.error(`panel: ${domain}.${service} failed`, error);
    }
  }

  override async listenForCalls(): Promise<void> {
    await this.connected;
    // The library subscribes again by itself after a reconnect.
    await this.connection!.subscribeEvents((event: { data?: unknown }) => this.receiveSignal(event.data), CALL_EVENT);
  }

  override async sendSignal(signal: Signal): Promise<void> {
    await this.connected;
    await this.connection!.sendMessagePromise({ type: "fire_event", event_type: CALL_EVENT, event_data: signal });
  }

  override async iceServers(): Promise<RTCIceServer[]> {
    await this.connected;
    try {
      const servers = await this.connection!.sendMessagePromise<RTCIceServer[]>({ type: "web_rtc/ice_servers" });
      if (Array.isArray(servers) && servers.length) return servers;
    } catch (error) {
      console.warn("panel: no ICE servers from Home Assistant, using a public STUN server", error);
    }
    return super.iceServers();
  }

  override async userName(): Promise<string> {
    await this.connected;
    try {
      return (await getUser(this.connection!)).name ?? "";
    } catch {
      return "";
    }
  }

  override async call(
    domain: string,
    service: string,
    entityId: string,
    data: Record<string, unknown> = {},
  ): Promise<void> {
    if (!this.connection) return;
    try {
      await callService(this.connection, domain, service, data, { entity_id: entityId });
    } catch (error) {
      console.error(`panel: ${domain}.${service} failed for ${entityId}`, error);
    }
  }

  override async callMany(domain: string, service: string, entityIds: string[], data: Record<string, unknown> = {}): Promise<void> {
    if (!this.connection || entityIds.length === 0) return;
    try {
      await callService(this.connection, domain, service, data, { entity_id: entityIds });
    } catch (error) {
      console.error(`panel: ${domain}.${service} failed for ${entityIds.length} entities`, error);
    }
  }

  private roomCache?: { at: number; value: Promise<RoomMap | null> };

  /** Areas change rarely: ask once, again after 10 minutes, and retry soon when it failed. */
  override rooms(): Promise<RoomMap | null> {
    const hit = this.roomCache;
    if (hit && Date.now() - hit.at < TREND_TTL) return hit.value;
    const value = this.loadRooms().catch((error) => {
      console.warn("panel: could not read the area registry", error);
      return null;
    });
    const entry = { at: Date.now(), value };
    this.roomCache = entry;
    void value.then((map) => {
      if (!map) entry.at = Date.now() - TREND_TTL + 30_000;
    });
    return value;
  }

  private async loadRooms(): Promise<RoomMap | null> {
    const connection = this.connection;
    if (!connection) return null;
    type Entry = { id: string; device?: string; area?: string; hidden: boolean };
    const entityRegistry = async (): Promise<Entry[]> => {
      try {
        // The compact list the Home Assistant app itself uses; short keys: ei entity, di device, ai area, hb hidden, ec category.
        const result = await connection.sendMessagePromise<{ entities: Record<string, unknown>[] }>({ type: "config/entity_registry/list_for_display" });
        return result.entities.map((e) => ({
          id: String(e.ei ?? e.entity_id),
          device: (e.di ?? e.device_id) as string | undefined,
          area: (e.ai ?? e.area_id) as string | undefined,
          hidden: Boolean(e.hb ?? e.hidden_by) || e.ec !== undefined || Boolean(e.entity_category),
        }));
      } catch {
        const list = await connection.sendMessagePromise<Record<string, unknown>[]>({ type: "config/entity_registry/list" });
        return list.map((e) => ({
          id: String(e.entity_id),
          device: (e.device_id as string | null) ?? undefined,
          area: (e.area_id as string | null) ?? undefined,
          hidden: Boolean(e.hidden_by) || Boolean(e.disabled_by) || Boolean(e.entity_category),
        }));
      }
    };
    const [areas, devices, entities] = await Promise.all([
      connection.sendMessagePromise<{ area_id: string; name: string }[]>({ type: "config/area_registry/list" }),
      connection.sendMessagePromise<{ id: string; area_id?: string | null }[]>({ type: "config/device_registry/list" }),
      entityRegistry(),
    ]);
    const areaName = new Map(areas.map((a) => [a.area_id, a.name]));
    const deviceArea = new Map(devices.map((d) => [d.id, d.area_id ?? undefined]));
    const map: RoomMap = { areaOf: {}, hidden: new Set() };
    for (const e of entities) {
      const area = e.area ?? (e.device ? deviceArea.get(e.device) : undefined);
      const name = area ? areaName.get(area) : undefined;
      if (name) map.areaOf[e.id] = name;
      if (e.hidden) map.hidden.add(e.id);
    }
    return map;
  }

  override async service(
    domain: string,
    service: string,
    data: Record<string, unknown> = {},
    target?: Target,
  ): Promise<Record<string, unknown>> {
    if (!this.connection) return {};
    try {
      const result = (await callService(this.connection, domain, service, data, target, true)) as {
        response?: Record<string, unknown>;
      };
      return result?.response ?? {};
    } catch (error) {
      console.error(`panel: ${domain}.${service} failed`, error);
      return {};
    }
  }

  /** Long-term statistics: 288 rows a day instead of one row per second. */
  private async statistics(entityId: string, hours: number, type: "mean" | "change"): Promise<Point[]> {
    if (!this.connection) return [];
    const end = new Date();
    const start = new Date(end.getTime() - hours * 3_600_000);
    const result = await this.connection.sendMessagePromise<Record<string, Record<string, unknown>[]>>({
      type: "recorder/statistics_during_period",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      statistic_ids: [entityId],
      period: "5minute",
      types: [type],
    });
    const points: Point[] = [];
    for (const row of result?.[entityId] ?? []) {
      const v = Number(row[type]);
      const t = Number(row.start) / 1000; // statistics use milliseconds
      if (Number.isFinite(v) && Number.isFinite(t)) points.push({ t, v });
    }
    return points;
  }

  /** The recorder's raw state history, used when a sensor has no long-term statistics. */
  private async rawHistory(entityId: string, hours: number): Promise<Point[]> {
    if (!this.connection) return [];
    const end = new Date();
    const start = new Date(end.getTime() - hours * 3_600_000);
    const result = await this.connection.sendMessagePromise<Record<string, unknown[]>>({
      type: "history/history_during_period",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      entity_ids: [entityId],
      minimal_response: true,
      no_attributes: true,
      significant_changes_only: false,
    });
    const rows = (result?.[entityId] ?? []) as Record<string, unknown>[];
    const points: Point[] = [];
    for (const row of rows) {
      // Compressed rows: s = state, lu = last updated, lc = last changed (unix seconds).
      const v = parseFloat(String(row.s ?? row.state));
      const raw = row.lu ?? row.lc ?? Date.parse(String(row.last_updated ?? row.last_changed)) / 1000;
      const t = Number(raw);
      if (Number.isFinite(v) && Number.isFinite(t)) points.push({ t, v });
    }
    return points;
  }

  protected override async fetchHistory(entityId: string, hours: number): Promise<Point[]> {
    try {
      const stats = await this.statistics(entityId, hours, "mean");
      if (stats.length >= 2) return stats;
    } catch {
      /* no statistics for this sensor: fall through to raw history */
    }
    return this.rawHistory(entityId, hours);
  }

  protected override async fetchChanges(entityId: string, hours: number): Promise<Point[]> {
    try {
      const stats = await this.statistics(entityId, hours, "change");
      if (stats.length) return stats;
    } catch {
      /* fall through */
    }
    // Fallback: add up the rises between raw samples (a drop means the counter was reset).
    const raw = await this.rawHistory(entityId, hours);
    const out: Point[] = [];
    for (let i = 1; i < raw.length; i++) {
      const delta = raw[i].v - raw[i - 1].v;
      out.push({ t: raw[i].t, v: delta >= 0 ? delta : raw[i].v });
    }
    return out;
  }
}
