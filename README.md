# Home panel

A landscape wall panel for Home Assistant, in a frosted-glass style, made for a phone or
tablet in a kiosk browser (built on a Samsung S21 FE). It is a small web app that talks to
Home Assistant over its WebSocket API, and it updates itself from GitHub releases.

![Home tab](docs/home.png)

Eight tabs along the bottom, plus an "All lights off" button that is always there:

| Tab | What it shows |
| --- | --- |
| Home | Clock, outside weather, room temperatures and air quality on the left. Thermostats, rain radar, next trains and buses, power use with a 24 h line, water used today, next bin collection, a favourite light |
| Lights | Every light in the house, grouped by room (the rooms from Home Assistant). Tap toggles, hold for brightness, the power button in a room header switches the whole room. Tiles glow in the colour the lamp is showing |
| Climate | Thermostats with mode buttons, and 24 h temperature lines |
| Home Schedule | Every Scheduler schedule (`switch.schedule_*`) with its days and next run. Tap to pause or resume |
| Appliances | Vacuum, washer, TV, Spotify, fridge, bathroom humidity |
| Energy | Live power with a 24 h line, water used today with hourly bars, electricity today, monthly peak (Belgian capacity tariff), quarter-hour average, water in the last hour |
| Transit | NMBS train sensors (minutes to go, departure time, platform, delay) and every De Lijn stop that Home Assistant knows. The Home tile shows the trains first and fills the free rows with the next buses |
| Agenda | Bin collections, calendar for the next three weeks, reminders (tap one to tick it off) |

After 90 s on any other tab the panel returns to Home. The whole screen shifts a few pixels
every 3 minutes for AMOLED screens.

## Install on Home Assistant

You need a public GitHub repository with this code (see "Publish your own copy" below), a
published release, and a folder on your Home Assistant.

1. Download `home-panel-install.zip` from your release (or run `npm run bundle` and zip the
   `install/` folder).
2. Unzip it into `/config/www/home-panel/` on Home Assistant (Samba share, SSH or the File
   editor app). You get `index.html` and a `local/` folder.
3. Copy `config.example.json` to `config.json` in the same folder. Replace the entity IDs
   with your own and delete the parts you do not use. Set `"repo"` to your
   `owner/name` on GitHub.
4. Open `http://homeassistant.local:8123/local/home-panel/index.html`. Home Assistant's
   login page appears the first time and sends you back. The login stays in that browser and
   can be revoked under your HA profile.
5. Remote use works through your Nabu Casa URL with the same path.

Your `config.json` lives only on your Home Assistant. It is in `.gitignore`, so it can never
end up in the repository by accident.

### Fully Kiosk Browser

- Start URL: the address above. Landscape orientation locked.
- Turn on: keep screen on, kiosk mode, "avoid display cutout".
- Leave "delete web storage on reload" off. The panel keeps its settings and the pinned
  version in the browser's local storage. If that is ever wiped, the panel simply starts from
  the copy in `local/` and offers the update again.
- Add Fully Kiosk's Home Assistant integration to control the screen and brightness from
  automations.

## How updates work

`index.html` is a small loader that stays on Home Assistant. It runs one release of the
panel: the one chosen by the Update button, otherwise the last one that worked, otherwise
the copy in `local/`.

1. The panel asks the GitHub API for your latest release 20 seconds after it starts and then
   every 30 minutes. Settings has a "Check for updates" button too.
2. A newer release shows an **Update vX.Y.Z** pill on the Home tab and a dot on the settings
   icon. Tapping the pill shows the release notes with **Update now** and **Later** (Later
   hides the pill for six hours).
3. Update now downloads the release once, remembers it in the browser and reloads. The first
   start of a new version is watched: if it does not start within 25 seconds, the panel goes
   back to the previous one and says so.
4. If the CDN cannot be reached (internet down, browser cache empty) the panel runs the
   bundled copy for now, keeps the choice and tries again after five minutes.

Nothing is written to Home Assistant. The release files come from jsDelivr
(`cdn.jsdelivr.net/gh/<repo>@dist-<tag>/`), which only serves public repositories.

### Publish a new version

1. Merge your changes into `main`.
2. Either push a tag (`git tag v1.1.0 && git push origin v1.1.0`, always `v` and three
   numbers) or on GitHub use Releases, Draft a new release, create the tag there and Publish.
   Notes appear on the panel: with a pushed tag they come from `release-notes/v1.1.0.md`.
