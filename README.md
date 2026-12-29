# SCHENGHEN CITY — 3D Flying-Car Open World

A cinematic, browser-based 3D open-world **flying-car action game** built with **Three.js (v0.164.1)** via ES module CDN importmap, **EffectComposer + UnrealBloomPass**, procedural canvas textures, and a synthesized **Web Audio API** sound & **Synthwave Radio** engine. Zero build step, zero npm dependencies — pure static files ready for Vercel.

**[Play Live Demo →](https://leonida-3d.vercel.app)**

![Three.js](https://img.shields.io/badge/Three.js-0.164.1-black?style=flat-square&logo=three.js)
![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg?style=flat-square)
![Deploy: Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel)

---

## Features

- **Cinematic Neon-Noir Visuals** — `ACESFilmicToneMapping`, soft PCF shadows, procedural PMREM neon environment reflections, exponential twilight fog, `UnrealBloomPass`, rain streaks (`N`), starfield, drifting neon clouds, and `T` time-of-day cycling (`DUSK` / `MIDNIGHT` / `SUNSET`).
- **Living Metropolis (`js/world.js`)**
  - **Dense Skyline:** 20+ glass & brick skyscrapers with emissive window grids, neon trims, blinking aviation spire strobes, rooftop HVAC/skylight details, glowing helipad corner beacons, and **4 animated giant TVs** (`SCHENGHEN TV`, `DELUXO GT`, `ATC RADAR`, `EUROPA SKYLINE`).
  - **Elevated Maglev Sky-Train:** 4-car neon monorail looping through downtown alongside the wet highway.
  - **Landmarks:** Dual landable neon skybridges, painted crosswalks, street-level neon arcade awnings, 4 sweeping rooftop searchlight beams, elevated skyway guide chevrons, coastal pier with a **rotating volumetric lighthouse beam**, rotating **neon Ferris wheel**, hillside **SCHENGHEN** sign, and a distant horizon skyline ring.
- **Flying Cars & Combat (`js/vehicles.js`)**
  - Switchable vehicles (`B`): **DELUXO GT**, **NOVA SPINNER**, and **OBSIDIAN HOVER** (plus chasing **LPD INTERCEPTOR** cop cars).
  - Toggle **Hover / Flight Mode (`G`)** with folding hover thrusters, **Afterburner Boost (`Shift`)** with radial speed lines & wingtip contrails, **auto-lock 3D plasma cannons (`LMB`)** with a projected HUD lock-on reticle, vehicle-to-vehicle bump physics + sparks, neon **under-car glow**, ocean **hydro-safe auto-hover**, and expanding **3D explosion shockwave rings**.
  - **Stunt & Skill Bonuses:** Rooftop landings (`+$250`), street drifts (`+$150`), high-speed near misses (`+$200`), and reaching the Stratosphere (`+$350`).
- **Sky Rings, Repair Crates & Wanted System (`js/npcs.js`)**
  - Infinite **Sky Ring waves** with a vertical beacon beam on the nearest ring, `×1`–`×4` combo multipliers, live distance readout, and rooftop green **Repair & Armor** crates.
  - Escalating **1–5 star Wanted Level**: police interceptors, **2+ star Aerial Police Drones**, and a **3+ star Police Helicopter** with a volumetric spotlight that tracks the player in real time, plus an **evade progress bar**.
- **On-Foot Action & Jetpack Glide (`js/player.js`)**
  - Toggle **1st / 3rd person (`V`)**, aim down sights (`RMB`), shoot (`LMB`), switch weapons (`1/2/3`), reload (`R`), walk on skyscraper roofs & skybridges, and hold `Space` mid-air for a **slow-fall jetpack glide**.
- **Procedural Audio & Synthwave Radio (`js/main.js`)**
  - Web Audio API engine/turbine hum, siren, chopper rotor, rain bed, shots, plasma, explosions, reload, combo chimes, **plus 2 procedural Synthwave Radio stations** (`U`: `NIGHTDRIVE` / `EUROBEAT` / `OFF`).
- **HUD & Persistence**
  - Top-center **Compass Tape** with nearest-ring diamond pip, rectangular **radar minimap**, **persistent `localStorage` Best Stats** (Cash / Wave / Top MPH), floating event toasts, `H` controls modal, and slow-mo `WASTED` respawn overlay.

---

## Controls

| Key | Action |
| --- | --- |
| `WASD` / `Arrow Keys` | Drive, fly, or walk |
| `G` | Toggle hover / flight mode |
| `SPACE` / `C` | Climb / descend (handbrake drift on road; jetpack glide on foot) |
| `SHIFT` | Afterburner boost / sprint |
| `LMB` | Fire auto-lock plasma cannons / weapon |
| `RMB` | Aim Down Sights (on foot) |
| `B` | Cycle car (`DELUXO GT` / `NOVA SPINNER` / `OBSIDIAN HOVER`) |
| `F` / `E` | Enter / exit nearest vehicle |
| `1` / `2` / `3` / `R` | Switch weapon / Reload |
| `V` | Toggle 1st / 3rd person camera |
| `U` | Cycle Synthwave Radio (`OFF` / `NIGHTDRIVE` / `EUROBEAT`) |
| `T` / `N` / `M` | Cycle time of day / Toggle rain / Mute SFX |
| `H` | Toggle controls & systems help modal |

---

## Project Structure

```text
.
├── index.html       # Importmap CDN config, HUD markup, compass, Start/Help/WASTED overlays
├── style.css        # Neon-noir translucent HUD, lock-on reticle, speed lines & modals
├── js/
│   ├── textures.js  # Procedural CanvasTexture generators (wet road, windows, 4 TVs, signs)
│   ├── world.js     # Sky dome, skyline, maglev train, bridges, Ferris wheel, lighthouse & rain
│   ├── player.js    # 1st/3rd-person controller, weapons, viewmodel & jetpack slow-fall glide
│   ├── vehicles.js  # Flying cars, auto-lock plasma, contrails, shockwaves, drifts & stunts
│   ├── npcs.js      # Sky ring waves, beacon, repair crates, drones & tracking helicopter
│   └── main.js      # EffectComposer bloom loop, synthwave radio, compass, minimap & stats
├── vercel.json      # Static deployment config
├── .gitignore
└── LICENSE          # MIT License
```

---

## Run Locally

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy

Pure static files — no build step required. Run:

```bash
npx vercel --prod
```

## License

Licensed under the [MIT License](LICENSE).
