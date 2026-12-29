import * as THREE from 'three';
import { ROAD_XS, ROAD_ZS, WORLD_MAX_X, WORLD_MIN, buildWorld } from './world.js';
import { PlayerController } from './player.js';
import { VehicleManager } from './vehicles.js';
import { NPCManager } from './npcs.js';

// Lightweight Web Audio API procedural sound effects
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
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
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();

    // Police siren
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 620;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);
    this.sirenOsc.start();
  }

  playShot(kind) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = kind === 'shotgun' ? 0.28 : kind === 'smg' ? 0.085 : 0.14;

    // Noise burst
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'shotgun' ? 900 : kind === 'smg' ? 2200 : 1600;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kind === 'shotgun' ? 0.24 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    noise.start(now);

    // Low punch oscillator
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.frequency.setValueAtTime(kind === 'shotgun' ? 140 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + dur);
    og.gain.setValueAtTime(0.16, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(og);
    og.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.setValueAtTime(680, now + 0.08);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  updateLoops(vehicleSpeed, driving, wantedActive, time) {
    if (!this.ctx || !this.engineGain || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (driving) {
      this.engineOsc.frequency.setTargetAtTime(52 + vehicleSpeed * 3.1, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.032 + Math.min(0.035, vehicleSpeed * 0.001), now, 0.1);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.15);
    }

    if (wantedActive) {
      this.sirenOsc.frequency.setTargetAtTime(660 + Math.sin(time * 5.2) * 210, now, 0.05);
      this.sirenGain.gain.setTargetAtTime(0.016, now, 0.25);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.25);
    }
  }
}

// Renderer & Scene
const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 620);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const audio = new SoundEngine();
const world = buildWorld(scene);
const player = new PlayerController(scene, camera, audio);
const vehicles = new VehicleManager(scene);
const npcs = new NPCManager(scene);

// HUD elements
const startOverlay = document.getElementById('start-overlay');
const wastedOverlay = document.getElementById('wasted-overlay');
const hudEl = document.getElementById('hud');
const crosshairEl = document.getElementById('crosshair');
const damageFlashEl = document.getElementById('damage-flash');
const playBtn = document.getElementById('play-btn');
const respawnBtn = document.getElementById('respawn-btn');
const cashEl = document.getElementById('cash-display');
const weaponNameEl = document.getElementById('weapon-name');
const weaponAmmoEl = document.getElementById('weapon-ammo');
const armorFillEl = document.getElementById('armor-fill');
const healthFillEl = document.getElementById('health-fill');
const wantedWrapEl = document.getElementById('wanted-stars');
const wantedStars = Array.from(wantedWrapEl.querySelectorAll('.star'));
const carHudEl = document.getElementById('hud-bottom-right');
const carNameEl = document.getElementById('car-name');
const speedNumEl = document.getElementById('speed-num');
const actionPromptEl = document.getElementById('action-prompt');
const lockHintEl = document.getElementById('lock-hint');
const miniCanvas = document.getElementById('minimapCanvas');
const mctx = miniCanvas.getContext('2d');

let started = false;
let mouseDown = false;
let pointerLocked = false;
let damageFlashTimer = 0;
const keys = new Set();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  lockHintEl.classList.toggle('hidden', !started || pointerLocked || Boolean(player.vehicle) || player.dead);
});

renderer.domElement.addEventListener('click', () => {
  if (started && !player.dead && !pointerLocked) {
    renderer.domElement.requestPointerLock();
  }
});

window.addEventListener('mousemove', (e) => {
  if (!started || !pointerLocked || player.dead || player.vehicle) return;
  player.yaw -= e.movementX * 0.0028;
  player.pitch = Math.max(-0.62, Math.min(0.48, player.pitch - e.movementY * 0.0024));
});

