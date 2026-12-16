const CLOUD = "M7 15a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 4.3 4.9 4.9 0 0 1 17.5 15z";

const PATHS: Record<string, string> = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  moon: '<path d="M20 14.2A8 8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2z"/>',
  cloud: `<path d="${CLOUD}" transform="translate(0 3)"/>`,
  rain: `<path d="${CLOUD}"/><path d="M8 18.2l-1 2.6M12.5 18.2l-1 2.6M17 18.2l-1 2.6"/>`,
  snow: `<path d="${CLOUD}"/><path d="M8 19h.01M12.5 20.6h.01M17 19h.01" stroke-width="2.6"/>`,
  bolt: '<path d="M13 3L5.5 13.5H11L10 21l8-11h-5.5z"/>',
  fog: '<path d="M4 8h16M6 12.5h14M4 17h12"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8"/>',
  sparkle: '<path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z"/>',
  power: '<path d="M12 3.5v8M7.2 6.8a7 7 0 1 0 9.6 0"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  home: '<path d="M4 11l8-6.5 8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  bulb: '<path d="M9.5 17.5h5M10.2 20.5h3.6M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.7.6 1.3 1.4 1.3 2.3v.3h4v-.3c0-.9.6-1.7 1.3-2.3A5.5 5.5 0 0 0 12 3.5z"/>',
  thermo: '<path d="M10 13.8V5.5a2 2 0 1 1 4 0v8.3a4 4 0 1 1-4 0z"/><path d="M12 9.5v6"/>',
  toggle: '<rect x="3" y="7.5" width="18" height="9" rx="4.5"/><circle cx="16.5" cy="12" r="2.2"/>',
  plug: '<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4"/>',
  washer: '<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><circle cx="12" cy="13.5" r="4"/><path d="M8 6.5h.01M11 6.5h2.5"/>',
  vacuum: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5v2.2"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.5h8M12 17v3.5"/>',
  music: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
  play: '<path d="M8 5.5v13l11-6.5z"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  next: '<path d="M6 5.5v13l9-6.5zM18.5 5.5v13"/>',
  prev: '<path d="M18 5.5v13l-9-6.5zM5.5 5.5v13"/>',
  bus: '<rect x="4.5" y="3.5" width="15" height="14" rx="3"/><path d="M4.5 11h15M7.5 20.5v-3M16.5 20.5v-3M8.5 14.3h.01M15.5 14.3h.01"/>',
  train: '<rect x="5" y="3.5" width="14" height="13" rx="3"/><path d="M5 11h14M8.5 20.5l2-4M15.5 20.5l-2-4M9 13.8h.01M15 13.8h.01"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  trash: '<path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10 11v5M14 11v5"/>',
  up: '<path d="M6 14.5l6-6 6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  window: '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M12 3.5v17M5 12h14"/>',
  drop: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>',
  fridge: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 10.5h12M9 6.5v1.5M9 13v3"/>',
  radar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l5-5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5h4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  home2: '<path d="M4 11l8-6.5 8 6.5"/>',
  phone: '<path d="M6.6 3.5h2.8l1.4 4.2-2.1 1.4a11.5 11.5 0 0 0 6.2 6.2l1.4-2.1 4.2 1.4v2.8a2 2 0 0 1-2.2 2A16.6 16.6 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>',
  hangup: '<path d="M3.3 14.6l-.7-2.2a2 2 0 0 1 .9-2.3 16.6 16.6 0 0 1 17 0 2 2 0 0 1 .9 2.3l-.7 2.2-4.3-.5-.6-2.5a11.5 11.5 0 0 0-7.6 0l-.6 2.5z"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  micOff: '<path d="M15 10.5V6.5a3 3 0 0 0-5.8-1M9 9v2.5a3 3 0 0 0 4.6 2.5M5.5 11.5a6.5 6.5 0 0 0 10.4 5.2M18.5 11.5a6.5 6.5 0 0 1-.6 2.6M12 18v3M4 4l16 16"/>',
  cam: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="M15.5 10.5l5.5-3v9l-5.5-3"/>',
  camOff: '<path d="M8 6.5h5a2.5 2.5 0 0 1 2.5 2.5v3M15.5 15v.5a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 15.5V9a2.5 2.5 0 0 1 1.5-2.3M15.5 10.5l5.5-3v9l-3-1.6M3 3l18 18"/>',
  dock: '<path d="M12 4v10M7.5 10l4.5 4.5 4.5-4.5M5 19.5h14"/>',
};

/** Returns a fresh inline SVG element. Paths above are static, never user data. */
export function icon(name: string): SVGElement {
  const holder = document.createElement("span");
  holder.innerHTML =
    `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `${PATHS[name] ?? ""}</svg>`;
  return holder.firstElementChild as SVGElement;
}
