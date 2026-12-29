# LEONIDA — 3D Open-World Action Game

A cinematic, browser-based 3D open-world action game inspired by GTA V / GTA VI, built with **Three.js (v0.164.1)** via ES module CDN importmap, **EffectComposer + UnrealBloomPass**, procedural canvas textures, and Web Audio API sound effects. Zero build step, zero npm dependencies — pure static files ready for Vercel.

**[Play Live Demo →](https://gta-vi-leonida-nine.vercel.app)**

![Three.js](https://img.shields.io/badge/Three.js-0.164.1-black?style=flat-square&logo=three.js)
![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg?style=flat-square)
![Deploy: Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel)

---

## Features

- **Cinematic Post-Processing** — `ACESFilmicToneMapping`, soft PCF shadows, exponential twilight fog, and `UnrealBloomPass` so headlights, brake lights, muzzle flashes, skyscraper windows, and police lightbars glow.
- **Procedural Textures (`js/textures.js`)** — Runtime-generated `CanvasTexture` assets for wet reflective asphalt with lane markings, emissive skyscraper window grids, brick alley walls, dirt mountain trails, wildflower grass, and green overhead highway gantry signs.
- **Multi-Zone 3D World (`js/world.js`)**
  - **Downtown & Highway:** Glowing high-rise skyline, 4-lane wet highway with overhead gantry signs, warm streetlight pools, and brick side-alleys.
  - **Hills & Landmark:** Sloped terrain overlooking the city with a backlit hillside **LEONIDA** sign and winding dirt mountain trails lined with pines and rocks.
  - **Coastline:** Animated shimmering ocean along the eastern shore.
- **1st-Person & 3rd-Person Modes (`js/player.js`)** — Toggle instantly with `V`. Features an articulated 3D character in third-person and a detailed weapon viewmodel with ADS zoom, recoil kick, reload tilt, muzzle flash light, and tracer streaks in first-person.
- **Glossy Vehicles & Traffic (`js/vehicles.js`)** — Clearcoat Muscle GT (red with silver racing stripe), Sports Coupe, Armored SUV, and flashing Police Cruiser with headlight `SpotLight` cone, glowing brake lights, suspension tilt, handbrake drift, and ambient highway traffic.
- **Pedestrians, Wanted System & Helicopter (`js/npcs.js`)** — Fleeing sidewalk pedestrians that drop cash when downed, escalating 1–5 star police response, and a **3D Police Helicopter** at 3+ stars with spinning rotors, volumetric-style searchlight cone, and aerial gunfire.
- **Procedural Audio (`js/main.js`)** — Synthesized gunshots, reload clicks, car engine hum, police siren wail, and helicopter rotor hum via the Web Audio API.
- **GTA V-Style HUD** — Bottom-left rectangular radar minimap with health (green) & armor (blue) bars, top-right wanted stars, cash, weapon/ammo readout, center crosshair, and slow-mo desaturated `WASTED` respawn overlay.

---

## Controls

| Key | Action |
| --- | --- |
| `WASD` / `Arrow Keys` | Move / Drive |
| `Mouse` | Look & Aim (click viewport to lock pointer) |
| `Shift` | Sprint |
| `Space` | Jump / Handbrake Drift |
| `Left Click` | Fire Weapon |
| `Right Click` | Aim Down Sights (ADS) |
| `1` / `2` / `3` | Switch Weapon (Carbine Rifle / 9mm Pistol / Combat Shotgun) |
| `R` | Reload |
| `V` | Toggle First-Person / Third-Person Camera |
| `F` / `E` | Enter / Exit Nearest Vehicle |

---

## Project Structure

```text
.
├── index.html       # Importmap CDN config, HUD markup, Start & WASTED overlays
├── style.css        # Translucent GTA V HUD styling & desaturation effects
├── js/
│   ├── textures.js  # Procedural CanvasTexture generators
│   ├── world.js     # Sky dome, terrain, highway, skyline, hills, coastline & colliders
│   ├── player.js    # 1st/3rd-person controller, weapons, raycast shooting & viewmodel
│   ├── vehicles.js  # Clearcoat 3D cars, physics, headlights, drift & traffic AI
│   ├── npcs.js      # Pedestrians, cash drops, police AI & 3+ star helicopter
│   └── main.js      # EffectComposer bloom loop, radar minimap, audio & HUD updates
├── vercel.json      # Static deployment config
├── .gitignore
└── LICENSE          # MIT License
```

---

## Run Locally

Because the game uses ES modules (`type="module"`), serve it over a local HTTP server instead of opening `index.html` via `file://`:

```bash
# Option 1: Python
python3 -m http.server 8000

# Option 2: Node
npx serve .
```

Then open `http://localhost:8000` in a modern WebGL-capable browser.

---

## Deployment

The project is pure static files with no build step. Deploy directly to **Vercel**:

1. Import this repository in Vercel.
2. Leave **Framework Preset** as `Other`, **Build Command** empty, and **Output Directory** as root (`.`).
3. Click **Deploy**.

---

## License

Licensed under the [MIT License](LICENSE).
