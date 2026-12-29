import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CROSS_ZS, HIGHWAY_X, buildWorld, resolveCircleAABB } from './world.js';
import { PlayerController } from './player.js';
import { VehicleManager } from './vehicles.js';
import { NPCManager } from './npcs.js';

// Upgraded Web Audio API procedural sound engine
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engOsc = null;
    this.engGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.chopperOsc = null;
    this.chopperGain = null;
    this.rainGain = null;
    this.radioStations = ['OFF', 'NIGHTDRIVE', 'EUROBEAT'];
    this.radioIdx = 0;
    this.radioAccum = 0;
    this.radioStep = 0;
  }

  cycleRadio() {
    this.radioIdx = (this.radioIdx + 1) % this.radioStations.length;
    this.radioStep = 0;
    this.radioAccum = 0;
    return this.radioStations[this.radioIdx];
  }

  updateRadio(dt) {
    if (!this.ctx || this.muted || this.radioIdx === 0) return;
    const isEuro = this.radioIdx === 2;
    const stepDur = isEuro ? 0.112 : 0.144; // ~134 BPM vs ~104 BPM
    this.radioAccum += dt;
    if (this.radioAccum < stepDur) return;
    this.radioAccum -= stepDur;

    const now = this.ctx.currentTime;
    const step = this.radioStep++;
    const bassNotes = isEuro
      ? [110, 110, 130.8, 110, 146.8, 146.8, 130.8, 98]
      : [65.4, 65.4, 73.4, 82.4, 55, 55, 65.4, 73.4];
    const arpNotes = isEuro
      ? [440, 523.2, 659.2, 880, 587.3, 659.2, 783.9, 659.2]
      : [261.6, 329.6, 392.0, 523.2, 329.6, 392.0, 440.0, 392.0];

    // Rolling Outrun bass note
    const bOsc = this.ctx.createOscillator();
    const bFilt = this.ctx.createBiquadFilter();
    const bGain = this.ctx.createGain();
    bOsc.type = 'sawtooth';
    bOsc.frequency.value = bassNotes[Math.floor(step / 2) % bassNotes.length];
    bFilt.type = 'lowpass';
    bFilt.frequency.setValueAtTime(isEuro ? 520 : 360, now);
    bFilt.frequency.exponentialRampToValueAtTime(140, now + stepDur * 0.9);
    bGain.gain.setValueAtTime(0.032, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 0.95);
    bOsc.connect(bFilt);
    bFilt.connect(bGain);
    bGain.connect(this.ctx.destination);
    bOsc.start(now);
    bOsc.stop(now + stepDur);

    // Shimmering synthwave arp on alternating steps
    if (step % 2 === 0 || isEuro) {
      const aOsc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      aOsc.type = isEuro ? 'square' : 'triangle';
      aOsc.frequency.value = arpNotes[step % arpNotes.length];
      aGain.gain.setValueAtTime(isEuro ? 0.014 : 0.022, now);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 1.4);
      aOsc.connect(aGain);
      aGain.connect(this.ctx.destination);
      aOsc.start(now);
      aOsc.stop(now + stepDur * 1.45);
    }

    // Soft punchy kick on quarter beats
    if (step % 4 === 0) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.frequency.setValueAtTime(125, now);
      kOsc.frequency.exponentialRampToValueAtTime(40, now + 0.11);
      kGain.gain.setValueAtTime(0.055, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      kOsc.connect(kGain);
      kGain.connect(this.ctx.destination);
      kOsc.start(now);
      kOsc.stop(now + 0.14);
    }
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // Car turbine/engine hum
    this.engOsc = this.ctx.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = 0;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 210;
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

    // Ambient soft rain noise bed
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.value = 1100;
    rf.Q.value = 0.7;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rf);
    rf.connect(this.rainGain);
    this.rainGain.connect(this.ctx.destination);
    rainSrc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playShot(kind) {
    if (!this.ctx || this.muted) return;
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
    gain.gain.setValueAtTime(kind === 'shotgun' ? 0.22 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playPlasma() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playExplosion() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.55;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  playReload() {
    if (!this.ctx || this.muted) return;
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

  playRing(combo = 1) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const root = 523.25 * Math.pow(1.06, Math.min(8, combo - 1));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(root, now);
    osc.frequency.setValueAtTime(root * 1.5, now + 0.07);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  updateLoops(speed, driving, flying, boosting, wanted, heliActive, raining, time) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.muted ? 0 : 1;
    const baseFreq = flying ? 88 + speed * 3.8 + (boosting ? 58 : 0) : 52 + speed * 2.9;
    this.engOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engGain.gain.setTargetAtTime(m * (driving ? (boosting ? 0.052 : 0.034) : 0), now, 0.12);

    this.sirenOsc.frequency.setTargetAtTime(660 + Math.sin(time * 5.4) * 220, now, 0.05);
    this.sirenGain.gain.setTargetAtTime(m * (wanted > 0 ? 0.015 : 0), now, 0.2);

    this.chopperGain.gain.setTargetAtTime(m * (heliActive ? 0.036 : 0), now, 0.25);
    this.rainGain.gain.setTargetAtTime(m * (raining ? 0.022 : 0), now, 0.3);
  }
}

// Renderer + EffectComposer with UnrealBloomPass
const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.25, 760);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
container.appendChild(renderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.58, // strength
  0.44, // radius
  0.70  // threshold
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
const lockReticleEl = document.getElementById('lock-reticle');
const lockLabelEl = document.getElementById('lock-label');
const helpModalEl = document.getElementById('help-modal');
const startBestEl = document.getElementById('start-best-stats');
const wastedBestEl = document.getElementById('wasted-best-stats');
const damageVigEl = document.getElementById('damage-vignette');
const speedLinesEl = document.getElementById('speed-lines');
const compassHeadingEl = document.getElementById('compass-heading');
const compassRingPipEl = document.getElementById('compass-ring-pip');
const evadeBarEl = document.getElementById('evade-bar');
const evadeFillEl = document.getElementById('evade-fill');
const radioModeTextEl = document.getElementById('radio-mode-text');
const eventToastEl = document.getElementById('event-toast');
const eventTitleEl = document.getElementById('event-title');
const eventValueEl = document.getElementById('event-value');
const playBtn = document.getElementById('play-btn');
const respawnBtn = document.getElementById('respawn-btn');
const cashEl = document.getElementById('cash-display');
const weaponNameEl = document.getElementById('weapon-name');
const weaponAmmoEl = document.getElementById('weapon-ammo');
const healthFillEl = document.getElementById('health-fill');
const armorFillEl = document.getElementById('armor-fill');
const camModeTextEl = document.getElementById('cam-mode-text');
const carBadgeTextEl = document.getElementById('car-badge-text');
const timeModeTextEl = document.getElementById('time-mode-text');
const rainModeTextEl = document.getElementById('rain-mode-text');
const muteModeTextEl = document.getElementById('mute-mode-text');
const wantedWrapEl = document.getElementById('wanted-stars');
const wantedStars = Array.from(wantedWrapEl.querySelectorAll('.star'));
const vehHudEl = document.getElementById('vehicle-hud');
const vehModeEl = document.getElementById('veh-mode');
const vehNameEl = document.getElementById('veh-name');
const speedNumEl = document.getElementById('speed-num');
const altNumEl = document.getElementById('alt-num');
const waveNumEl = document.getElementById('wave-num');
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
let rainOn = true;
let helpOpen = false;
let damageTimer = 0;
let toastTimer = 0;
const keys = new Set();

const CAR_ORDER = ['deluxo', 'spinner', 'suv'];
const STATS_KEY = 'schenghen_best_stats_v1';
const bestStats = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || '{}');
    return {
      cash: Number(raw.cash) || 0,
      wave: Number(raw.wave) || 1,
      topSpeed: Number(raw.topSpeed) || 0,
    };
  } catch {
    return { cash: 0, wave: 1, topSpeed: 0 };
  }
})();

