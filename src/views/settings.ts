import { PRESETS, applyBackground, swatchCss } from "../backgrounds";
import { SECTIONS, isVisible } from "../config";
import { h, onPress } from "../dom";
import type { Hub } from "../ha";
import type { Dimmer, LuxSource } from "../dimmer";
import { AUTODIM_CHOICES, MODES, SAVER_CHOICES, isNight, prefs, savePrefs, toggleHidden, type Background, type Mode } from "../prefs";
import type { Screensaver } from "../screensaver";
import type { View } from "../ui";
import { updater, VERSION } from "../update";

/** What the settings page needs to tell about the things that run above every page. */
export interface Extras {
  saver: Screensaver;
  dimmer: Dimmer;
}

const SOURCE_NAME: Record<LuxSource, string> = { sensor: "Home Assistant sensor", fully: "phone sensor", mock: "test value", "": "" };

export function createSettings(hub: Hub, close: () => void, extras?: Extras): View {
  // Which of the two wallpapers is being edited; starts with the one on screen now.
  let editing: "day" | "night" = isNight(hub.entities["sun.sun"]?.state) ? "night" : "day";
  const bg = (): Background => prefs[editing];

  function preview(): void {
    applyBackground(bg(), editing === "night", prefs.dim);
    el.dataset.night = editing === "night" ? "1" : "";
  }
  function change(apply: () => void): void {
    apply();
    savePrefs();
    renderLook();
    preview();
  }

  const chip = (label: string, on: boolean, onTap: () => void) => {
    const button = h("button", { class: on ? "chip on" : "chip", type: "button", "aria-pressed": String(on) }, label);
    onPress(button, onTap);
    return button;
  };

  // ---- look: mode, background, dimming -------------------------------------------
  const look = h("div", { class: "tile s-look" });

  function renderLook(): void {
    const modeRow = h(
      "div",
      { class: "s-line" },
      h("span", { class: "s-label" }, "Mode"),
      h("div", { class: "chips" }, ...MODES.map((m) => chip(m.label, prefs.mode === m.id, () => change(() => (prefs.mode = m.id as Mode))))),
    );

    const forRow = h(
      "div",
      { class: "s-line" },
      h("span", { class: "s-label" }, "Background"),
      h(
        "div",
        { class: "chips" },
        chip("Day", editing === "day", () => change(() => (editing = "day"))),
        chip("Night", editing === "night", () => change(() => (editing = "night"))),
      ),
    );

    const swatches = h(
      "div",
      { class: "swatches" },
      ...PRESETS.map((preset) => {
        const sample: Background = { ...bg(), preset: preset.id };
        const button = h("button", {
          class: bg().preset === preset.id ? "swatch on" : "swatch",
          type: "button",
          "aria-label": preset.name,
          "aria-pressed": String(bg().preset === preset.id),
          title: preset.name,
        });
        button.style.background = swatchCss(sample);
        if (preset.id === "custom") button.textContent = "+";
        onPress(button, () => change(() => (bg().preset = preset.id)));
        return button;
      }),
    );

    const rows: HTMLElement[] = [modeRow, forRow, swatches];

    if (bg().preset === "custom") {
      const hue = h("input", { class: "slider hue", type: "range", min: "0", max: "359", step: "1", value: String(bg().hue), "aria-label": "Hue" });
      hue.addEventListener("input", () => {
        bg().hue = Number(hue.value);
        savePrefs();
        preview();
      });
      rows.push(
        h(
          "div",
          { class: "s-line" },
          h("span", { class: "s-label" }, "Colour"),
          hue,
          chip("Solid", bg().solid, () => change(() => (bg().solid = !bg().solid))),
        ),
      );
    }

    if (editing === "night") {
      const dim = h("input", { class: "slider", type: "range", min: "0", max: "90", step: "5", value: String(prefs.dim), "aria-label": "Night dimming" });
      const paint = () => dim.style.setProperty("--p", `${(Number(dim.value) / 90) * 100}%`);
      paint();
      dim.addEventListener("input", () => {
        prefs.dim = Number(dim.value);
        savePrefs();
        paint();
        preview();
      });
      rows.push(h("div", { class: "s-line" }, h("span", { class: "s-label" }, "Dimming"), dim));
    }

    rows.push(
      h(
        "div",
        { class: "s-line" },
        h("span", { class: "s-label" }, "Screensaver"),
        h("div", { class: "chips" }, ...SAVER_CHOICES.map(([minutes, label]) => chip(label, prefs.saver === minutes, () => change(() => (prefs.saver = minutes))))),
      ),
      h(
        "div",
        { class: "s-line" },
        h("span", { class: "s-label" }, "Fun figures"),
        h("div", { class: "chips" }, chip("On", prefs.fun, () => change(() => (prefs.fun = true))), chip("Off", !prefs.fun, () => change(() => (prefs.fun = false)))),
      ),
      h(
        "div",
        { class: "s-line" },
        h("span", { class: "s-label" }, "Auto dim"),
        h("div", { class: "chips" }, ...AUTODIM_CHOICES.map(([level, label]) => chip(label, prefs.autoDim === level, () => change(() => { prefs.autoDim = level; extras?.dimmer.update(); })))),
      ),
    );

    const note = h("p", { class: "s-hint" }, prefs.mode === "auto" ? "Auto: day and night follow the sun." : `Fixed on ${prefs.mode} mode.`);
    look.replaceChildren(...rows, note, sensorNote);
    renderSensors();
  }

  // What the screensaver wakes on and what the light sensor says: handy when something does not respond.
  const sensorNote = h("p", { class: "s-hint" });
  function renderSensors(): void {
    if (!extras) return;
    const { sensors, fully } = extras.saver.sources;
    const wake = ["touch", sensors > 0 ? `${sensors} motion sensor${sensors > 1 ? "s" : ""}` : "", fully ? "Fully camera" : ""].filter(Boolean).join(", ");
    const { source, lux, brightness } = extras.dimmer.status;
    const light =
      lux === null
        ? "No light sensor found (see README)."
        : `${lux < 10 ? lux.toFixed(1) : Math.round(lux)} lx from ${SOURCE_NAME[source]}, screen at ${Math.round(brightness * 100)}%.`;
    sensorNote.textContent = `Wakes on ${wake}. ${light}`;
  }

  // ---- what to show -----------------------------------------------------------------
  const switches = SECTIONS.map((section) => {
    const knob = h("span", { class: "knob" });
    const toggle = h("button", { class: "switch", type: "button", role: "switch", "aria-label": section.label }, knob);
    const row = h("div", { class: "tile s-row" }, h("div", { class: "s-text" }, h("span", { class: "s-name" }, section.label), h("span", { class: "s-note" }, section.hint)), toggle);
    onPress(toggle, () => {
      toggleHidden(section.id);
      update();
    });
    return { section, toggle, row };
  });

  const state = h("span", {});
  const done = h("button", { class: "btn", type: "button" }, "Done");
  onPress(done, close);
  const reload = h("button", { class: "btn quiet", type: "button" }, "Reload panel");
  onPress(reload, () => location.reload());

  // Updates: check GitHub on demand, or install what the pill on the Home tab announced.
  const versionNote = h("span", {});
  const updateButton = h("button", { class: "btn quiet", type: "button" });
  onPress(updateButton, () => {
    if (updater.state.latest) void updater.install();
    else void updater.check();
  });
  function renderUpdate(): void {
    const u = updater.state;
    updateButton.hidden = !u.enabled;
    updateButton.textContent = u.status === "downloading" ? "Downloading…" : u.status === "checking" ? "Checking…" : u.latest ? `Update to ${u.latest}` : "Check for updates";
    updateButton.classList.toggle("primary", Boolean(u.latest));
    const detail = u.error || u.checkError || (!u.enabled ? "updates off" : u.latest ? "" : u.checkedAt ? "up to date" : "");
    versionNote.textContent = ` · ${VERSION}${detail ? ` · ${detail}` : ""}`;
  }
  const stopWatching = updater.subscribe(() => {
    if (!el.isConnected) stopWatching();
    else renderUpdate();
  });

  const el = h(
    "div",
    { class: "app settings" },
    h("div", { class: "wall" }),
    h(
      "div",
      { class: "s-wrap" },
      h("header", { class: "s-head" }, h("h1", { class: "s-title" }, "Panel settings"), done),
      h("div", { class: "s-body" }, look, h("div", { class: "s-list" }, ...switches.map((s) => s.row))),
      h("footer", { class: "s-foot" }, h("span", {}, state, versionNote, " · saved on this device"), h("div", { class: "s-actions" }, updateButton, reload)),
    ),
  );

  renderLook();
  renderUpdate();
  preview();
  const sensorTimer = window.setInterval(() => (el.isConnected ? renderSensors() : window.clearInterval(sensorTimer)), 2_000);

  function update(): void {
    for (const { section, toggle } of switches) toggle.setAttribute("aria-checked", String(isVisible(section.id)));
    state.textContent = hub.status === "online" ? "Connected to Home Assistant" : hub.status === "connecting" ? "Connecting…" : "Offline";
  }

  return { el, update };
}
