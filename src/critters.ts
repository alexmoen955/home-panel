// Little figures that wander across the panel now and then, chosen by the time of year
// and the time of day. Pure decoration: they never take touches and stay away from the
// screensaver and from open sheets. Switch them off under Settings > Fun figures.

export type Kind =
  | "sleigh"
  | "penguin"
  | "bird"
  | "butterfly"
  | "bee"
  | "leaf"
  | "hedgehog"
  | "star"
  | "bat"
  | "fireworks"
  | "balloon";

export const KINDS: Kind[] = ["sleigh", "penguin", "bird", "butterfly", "bee", "leaf", "hedgehog", "star", "bat", "fireworks", "balloon"];

// ---- the drawings ----------------------------------------------------------------
// Small flat SVGs, drawn for this panel. `class="wing"` parts flap, `class="leg"` parts walk.

const SVG: Record<Kind, { w: number; h: number; svg: string }> = {
  sleigh: {
    w: 150,
    h: 64,
    svg: `<svg viewBox="0 0 150 64" xmlns="http://www.w3.org/2000/svg">
      <g fill="none" stroke="#ffe7a3" stroke-width="1.6" stroke-linecap="round" opacity=".8"><path d="M2 40h14M0 46h20M6 52h12"/></g>
      <g class="bob">
        <path d="M70 31 94 33" stroke="#c89a3c" stroke-width="2" fill="none"/>
        <path d="M30 22l-4-9M30 22l5-8M26 13l-4-2M35 14l3-3" stroke="#6b4426" stroke-width="2" stroke-linecap="round" fill="none"/>
        <ellipse cx="46" cy="36" rx="22" ry="9" fill="#8a5a33"/>
        <path d="M24 30q-3-8 4-10 6 0 7 8z" fill="#8a5a33"/>
        <circle cx="27" cy="23" r="1.4" fill="#2a1810"/><circle cx="21" cy="27" r="2.2" fill="#2a1810"/>
        <g class="leg" stroke="#6b4426" stroke-width="3" stroke-linecap="round"><path d="M32 43l-6 8M40 44l-3 9M56 44l5 8M63 42l7 7"/></g>
        <path d="M92 18h38q4 0 4 5v9q0 8-8 8H98q-8 0-8-8z" fill="#d6403f"/>
        <path d="M90 41q-2 8 8 9h34" stroke="#ffd36b" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M100 50v-8M122 50v-8" stroke="#ffd36b" stroke-width="2.4"/>
        <circle cx="116" cy="15" r="6" fill="#ffd9b8"/>
        <path d="M110 14q6-9 12-1l-1 3h-10z" fill="#d6403f"/><circle cx="123" cy="9" r="2.4" fill="#fff"/>
        <path d="M110 18q6 8 12 0z" fill="#fff"/>
      </g>
    </svg>`,
  },
  penguin: {
    w: 40,
    h: 52,
    svg: `<svg viewBox="0 0 40 52" xmlns="http://www.w3.org/2000/svg">
      <g class="waddle">
        <ellipse cx="20" cy="27" rx="13" ry="20" fill="#26303f"/>
        <ellipse cx="22" cy="31" rx="8.5" ry="14" fill="#f4f7fb"/>
        <circle cx="22" cy="15" r="1.7" fill="#111"/><circle cx="29" cy="15" r="1.7" fill="#111"/>
        <path d="M23 19l7 2-7 3z" fill="#ffb02e"/>
        <path d="M8 26q-6 8-2 14q5-4 6-12z" fill="#1d2532"/>
        <g class="leg" fill="#ffb02e"><ellipse cx="15" cy="47" rx="6" ry="2.6"/><ellipse cx="27" cy="47" rx="6" ry="2.6"/></g>
      </g>
    </svg>`,
  },
  bird: {
    w: 54,
    h: 30,
    svg: `<svg viewBox="0 0 54 30" xmlns="http://www.w3.org/2000/svg">
      <g class="bob">
        <ellipse cx="25" cy="18" rx="12" ry="6.5" fill="#5b8def"/>
        <circle cx="38" cy="15" r="5.4" fill="#5b8def"/><path d="M42 14l7 2-7 2z" fill="#ffb02e"/><circle cx="39.5" cy="13.6" r="1.2" fill="#fff"/><circle cx="39.8" cy="13.6" r=".6" fill="#111"/>
        <path d="M13 17l-10 3 11 2z" fill="#4472d6"/>
        <path class="wing" d="M20 16q4-14 15-13-4 5-6 13z" fill="#7ea6ff"/>
      </g>
    </svg>`,
  },
  butterfly: {
    w: 46,
    h: 38,
    svg: `<svg viewBox="0 0 46 38" xmlns="http://www.w3.org/2000/svg">
      <g class="bob">
        <path d="M23 12l-4-8M23 12l5-7" stroke="#443" stroke-width="1.2" stroke-linecap="round"/>
        <g class="wing"><path d="M23 18Q6 0 3 12q-1 9 20 8z" fill="#ff9ac4"/><path d="M23 20Q9 24 12 33q8 4 11-8z" fill="#ffc46b"/>
        <path d="M23 18Q40 0 43 12q1 9-20 8z" fill="#ff9ac4"/><path d="M23 20Q37 24 34 33q-8 4-11-8z" fill="#ffc46b"/></g>
        <rect x="21.4" y="10" width="3.2" height="20" rx="1.6" fill="#4a3a40"/>
      </g>
    </svg>`,
  },
  bee: {
    w: 44,
    h: 34,
    svg: `<svg viewBox="0 0 44 34" xmlns="http://www.w3.org/2000/svg">
      <g class="bob">
        <ellipse class="wing" cx="19" cy="9" rx="8" ry="5" fill="#dff1ff" opacity=".85"/>
        <ellipse cx="22" cy="20" rx="14" ry="9" fill="#ffc933"/>
        <path d="M17 12q-3 8 0 16M24 11q-3 9 0 18" stroke="#2b2118" stroke-width="3.4" fill="none"/>
        <circle cx="34" cy="19" r="6" fill="#2b2118"/><circle cx="36" cy="17.6" r="1.4" fill="#fff"/>
        <path d="M8 20l-6 1" stroke="#2b2118" stroke-width="2.4" stroke-linecap="round"/>
      </g>
    </svg>`,
  },
  leaf: {
    w: 30,
    h: 30,
    svg: `<svg viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg">
      <g class="spin"><path d="M4 26Q2 6 26 4q2 22-22 22z" fill="#e8892b"/><path d="M4 26L20 10" stroke="#a8561a" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>
    </svg>`,
  },
  hedgehog: {
    w: 60,
    h: 38,
    svg: `<svg viewBox="0 0 60 38" xmlns="http://www.w3.org/2000/svg">
      <g class="waddle">
        <path d="M6 30Q4 6 30 4q24 2 22 26z" fill="#6e4b32"/>
        <path d="M10 26l-4-4M16 20l-5-6M24 15l-3-8M33 13l0-9M42 15l4-8M49 20l6-5" stroke="#4a3120" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M44 30q2-12 14-8q4 4 1 9z" fill="#f0cfa0"/><circle cx="56.5" cy="25" r="2" fill="#2a1810"/><circle cx="58.6" cy="27" r="1.3" fill="#2a1810"/>
        <g class="leg" stroke="#4a3120" stroke-width="3" stroke-linecap="round"><path d="M18 31v5M28 31v5M38 31v5M46 31v5"/></g>
      </g>
    </svg>`,
  },
  star: {
    w: 150,
    h: 30,
    svg: `<svg viewBox="0 0 150 30" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="trail" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient></defs>
      <path d="M0 4Q60 6 136 15 60 12 0 8z" fill="url(#trail)"/>
      <path d="M142 15l2.6-6 2.6 6 6 2.6-6 2.6-2.6 6-2.6-6-6-2.6z" fill="#fff6c9"/>
    </svg>`,
  },
  bat: {
    w: 56,
    h: 30,
    svg: `<svg viewBox="0 0 56 30" xmlns="http://www.w3.org/2000/svg">
      <g class="bob"><g class="wing">
        <path d="M28 14Q16 0 2 4q4 6 2 12 5-2 8 2 4-4 8 1 3-5 8-5z" fill="#2b2038"/>
        <path d="M28 14Q40 0 54 4q-4 6-2 12-5-2-8 2-4-4-8 1-3-5-8-5z" fill="#2b2038"/></g>
        <ellipse cx="28" cy="17" rx="5" ry="7" fill="#3b2d4d"/><path d="M24 10l1-6 3 4 3-4 1 6z" fill="#3b2d4d"/>
        <circle cx="26" cy="14" r="1.2" fill="#ffd36b"/><circle cx="30" cy="14" r="1.2" fill="#ffd36b"/>
      </g>
    </svg>`,
  },
  fireworks: {
    w: 120,
    h: 120,
    svg: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <g class="burst" stroke-linecap="round" stroke-width="4">
        ${Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          const c = ["#ff7ab6", "#ffd36b", "#7fe3ff", "#b6ff8a"][i % 4];
          return `<path d="M${60 + Math.cos(a) * 14} ${60 + Math.sin(a) * 14}L${60 + Math.cos(a) * 46} ${60 + Math.sin(a) * 46}" stroke="${c}"/>`;
        }).join("")}
      </g>
    </svg>`,
  },
  balloon: {
    w: 40,
    h: 78,
    svg: `<svg viewBox="0 0 40 78" xmlns="http://www.w3.org/2000/svg">
      <g class="sway">
        <path d="M20 58Q14 66 20 76" stroke="#e8d8ee" stroke-width="1.4" fill="none"/>
        <path d="M20 54C-6 36 4 8 20 20 36 8 46 36 20 54z" fill="#ff6f9c"/>
        <path d="M13 17q-5 3-5 10" stroke="#fff" stroke-opacity=".6" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M17 55h6l-3 4z" fill="#ff6f9c"/>
      </g>
    </svg>`,
  },
};

// ---- what appears when -------------------------------------------------------------

type Pool = [Kind, number][];

/** Which figures suit this moment. The first matching rule wins. */
export function pool(now: Date, night: boolean): Pool {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const hour = now.getHours();
  const day = m * 100 + d;

  if (day === 1231 && hour >= 19) return [["fireworks", 1]];
  if (day === 214) return [["balloon", 3], ["bird", 1]];
  if (day >= 1024 && day <= 1031) return night ? [["bat", 3], ["star", 1]] : [["bat", 1], ["bird", 2]];
  if (day >= 1201 || day <= 106) return night ? [["sleigh", 3], ["star", 2], ["penguin", 1]] : [["sleigh", 3], ["penguin", 2], ["bird", 1]];
  if (m === 1 || m === 2) return night ? [["star", 2], ["penguin", 1]] : [["penguin", 3], ["bird", 2]];
  if (m >= 3 && m <= 5) return night ? [["star", 1]] : [["butterfly", 3], ["bird", 2]];
  if (m >= 6 && m <= 8) return night ? [["star", 1]] : [["bee", 3], ["butterfly", 2], ["bird", 1]];
  return night ? [["star", 2], ["hedgehog", 1]] : [["leaf", 3], ["hedgehog", 2], ["bird", 1]]; // September to November
}

function weighted(list: Pool): Kind {
  const total = list.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [kind, weight] of list) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return list[0][0];
}

// ---- moving them ---------------------------------------------------------------------

export interface Critters {
  /** Show one now (a given kind, or whatever suits the moment). */
  play: (kind?: Kind) => void;
}

interface Options {
  host: HTMLElement;
  /** False while the screensaver or a sheet is open, or the figures are switched off. */
  allowed: () => boolean;
  night: () => boolean;
}

const FIRST_MIN_S = 45;
const FIRST_MAX_S = 90;
const EVERY_MIN_S = 6 * 60;
const EVERY_MAX_S = 16 * 60;

export function startCritters({ host, allowed, night }: Options): Critters {
  const layer = document.createElement("div");
  layer.className = "critters";
  layer.setAttribute("aria-hidden", "true");
  host.append(layer);

  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  function spawn(kind: Kind): void {
    const art = SVG[kind];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.max(0.8, Math.min(1.6, vh / 411)); // the drawings are sized for the S21 FE
    const el = document.createElement("div");
    el.className = `critter c-${kind}`;
    el.innerHTML = art.svg;
    const w = art.w * scale;
    const hgt = art.h * scale;
    el.style.width = `${w}px`;
    el.style.height = `${hgt}px`;
    layer.append(el);
    const done = () => el.remove();
    const ltr = Math.random() < 0.5;
    // The sleigh is drawn facing left, everything else faces right.
    const flip = ltr === (kind === "sleigh") ? " scaleX(-1)" : "";
    const from = ltr ? -w - 10 : vw + 10;
    const to = ltr ? vw + 10 : -w - 10;
    // Everything stands on the tab bar (about 4.4rem high) or flies above it.
    const groundY = vh - hgt - (vh / 411) * 62;

    switch (kind) {
      case "penguin":
      case "hedgehog": {
        el.style.top = `${groundY}px`;
        const s = el.animate([{ transform: `translateX(${from}px)${flip}` }, { transform: `translateX(${to}px)${flip}` }], { duration: rand(26, 34) * 1000, easing: "linear" });
        s.onfinish = done;
        break;
      }
      case "sleigh": {
        const y0 = rand(vh * 0.08, vh * 0.28);
        const s = el.animate(
          [
            { transform: `translate(${from}px, ${y0 + 30}px)${flip}` },
            { transform: `translate(${(from + to) / 2}px, ${y0}px)${flip}` },
            { transform: `translate(${to}px, ${y0 + 20}px)${flip}` },
          ],
          { duration: rand(15, 19) * 1000, easing: "ease-in-out" },
        );
        s.onfinish = done;
        break;
      }
      case "star": {
        const y0 = rand(vh * 0.05, vh * 0.3);
        el.style.opacity = "0";
        const s = el.animate(
          [
            { transform: `translate(${ltr ? vw * 0.2 : vw * 0.9}px, ${y0}px) rotate(${ltr ? 12 : 168}deg)`, opacity: 0 },
            { opacity: 1, offset: 0.15 },
            { transform: `translate(${ltr ? vw * 0.95 : vw * 0.15}px, ${y0 + vh * 0.3}px) rotate(${ltr ? 12 : 168}deg)`, opacity: 0 },
          ],
          { duration: 1700, easing: "ease-in" },
        );
        s.onfinish = done;
        break;
      }
      case "leaf": {
        const x0 = rand(vw * 0.1, vw * 0.8);
        const s = el.animate(
          [
            { transform: `translate(${x0}px, ${-hgt}px) rotate(0deg)` },
            { transform: `translate(${x0 + 60}px, ${vh * 0.3}px) rotate(160deg)` },
            { transform: `translate(${x0 - 20}px, ${vh * 0.6}px) rotate(300deg)` },
            { transform: `translate(${x0 + 50}px, ${vh * 0.9}px) rotate(500deg)` },
          ],
          { duration: rand(9, 12) * 1000, easing: "ease-in-out" },
        );
        s.onfinish = done;
        break;
      }
      case "balloon": {
        const x0 = rand(vw * 0.15, vw * 0.85);
        const s = el.animate(
          [{ transform: `translate(${x0}px, ${vh}px)` }, { transform: `translate(${x0 + 30}px, ${vh * 0.45}px)` }, { transform: `translate(${x0 - 20}px, ${-hgt - 10}px)` }],
          { duration: rand(11, 14) * 1000, easing: "ease-in-out" },
        );
        s.onfinish = done;
        break;
      }
      case "fireworks": {
        // Three bursts at different spots, one after the other.
        el.remove();
        for (let i = 0; i < 3; i++) {
          const b = document.createElement("div");
          b.className = "critter c-fireworks";
          b.innerHTML = art.svg;
          b.style.width = `${w}px`;
          b.style.height = `${hgt}px`;
          b.style.transform = `translate(${rand(vw * 0.15, vw * 0.8)}px, ${rand(vh * 0.05, vh * 0.4)}px)`;
          layer.append(b);
          const inner = b.firstElementChild as SVGElement;
          const s = inner.animate([{ transform: "scale(.1)", opacity: 1 }, { transform: "scale(1)", opacity: 1, offset: 0.6 }, { transform: "scale(1.15)", opacity: 0 }], {
            duration: 1700,
            delay: i * 1200,
            easing: "ease-out",
            fill: "both",
          });
          s.onfinish = () => b.remove();
        }
        break;
      }
      default: {
        // butterfly, bee, bird, bat: fly across in a lazy wave.
        const y0 = rand(vh * 0.12, vh * 0.6);
        const amp = kind === "bird" ? 14 : 34;
        const steps = 8;
        const frames: Keyframe[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          frames.push({ transform: `translate(${from + (to - from) * t}px, ${y0 + Math.sin(t * Math.PI * 3) * amp * scale}px)${flip}`, offset: t });
        }
        const s = el.animate(frames, { duration: rand(kind === "bird" ? 9 : 14, kind === "bird" ? 12 : 19) * 1000, easing: "linear" });
        s.onfinish = done;
      }
    }
  }

  function play(kind?: Kind): void {
    spawn(kind ?? weighted(pool(new Date(), night())));
  }

  function schedule(seconds: number): void {
    window.setTimeout(() => {
      if (allowed()) play();
      schedule(rand(EVERY_MIN_S, EVERY_MAX_S));
    }, seconds * 1000);
  }
  schedule(rand(FIRST_MIN_S, FIRST_MAX_S));

  return { play };
}
