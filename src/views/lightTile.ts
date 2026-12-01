import type { Named } from "../config";
import { h, onPress } from "../dom";
import { icon } from "../icons";
import { lightColor, luminance, type Ctx, type RGB } from "../ui";

/** One light: tap toggles, hold opens the brightness sheet. Glows in the lamp's own colour. */
export function createLightTile(ctx: Ctx, cfg: Named) {
  const { hub } = ctx;
  const sub = h("span", { class: "t-sub" });
  const bar = h("i", {});
  const el = h(
    "button",
    { class: "tile light", type: "button", "aria-label": cfg.name },
    h("span", { class: "t-ico" }, icon("bulb")),
    h("span", { class: "t-txt" }, h("span", { class: "t-name" }, cfg.name), sub),
    h("span", { class: "t-bar" }, bar),
  );
  onPress(
    el,
    () => void hub.call("light", "toggle", cfg.entity),
    () => ctx.openSheet(cfg),
  );

  function update(): void {
    const loading = Object.keys(hub.entities).length === 0;
    const light = hub.entities[cfg.entity];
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
    } else {
      el.dataset.state = "off";
      sub.textContent = "Off";
    }
  }

  return { el, update };
}