3. The **Publish release build** action builds the panel, stores the files under the tag
   `dist-v1.1.0`, creates the release when you pushed a tag, and attaches
   `home-panel-install.zip` to it. It takes about a minute.
4. Panels see the release at their next check, or when you press "Check for updates".

If you tap Update before the action finishes, the panel says it could not download the
release. Wait a minute and try again.

### Publish your own copy

1. Create a **public** repository and push this code to it. Check that `config.json` and your
   entity IDs are not in it. `config.example.json` only holds made-up IDs.
2. Publish a first release `v1.0.0` so the install bundle exists. Add a licence file if you
   want others to reuse the code.
3. Put your `owner/name` in `config.json` on Home Assistant.

## config.json

See `config.example.json`. Each key is one part of the panel; a missing key leaves that part
empty. Entity IDs are checked only when the panel runs, so a typo shows as "unavailable".

| Key | Used for |
| --- | --- |
| `repo` | GitHub `owner/name` that publishes releases. Empty turns update checks off |
| `lights`, `roomOrder` | Lights tab. Lights and rooms are found by themselves (light groups are skipped, their lamps are listed instead); `lights` only gives some of them a nicer name, `roomOrder` lists the rooms that should come first |
| `homeLights`, `allLightsOff` | Light tiles on Home, the All lights off script |
| `lightLinks` | Lamps that go off together with a light: `{ "light.living_room": ["switch.plug_a"] }`. Tapping that tile switches them off too (and shows "Lamps on" when only the lamps are on) |
| `alsoOff` | Extra switches or lights that All lights off turns off too (lamps and the like that are not in a light group) |
| `name`, `motion` | The name in the greeting above the clock, and motion sensors that wake the screensaver |
| `lux` | An illuminance sensor (lux) in the room, for automatic dimming. Optional: without it the panel asks the phone's own light sensor through Fully Kiosk |
| `outside`, `rooms`, `air` | Left column of the Home tab |
| `climates`, `trends` | Climate tab (thermostats and 24 h lines) |
| `power`, `energy`, `water` | Energy tab and the power and water tiles on Home |
| `radar` | A camera entity with the rain radar image |
| `schedulePrefix` | Home Schedule tab: which switches count as schedules (default `switch.schedule_`) |
| `vacuum`, `washer`, `tv`, `spotify`, `fridge`, `bathroom` | Appliances tab |
| `trains` | Transit tab and the Home tile (NMBS sensors with `departure_minutes`, `delay_minutes`, `platform_departing`, `direction`). De Lijn sensors are found by themselves from their attributes |
| `bins`, `calendars`, `reminders` | Agenda tab (`calendar.get_events` and `todo.get_items` actions): Coming up shows today and tomorrow, Reminders only what is due today |
| `call` | Video calls (see below): `name` of the panel, `notify` actions that ring your phones, `url` where phones open the call page (your Nabu Casa address) |

The water meter is a litre counter that only goes up, so "today" and the hourly bars are
worked out from Home Assistant's long-term statistics (5-minute slots). If those are missing,
the panel falls back to the recorder history, then to the raw running total.

## Video calls

Two-way video between the panel (front camera of the S21 FE) and your phones, through your
Nabu Casa address. The camera button in the bottom bar rings your phones; a phone can call
the panel from its call page. Nobody can look in: the panel connects only after a tap on
Answer.

The call is set up through Home Assistant events (`home_panel_call`); sound and video then go
straight between the two devices, or through Nabu Casa's TURN relay when they cannot reach
each other (Home Assistant hands out the relay with `web_rtc/ice_servers`, 2024.11 or later).

### Set up

1. **Open the panel over https.** Browsers only give a page the camera and microphone on
   https, so `http://homeassistant.local:8123` cannot make calls. In Fully Kiosk set the Start
   URL to `https://<your-id>.ui.nabu.casa/local/home-panel/index.html` and log in once more
   (settings are kept per address, so pick your wallpaper again).
2. **Fully Kiosk**, under Web Content Settings / Advanced Web Settings: turn on webcam access,
   microphone access and "Autoplay audio" (for the ring tone). Turn **off** Motion Detection:
   Android lets only one app use the camera, and the panel needs it for calls. Use a
   `motion` sensor in `config.json` to wake the screen instead. The panel wakes and turns the
   screen on for an incoming call.
