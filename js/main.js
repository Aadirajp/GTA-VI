import {
  WORLD_SIZE,
  REGION_ACCENTS,
  drawMap,
  drawMinimapBase,
  drawNightLights,
  getRegionAt,
  getSpawnPoint,
} from './map.js';
import {
  createPlayer,
  drawCollectibles,
  drawParticles,
  drawPlayer,
  drawSkids,
  drawVehicles,
  findNearestVehicle,
  spawnInitialWorldEntities,
  toggleVehicle,
  updateEntities,
} from './entities.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const miniCanvas = document.getElementById('minimapCanvas');
const mctx = miniCanvas.getContext('2d');

// HUD refs
const hudEl = document.getElementById('hud');
const startOverlay = document.getElementById('start-overlay');
const playBtn = document.getElementById('play-btn');
const cashEl = document.getElementById('cash-counter');
const collectibleEl = document.getElementById('collectible-counter');
const timeBadgeEl = document.getElementById('time-badge');
const speedValueEl = document.getElementById('speed-value');
const speedFillEl = document.getElementById('speed-fill');
const vehicleTagEl = document.getElementById('vehicle-tag');
const regionToastEl = document.getElementById('region-toast');
const regionToastNameEl = document.getElementById('region-toast-name');
const actionPromptEl = document.getElementById('action-prompt');
const wantedWrapEl = document.getElementById('wanted-stars');
const wantedStars = Array.from(wantedWrapEl.querySelectorAll('.star'));

// World & entities
const spawn = getSpawnPoint();
const player = createPlayer(spawn);
const { vehicles, collectibles } = spawnInitialWorldEntities(spawn);
// Start inside the starter sports car for instant action
player.vehicle = vehicles[0];
player.x = player.vehicle.x;
player.y = player.vehicle.y;

const cam = {
  x: player.x,
  y: player.y,
  zoom: 0.92,
  viewW: window.innerWidth,
  viewH: window.innerHeight,
};

let started = false;
let lastTime = 0;
let dayTime = 0.34; // Start in crisp late-afternoon golden light
let currentRegion = '';
let toastTimer = 0;
const keys = new Set();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cam.viewW = window.innerWidth;
  cam.viewH = window.innerHeight;
  canvas.width = Math.floor(cam.viewW * dpr);
  canvas.height = Math.floor(cam.viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Controls
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);

  if (!started) return;

  if (e.code === 'KeyE' && !e.repeat) {
    toggleVehicle(player, vehicles);
  }
  if (e.code === 'KeyT' && !e.repeat) {
    // Jump between Day (0.15) -> Sunset (0.58) -> Night (0.85)
    if (dayTime < 0.45) dayTime = 0.58;
    else if (dayTime < 0.72) dayTime = 0.85;
    else dayTime = 0.15;
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

playBtn.addEventListener('click', () => {
  started = true;
  startOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');
  showRegionToast(getRegionAt(player.x, player.y));
});

function showRegionToast(name) {
  currentRegion = name;
  regionToastNameEl.textContent = name.toUpperCase();
  regionToastNameEl.style.color = REGION_ACCENTS[name] || '#ffffff';
  regionToastEl.classList.add('show');
  toastTimer = 2.8;
}

function getLightingState(t) {
  // t in [0, 1): 0..0.48 Day, 0.48..0.68 Sunset, 0.68..0.92 Night, 0.92..1.0 Dawn
  if (t < 0.48) {
    return { label: 'DAY', nightAlpha: 0, tint: null };
  }
  if (t < 0.68) {
    const k = (t - 0.48) / 0.2;
    const peak = Math.sin(k * Math.PI);
    return {
      label: 'SUNSET',
      nightAlpha: k * 0.48,
      tint: `rgba(255, 108, 120, ${(peak * 0.28).toFixed(3)})`,
    };
  }
  if (t < 0.92) {
    return { label: 'NIGHT', nightAlpha: 0.92, tint: 'rgba(10, 16, 46, 0.48)' };
  }
  const k = (t - 0.92) / 0.08;
  return {
    label: 'DAWN',
    nightAlpha: (1 - k) * 0.75,
    tint: `rgba(255, 165, 110, ${((1 - k) * 0.22).toFixed(3)})`,
  };
}

function updateHUD(dt, lightLabel) {
  cashEl.textContent = `$${player.cash.toLocaleString()}`;
  collectibleEl.textContent = `${player.collectedCount} / ${collectibles.length}`;
  timeBadgeEl.textContent = lightLabel;

  const mph = Math.round(player.speed * 0.24);
  speedValueEl.textContent = mph;
  const maxRef = player.vehicle ? player.vehicle.maxSpeed : 200;
  speedFillEl.style.width = `${Math.min(100, (player.speed / maxRef) * 100).toFixed(1)}%`;
  vehicleTagEl.textContent = player.vehicle ? player.vehicle.name : 'ON FOOT';

  wantedStars.forEach((star, i) => {
    star.classList.toggle('active', i < player.wanted);
  });
  wantedWrapEl.classList.toggle('evading', player.wanted > 0 && !player.inSight);

  const region = getRegionAt(player.x, player.y);
  if (region !== currentRegion) {
    showRegionToast(region);
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) regionToastEl.classList.remove('show');
  }

  if (!player.vehicle) {
    const near = findNearestVehicle(player, vehicles, 86);
    actionPromptEl.classList.toggle('hidden', !near);
    if (near) {
      actionPromptEl.innerHTML = `Press <kbd>E</kbd> to enter ${near.name}`;
    }
  } else {
    actionPromptEl.classList.add('hidden');
  }
}

