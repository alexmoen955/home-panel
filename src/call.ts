// Two-way video calls between the panel and phones.
//
// How a call goes (each arrow is a Home Assistant event, see Signal in ha.ts):
//   caller  -- ring (to everyone, again every few seconds) -->  every other device
//   callee  -- accept -->  caller          (the first device to answer gets the call)
//   caller  -- offer  -->  callee  -- answer -->  caller   (WebRTC session description)
//   both    -- ice    -->  each other      (network addresses, as they are found)
//   either  -- end    -->  the other one; a callee can also send decline
// After that the sound and video go straight between the two devices, or through
// Nabu Casa's TURN relay when they cannot reach each other directly.
import type { Hub, Signal } from "./ha";

export type Role = "panel" | "phone";

export type CallState = "idle" | "outgoing" | "incoming" | "connecting" | "live" | "ended";

/** How often the caller repeats "ring", so a phone that opens the call page late still hears it. */
const RING_EVERY_MS = 3_000;
/** Nobody answered in this time: give up. */
const RING_FOR_MS = 45_000;
/** An incoming call whose ring has not been repeated for this long was given up by the caller. */
const RING_GONE_MS = 10_000;
/** A connection that stays broken this long ends the call. */
const DROP_AFTER_MS = 12_000;
/** How long the "Call ended" screen stays. */
const ENDED_MS = 2_500;

