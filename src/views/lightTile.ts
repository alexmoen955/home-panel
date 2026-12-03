import { LIGHT_LINKS, type Named } from "../config";
import { h, onPress } from "../dom";
import type { Hub } from "../ha";
import { icon } from "../icons";
import { lightColor, luminance, type Ctx, type RGB } from "../ui";

/** Colours, label and brightness bar of one light, shared by the big tile and the small chip. */
function paint(hub: Hub, entity: string, el: HTMLElement, sub: HTMLElement, bar: HTMLElement, extraOn = false): void {
  const loading = Object.keys(hub.entities).length === 0;
  const light = hub.entities[entity];
  bar.style.width = "0";
  if (loading) {
    el.dataset.state = "unavailable";
    sub.textContent = "";
  } else if (!light) {
    el.dataset.state = "missing";
    sub.textContent = "Not found";
  } else if (light.state === "unavailable") {
    el.dataset.state = "unavailable";
    sub.textContent = "Unavailable";
  } else if (light.state === "on") {
    const brightness = typeof light.attributes.brightness === "number" ? light.attributes.brightness / 255 : null;
    const rgb = lightColor(light);
    const alpha = 0.34 + 0.5 * (brightness ?? 1);
    el.dataset.state = "on";
    el.dataset.tone = luminance(rgb.map((c) => c * alpha + 24 * (1 - alpha)) as RGB) > 0.2 ? "dark" : "light";
    el.style.setProperty("--c", rgb.join(" "));
    el.style.setProperty("--a", alpha.toFixed(2));
    sub.textContent = brightness === null ? "On" : `${Math.round(brightness * 100)}%`;
    bar.style.width = `${Math.round((brightness ?? 1) * 100)}%`;
  } else if (extraOn) {
    // The light itself is off but a lamp that belongs to it is still on: say so, in a neutral glow.
    el.dataset.state = "on";
    el.dataset.tone = "dark";
    el.style.setProperty("--c", "255 214 150");
    el.style.setProperty("--a", "0.5");
    sub.textContent = "Lamps on";
    bar.style.width = "0";
  } else {
    el.dataset.state = "off";
    sub.textContent = "Off";
  }
}

/** One light: tap toggles, hold opens the brightness sheet. Glows in the lamp's own colour. */
export function createLightTile(ctx: Ctx, cfg: Named) {
  const { hub } = ctx;
  const links = LIGHT_LINKS[cfg.entity] ?? [];
  const sub = h("span", { class: "t-sub" });
  const bar = h("i", {});
  // No name in config.json: use the one Home Assistant knows.
  const shown = (): string => cfg.name || String(hub.entities[cfg.entity]?.attributes.friendly_name ?? cfg.entity).trim();
  const nameEl = h("span", { class: "t-name" }, cfg.name);
  const el = h(
    "button",
    { class: "tile light", type: "button", "aria-label": cfg.name || cfg.entity },
    h("span", { class: "t-ico" }, icon("bulb")),
    h("span", { class: "t-txt" }, nameEl, sub),
    h("span", { class: "t-bar" }, bar),
  );
  const extraOn = (): boolean => links.some((id) => hub.entities[id]?.state === "on");
  onPress(
    el,
    () => {
      // A light with linked lamps (the living room and its decoration): when anything of it is on,
      // one tap switches all of it off. Only an all-off tile switches on again, and only the light itself.
      if (links.length > 0 && (hub.entities[cfg.entity]?.state === "on" || extraOn())) {
        void hub.call("light", "turn_off", cfg.entity);
        for (const id of links) void hub.call(id.split(".")[0], "turn_off", id);
      } else {
        void hub.call("light", "toggle", cfg.entity);
      }
    },
    () => ctx.openSheet({ entity: cfg.entity, name: shown() }),
  );

  return {
    el,
    update: () => {
      nameEl.textContent = shown();
      paint(hub, cfg.entity, el, sub, bar, extraOn());
    },
  };
}

/** A small light for the room lists: icon, name and brightness on one line. */
export function createLightChip(ctx: Ctx, cfg: Named, shown: string) {
  const { hub } = ctx;
  const sub = h("span", { class: "cl-sub" });
  const bar = h("i", {});
  const el = h(
    "button",
    { class: "lchip", type: "button", "aria-label": cfg.name },
    h("span", { class: "cl-ico" }, icon("bulb")),
    h("span", { class: "cl-txt" }, h("span", { class: "cl-name" }, shown), sub),
    h("span", { class: "cl-bar" }, bar),
  );
  onPress(
    el,
    () => void hub.call("light", "toggle", cfg.entity),
    () => ctx.openSheet(cfg),
  );
  return { el, update: () => paint(hub, cfg.entity, el, sub, bar) };
}