function saveBestStats() {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(bestStats));
  } catch {
    // ignore storage errors
  }
}

function renderBestStats() {
  const html = `<span>BEST <b>$${bestStats.cash.toLocaleString()}</b></span><span>WAVE <b>${bestStats.wave}</b></span><span>TOP <b>${bestStats.topSpeed} MPH</b></span>`;
  if (startBestEl) startBestEl.innerHTML = html;
  if (wastedBestEl) wastedBestEl.innerHTML = html;
}
renderBestStats();

function updateBestStats() {
  let dirty = false;
  if (player.cash > bestStats.cash) {
    bestStats.cash = player.cash;
    dirty = true;
  }
  if (npcs.wave > bestStats.wave) {
    bestStats.wave = npcs.wave;
    dirty = true;
  }
  if (player.vehicle) {
    const mph = Math.round(player.vehicle.speed * 2.5);
    if (mph > bestStats.topSpeed) {
      bestStats.topSpeed = mph;
      dirty = true;
    }
  }
  if (dirty) {
    saveBestStats();
    renderBestStats();
  }
}

function showEvent(title, value) {
  eventTitleEl.textContent = title;
  eventValueEl.textContent = value;
  eventToastEl.classList.add('show');
  toastTimer = 2.0;
}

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
  if (started && !player.dead && !pointerLocked && !player.vehicle) {
    renderer.domElement.requestPointerLock();
  }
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
  if (!started) {
    if (e.code === 'Enter') playBtn.click();
    return;
  }
  if (player.dead) {
    if (e.code === 'Enter' || e.code === 'Space') respawnBtn.click();
    return;
  }

  if (e.code === 'Digit1') player.switchWeapon(0);
  if (e.code === 'Digit2') player.switchWeapon(1);
  if (e.code === 'Digit3') player.switchWeapon(2);
  if (e.code === 'KeyR' && !e.repeat) player.startReload();
  if (e.code === 'KeyV' && !e.repeat) player.toggleCameraMode();
  if (e.code === 'KeyT' && !e.repeat) {
    timeModeTextEl.textContent = world.cycleTimeOfDay();
  }
  if (e.code === 'KeyN' && !e.repeat) {
    rainOn = world.toggleRain();
    rainModeTextEl.textContent = rainOn ? 'RAIN' : 'DRY';
  }
  if (e.code === 'KeyM' && !e.repeat) {
    const muted = audio.toggleMute();
    muteModeTextEl.textContent = muted ? 'MUTE' : 'SFX';
  }
  if (e.code === 'KeyU' && !e.repeat) {
    audio.unlock();
    const st = audio.cycleRadio();
    radioModeTextEl.textContent = st === 'OFF' ? 'RADIO' : st.slice(0, 5);
    showEvent('SYNTHWAVE RADIO', st);
  }
  if (e.code === 'KeyG' && !e.repeat && player.vehicle) {
    player.vehicle.flying = !player.vehicle.flying;
  }
  if (e.code === 'KeyB' && !e.repeat && player.vehicle) {
    const curIdx = CAR_ORDER.indexOf(player.vehicle.type);
    const nextType = CAR_ORDER[(curIdx + 1) % CAR_ORDER.length];
    player.vehicle = vehicles.switchCarType(player.vehicle, nextType);
    showEvent('VEHICLE SWITCH', player.vehicle.name);
  }
  if (e.code === 'KeyH' && !e.repeat) {
    helpOpen = !helpOpen;
    helpModalEl.classList.toggle('hidden', !helpOpen);
  }
  if (e.code === 'Escape' && helpOpen) {
    helpOpen = false;
    helpModalEl.classList.add('hidden');
  }

  if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) {
    if (player.vehicle) {
      const car = player.vehicle;
      player.vehicle = null;
      player.mesh.position.set(
        car.group.position.x + Math.cos(car.yaw) * 2.8,
        car.group.position.y + 0.15,
        car.group.position.z - Math.sin(car.yaw) * 2.8
      );
      resolveCircleAABB(player.mesh.position, 0.55, player.mesh.position.y);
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
  showEvent('SCHENGHEN CITY', 'G TO FLY • SHIFT BOOST');
});

