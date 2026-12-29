import {
  WORLD_SIZE,
  checkBuildingCollision,
  getCollectibleSpots,
  getTrafficRoutes,
  isWater,
} from './map.js';

export const VEHICLE_TYPES = {
  sports: {
    name: 'CHEETAH GT',
    w: 26,
    l: 52,
    maxSpeed: 540,
    accel: 460,
    brake: 520,
    turnRate: 2.95,
    grip: 7.4,
    driftGrip: 2.2,
    colors: ['#ff2ea6', '#24e6ff', '#ff5a36', '#f7d154'],
    stripe: '#ffffff',
  },
  muscle: {
    name: 'SABRE V8',
    w: 28,
    l: 56,
    maxSpeed: 470,
    accel: 420,
    brake: 460,
    turnRate: 2.55,
    grip: 6.2,
    driftGrip: 1.85,
    colors: ['#ffae34', '#c9382e', '#2d7a64', '#39465e'],
    stripe: '#14171f',
  },
  police: {
    name: 'LPD CRUISER',
    w: 27,
    l: 54,
    maxSpeed: 500,
    accel: 440,
    brake: 490,
    turnRate: 2.85,
    grip: 7.2,
    driftGrip: 2.1,
    colors: ['#161b26'],
    stripe: '#f4f6fa',
  },
  compact: {
    name: 'BRIOSO',
    w: 24,
    l: 42,
    maxSpeed: 390,
    accel: 360,
    brake: 450,
    turnRate: 3.15,
    grip: 8.2,
    driftGrip: 2.6,
    colors: ['#32c8b0', '#e66ba8', '#7d9bff', '#d9d9e0'],
    stripe: null,
  },
};

const SKID_MAX = 420;
const skids = [];
const particles = [];

export function createVehicle(type, x, y, angle = 0, options = {}) {
  const spec = VEHICLE_TYPES[type] || VEHICLE_TYPES.compact;
  const color = options.color || spec.colors[Math.floor(Math.random() * spec.colors.length)];
  return {
    type,
    name: spec.name,
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    speed: 0,
    steer: 0,
    w: spec.w,
    l: spec.l,
    r: Math.max(spec.w, spec.l) * 0.42,
    color,
    stripe: spec.stripe,
    maxSpeed: spec.maxSpeed,
    accel: spec.accel,
    brake: spec.brake,
    turnRate: spec.turnRate,
    grip: spec.grip,
    driftGrip: spec.driftGrip,
    isPolice: type === 'police',
    isAI: Boolean(options.isAI),
    isChasing: Boolean(options.isChasing),
    route: options.route || null,
    routeIdx: options.routeIdx || 0,
    aiSpeedFactor: options.aiSpeedFactor || 0.48 + Math.random() * 0.16,
    braking: false,
    drifting: false,
    sirenPhase: Math.random() * Math.PI * 2,
    hitCooldown: 0,
  };
}

export function createPlayer(spawn) {
  return {
    x: spawn.x + 42,
    y: spawn.y,
    angle: spawn.angle,
    r: 10,
    speed: 0,
    vehicle: null,
    walkPhase: 0,
    cash: 0,
    collectedCount: 0,
    wanted: 0, // 0..3
    wantedScore: 0,
    evadeTimer: 0,
    inSight: false,
  };
}

export function spawnInitialWorldEntities(spawn) {
  const vehicles = [];
  // Player starter sports car right beside spawn
  const starter = createVehicle('sports', spawn.x, spawn.y, spawn.angle, {
    color: '#ff2ea6',
  });
  vehicles.push(starter);

  // Parked showcase vehicles near Vice City Avenue
  vehicles.push(createVehicle('muscle', spawn.x + 120, spawn.y - 260, -Math.PI / 2, { color: '#ffae34' }));
  vehicles.push(createVehicle('compact', spawn.x - 120, spawn.y + 180, Math.PI / 2, { color: '#24e6ff' }));

  // Ambient traffic cruising connected road loops
  const routes = getTrafficRoutes();
  const pool = ['sports', 'muscle', 'compact', 'compact', 'muscle'];
  for (let rIdx = 0; rIdx < routes.length; rIdx++) {
    const route = routes[rIdx];
    const count = rIdx < 3 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const pIdx = i % route.length;
      const next = route[(pIdx + 1) % route.length];
      const p = route[pIdx];
      const t = 0.18 + (i * 0.22) % 0.65;
      const vx = p.x + (next.x - p.x) * t;
      const vy = p.y + (next.y - p.y) * t;
      const angle = Math.atan2(next.y - p.y, next.x - p.x);
      const type = pool[(rIdx + i) % pool.length];
      vehicles.push(
        createVehicle(type, vx, vy, angle, {
          isAI: true,
          route,
          routeIdx: (pIdx + 1) % route.length,
        })
      );
    }
  }

  // Collectibles across all 6 regions
  const collectibles = getCollectibleSpots().map((spot, idx) => ({
    id: idx,
    x: spot.x,
    y: spot.y,
    kind: spot.kind,
    value: spot.kind === 'flamingo' ? 1500 : 1000,
    collected: false,
    phase: idx * 0.9,
  }));

  return { vehicles, collectibles };
}