const randomId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** What went wrong when asking for the camera, in words for the screen. */
function mediaProblem(error: unknown): string {
  const name = (error as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Camera and microphone are not allowed for this page";
  if (name === "NotReadableError" || name === "AbortError") return "The camera is in use by another app (Fully Kiosk's motion detection?)";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera or microphone found";
  return "Could not start the camera";
}

export class CallManager {
  /** This device, for the length of this page. */
  readonly id = randomId();
  state: CallState = "idle";
  /** True when this device started the call. */
  outgoing = false;
  callId = "";
  peerName = "";
  /** A short line for the screen: why the call ended, or a camera problem. */
  note = "";
  local: MediaStream | null = null;
  remote: MediaStream | null = null;
  muted = false;
  cameraOff = false;
  /** When the call went live (ms), for the timer. */
  liveSince = 0;

  private peerId = "";
  private pc: RTCPeerConnection | null = null;
  private ice: Promise<RTCIceServer[]> | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  private ringTimer = 0;
  private giveUpTimer = 0;
  private dropTimer = 0;
  private endedTimer = 0;
  private autoAnswer = "";
  private listeners = new Set<() => void>();

  /**
   * `role`: the wall panel or a phone. `name`: how this device introduces itself
   * ("Home panel", or the user's name on a phone).
   */
  constructor(
    private hub: Hub,
    readonly role: Role,
    private name: () => string,
  ) {
    hub.onSignal((signal) => this.receive(signal));
    // Closing the page or the app mid-call should not leave the other side waiting.
    window.addEventListener("pagehide", () => {
      if (this.state !== "idle" && this.state !== "ended") this.hangup();
    });
  }

  /** Redraw when anything changes. Returns a function that stops listening. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  get busy(): boolean {
    return this.state !== "idle" && this.state !== "ended";
  }

  /** Answer this call as soon as its ring arrives (the phone was opened from the call notification). */
  expect(callId: string): void {
    this.autoAnswer = callId;
    if (this.state === "incoming" && this.callId === callId) void this.answer();
  }

  // ---- starting, answering, ending ------------------------------------------------

  /** Ring every other device. Returns the new call's id. */
  start(): string {
    if (this.busy) return this.callId;
    this.reset();
    this.callId = randomId();
    this.outgoing = true;
    this.state = "outgoing";
    this.emit();
    this.ice = this.hub.iceServers();
    void this.openCamera();
    const callee: Role = this.role === "panel" ? "phone" : "panel";
    const ring = () => this.send({ kind: "ring", name: this.name(), callee });
    ring();
    this.ringTimer = window.setInterval(ring, RING_EVERY_MS);
    this.giveUpTimer = window.setTimeout(() => {
      if (this.state !== "outgoing") return;
      this.send({ kind: "end" });
      this.finish("No answer");
    }, RING_FOR_MS);
    return this.callId;
  }

  async answer(): Promise<void> {
    if (this.state !== "incoming") return;
    const callId = this.callId;
    this.autoAnswer = "";
    window.clearTimeout(this.giveUpTimer);
    this.state = "connecting";
    this.emit();
    this.ice = this.hub.iceServers();
    await this.openCamera();
    if (this.callId !== callId || this.state !== "connecting") return; // the caller gave up meanwhile
    await this.createConnection();
    this.send({ kind: "accept", to: this.peerId, name: this.name() });
  }

  decline(): void {
    if (this.state !== "incoming") return;
    this.send({ kind: "decline", to: this.peerId });
    this.finish("");
  }

  /** Hang up, cancel an outgoing call or decline an incoming one: whatever fits the moment. */
  hangup(): void {
    if (this.state === "incoming") return this.decline();
    if (this.state === "outgoing") {
      this.send({ kind: "end" }); // stops the ringing everywhere
      return this.finish("");
    }
    if (this.state === "connecting" || this.state === "live") {
      this.send({ kind: "end", to: this.peerId });
      this.finish("Call ended");
    }
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.local?.getAudioTracks().forEach((track) => (track.enabled = !this.muted));
    this.emit();
  }

  toggleCamera(): void {
    this.cameraOff = !this.cameraOff;
    this.local?.getVideoTracks().forEach((track) => (track.enabled = !this.cameraOff));
    this.emit();
  }

  // ---- messages from other devices --------------------------------------------------

  private receive(s: Signal): void {
    if (s.from === this.id) return; // Home Assistant also hands us our own events
    if (s.to && s.to !== this.id) return;
    const ours = s.call === this.callId;

    switch (s.kind) {
      case "ring":
        if (s.callee && s.callee !== this.role) return; // a phone calling the panel does not ring the other phones
        if (!this.busy) {
          this.reset();
          this.callId = s.call;
          this.peerId = s.from;
          this.peerName = s.name || "Someone";
          this.outgoing = false;
          this.state = "incoming";
          this.emit();
          if (this.autoAnswer === s.call) void this.answer();
        }
        if (this.state === "incoming" && s.call === this.callId) {
          // Every repeat keeps the call alive; silence means the caller gave up.
          window.clearTimeout(this.giveUpTimer);
          this.giveUpTimer = window.setTimeout(() => this.state === "incoming" && this.finish("Missed call"), RING_GONE_MS);
        }
        return;

      case "accept":
        if (!ours) return;
        if (this.outgoing && this.state === "outgoing") {
          this.peerId = s.from;
          this.peerName = s.name || "";
          this.stopRinging();
          this.state = "connecting";
          this.emit();
          void this.call();
        } else if (this.outgoing && s.from !== this.peerId) {
          this.send({ kind: "end", to: s.from }); // someone else answered first
        } else if (!this.outgoing && this.state === "incoming") {
          this.finish("Answered on another device");
        }
        return;

      case "decline":
        if (ours && this.outgoing && this.state === "outgoing") {
          this.send({ kind: "end" });
          this.finish("Declined");
        }
        return;

      case "end":
        if (!ours) return;
        if (this.state === "incoming") this.finish("Missed call");
        else if (s.from === this.peerId && this.busy) this.finish("Call ended");
        return;

      case "offer":
        if (ours && !this.outgoing && s.from === this.peerId && s.sdp) void this.takeOffer(s.sdp);
        return;

      case "answer":
        if (ours && this.outgoing && s.from === this.peerId && s.sdp && this.pc) {
          void this.pc
            .setRemoteDescription({ type: "answer", sdp: s.sdp })
            .then(() => this.flushIce())
            .catch((error) => this.fail("answer", error));
        }
        return;

      case "ice":
        if (!ours || s.from !== this.peerId || !s.candidate) return;
        if (this.pc?.remoteDescription) void this.pc.addIceCandidate(s.candidate).catch(() => {});
        else this.pendingIce.push(s.candidate);
        return;
    }
  }

  private send(part: Omit<Signal, "call" | "from">): void {
    const signal: Signal = { ...part, call: this.callId, from: this.id };
    this.hub.sendSignal(signal).catch((error) => {
      console.error("panel: could not send call message", error);
      if (this.busy) this.finish("Home Assistant did not accept the call (is this user an administrator?)");
    });
  }

  // ---- WebRTC ---------------------------------------------------------------------

  private async openCamera(): Promise<void> {
    if (this.local) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.note = "The camera needs a secure address: open this page through https (your Nabu Casa URL)";
      this.emit();
      return;
    }
    const audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const video: MediaTrackConstraints = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } };
    try {
      this.local = await navigator.mediaDevices.getUserMedia({ audio, video });
    } catch (error) {
      this.note = mediaProblem(error);
      try {
        this.local = await navigator.mediaDevices.getUserMedia({ audio }); // at least talk
      } catch {
        /* no microphone either: this side only watches and listens */
      }
    }
    // The call may have ended while the permission question was open.
    if (!this.busy) return this.stopCamera();
    this.local?.getAudioTracks().forEach((track) => (track.enabled = !this.muted));
    this.local?.getVideoTracks().forEach((track) => (track.enabled = !this.cameraOff));
    this.emit();
  }

  private stopCamera(): void {
    this.local?.getTracks().forEach((track) => track.stop());
    this.local = null;
  }

  private async createConnection(): Promise<RTCPeerConnection> {
    const iceServers = await (this.ice ?? this.hub.iceServers());
    const pc = new RTCPeerConnection({ iceServers });
    this.pc = pc;
    pc.onicecandidate = (event) => {
      if (event.candidate && this.pc === pc) this.send({ kind: "ice", to: this.peerId, candidate: event.candidate.toJSON() });
    };
    pc.ontrack = (event) => {
      if (this.pc !== pc) return;
      const stream = event.streams[0];
      if (stream) this.remote = stream;
      else (this.remote ??= new MediaStream()).addTrack(event.track);
      this.emit();
    };
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      const state = pc.connectionState;
      if (state === "connected") {
        window.clearTimeout(this.dropTimer);
        if (this.state !== "live") {
          this.state = "live";
          this.liveSince = Date.now();
          this.emit();
        }
      } else if (state === "disconnected") {
        // Often comes back by itself (Wi-Fi hiccup); give it a moment.
        window.clearTimeout(this.dropTimer);
        this.dropTimer = window.setTimeout(() => this.busy && this.finish("Connection lost"), DROP_AFTER_MS);
      } else if (state === "failed") {
        this.send({ kind: "end", to: this.peerId });
        this.finish(this.liveSince ? "Connection lost" : "Could not connect");
      }
    };
    return pc;
  }

  /** Caller: the callee answered; send our offer. */
  private async call(): Promise<void> {
    try {
      await this.openCamera();
      const pc = await this.createConnection();
      if (this.local) this.local.getTracks().forEach((track) => pc.addTrack(track, this.local!));
      // Without a camera or microphone we still want to see and hear the other side.
      const kinds = new Set(this.local?.getTracks().map((track) => track.kind));
      for (const kind of ["audio", "video"]) if (!kinds.has(kind)) pc.addTransceiver(kind, { direction: "recvonly" });
      await pc.setLocalDescription(await pc.createOffer());
      this.send({ kind: "offer", to: this.peerId, sdp: pc.localDescription!.sdp });
      this.dropTimer = window.setTimeout(() => this.state === "connecting" && this.finish("Could not connect"), 30_000);
    } catch (error) {
      this.fail("offer", error);
    }
  }

  /** Callee: the caller's offer arrived; answer it. */
  private async takeOffer(sdp: string): Promise<void> {
    const pc = this.pc;
    if (!pc) return;
    try {
      await pc.setRemoteDescription({ type: "offer", sdp });
      // Our tracks go on the transceivers the offer made, so there is one audio and one video line.
      for (const track of this.local?.getTracks() ?? []) {
        const transceiver = pc.getTransceivers().find((t) => t.receiver.track.kind === track.kind && !t.sender.track);
        if (transceiver) {
          await transceiver.sender.replaceTrack(track);
          transceiver.direction = "sendrecv";
          transceiver.sender.setStreams?.(this.local!);
        } else pc.addTrack(track, this.local!);
      }
      await pc.setLocalDescription(await pc.createAnswer());
      this.send({ kind: "answer", to: this.peerId, sdp: pc.localDescription!.sdp });
      this.flushIce();
    } catch (error) {
      this.fail("answer", error);
    }
  }

  private flushIce(): void {
    const list = this.pendingIce;
    this.pendingIce = [];
    for (const candidate of list) void this.pc?.addIceCandidate(candidate).catch(() => {});
  }

  private fail(step: string, error: unknown): void {
    console.error(`panel: call failed at ${step}`, error);
    if (!this.busy) return;
    this.send({ kind: "end", to: this.peerId });
    this.finish("Could not connect");
  }

  // ---- cleaning up ----------------------------------------------------------------

  private stopRinging(): void {
    window.clearInterval(this.ringTimer);
    window.clearTimeout(this.giveUpTimer);
  }

  private reset(): void {
    this.stopRinging();
    window.clearTimeout(this.dropTimer);
    window.clearTimeout(this.endedTimer);
    this.pc?.close();
    this.pc = null;
    this.stopCamera();
    this.remote = null;
    this.pendingIce = [];
    this.peerId = "";
    this.peerName = "";
    this.note = "";
    this.muted = false;
    this.cameraOff = false;
    this.liveSince = 0;
  }

  private finish(note: string): void {
    const keep = this.peerName;
    this.reset();
    this.peerName = keep;
    this.note = note;
    this.state = "ended";
    this.emit();
    this.endedTimer = window.setTimeout(() => {
      if (this.state !== "ended") return;
      this.state = "idle";
      this.note = "";
      this.emit();
    }, note ? ENDED_MS : 0);
  }
}