respawnBtn.addEventListener('click', () => {
  audio.unlock();
  document.body.classList.remove('wasted');
  player.reset();
  npcs.reset();
  vehicles.stratosphereAwarded = false;
  wastedOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');
  renderer.domElement.requestPointerLock();
});

let lastDistrict = '';
function getDistrictName(pos) {
  if (pos.y * 3.28 >= 320) return 'STRATOSPHERE';
  if (pos.x > 118) return 'COASTAL PIER';
  if (pos.x < -112) return 'SCHENGHEN HILLS';
  if (Math.abs(pos.x) < 16) return 'SKYWAY 101';
  return 'DOWNTOWN CORE';
}

function updateHUD(dt) {
  cashEl.textContent = `$${player.cash.toLocaleString()}`;
  const w = player.currentWeapon;
  weaponNameEl.textContent = player.reloadTimer > 0 ? 'RELOADING...' : w.name;
  weaponAmmoEl.innerHTML = `${player.mag[player.weaponIdx]} <span>/ ${player.reserve[player.weaponIdx]}</span>`;
  healthFillEl.style.width = `${player.health}%`;
  armorFillEl.style.width = `${player.armor}%`;
  camModeTextEl.textContent = player.firstPerson ? '1ST' : '3RD';

  wantedStars.forEach((s, i) => s.classList.toggle('active', i < npcs.wanted));
  wantedWrapEl.classList.toggle('evading', npcs.wanted > 0 && !npcs.inSight);
  if (evadeBarEl && evadeFillEl) {
    evadeBarEl.classList.toggle('hidden', npcs.wanted === 0 || npcs.evadeProgress <= 0.01);
    evadeFillEl.style.width = `${Math.round(npcs.evadeProgress * 100)}%`;
  }

  // Boost radial speed lines
  if (speedLinesEl) {
    const boostAmt = player.vehicle && player.vehicle.boosting ? 0.68 : player.vehicle && player.vehicle.speed > 56 ? 0.28 : 0;
    speedLinesEl.style.opacity = boostAmt.toFixed(2);
  }

  // Top-center Compass Heading + nearest Sky Ring diamond pip
  if (compassHeadingEl && compassRingPipEl) {
    const deg = ((-player.yaw * 180) / Math.PI % 360 + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const label = dirs[Math.round(deg / 45) % 8];
    compassHeadingEl.textContent = `${label}  ${Math.round(deg)}°`;
    if (npcs.nearestRingAngle !== null) {
      let rel = npcs.nearestRingAngle - player.yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const pct = Math.max(8, Math.min(92, 50 - (rel / Math.PI) * 90));
      compassRingPipEl.style.left = `${pct}%`;
      compassRingPipEl.style.opacity = '1';
    } else {
      compassRingPipEl.style.opacity = '0';
    }
  }

  crosshairEl.classList.toggle('hidden', !started || Boolean(player.vehicle) || player.dead);
  crosshairEl.classList.toggle('ads', ads);
  crosshairEl.classList.toggle('kick', player.recoilKick > 0.014);

  // Project soft lock-on target 3D position to 2D HUD reticle
  if (player.vehicle && vehicles.lockedTarget && !player.dead) {
    const projected = vehicles.lockedTarget.pos.clone().project(camera);
    if (projected.z > -1 && projected.z < 1) {
      const lx = (projected.x * 0.5 + 0.5) * window.innerWidth;
      const ly = (-projected.y * 0.5 + 0.5) * window.innerHeight;
      lockReticleEl.style.left = `${lx}px`;
      lockReticleEl.style.top = `${ly}px`;
      lockLabelEl.textContent = `${vehicles.lockedTarget.kind} ${Math.round(vehicles.lockedTarget.dist)}M`;
      lockReticleEl.classList.remove('hidden');
    } else {
      lockReticleEl.classList.add('hidden');
    }
  } else {
    lockReticleEl.classList.add('hidden');
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) eventToastEl.classList.remove('show');
  }

  if (player.vehicle) {
    const pv = player.vehicle;
    vehHudEl.classList.remove('hidden');
    vehHudEl.classList.toggle('flying', pv.flying);
    vehModeEl.textContent = pv.boosting ? 'BOOST' : pv.flying ? 'FLY' : 'DRIVE';
    vehNameEl.textContent = pv.name;
    if (carBadgeTextEl) carBadgeTextEl.textContent = pv.name.split(' ')[0];
    speedNumEl.textContent = Math.round(pv.speed * 2.5);
    altNumEl.textContent = Math.max(0, Math.round(pv.group.position.y * 3.28));
    waveNumEl.textContent = npcs.wave;
    const distPart = npcs.nextRingDist > 0 ? ` • ${npcs.nextRingDist}M` : '';
    ringNumEl.textContent = `${npcs.ringsCollected}/${npcs.rings.length}${distPart}`;
    boostFillEl.style.width = `${pv.boost.toFixed(0)}%`;
    actionPromptEl.classList.add('hidden');
  } else {
    if (carBadgeTextEl) carBadgeTextEl.textContent = 'CAR';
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
  const s = 0.8;
  const px = player.pos.x;
  const pz = player.pos.z;

  mctx.fillStyle = '#121824';
  mctx.fillRect(0, 0, w, h);

  // Coastline ocean & pier
  const coastX = cx + (132 - px) * s;
  mctx.fillStyle = '#0f364d';
  mctx.fillRect(coastX, 0, w, h);
  mctx.fillStyle = '#5c4e44';
  mctx.fillRect(cx + (122 - px) * s, cy + (-5.5 - pz) * s, 52 * s, 11 * s);

  // Highway & cross streets
  mctx.fillStyle = '#3c4252';
  mctx.fillRect(cx + (HIGHWAY_X - 12 - px) * s, 0, 24 * s, h);
  for (const rz of CROSS_ZS) {
    mctx.fillRect(0, cy + (rz - 7 - pz) * s, w, 14 * s);
  }

  // Elevated Maglev Sky-Train live cars on radar
  const trainPts = world.getTrainPositions ? world.getTrainPositions() : [];
  mctx.fillStyle = '#ff2ea6';
  for (const tp of trainPts) {
    const tx = cx + (tp.x - px) * s;
    const tz = cy + (tp.z - pz) * s;
    mctx.fillRect(tx - 2.2, tz - 2.2, 4.4, 4.4);
  }

  // Rooftop repair crates (green squares)
  mctx.fillStyle = '#38ff8c';
  for (const rp of npcs.repairs) {
    if (rp.cooldown > 0) continue;
    const rx = cx + (rp.mesh.position.x - px) * s;
    const rz = cy + (rp.mesh.position.z - pz) * s;
    mctx.fillRect(rx - 2, rz - 2, 4, 4);
  }

  // Sky Rings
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
  // Vehicles
  for (const v of vehicles.vehicles) {
    if (v === player.vehicle) continue;
    const vx = cx + (v.group.position.x - px) * s;
    const vz = cy + (v.group.position.z - pz) * s;
    mctx.fillStyle = v.isPolice && v.isChasing ? (flash ? '#ff3355' : '#2f9dff') : v.flying ? 'rgba(36,230,255,0.65)' : 'rgba(255,255,255,0.45)';
    mctx.fillRect(vx - 2.3, vz - 2.3, 4.6, 4.6);
  }

  // Aerial Drones
  for (const d of npcs.drones) {
    mctx.fillStyle = flash ? '#ff2ea6' : '#ffb838';
    mctx.beginPath();
    mctx.arc(cx + (d.group.position.x - px) * s, cy + (d.group.position.z - pz) * s, 2.8, 0, Math.PI * 2);
    mctx.fill();
  }

  // Helicopter icon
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

helpModalEl.addEventListener('click', () => {
  if (helpOpen) {
    helpOpen = false;
    helpModalEl.classList.add('hidden');
  }
});

let lastTime = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
  lastTime = now;
  const dt = player.dead ? rawDt * 0.25 : rawDt;
  const elapsed = now * 0.001;

  world.updateWorld(elapsed, dt, player.pos);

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
    if (player.mag[player.weaponIdx] < prevMag) npcs.addWanted(0.5);

    vehicles.ensurePoliceCars(npcs.wanted, player.pos);
    vehicles.update(dt, keys, player, camera, mouseDown, audio, npcs, showEvent);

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
      (combo, pos, color) => {
        audio.playRing(combo);
        if (pos) vehicles.spawnBurst(pos, color || 0x24e6ff, 22, 24);
      },
      showEvent,
      (pos) => {
        if (pos) vehicles.spawnBurst(pos, 0x38ff8c, 16, 16);
      }
    );

    updateBestStats();

    const distName = getDistrictName(player.pos);
    if (distName !== lastDistrict) {
      if (lastDistrict !== '') showEvent(distName, 'ENTERING SECTOR');
      lastDistrict = distName;
    }

    audio.updateRadio(rawDt);
    audio.updateLoops(
      player.vehicle ? player.vehicle.speed : 0,
      Boolean(player.vehicle),
      Boolean(player.vehicle && player.vehicle.flying),
      Boolean(player.vehicle && player.vehicle.boosting),
      npcs.wanted,
      npcs.heli.active,
      rainOn,
      elapsed
    );

    if (damageTimer > 0) {
      damageTimer -= rawDt;
      damageVigEl.style.opacity = Math.max(0, damageTimer / 0.22).toFixed(2);
    } else {
      damageVigEl.style.opacity = '0';
    }

    updateHUD(rawDt);
    drawMinimap();
  } else {
    // Cinematic skyline/bridge establishing orbit before PLAY
    camera.position.set(28 + Math.sin(elapsed * 0.16) * 24, 34, 72 + Math.cos(elapsed * 0.12) * 32);
    camera.lookAt(-20, 18, -28);
    vehicles.update(dt, new Set(), player, camera);
    npcs.update(dt, player, () => {}, () => {}, null);
  }

  composer.render();
}

requestAnimationFrame(animate);