function addSkid(x1, y1, x2, y2, alpha = 0.42) {
  skids.push({ x1, y1, x2, y2, alpha });
  if (skids.length > SKID_MAX) skids.shift();
}

export function spawnParticles(x, y, color, count = 8, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.35 + Math.random() * 0.85);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      size: 2 + Math.random() * 3.5,
      color,
    });
  }
}

function triggerWantedCrash(player, intensity) {
  if (intensity < 140) return;
  player.wantedScore = Math.min(3.5, player.wantedScore + (intensity > 280 ? 1.15 : 0.65));
  const newLevel = Math.min(3, Math.ceil(player.wantedScore));
  if (newLevel > player.wanted) {
    player.wanted = newLevel;
  }
  player.evadeTimer = 0;
  player.inSight = true;
}

function updateVehiclePhysics(v, dt, throttle, steerInput, handbrake, player) {
  const prevX = v.x;
  const prevY = v.y;
  const fx = Math.cos(v.angle);
  const fy = Math.sin(v.angle);
  const rx = -fy;
  const ry = fx;

  let forwardVel = v.vx * fx + v.vy * fy;
  let lateralVel = v.vx * rx + v.vy * ry;

  v.braking = false;
  v.drifting = false;

  if (throttle > 0) {
    forwardVel += throttle * v.accel * dt;
  } else if (throttle < 0) {
    if (forwardVel > 25) {
      forwardVel -= v.brake * dt;
      v.braking = true;
    } else {
      forwardVel += throttle * v.accel * 0.6 * dt;
    }
  } else {
    forwardVel *= Math.exp(-1.9 * dt);
  }

  if (handbrake) {
    forwardVel *= Math.exp(-2.8 * dt);
    v.braking = true;
    v.drifting = Math.abs(forwardVel) > 85;
  }

  // Clamp top speed
  const maxRev = -v.maxSpeed * 0.36;
  forwardVel = Math.max(maxRev, Math.min(v.maxSpeed, forwardVel));

  // Steering scales smoothly with speed
  const speedRatio = Math.min(1, Math.abs(forwardVel) / 150);
  const dirSign = forwardVel >= -5 ? 1 : -1;
  const steerBoost = handbrake ? 1.38 : 1.0;
  v.steer = steerInput;
  v.angle += steerInput * v.turnRate * steerBoost * speedRatio * dirSign * dt;

  // Lateral grip / drift slip
  const activeGrip = handbrake ? v.driftGrip : v.grip;
  lateralVel *= Math.exp(-activeGrip * dt);

  if (Math.abs(lateralVel) > 72 && Math.abs(forwardVel) > 120) {
    v.drifting = true;
  }

  // Recombine velocity along updated heading
  const nfx = Math.cos(v.angle);
  const nfy = Math.sin(v.angle);
  const nrx = -nfy;
  const nry = nfx;
  v.vx = nfx * forwardVel + nrx * lateralVel;
  v.vy = nfy * forwardVel + nry * lateralVel;
  v.speed = Math.hypot(v.vx, v.vy);

  // Move with building & water checks
  const nextX = v.x + v.vx * dt;
  const nextY = v.y + v.vy * dt;

  let collided = false;
  if (checkBuildingCollision(nextX, v.y, v.r) || isWater(nextX, v.y)) {
    v.vx *= -0.35;
    collided = true;
  } else {
    v.x = nextX;
  }

  if (checkBuildingCollision(v.x, nextY, v.r) || isWater(v.x, nextY)) {
    v.vy *= -0.35;
    collided = true;
  } else {
    v.y = nextY;
  }

  if (collided && v === player.vehicle && v.speed > 180) {
    spawnParticles(v.x + nfx * 18, v.y + nfy * 18, '#ffae34', 6, 150);
    if (v.speed > 260) {
      triggerWantedCrash(player, v.speed * 0.75);
    }
  }

  // Tire skid marks & smoke during drift
  if (v.drifting) {
    const rearOff = -v.l * 0.34;
    const sideOff = v.w * 0.36;
    for (const s of [-1, 1]) {
      const px = prevX + Math.cos(v.angle) * rearOff - Math.sin(v.angle) * sideOff * s;
      const py = prevY + Math.sin(v.angle) * rearOff + Math.cos(v.angle) * sideOff * s;
      const cx = v.x + Math.cos(v.angle) * rearOff - Math.sin(v.angle) * sideOff * s;
      const cy = v.y + Math.sin(v.angle) * rearOff + Math.cos(v.angle) * sideOff * s;
      addSkid(px, py, cx, cy, 0.42);
    }
    if (Math.random() < 0.45) {
      spawnParticles(v.x + nfx * rearOff, v.y + nfy * rearOff, 'rgba(220,226,236,0.55)', 1, 35);
    }
  }

  if (v.hitCooldown > 0) v.hitCooldown -= dt;
  v.sirenPhase += dt * 11;
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function updateAIVehicle(v, dt, player) {
  let targetX = v.x;
  let targetY = v.y;
  let desiredSpeed = v.maxSpeed * v.aiSpeedFactor;

  if (v.isChasing) {
    targetX = player.x;
    targetY = player.y;
    desiredSpeed = player.wanted >= 2 ? v.maxSpeed * 0.88 : v.maxSpeed * 0.74;
    const d = Math.hypot(targetX - v.x, targetY - v.y);
    if (d < 70) desiredSpeed = v.maxSpeed * 0.4;
  } else if (v.route) {
    const wp = v.route[v.routeIdx];
    targetX = wp.x;
    targetY = wp.y;
    if (Math.hypot(targetX - v.x, targetY - v.y) < 120) {
      v.routeIdx = (v.routeIdx + 1) % v.route.length;
    }
  }

  const desiredAngle = Math.atan2(targetY - v.y, targetX - v.x);
  const diff = normalizeAngle(desiredAngle - v.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  const turnPenalty = Math.abs(diff) > 0.7 ? 0.55 : 1;
  const throttle = v.speed < desiredSpeed * turnPenalty ? 0.92 : -0.2;

  updateVehiclePhysics(v, dt, throttle, steer, false, player);
}

export function findNearestVehicle(player, vehicles, maxDist = 78) {
  let best = null;
  let bestD = maxDist;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const d = Math.hypot(v.x - player.x, v.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

export function toggleVehicle(player, vehicles) {
  if (player.vehicle) {
    const v = player.vehicle;
    // Exit to the left side of the vehicle
    const lx = v.x + Math.sin(v.angle) * (v.w * 0.95 + 14);
    const ly = v.y - Math.cos(v.angle) * (v.w * 0.95 + 14);
    player.x = checkBuildingCollision(lx, ly, player.r) ? v.x : lx;
    player.y = checkBuildingCollision(lx, ly, player.r) ? v.y : ly;
    player.vehicle = null;
    player.speed = 0;
    return;
  }

  const nearest = findNearestVehicle(player, vehicles, 86);
  if (nearest) {
    nearest.isAI = false;
    nearest.isChasing = false;
    player.vehicle = nearest;
    player.x = nearest.x;
    player.y = nearest.y;
  }
}

export function updateEntities(dt, keys, player, vehicles, collectibles, onCollect) {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const handbrake = keys.has('Space');

  // 1. Player update
  if (player.vehicle) {
    const throttle = (up ? 1 : 0) - (down ? 1 : 0);
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    updateVehiclePhysics(player.vehicle, dt, throttle, steer, handbrake, player);
    player.x = player.vehicle.x;
    player.y = player.vehicle.y;
    player.angle = player.vehicle.angle;
    player.speed = player.vehicle.speed;
  } else {
    let mx = (right ? 1 : 0) - (left ? 1 : 0);
    let my = (down ? 1 : 0) - (up ? 1 : 0);
    const len = Math.hypot(mx, my);
    if (len > 0) {
      mx /= len;
      my /= len;
      const walkSpeed = 195;
      const nx = player.x + mx * walkSpeed * dt;
      const ny = player.y + my * walkSpeed * dt;
      if (!checkBuildingCollision(nx, player.y, player.r) && !isWater(nx, player.y)) player.x = nx;
      if (!checkBuildingCollision(player.x, ny, player.r) && !isWater(player.x, ny)) player.y = ny;
      player.angle = Math.atan2(my, mx);
      player.speed = walkSpeed;
      player.walkPhase += dt * 12;
    } else {
      player.speed = 0;
    }
  }

  // 2. AI vehicles
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v === player.vehicle) continue;
    if (v.isAI || v.isChasing) {
      updateAIVehicle(v, dt, player);
    } else {
      // Parked vehicle friction decay
      v.vx *= Math.exp(-3.2 * dt);
      v.vy *= Math.exp(-3.2 * dt);
      v.speed = Math.hypot(v.vx, v.vy);
      if (v.speed > 4) {
        v.x += v.vx * dt;
        v.y += v.vy * dt;
      }
      v.braking = false;
      v.drifting = false;
    }
  }

  // 3. Vehicle-to-vehicle collisions
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.r + b.r;
      if (dist > 0.01 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.52;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const relSpeed = Math.hypot(rvx, rvy);
        const impulse = Math.max(40, -(rvx * nx + rvy * ny) * 0.72);
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;

        if ((a === player.vehicle || b === player.vehicle) && relSpeed > 110) {
          spawnParticles((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, '#ffae34', 10, 175);
          if (a.isPolice || b.isPolice || relSpeed > 155) {
            triggerWantedCrash(player, relSpeed);
          }
        }
      }
    }
  }

  // 4. Wanted system & police spawning / evasion
  if (player.wanted > 0) {
    const policeList = vehicles.filter((v) => v.isPolice && v.isChasing);
    const desiredPolice = Math.min(4, player.wanted + (player.wanted === 3 ? 1 : 0));

    if (policeList.length < desiredPolice) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 540 + Math.random() * 200;
      const sx = Math.max(200, Math.min(WORLD_SIZE - 200, player.x + Math.cos(angle) * dist));
      const sy = Math.max(200, Math.min(WORLD_SIZE - 200, player.y + Math.sin(angle) * dist));
      if (!checkBuildingCollision(sx, sy, 28) && !isWater(sx, sy)) {
        const cop = createVehicle('police', sx, sy, Math.atan2(player.y - sy, player.x - sx), {
          isAI: true,
          isChasing: true,
        });
        vehicles.push(cop);
      }
    }

    let closestCop = Infinity;
    for (const cop of policeList) {
      const d = Math.hypot(cop.x - player.x, cop.y - player.y);
      if (d < closestCop) closestCop = d;
    }

    player.inSight = closestCop < 760;
    if (!player.inSight) {
      player.evadeTimer += dt;
      if (player.evadeTimer > 7.5) {
        player.wanted = 0;
        player.wantedScore = 0;
        player.evadeTimer = 0;
        // Despawn chasing police smoothly by releasing them
        for (let i = vehicles.length - 1; i >= 0; i--) {
          if (vehicles[i].isChasing && vehicles[i] !== player.vehicle) {
            vehicles.splice(i, 1);
          }
        }
      }
    } else {
      player.evadeTimer = 0;
    }
  }

  // 5. Collectibles pickup
  for (let i = 0; i < collectibles.length; i++) {
    const c = collectibles[i];
    if (c.collected) continue;
    c.phase += dt * 3.5;
    if (Math.hypot(player.x - c.x, player.y - c.y) < 38) {
      c.collected = true;
      player.cash += c.value;
      player.collectedCount += 1;
      spawnParticles(c.x, c.y, c.kind === 'flamingo' ? '#ff2ea6' : '#7effa6', 16, 180);
      if (onCollect) onCollect(c);
    }
  }

  // 6. Fade skids & update particles
  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].alpha -= dt * 0.025;
    if (skids[i].alpha <= 0.01) skids.splice(i, 1);
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-3.5 * dt);
    p.vy *= Math.exp(-3.5 * dt);
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

