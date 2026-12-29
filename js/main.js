import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CROSS_ZS, HIGHWAY_X, buildWorld } from './world.js';
import { PlayerController } from './player.js';
import { VehicleManager } from './vehicles.js';
import { NPCManager } from './npcs.js';

// Web Audio API procedural sound engine
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.engOsc = null;
    this.engGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.chopperOsc = null;
    this.chopperGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // Car engine hum
    this.engOsc = this.ctx.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = 0;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 200;
    this.engOsc.connect(f);
    f.connect(this.engGain);
    this.engGain.connect(this.ctx.destination);
    this.engOsc.start();

    // Police siren
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);
    this.sirenOsc.start();

    // Helicopter rotor hum
    this.chopperOsc = this.ctx.createOscillator();
    this.chopperOsc.type = 'square';
    this.chopperOsc.frequency.value = 18;
    this.chopperGain = this.ctx.createGain();
    this.chopperGain.gain.value = 0;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'lowpass';
    cf.frequency.value = 95;
    this.chopperOsc.connect(cf);
    cf.connect(this.chopperGain);
    this.chopperGain.connect(this.ctx.destination);
    this.chopperOsc.start();
  }

  playShot(kind) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = kind === 'shotgun' ? 0.28 : kind === 'rifle' ? 0.11 : 0.15;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = kind === 'shotgun' ? 920 : kind === 'rifle' ? 1900 : 1500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(kind === 'shotgun' ? 0.24 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.setValueAtTime(680, now + 0.08);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playRing() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.07);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  updateLoops(speed, driving, flying, boosting, wanted, heliActive, time) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const baseFreq = flying ? 86 + speed * 3.8 + (boosting ? 55 : 0) : 52 + speed * 2.9;
    this.engOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engGain.gain.setTargetAtTime(driving ? (boosting ? 0.055 : 0.036) : 0, now, 0.12);

    this.sirenOsc.frequency.setTargetAtTime(660 + Math.sin(time * 5.4) * 220, now, 0.05);
    this.sirenGain.gain.setTargetAtTime(wanted > 0 ? 0.015 : 0, now, 0.2);

    this.chopperGain.gain.setTargetAtTime(heliActive ? 0.04 : 0, now, 0.25);
  }
}

// Renderer + EffectComposer with UnrealBloomPass
const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 720);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.55, // strength
  0.42, // radius
  0.72  // threshold
);
composer.addPass(bloomPass);

const audio = new AudioEngine();
const world = buildWorld(scene, renderer);
const player = new PlayerController(scene, camera, audio);
const vehicles = new VehicleManager(scene);
const npcs = new NPCManager(scene);

// HUD elements
const startOverlay = document.getElementById('start-overlay');
const wastedOverlay = document.getElementById('wasted-overlay');
const hudEl = document.getElementById('hud');
const crosshairEl = document.getElementById('crosshair');
const damageVigEl = document.getElementById('damage-vignette');
const playBtn = document.getElementById('play-btn');
const respawnBtn = document.getElementById('respawn-btn');
const cashEl = document.getElementById('cash-display');
const weaponNameEl = document.getElementById('weapon-name');
const weaponAmmoEl = document.getElementById('weapon-ammo');
const healthFillEl = document.getElementById('health-fill');
const armorFillEl = document.getElementById('armor-fill');
const camModeTextEl = document.getElementById('cam-mode-text');
const wantedWrapEl = document.getElementById('wanted-stars');
const wantedStars = Array.from(wantedWrapEl.querySelectorAll('.star'));
const vehHudEl = document.getElementById('vehicle-hud');
const vehModeEl = document.getElementById('veh-mode');
const vehNameEl = document.getElementById('veh-name');
const speedNumEl = document.getElementById('speed-num');
const altNumEl = document.getElementById('alt-num');
const ringNumEl = document.getElementById('ring-num');
const boostFillEl = document.getElementById('boost-fill');
const actionPromptEl = document.getElementById('action-prompt');
const lockHintEl = document.getElementById('lock-hint');
const miniCanvas = document.getElementById('minimapCanvas');
const mctx = miniCanvas.getContext('2d');

let started = false;
let mouseDown = false;
let ads = false;
let pointerLocked = false;
let damageTimer = 0;
const keys = new Set();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  lockHintEl.classList.toggle('hidden', !started || pointerLocked || Boolean(player.vehicle) || player.dead);
});

renderer.domElement.addEventListener('click', () => {
  if (started && !player.dead && !pointerLocked) renderer.domElement.requestPointerLock();
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousemove', (e) => {
  if (!started || !pointerLocked || player.dead || player.vehicle) return;
  const sens = ads ? 0.0018 : 0.0028;
  player.yaw -= e.movementX * sens;
  player.pitch = Math.max(-0.68, Math.min(0.55, player.pitch - e.movementY * sens * 0.85));
});

