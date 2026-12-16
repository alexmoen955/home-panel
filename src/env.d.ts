/// <reference types="vite/client" />

declare const __BUILD__: string;
/** The release tag this bundle was built for ("v1.2.3"), or "dev" on a developer machine. */
declare const __VERSION__: string;

/**
 * Set by the loader (loader/index.html) before the app starts. It is missing when the
 * app is opened straight from dist/ or the dev server, and updates are then off.
 */
interface Window {
  __PANEL__?: {
    /** Where this copy of the app came from: a release tag, or "local" for the bundled copy. */
    source: string;
    /** config.json as the loader already fetched it. */
    config?: unknown;
    /** The app calls this once its first screen is drawn; the loader waits for it. */
    ok: () => void;
  };
  /** Fully Kiosk Browser's JavaScript interface (Plus, and switched on in its settings). */
  fully?: {
    bind?: (event: string, code: string) => void;
    getSensorValue?: (type: number) => number;
    turnScreenOn?: () => void;
  };
  __panelMotion?: () => void;
}
