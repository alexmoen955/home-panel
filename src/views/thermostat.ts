import type { Named } from "../config";
import { h, onPress } from "../dom";
import type { Hub } from "../ha";
import { icon } from "../icons";
import { fmt } from "../ui";

const MODE_LABEL: Record<string, string> = {
  off: "Off",
  heat: "Heat",
  cool: "Cool",
  dry: "Dry",
  fan_only: "Fan",
  heat_cool: "Auto",
  auto: "Auto",
};

const ACTION_LABEL: Record<string, string> = {
  heating: "Heating",
  cooling: "Cooling",
  idle: "Idle",
  drying: "Drying",
  fan: "Fan",
  off: "Off",
};

/**
 * Thermostat card: big target number with chevrons. `wide` is the Climate tab card
 * (with mode chips), the default is the tall Home tile.
 */
export function createThermostat(hub: Hub, cfg: Named, wide = false) {
  let pending: number | null = null;
  let sendTimer = 0;
  let settleTimer = 0;

  const status = h("span", { class: "th-status" });
  const power = h("button", { class: "round", type: "button", "aria-label": `${cfg.name} power` }, icon("power"));
  const num = h("span", { class: "th-num" });
  const down = h("button", { class: "round big", type: "button", "aria-label": "Lower" }, icon("down"));
  const up = h("button", { class: "round big", type: "button", "aria-label": "Raise" }, icon("up"));
  const foot = h("span", { class: "th-foot" });
  const chips = h("div", { class: "chips" });

  const el = h(
    "div",
    { class: wide ? "tile thermo wide" : "tile thermo" },
    h("div", { class: "th-head" }, h("span", { class: "th-name" }, cfg.name), status, power),
    h("div", { class: "th-body" }, down, num, up),
    foot,
    wide ? chips : null,
  );

  const entity = () => hub.entities[cfg.entity];

  onPress(power, () => {
    const e = entity();
    if (!e || e.state === "unavailable") return;
    void hub.call("climate", e.state === "off" ? "turn_on" : "turn_off", cfg.entity);
  });

  function nudge(direction: 1 | -1): void {
    const e = entity();
    if (!e || e.state === "off" || e.state === "unavailable") return;
    const step = Number(e.attributes.target_temp_step) || 1;
    const min = typeof e.attributes.min_temp === "number" ? e.attributes.min_temp : 5;
    const max = typeof e.attributes.max_temp === "number" ? e.attributes.max_temp : 30;
    const base = pending ?? (typeof e.attributes.temperature === "number" ? e.attributes.temperature : 20);
    pending = Math.min(max, Math.max(min, base + direction * step));
    update();
    window.clearTimeout(sendTimer);
    sendTimer = window.setTimeout(() => {
      if (pending !== null) void hub.call("climate", "set_temperature", cfg.entity, { temperature: pending });
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        pending = null;
        update();
      }, 2000);
    }, 450);
  }
  onPress(up, () => nudge(1));
  onPress(down, () => nudge(-1));

  function renderChips(modes: string[], current: string): void {
    chips.replaceChildren(
      ...modes.map((mode) => {
        const chip = h("button", { class: mode === current ? "chip on" : "chip", type: "button" }, MODE_LABEL[mode] ?? mode);
        onPress(chip, () => void hub.call("climate", "set_hvac_mode", cfg.entity, { hvac_mode: mode }));
        return chip;
      }),
    );
  }

  function update(): void {
    const e = entity();
    if (!e || e.state === "unavailable") {
      el.dataset.state = e ? "unavailable" : "missing";
      num.textContent = "–";
      status.textContent = e ? "Unavailable" : "Not found";
      foot.textContent = "";
      chips.replaceChildren();
      return;
    }
    const off = e.state === "off";
    const target = pending ?? (typeof e.attributes.temperature === "number" ? e.attributes.temperature : null);
    const now = typeof e.attributes.current_temperature === "number" ? e.attributes.current_temperature : null;
    const action = String(e.attributes.hvac_action ?? "");
    el.dataset.state = off ? "off" : action === "heating" ? "heating" : "on";
    num.textContent = off ? "Off" : target === null ? "–" : `${fmt(target, target % 1 ? 1 : 0)}°`;
    num.dataset.off = off ? "1" : "";
    status.textContent = off ? "" : ACTION_LABEL[action] ?? (MODE_LABEL[e.state] ?? e.state);
    const nowText = now === null ? "" : `Now ${fmt(now, now % 1 ? 1 : 0)}°${wide && e.attributes.fan_mode ? ` · Fan ${e.attributes.fan_mode}` : ""}`;
    // The narrow Home tile has no room beside the name, so the status joins the foot line.
    foot.textContent = wide ? nowText : [status.textContent, nowText].filter(Boolean).join(" · ");
    down.disabled = off;
    up.disabled = off;
    power.dataset.on = off ? "" : "1";
    if (wide) renderChips((e.attributes.hvac_modes as string[]) ?? [], e.state);
  }

  return { el, update };
}