window.addEventListener('mousedown', (e) => {
  if (e.button === 0 && started && !player.dead) {
    audio.unlock();
    mouseDown = true;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseDown = false;
});

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);
  if (!started || player.dead) return;

  if (e.code === 'Digit1') player.switchWeapon(0);
  if (e.code === 'Digit2') player.switchWeapon(1);
  if (e.code === 'Digit3') player.switchWeapon(2);
  if (e.code === 'KeyR' && !e.repeat) player.startReload();

  if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) {
    if (player.vehicle) {
      const car = player.vehicle;
      player.vehicle = null;
      player.mesh.position.set(
        car.group.position.x - Math.cos(car.yaw) * 2.8,
        0.24,
        car.group.position.z + Math.sin(car.yaw) * 2.8
      );
      player.mesh.visible = true;
    } else {
      const near = vehicles.findNearest(player.pos, 5.5);
      if (near) {
        near.isAI = false;
        near.isChasing = false;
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
  weaponAmmoEl.innerHTML = `${player.mag[player.weaponIdx]} <span class="ammo-sep">/</span> ${player.reserve[player.weaponIdx]}`;
  armorFillEl.style.width = `${player.armor}%`;
  healthFillEl.style.width = `${player.health}%`;

  wantedStars.forEach((star, i) => star.classList.toggle('active', i < npcs.wanted));
  wantedWrapEl.classList.toggle('evading', npcs.wanted > 0 && !npcs.inSight);

  crosshairEl.classList.toggle('hidden', !started || Boolean(player.vehicle) || player.dead);
  crosshairEl.classList.toggle('kick', player.recoilKick > 0.012);

  if (player.vehicle) {
    carHudEl.classList.remove('hidden');
    carNameEl.textContent = player.vehicle.name;
    speedNumEl.textContent = Math.round(player.vehicle.speed * 2.4);
    actionPromptEl.classList.add('hidden');
  } else {
    carHudEl.classList.add('hidden');
    const near = vehicles.findNearest(player.pos, 5.5);
    actionPromptEl.classList.toggle('hidden', !near || player.dead);
    if (near) actionPromptEl.innerHTML = `Press <kbd>F</kbd> to enter ${near.name}`;
  }
}

function drawMinimap() {
  const size = miniCanvas.width;
  const half = size * 0.5;
  const scale = 1.05; // pixels per world unit

  mctx.clearRect(0, 0, size, size);
  mctx.save();
  mctx.beginPath();
  mctx.arc(half, half, half, 0, Math.PI * 2);
  mctx.clip();

  // Ocean & ground backdrop
  mctx.fillStyle = '#1c1830';
  mctx.fillRect(0, 0, size, size);

  const px = player.pos.x;
  const pz = player.pos.z;

  // Beach + Ocean strip
  const beachX = half + (132 - px) * scale;
  mctx.fillStyle = '#d9bc86';
  mctx.fillRect(beachX, 0, 48 * scale, size);
  mctx.fillStyle = '#127a94';
  mctx.fillRect(beachX + 42 * scale, 0, 300, size);

  // City road grid
  mctx.strokeStyle = '#4e4866';
  mctx.lineWidth = 10;
  for (const rx of ROAD_XS) {
    const sx = half + (rx - px) * scale;
    mctx.beginPath();
    mctx.moveTo(sx, half + (WORLD_MIN - pz) * scale);
    mctx.lineTo(sx, half + (142 - pz) * scale);
    mctx.stroke();
  }
  for (const rz of ROAD_ZS) {
    const sz = half + (rz - pz) * scale;
    mctx.beginPath();
    mctx.moveTo(half + (WORLD_MIN - px) * scale, sz);
    mctx.lineTo(half + (132 - px) * scale, sz);
    mctx.stroke();
  }

  // Cash pickups
  for (const c of npcs.cashPickups) {
    mctx.fillStyle = '#7effa6';
    mctx.beginPath();
    mctx.arc(half + (c.mesh.position.x - px) * scale, half + (c.mesh.position.z - pz) * scale, 3, 0, Math.PI * 2);
    mctx.fill();
  }

  // Vehicles
  const flash = Math.sin(performance.now() * 0.016) > 0;
  for (const v of vehicles.vehicles) {
    if (v === player.vehicle) continue;
    const vx = half + (v.group.position.x - px) * scale;
    const vz = half + (v.group.position.z - pz) * scale;
    mctx.fillStyle = v.isPolice && v.isChasing ? (flash ? '#ff2a4b' : '#249dff') : 'rgba(255,255,255,0.55)';
    mctx.fillRect(vx - 2.5, vz - 2.5, 5, 5);
  }

  // Cops on foot
  for (const n of npcs.npcs) {
    if (!n.isPolice || n.dead) continue;
    const nx = half + (n.rig.group.position.x - px) * scale;
    const nz = half + (n.rig.group.position.z - pz) * scale;
    mctx.fillStyle = flash ? '#ff2a4b' : '#249dff';
    mctx.beginPath();
    mctx.arc(nx, nz, 3.2, 0, Math.PI * 2);
    mctx.fill();
  }

  // Player arrow at center
  mctx.save();
  mctx.translate(half, half);
  mctx.rotate(-player.yaw);
  mctx.fillStyle = '#24e6ff';
  mctx.strokeStyle = '#0c0814';
  mctx.lineWidth = 1.5;
  mctx.beginPath();
  mctx.moveTo(0, -7);
  mctx.lineTo(5, 5);
  mctx.lineTo(0, 2.5);
  mctx.lineTo(-5, 5);
  mctx.closePath();
  mctx.fill();
  mctx.stroke();
  mctx.restore();

  mctx.restore();
}

let lastTime = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
  lastTime = now;
  const elapsed = now * 0.001;

  world.updateWorld(elapsed);

  if (started && !player.dead) {
    const prevMag = player.mag[player.weaponIdx];
    player.update(dt, keys, mouseDown, npcs.npcs, (npc, dmg) => {
      npcs.damageNPC(npc, dmg);
    });
    if (player.mag[player.weaponIdx] < prevMag) {
      npcs.panicNearby(player.pos, 40);
    }

    vehicles.ensurePoliceCars(npcs.wanted, player.pos);
    vehicles.update(dt, keys, player, camera);

    npcs.update(dt, player, (dmg) => {
      damageFlashTimer = 0.24;
      const died = player.takeDamage(dmg);
      if (died) {
        if (document.pointerLockElement) document.exitPointerLock();
        hudEl.classList.add('hidden');
        crosshairEl.classList.add('hidden');
        wastedOverlay.classList.remove('hidden');
      }
    });

    audio.updateLoops(
      player.vehicle ? player.vehicle.speed : 0,
      Boolean(player.vehicle),
      npcs.wanted > 0,
      elapsed
    );

    if (damageFlashTimer > 0) {
      damageFlashTimer -= dt;
      damageFlashEl.style.opacity = Math.max(0, damageFlashTimer / 0.24).toFixed(2);
    } else {
      damageFlashEl.style.opacity = '0';
    }

    updateHUD();
    drawMinimap();
  } else if (!started) {
    // Scenic rotating Ocean Beach camera before PLAY
    camera.position.set(148 + Math.sin(elapsed * 0.18) * 18, 28, 36 + Math.cos(elapsed * 0.14) * 32);
    camera.lookAt(55, 8, -10);
    vehicles.update(dt, new Set(), player, camera);
    npcs.update(dt, player, () => {});
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
