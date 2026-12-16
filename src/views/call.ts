// What a call looks like: one full-screen layer above everything else (screensaver and
// dimming included), on the panel and on the phone's call page alike.
import type { CallManager } from "../call";
import { CALL } from "../config";
import { h, onPress } from "../dom";
import type { Hub } from "../ha";
import { icon } from "../icons";
import { pad2, type View } from "../ui";

// ---- ringing --------------------------------------------------------------------

/**
 * Ring tones made with Web Audio, so there is no sound file to load. Browsers only allow
 * sound after the page has been touched once; a wall panel is touched all day, and Fully
 * Kiosk can allow it outright ("Autoplay audio").
 */
function createRinger(): { play: (kind: "in" | "out") => void; stop: () => void } {
  let ctx: AudioContext | null = null;
  let timer = 0;
  let playing: "" | "in" | "out" = "";

  const unlock = () => {
    try {
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") void ctx.resume();
    } catch {
      /* no Web Audio: calls are silent but still work */
    }
  };
  window.addEventListener("pointerdown", unlock, true);

  function tone(freq: number, at: number, length: number, volume: number): void {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = "sine";
    const t = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.setValueAtTime(volume, t + length - 0.04);
    gain.gain.linearRampToValueAtTime(0, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  function once(kind: "in" | "out"): void {
    unlock();
    if (kind === "in") {
      // Two rising chimes, twice: clear from across the room without being harsh.
      [0, 0.5].forEach((at) => {
        tone(660, at, 0.18, 0.28);
        tone(880, at + 0.2, 0.24, 0.28);
      });
    } else {
      tone(425, 0, 1, 0.08); // European ring-back tone, quietly
    }
  }

  return {
    play(kind) {
      if (playing === kind) return;
      window.clearInterval(timer);
      playing = kind;
      once(kind);
      timer = window.setInterval(() => once(kind), kind === "in" ? 2_200 : 4_000);
    },
    stop() {
      playing = "";
      window.clearInterval(timer);
    },
  };
}

// ---- the call layer -------------------------------------------------------------

export interface CallScreen extends View {
  /** True while the layer is showing. */
  readonly open: boolean;
}

/** `outgoingTo`: what to show while this device is calling ("your phones", "Home panel"). */
export function createCallScreen(calls: CallManager, outgoingTo: string): CallScreen {
  const remote = h("video", { class: "call-remote", autoplay: true, playsinline: true });
  const self = h("video", { class: "call-self", autoplay: true, playsinline: true });
  self.muted = true; // never play our own microphone back
  const name = h("div", { class: "call-name" });
  const status = h("div", { class: "call-status" });
  const note = h("div", { class: "call-note" });
  const info = h("div", { class: "call-info" }, name, status, note);

  const button = (cls: string, iconName: string, label: string, action: () => void) => {
    const el = h("button", { class: `call-btn ${cls}`, type: "button", "aria-label": label }, icon(iconName), h("span", {}, label));
    onPress(el, action);
    return el;
  };
  const answer = button("go", "phone", "Answer", () => void calls.answer());
  const decline = button("stop", "hangup", "Decline", () => calls.decline());
  const mute = button("", "mic", "Mute", () => calls.toggleMute());
  const camera = button("", "cam", "Camera", () => calls.toggleCamera());
  const hangup = button("stop", "hangup", "Hang up", () => calls.hangup());
  const cancel = button("stop", "hangup", "Cancel", () => calls.hangup());
  const actions = h("div", { class: "call-actions" });

  const el = h("div", { class: "call", role: "dialog", "aria-label": "Video call" }, remote, self, info, actions);
  el.hidden = true;

  const ringer = createRinger();
  let shownLocal: MediaStream | null = null;
  let shownRemote: MediaStream | null = null;

  function attach(video: HTMLVideoElement, stream: MediaStream | null, shown: MediaStream | null): MediaStream | null {
    if (stream === shown) return shown;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => {}); // the tap on Answer or Call allows sound
    return stream;
  }

  function setIcon(btn: HTMLElement, iconName: string, label: string): void {
    btn.replaceChildren(icon(iconName), h("span", {}, label));
    btn.setAttribute("aria-label", label);
  }

  function update(): void {
    const s = calls.state;
    el.hidden = s === "idle";
    el.dataset.state = s;
    if (s === "idle") {
      ringer.stop();
      shownLocal = attach(self, null, shownLocal);
      shownRemote = attach(remote, null, shownRemote);
      return;
    }
    if (s === "incoming") ringer.play("in");
    else if (s === "outgoing") ringer.play("out");
    else ringer.stop();

    shownLocal = attach(self, calls.local, shownLocal);
    shownRemote = attach(remote, calls.remote, shownRemote);
    el.dataset.remote = calls.remote ? "1" : "";
    el.dataset.self = calls.local?.getVideoTracks().length && !calls.cameraOff ? "1" : "";

    const who = calls.peerName;
    if (s === "incoming") {
      name.textContent = who;
      status.textContent = "is calling…";
    } else if (s === "outgoing") {
      name.textContent = outgoingTo;
      status.textContent = "Calling…";
    } else if (s === "connecting") {
      name.textContent = who;
      status.textContent = "Connecting…";
    } else if (s === "live") {
      name.textContent = who;
      const secs = Math.floor((Date.now() - calls.liveSince) / 1000);
      status.textContent = `${Math.floor(secs / 60)}:${pad2(secs % 60)}`;
    } else {
      name.textContent = who;
      status.textContent = "";
    }
    note.textContent = calls.note;
    note.hidden = !calls.note;

    setIcon(mute, calls.muted ? "micOff" : "mic", calls.muted ? "Unmute" : "Mute");
    mute.dataset.off = calls.muted ? "1" : "";
    setIcon(camera, calls.cameraOff ? "camOff" : "cam", calls.cameraOff ? "Camera on" : "Camera off");
    camera.dataset.off = calls.cameraOff ? "1" : "";
    camera.hidden = !calls.local?.getVideoTracks().length;
    mute.hidden = !calls.local?.getAudioTracks().length;

    const buttons =
      s === "incoming" ? [decline, answer] : s === "outgoing" ? [cancel] : s === "connecting" || s === "live" ? [mute, camera, hangup] : [];
    if (actions.childElementCount !== buttons.length || buttons.some((b, i) => actions.children[i] !== b)) actions.replaceChildren(...buttons);
  }

  calls.subscribe(update);
  window.setInterval(() => calls.state === "live" && update(), 1_000); // the call timer

  return {
    el,
    update,
    get open() {
      return !el.hidden;
    },
  };
}

// ---- the phone's call page (index.html?call) ----------------------------------------

/** A page for phones: one button that calls the panel, and the call layer above it. */
export function createCallPage(hub: Hub, calls: CallManager): View {
  const target = CALL.name;
  const screen = createCallScreen(calls, target);
  const callButton = h("button", { class: "cp-call", type: "button", "aria-label": `Call ${target}` }, icon("cam"));
  onPress(callButton, () => calls.start());
  const status = h("div", { class: "cp-status" });
  const warning = h("div", { class: "cp-warn" });
  const el = h(
    "div",
    { class: "call-page-wrap" },
    h("div", { class: "wall" }),
    h("div", { class: "cp-body" }, h("div", { class: "cp-title" }, target), callButton, h("div", { class: "cp-label" }, `Video call ${target}`), status, warning),
    screen.el,
  );

  function update(): void {
    status.textContent =
      hub.status === "online" ? "Waiting for calls from the panel" : hub.status === "connecting" ? "Connecting to Home Assistant…" : "Home Assistant is out of reach, retrying…";
    callButton.disabled = hub.status !== "online";
    warning.textContent = window.isSecureContext
      ? ""
      : "This address is not https, so the browser keeps the camera and microphone off. Open this page through your Nabu Casa URL.";
    warning.hidden = !warning.textContent;
    screen.update();
  }

  return { el, update };
}
