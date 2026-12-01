type Child = Node | string | null | undefined | false;

/** Tiny element builder: h("div", { class: "x", onclick: fn }, child, "text") */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") el.className = String(value);
      else if (key.startsWith("on") && typeof value === "function") {
        el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
      } else el.setAttribute(key, value === true ? "" : String(value));
    }
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) el.append(child);
  }
  return el;
}

/**
 * Tap and long-press on one element. A long press fires `hold` and swallows the
 * tap, so a held tile never also toggles.
 */
export function onPress(el: HTMLElement, tap: () => void, hold?: () => void, ms = 450): void {
  let timer = 0;
  let held = false;
  let down = false;
  const clear = () => {
    window.clearTimeout(timer);
    timer = 0;
  };
  el.addEventListener("pointerdown", () => {
    down = true;
    held = false;
    if (hold) {
      timer = window.setTimeout(() => {
        held = true;
        hold();
      }, ms);
    }
  });
  el.addEventListener("pointerup", () => {
    if (!down) return;
    down = false;
    clear();
    if (!held) tap();
  });
  for (const type of ["pointerleave", "pointercancel"]) {
    el.addEventListener(type, () => {
      down = false;
      clear();
    });
  }
  el.addEventListener("contextmenu", (event) => event.preventDefault());
  el.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      tap();
    }
  });
}