function drawMinimap() {
  const s = miniCanvas.width / WORLD_SIZE;
  mctx.clearRect(0, 0, miniCanvas.width, miniCanvas.height);
  drawMinimapBase(mctx);

  // Collectibles
  for (let i = 0; i < collectibles.length; i++) {
    const c = collectibles[i];
    if (c.collected) continue;
    mctx.fillStyle = c.kind === 'flamingo' ? '#ff2ea6' : '#7effa6';
    mctx.beginPath();
    mctx.arc(c.x * s, c.y * s, 2.8, 0, Math.PI * 2);
    mctx.fill();
  }

  // Police & ambient traffic
  const flash = Math.sin(performance.now() * 0.015) > 0;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v === player.vehicle) continue;
    if (v.isPolice && v.isChasing) {
      mctx.fillStyle = flash ? '#ff2a4b' : '#249dff';
      mctx.beginPath();
      mctx.arc(v.x * s, v.y * s, 3.4, 0, Math.PI * 2);
      mctx.fill();
    } else if (v.isAI) {
      mctx.fillStyle = 'rgba(255,255,255,0.45)';
      mctx.fillRect(v.x * s - 1, v.y * s - 1, 2, 2);
    }
  }

  // Player directional arrow
  mctx.save();
  mctx.translate(player.x * s, player.y * s);
  mctx.rotate(player.angle);
  mctx.fillStyle = '#24e6ff';
  mctx.strokeStyle = '#080b12';
  mctx.lineWidth = 1.5;
  mctx.beginPath();
  mctx.moveTo(6.5, 0);
  mctx.lineTo(-4.5, -4);
  mctx.lineTo(-2.5, 0);
  mctx.lineTo(-4.5, 4);
  mctx.closePath();
  mctx.fill();
  mctx.stroke();
  mctx.restore();
}

function frame(now) {
  const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
  lastTime = now;

  // Day/sunset/night progression (~120s per full cycle)
  dayTime = (dayTime + dt / 120) % 1;
  const light = getLightingState(dayTime);

  if (started) {
    updateEntities(dt, keys, player, vehicles, collectibles, () => {
      cashEl.style.transform = 'scale(1.12)';
      setTimeout(() => (cashEl.style.transform = 'scale(1)'), 140);
    });
  } else {
    // Gentle scenic camera drift over Vice City before start
    cam.x = spawn.x + Math.sin(now * 0.00025) * 140;
    cam.y = spawn.y + Math.cos(now * 0.00018) * 120;
    cam.zoom = 0.78;
  }

  if (started) {
    // Velocity look-ahead & smooth camera lerp
    const lookX = player.vehicle ? Math.cos(player.angle) * Math.min(115, player.speed * 0.24) : 0;
    const lookY = player.vehicle ? Math.sin(player.angle) * Math.min(115, player.speed * 0.24) : 0;
    const targetX = player.x + lookX;
    const targetY = player.y + lookY;
    const lerp = 1 - Math.exp(-6.5 * dt);
    cam.x += (targetX - cam.x) * lerp;
    cam.y += (targetY - cam.y) * lerp;

    // Subtle zoom-out at high speed
    const targetZoom = player.vehicle
      ? 0.96 - Math.min(0.28, (player.speed / 560) * 0.28)
      : 1.06;
    cam.zoom += (targetZoom - cam.zoom) * (1 - Math.exp(-3.8 * dt));
  }

  // Render world
  ctx.fillStyle = '#0c3e59';
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  ctx.save();
  ctx.translate(cam.viewW / 2, cam.viewH / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawMap(ctx, cam);
  drawSkids(ctx);
  drawCollectibles(ctx, collectibles);
  drawVehicles(ctx, vehicles, light.nightAlpha);
  drawPlayer(ctx, player);
  drawParticles(ctx);

  // Night streetlights & neon trim glow
  drawNightLights(ctx, cam, light.nightAlpha);
  ctx.restore();

  // Atmospheric tint overlay (sunset/night/dawn)
  if (light.tint) {
    ctx.fillStyle = light.tint;
    ctx.fillRect(0, 0, cam.viewW, cam.viewH);
  }

  // Subtle vignette for crisp contrast
  const vig = ctx.createRadialGradient(
    cam.viewW / 2,
    cam.viewH / 2,
    Math.min(cam.viewW, cam.viewH) * 0.34,
    cam.viewW / 2,
    cam.viewH / 2,
    Math.max(cam.viewW, cam.viewH) * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(6, 8, 18, 0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, cam.viewW, cam.viewH);

  if (started) {
    updateHUD(dt, light.label);
    drawMinimap();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