window.addEventListener('mousedown', (e) => {
  if (!started || player.dead) return;
  audio.unlock();
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) ads = true;
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseDown = false;
  if (e.button === 2) ads = false;
});

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (!started || player.dead) return;

  if (e.code === 'Digit1') player.switchWeapon(0);
  if (e.code === 'Digit2') player.switchWeapon(1);
  if (e.code === 'Digit3') player.switchWeapon(2);
  if (e.code === 'KeyR' && !e.repeat) player.startReload();
  if (e.code === 'KeyV' && !e.repeat) player.toggleCameraMode();
  if (e.code === 'KeyG' && !e.repeat && player.vehicle) {
    player.vehicle.flying = !player.vehicle.flying;
  }

  if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) {
    if (player.vehicle) {
      const car = player.vehicle;
      player.vehicle = null;
      player.mesh.position.set(car.group.position.x + Math.cos(car.yaw) * 2.8, car.group.position.y + 0.15, car.group.position.z - Math.sin(car.yaw) * 2.8);
      player.mesh.visible = true;
    } else {
      const near = vehicles.findNearest(player.pos, 6.5);
      if (near) {
        near.isAI = false;
        near.isChasing = false;
        near.isSkyTraffic = false;
        player.vehicle = near;
      }
    }
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

playBtn.addEventListener('click', () => {
  audio.unlock();
  started = true;
  startOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');
  renderer.domElement.requestPointerLock();
});

respawnBtn.addEventListener('click', () => {
  audio.unlock();
  document.body.classList.remove('wasted');
  player.reset();
  npcs.reset();
  wastedOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');
  renderer.domElement.requestPointerLock();
});

function updateHUD() {
  cashEl.textContent = `$${player.cash.toLocaleString()}`;
  const w = player.currentWeapon;
  weaponNameEl.textContent = player.reloadTimer > 0 ? 'RELOADING...' : w.name;
  weaponAmmoEl.innerHTML = `${player.mag[player.weaponIdx]} <span>/ ${player.reserve[player.weaponIdx]}</span>`;
  healthFillEl.style.width = `${player.health}%`;
  armorFillEl.style.width = `${player.armor}%`;
  camModeTextEl.textContent = player.firstPerson ? '1ST PERSON' : '3RD PERSON';

  wantedStars.forEach((s, i) => s.classList.toggle('active', i < npcs.wanted));
  wantedWrapEl.classList.toggle('evading', npcs.wanted > 0 && !npcs.inSight);

  crosshairEl.classList.toggle('hidden', !started || Boolean(player.vehicle) || player.dead);
  crosshairEl.classList.toggle('ads', ads);
  crosshairEl.classList.toggle('kick', player.recoilKick > 0.014);

  if (player.vehicle) {
    const pv = player.vehicle;
    vehHudEl.classList.remove('hidden');
    vehHudEl.classList.toggle('flying', pv.flying);
    vehModeEl.textContent = pv.boosting ? 'BOOST' : pv.flying ? 'FLY' : 'DRIVE';
    vehNameEl.textContent = pv.name;
    speedNumEl.textContent = Math.round(pv.speed * 2.5);
    altNumEl.textContent = Math.max(0, Math.round(pv.group.position.y * 3.28));
    ringNumEl.textContent = `${npcs.ringsCollected}/${npcs.rings.length}`;
    boostFillEl.style.width = `${pv.boost.toFixed(0)}%`;
    actionPromptEl.classList.add('hidden');
  } else {
    vehHudEl.classList.add('hidden');
    const near = vehicles.findNearest(player.pos, 6.5);
    actionPromptEl.classList.toggle('hidden', !near || player.dead);
    if (near) actionPromptEl.innerHTML = `Press <kbd>F</kbd> to enter ${near.name}`;
  }
}

function drawMinimap() {
  const w = miniCanvas.width;
  const h = miniCanvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const s = 0.85;
  const px = player.pos.x;
  const pz = player.pos.z;

  mctx.fillStyle = '#121824';
  mctx.fillRect(0, 0, w, h);

  // Coastline ocean east
  const coastX = cx + (132 - px) * s;
  mctx.fillStyle = '#0f364d';
  mctx.fillRect(coastX, 0, w, h);

  // Highway & cross streets
  mctx.fillStyle = '#3c4252';
  mctx.fillRect(cx + (HIGHWAY_X - 12 - px) * s, 0, 24 * s, h);
  for (const rz of CROSS_ZS) {
    mctx.fillRect(0, cy + (rz - 7 - pz) * s, w, 14 * s);
  }

  // Sky Rings on radar
  for (const r of npcs.rings) {
    if (r.collected) continue;
    const rx = cx + (r.x - px) * s;
    const rz = cy + (r.z - pz) * s;
    mctx.strokeStyle = '#24e6ff';
    mctx.lineWidth = 1.6;
    mctx.beginPath();
    mctx.arc(rx, rz, 3.6, 0, Math.PI * 2);
    mctx.stroke();
  }

  const flash = Math.sin(performance.now() * 0.015) > 0;
  // Vehicles (ground + sky traffic + police)
  for (const v of vehicles.vehicles) {
    if (v === player.vehicle) continue;
    const vx = cx + (v.group.position.x - px) * s;
    const vz = cy + (v.group.position.z - pz) * s;
    mctx.fillStyle = v.isPolice && v.isChasing ? (flash ? '#ff3355' : '#2f9dff') : v.flying ? 'rgba(36,230,255,0.65)' : 'rgba(255,255,255,0.45)';
    mctx.fillRect(vx - 2.5, vz - 2.5, 5, 5);
  }

  // Helicopter icon (rotating cross)
  if (npcs.heli.active) {
    const hx = cx + (npcs.heli.group.position.x - px) * s;
    const hz = cy + (npcs.heli.group.position.z - pz) * s;
    mctx.strokeStyle = flash ? '#ff3355' : '#2f9dff';
    mctx.lineWidth = 2;
    mctx.beginPath();
    mctx.moveTo(hx - 6, hz);
    mctx.lineTo(hx + 6, hz);
    mctx.moveTo(hx, hz - 6);
    mctx.lineTo(hx, hz + 6);
    mctx.stroke();
  }

  // Player directional arrow
  mctx.save();
  mctx.translate(cx, cy);
  mctx.rotate(-player.yaw);
  mctx.fillStyle = '#ffffff';
  mctx.strokeStyle = '#090b12';
  mctx.lineWidth = 1.5;
  mctx.beginPath();
  mctx.moveTo(0, -7);
  mctx.lineTo(5, 5);
  mctx.lineTo(0, 2);
  mctx.lineTo(-5, 5);
  mctx.closePath();
  mctx.fill();
  mctx.stroke();
  mctx.restore();
}

let lastTime = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
  lastTime = now;
  const dt = player.dead ? rawDt * 0.25 : rawDt; // Slow-mo on WASTED
  const elapsed = now * 0.001;

  world.updateWorld(elapsed, player.pos);

  if (started) {
    const prevMag = player.mag[player.weaponIdx];
    player.update(
      dt,
      keys,
      mouseDown,
      ads,
      npcs.npcs,
      (npc, dmg) => npcs.damageNPC(npc, dmg),
      npcs.heli,
      (dmg) => npcs.damageHeli(dmg)
    );
    if (player.mag[player.weaponIdx] < prevMag) {
      npcs.addWanted(0.5);
    }

    vehicles.ensurePoliceCars(npcs.wanted, player.pos);
    vehicles.update(dt, keys, player, camera);

    npcs.update(
      dt,
      player,
      (dmg) => {
        damageTimer = 0.22;
        if (player.takeDamage(dmg)) {
          document.body.classList.add('wasted');
          if (document.pointerLockElement) document.exitPointerLock();
          hudEl.classList.add('hidden');
          crosshairEl.classList.add('hidden');
          wastedOverlay.classList.remove('hidden');
        }
      },
      () => audio.playRing()
    );

    audio.updateLoops(
      player.vehicle ? player.vehicle.speed : 0,
      Boolean(player.vehicle),
      Boolean(player.vehicle && player.vehicle.flying),
      Boolean(player.vehicle && player.vehicle.boosting),
      npcs.wanted,
      npcs.heli.active,
      elapsed
    );

    if (damageTimer > 0) {
      damageTimer -= rawDt;
      damageVigEl.style.opacity = Math.max(0, damageTimer / 0.22).toFixed(2);
    } else {
      damageVigEl.style.opacity = '0';
    }

    updateHUD();
    drawMinimap();
  } else {
    // Cinematic skyline/highway establishing shot before PLAY
    camera.position.set(28 + Math.sin(elapsed * 0.16) * 20, 22, 68 + Math.cos(elapsed * 0.12) * 26);
    camera.lookAt(-28, 12, -20);
    vehicles.update(dt, new Set(), player, camera);
    npcs.update(dt, player, () => {});
  }

  composer.render();
}

requestAnimationFrame(animate);
