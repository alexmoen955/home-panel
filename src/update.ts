// Release updates. The panel on your Home Assistant is a small loader (loader/index.html)
// that runs one pinned release of this app. This file asks GitHub whether a newer release
// exists and, when you tap Update, points the loader at it and reloads. Nothing in Home
// Assistant is written.
import { REPO } from "./config";

export const VERSION = __VERSION__;

// localStorage keys shared with loader/index.html
const PIN = "panelPin"; // the release tag the loader should run
const FAILED = "panelFailed"; // a tag that did not start; the loader fell back to an older copy
const SNOOZE = "panelSnooze"; // { tag, until }: "Later" was pressed for this release

const FIRST_CHECK_MS = 20_000;
const CHECK_EVERY_MS = 10 * 60_000;
/** Waking the panel (touch, movement) checks again when the last check is older than this. */
const STALE_MS = 5 * 60_000;
const SNOOZE_MS = 6 * 3_600_000;

/** Where the loader fetches a release from. Keep in step with loader/index.html. */
export const bundleUrl = (repo: string, tag: string, file: string): string => `https://cdn.jsdelivr.net/gh/${repo}@dist-${tag}/${file}`;

const parse = (tag: string): number[] | null => {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(tag);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};

/** True when release tag `a` is a higher version than `b`. Tags that are not vX.Y.Z never are. */
export function isNewer(a: string, b: string): boolean {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode: the update just will not stick */
  }
}

export type UpdateStatus = "idle" | "checking" | "downloading";

export interface UpdateState {
  /** The loader is running this app and config.json names a GitHub repo. */
  enabled: boolean;
  status: UpdateStatus;
  current: string;
  /** Newest release tag when it is newer than `current`. */
  latest: string | null;
  /** Release notes of `latest`, plain text. */
  notes: string;
  /** Why the last update attempt failed, or a release that did not start. */
  error: string;
  /** Why the last check failed (shown in settings only). */
  checkError: string;
  /** Last successful check, ms since epoch. */
  checkedAt: number;
  /** "Later" was pressed for `latest`. */
  snoozed: boolean;
}

class Updater {
  state: UpdateState = {
    enabled: false,
    status: "idle",
    current: VERSION,
    latest: null,
    notes: "",
    error: "",
    checkError: "",
    checkedAt: 0,
    snoozed: false,
  };
  private listeners = new Set<() => void>();
  private started = false;

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(patch: Partial<UpdateState>): void {
    Object.assign(this.state, patch);
    this.listeners.forEach((listener) => listener());
  }

  /** Call once after the config is loaded. */
  start(): void {
    if (this.started) return;
    this.started = true;
    const enabled = window.__PANEL__ !== undefined && /^[\w.-]+\/[\w.-]+$/.test(REPO);
    this.set({ enabled });
    if (!enabled) return;
    window.setTimeout(() => void this.check(), FIRST_CHECK_MS);
    window.setInterval(() => void this.check(), CHECK_EVERY_MS);
  }

  /** Check now if the last check is a while ago (used when the screensaver ends). */
  checkIfStale(): void {
    if (this.state.enabled && Date.now() - this.state.checkedAt > STALE_MS) void this.check();
  }

  /** Asks GitHub for the newest release. Quiet unless something newer is found. */
  async check(): Promise<void> {
    if (!this.state.enabled || this.state.status !== "idle") return;
    this.set({ status: "checking", checkError: "" });
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15_000);
      const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
        signal: controller.signal,
      }).finally(() => window.clearTimeout(timer));
      if (response.status === 404) {
        // The repository exists but has no release yet.
        this.set({ status: "idle", latest: null, notes: "", checkedAt: Date.now() });
        return;
      }
      if (!response.ok) throw new Error(response.status === 403 ? "GitHub is limiting requests right now" : `GitHub answered ${response.status}`);
      const release = (await response.json()) as { tag_name?: string; body?: string };
      const tag = release.tag_name ?? "";
      const newer = isNewer(tag, this.state.current);
      const snooze = this.readSnooze();
      this.set({
        status: "idle",
        latest: newer ? tag : null,
        notes: newer ? (release.body ?? "").trim().slice(0, 600) : "",
        error: newer && read(FAILED) === tag ? `${tag} did not start on this device, so the panel went back to ${this.state.current}.` : "",
        checkedAt: Date.now(),
        snoozed: newer && snooze?.tag === tag && snooze.until > Date.now(),
      });
    } catch (error) {
      this.set({ status: "idle", checkError: error instanceof Error && error.name !== "AbortError" ? error.message : "GitHub did not answer" });
    }
  }

  /** Downloads the new release once (so a bad connection fails here, not on the wall), then switches to it. */
  async install(): Promise<void> {
    const tag = this.state.latest;
    if (!tag || this.state.status === "downloading") return;
    this.set({ status: "downloading", error: "" });
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 30_000);
      const response = await fetch(bundleUrl(REPO, tag, "app.js"), { signal: controller.signal }).finally(() => window.clearTimeout(timer));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await response.arrayBuffer();
    } catch {
      this.set({ status: "idle", error: `Could not download ${tag}. A new release can take a few minutes to appear; try again in a moment.` });
      return;
    }
    write(PIN, tag);
    write(FAILED, null);
    write(SNOOZE, null);
    location.reload();
  }

  /** Hide the "update available" pill for a while. */
  later(): void {
    const tag = this.state.latest;
    if (!tag) return;
    write(SNOOZE, JSON.stringify({ tag, until: Date.now() + SNOOZE_MS }));
    this.set({ snoozed: true });
  }

  private readSnooze(): { tag: string; until: number } | null {
    try {
      const value = JSON.parse(read(SNOOZE) ?? "null") as { tag?: unknown; until?: unknown } | null;
      return value && typeof value.tag === "string" && typeof value.until === "number" ? { tag: value.tag, until: value.until } : null;
    } catch {
      return null;
    }
  }
}

export const updater = new Updater();