3. **config.json** on Home Assistant:

   ```json
   "call": {
     "name": "Home panel",
     "notify": ["notify.mobile_app_your_phone"],
     "url": "https://<your-id>.ui.nabu.casa/local/home-panel/index.html"
   }
   ```

   `notify` lists the Companion app phones to ring. `url` is the address phones open; leave it
   out and the panel's own address is used.
4. **On each phone**, open `https://<your-id>.ui.nabu.casa/local/home-panel/index.html?call`
   in Chrome or Safari, log in, allow camera and microphone, and add it to the home screen.
   That page has one big button that calls the panel.
5. **Administrator logins.** Home Assistant only lets administrators send and receive custom
   events, so the panel and the phones must be logged in as administrator users.
6. **Keep call messages out of the database** (optional, in `configuration.yaml`):

   ```yaml
   recorder:
     exclude:
       event_types:
         - home_panel_call
   ```

When the panel calls, each phone gets a notification "Home panel is calling". Tapping it
opens the call page, which answers straight away. If nobody answers in 45 seconds the call
stops. When a phone calls, only the panel rings, not the other phones.

Try it without Home Assistant: open `http://localhost:5173/?mock` and
`http://localhost:5173/?mock&call` in two tabs of the same browser; they call each other.

## Settings

Tap the sliders icon (bottom right), or open `.../index.html#/settings`.

- **Mode:** Auto (follows `sun.sun`), Day or Night. Tap the big clock on Home to cycle it.
- **Background:** one wallpaper for day and one for night: Aurora, Ocean, Sunset, Forest,
  Graphite, Black (pixels off on AMOLED) or Custom (hue slider, optional solid colour).
  Night has a Dimming slider.
- **Screensaver:** Never, 2, 5 or 15 minutes without a touch. The screen goes to a dim clock with
  the key facts and wakes within a fraction of a second on a touch or movement. Movement comes from the `motion`
  sensors in `config.json`, or from Fully Kiosk's camera motion detection (turn on Motion
  Detection and the JavaScript Interface in Fully's settings; the latter needs Fully Plus).
- **Auto dim:** Off, Gentle, Normal or Strong. A black layer follows the room light, so an
  OLED screen is easy on the eyes at night and full bright in the day. The reading comes from
  the `lux` sensor, or else from the phone's light sensor (Fully Kiosk with the JavaScript
  Interface on). Settings shows what it currently reads and which source it uses.
- **Fun figures:** small figures that wander across the screen now and then, depending on the
  time of day and the season. Triple-tap the date to preview one.
- **What to show:** a switch for the three left-column blocks and every tab except Home.
- **Updates:** installed version and the Check for updates button.

Settings are stored in the browser's local storage, per device.

## Develop

```
npm install
npm run dev
```

Open `http://localhost:5173/?mock`. `?mock` uses made-up data that matches
`config.example.json` (`&day` starts in daytime, `&update=v9.9.9` shows the update pill,
`#/settings` opens the settings page). Resize the window to about 891 x 411 for the S21 FE.

- `npm run build` type-checks and writes `dist/` (`app.js`, `app.css`, `version.json`). `dist/`
  also works on its own; opened that way it reloads itself when `version.json` changes and
  update checks are off.
- `npm run bundle` also writes `install/`, the folder that goes on Home Assistant.

## Files

- `loader/index.html` the loader that stays on Home Assistant
- `src/update.ts` release check and installing; `src/views/shell.ts` has the pill and dialog
- `src/config.ts` reads `config.json`; `src/ha.ts` connection, login and service calls
- `src/call.ts` video calls (signalling and WebRTC); `src/views/call.ts` the call screen and the phone's call page
- `src/mock.ts` fake Home Assistant for layout work
- `src/views/tabs.ts` the tabs; `thermostat.ts` and `lightTile.ts` are shared tiles
- `src/views/settings.ts` settings; `src/prefs.ts` saved settings; `src/backgrounds.ts` wallpapers
- `src/style.css` all styling, in rem, scaled to the viewport
- `.github/workflows/` the check and the release build

## Privacy

The repository must be public for updates to work, so it contains no entity IDs of your
home, no tokens and no URLs of your Home Assistant. The login is Home Assistant's own OAuth
flow in the browser. Releases run with the same access as the panel itself, so only publish
releases you made.