export function drawSkids(ctx) {
  ctx.save();
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < skids.length; i++) {
    const s = skids[i];
    ctx.strokeStyle = `rgba(12, 12, 16, ${s.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCollectibles(ctx, collectibles) {
  for (let i = 0; i < collectibles.length; i++) {
    const c = collectibles[i];
    if (c.collected) continue;
    const pulse = 0.8 + Math.sin(c.phase) * 0.25;
    const color = c.kind === 'flamingo' ? '#ff2ea6' : '#7effa6';

    ctx.save();
    ctx.translate(c.x, c.y);

    // Neon ring halo
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 32 * pulse);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 32 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Inner icon
    ctx.fillStyle = '#0c0e18';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.kind === 'flamingo' ? '✦' : '$', 0, 1);

    ctx.restore();
  }
}

export function drawVehicles(ctx, vehicles, nightAlpha) {
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const hw = v.w / 2;
    const hl = v.l / 2;

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);

    // Headlight cones at night
    if (nightAlpha > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = nightAlpha * 0.45;
      const g = ctx.createLinearGradient(hl, 0, hl + 170, 0);
      g.addColorStop(0, 'rgba(255, 244, 210, 0.85)');
      g.addColorStop(1, 'rgba(255, 244, 210, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(hl - 2, -hw + 3);
      ctx.lineTo(hl + 170, -hw - 42);
      ctx.lineTo(hl + 170, hw + 42);
      ctx.lineTo(hl - 2, hw - 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Soft directional drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.roundRect(-hl + 4, -hw + 5, v.l, v.w, 6);
    ctx.fill();

    // Car body
    ctx.fillStyle = v.color;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, v.l, v.w, 6);
    ctx.fill();

    // Racing stripe / police white doors
    if (v.isPolice) {
      ctx.fillStyle = '#f4f6fa';
      ctx.fillRect(-hl * 0.36, -hw, hl * 0.78, v.w);
    } else if (v.stripe) {
      ctx.fillStyle = v.stripe;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(-hl + 3, -3.5, v.l - 6, 7);
      ctx.globalAlpha = 1;
    }

    // Windshield & rear glass
    ctx.fillStyle = '#141c2b';
    ctx.beginPath();
    ctx.roundRect(-hl * 0.56, -hw + 3, v.l * 0.58, v.w - 6, 4);
    ctx.fill();

    // Roof panel
    ctx.fillStyle = v.isPolice ? '#f4f6fa' : v.color;
    ctx.beginPath();
    ctx.roundRect(-hl * 0.34, -hw + 4.5, v.l * 0.34, v.w - 9, 3);
    ctx.fill();

    // Subtle body outline
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, v.l, v.w, 6);
    ctx.stroke();

    // Headlight lenses
    ctx.fillStyle = '#fff5cc';
    ctx.fillRect(hl - 3, -hw + 3, 3, 5);
    ctx.fillRect(hl - 3, hw - 8, 3, 5);

    // Brake lights
    if (v.braking) {
      ctx.fillStyle = '#ff284c';
      ctx.shadowColor = '#ff284c';
      ctx.shadowBlur = 10;
      ctx.fillRect(-hl - 1, -hw + 3, 4, 6);
      ctx.fillRect(-hl - 1, hw - 9, 4, 6);
      ctx.shadowBlur = 0;
    }

    // Police flashing lightbar
    if (v.isPolice) {
      const redOn = Math.sin(v.sirenPhase) > 0;
      ctx.fillStyle = redOn ? '#ff2a4b' : '#4a121b';
      ctx.fillRect(-2, -hw + 4, 5, 8);
      ctx.fillStyle = !redOn ? '#249dff' : '#102740';
      ctx.fillRect(-2, hw - 12, 5, 8);

      if (v.isChasing) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const bloomColor = redOn ? 'rgba(255, 42, 75, 0.34)' : 'rgba(36, 157, 255, 0.34)';
        const bloom = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
        bloom.addColorStop(0, bloomColor);
        bloom.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(0, 0, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }
}

export function drawPlayer(ctx, player) {
  if (player.vehicle) return;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.arc(3, 4, 10, 0, Math.PI * 2);
  ctx.fill();

  // Shoulders
  ctx.fillStyle = '#24e6ff';
  ctx.beginPath();
  ctx.roundRect(-6, -10, 12, 20, 6);
  ctx.fill();

  // Head
  ctx.fillStyle = '#f2c8a2';
  ctx.beginPath();
  ctx.arc(1, 0, 6, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#231c1a';
  ctx.beginPath();
  ctx.arc(-1, 0, 5.5, Math.PI * 0.5, Math.PI * 1.5);
  ctx.fill();

  ctx.restore();
}

export function drawParticles(ctx) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
