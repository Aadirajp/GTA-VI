import * as THREE from 'three';
import { getSurfaceHeight, resolveCircleAABB, roadLanes } from './world.js';

const SPECS = {
  deluxo: {
    name: 'DELUXO GT',
    color: 0xcc1f32,
    stripe: 0xe6eaf2,
    thrusterColor: 0x24e6ff,
    w: 2.38,
    l: 5.0,
    h: 0.76,
    cabH: 0.56,
    cabL: 2.15,
    maxSpeed: 48,
    flySpeed: 76,
    accel: 32,
    turn: 2.45,
  },
  spinner: {
    name: 'NOVA SPINNER',
    color: 0x1fc8e8,
    stripe: 0xffffff,
    thrusterColor: 0xff2ea6,
    w: 2.3,
    l: 4.8,
    h: 0.66,
    cabH: 0.5,
    cabL: 1.95,
    maxSpeed: 52,
    flySpeed: 84,
    accel: 36,
    turn: 2.7,
  },
  suv: {
    name: 'OBSIDIAN HOVER',
    color: 0x111319,
    stripe: null,
    thrusterColor: 0xffae34,
    w: 2.7,
    l: 5.65,
    h: 1.05,
    cabH: 0.84,
    cabL: 3.35,
    maxSpeed: 40,
    accel: 26,
    flySpeed: 68,
    turn: 2.05,
  },
  police: {
    name: 'LPD INTERCEPTOR',
    color: 0x151822,
    stripe: null,
    thrusterColor: 0x2f9dff,
    w: 2.35,
    l: 5.0,
    h: 0.8,
    cabH: 0.62,
    cabL: 2.35,
    maxSpeed: 46,
    flySpeed: 74,
    accel: 30,
    turn: 2.5,
    isPolice: true,
  },
};

function buildVehicleMesh(spec) {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    roughness: 0.18,
    metalness: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f1624, roughness: 0.08, metalness: 0.88 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe0e5ee, metalness: 0.82, roughness: 0.18 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.l), paintMat);
  body.position.y = 0.52 + spec.h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  bodyTilt.add(body);

  if (spec.stripe) {
    const st = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, spec.h + 0.02, spec.l + 0.02),
      new THREE.MeshStandardMaterial({ color: spec.stripe, roughness: 0.25, metalness: 0.55 })
    );
    st.position.y = 0.52 + spec.h * 0.5;
    bodyTilt.add(st);
  }

  if (spec.isPolice) {
    const doors = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w + 0.03, spec.h * 0.92, spec.l * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.35 })
    );
    doors.position.y = 0.52 + spec.h * 0.5;
    bodyTilt.add(doors);
  }

  const cabMat = spec.isPolice ? new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.35 }) : paintMat;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.86, spec.cabH, spec.cabL), cabMat);
  cabin.position.set(0, 0.52 + spec.h + spec.cabH * 0.5, -0.15);
  cabin.castShadow = true;
  bodyTilt.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.88, spec.cabH * 0.66, spec.cabL * 0.84), glassMat);
  glass.position.set(0, 0.52 + spec.h + spec.cabH * 0.52, -0.15);
  bodyTilt.add(glass);

  // Glowing headlights (bloom!)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.12), headMat);
    hl.position.set(sx * spec.w * 0.33, 0.52 + spec.h * 0.55, spec.l * 0.5 + 0.02);
    bodyTilt.add(hl);
  }

  // Glowing red tail/brake lights
  const brakeLights = [];
  for (const sx of [-1, 1]) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.2, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xcc1128 })
    );
    bl.position.set(sx * spec.w * 0.32, 0.52 + spec.h * 0.58, -spec.l * 0.5 - 0.02);
    bodyTilt.add(bl);
    brakeLights.push(bl);
  }

  // Rear afterburner jet flames
  const exhausts = [];
  for (const sx of [-0.62, 0.62]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 1.55, 8),
      new THREE.MeshBasicMaterial({ color: spec.thrusterColor, transparent: true, opacity: 0.92 })
    );
    flame.rotation.x = -Math.PI * 0.5;
    flame.position.set(sx, 0.52 + spec.h * 0.48, -spec.l * 0.5 - 0.78);
    flame.visible = false;
    bodyTilt.add(flame);
    exhausts.push(flame);
  }

  // Police lightbar
  let redBar = null;
  let blueBar = null;
  let redLight = null;
  let blueLight = null;
  if (spec.isPolice) {
    const barY = 0.52 + spec.h + spec.cabH + 0.14;
    redBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.36), new THREE.MeshBasicMaterial({ color: 0xff2244 }));
    redBar.position.set(-0.4, barY, -0.08);
    blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.36), new THREE.MeshBasicMaterial({ color: 0x2299ff }));
    blueBar.position.set(0.4, barY, -0.08);
    bodyTilt.add(redBar, blueBar);

    redLight = new THREE.PointLight(0xff2244, 0, 22);
    redLight.position.set(-0.5, barY + 0.5, 0);
    blueLight = new THREE.PointLight(0x2299ff, 0, 22);
    blueLight.position.set(0.5, barY + 0.5, 0);
    bodyTilt.add(redLight, blueLight);
  }

  // Wheels + fold-down glowing hover thrusters
  const wheels = [];
  const thrusters = [];
  const wGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 12);
  wGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 8);
  rGeo.rotateZ(Math.PI / 2);
  const glowGeo = new THREE.CylinderGeometry(0.32, 0.44, 0.16, 10);
  const glowMat = new THREE.MeshBasicMaterial({ color: spec.thrusterColor });

  const wPos = [
    [-spec.w * 0.5, 0.44, spec.l * 0.31],
    [spec.w * 0.5, 0.44, spec.l * 0.31],
    [-spec.w * 0.5, 0.44, -spec.l * 0.31],
    [spec.w * 0.5, 0.44, -spec.l * 0.31],
  ];
  for (const [wx, wy, wz] of wPos) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    pivot.add(new THREE.Mesh(wGeo, tireMat), new THREE.Mesh(rGeo, rimMat));
    const pad = new THREE.Mesh(glowGeo, glowMat);
    pad.position.y = -0.18;
    pad.visible = false;
    pivot.add(pad);
    thrusters.push(pad);
    bodyTilt.add(pivot);
    wheels.push(pivot);
  }

  return { group, bodyTilt, wheels, thrusters, exhausts, brakeLights, redBar, blueBar, redLight, blueLight };
}

export class VehicleManager {
  constructor(scene) {
    this.scene = scene;
    this.vehicles = [];
    this.bolts = []; // Fired car plasma cannon projectiles
    this.particles = []; // Sparks / explosions / boost puffs
    this.shockwaves = []; // Expanding horizontal blast rings on vehicle/drone kills
    this.contrails = []; // Fading neon light trails behind flying cars
    this.contrailTimer = 0;
    this.nearMissCooldown = 0;
    this.stratosphereAwarded = false;
    this.lockedTarget = null; // Soft lock-on target for HUD reticle & plasma auto-elevation
    this.fireCooldown = 0;
    this.shake = 0;

    // Single dynamic headlight SpotLight that attaches to the player's current car
    this.playerSpot = new THREE.SpotLight(0xfff0cc, 72, 82, 0.54, 0.55, 1.3);
    this.spotHost = null;
    // Soft neon underglow light that lights up wet asphalt & rooftops underneath the player's car
    this.underGlow = new THREE.PointLight(0x24e6ff, 0, 18, 1.5);
    this.driftTimer = 0;
    this.driftScore = 0;

    this.spawnInitial();
  }

  spawnCar(type, x, y, z, yaw, options = {}) {
    const spec = SPECS[type] || SPECS.deluxo;
    const m = buildVehicleMesh(spec);
    m.group.position.set(x, y, z);
    m.group.rotation.y = yaw;
    this.scene.add(m.group);

    const v = {
      type,
      name: spec.name,
      spec,
      group: m.group,
      bodyTilt: m.bodyTilt,
      wheels: m.wheels,
      thrusters: m.thrusters,
      exhausts: m.exhausts,
      brakeLights: m.brakeLights,
      redBar: m.redBar,
      blueBar: m.blueBar,
      redLight: m.redLight,
      blueLight: m.blueLight,
      speed: 0,
      yaw,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: 2.1,
      hp: spec.isPolice ? 60 : 120,
      flying: Boolean(options.flying),
      wasFlying: Boolean(options.flying),
      boost: 100,
      boosting: false,
      isPolice: Boolean(spec.isPolice),
      isAI: Boolean(options.isAI),
      isSkyTraffic: Boolean(options.isSkyTraffic),
      isChasing: Boolean(options.isChasing),
      cruiseAlt: options.cruiseAlt || y,
      sirenPhase: Math.random() * 10,
    };
    this.vehicles.push(v);
    return v;
  }

  spawnInitial() {
    this.spawnCar('deluxo', 8.8, 0.1, 14, Math.PI, {});
    this.spawnCar('spinner', 3.2, 0.1, -28, Math.PI, {});
    this.spawnCar('suv', -8.8, 0.1, 34, 0, {});

    const pool = ['deluxo', 'spinner', 'suv'];
    for (let i = 0; i < roadLanes.length; i++) {
      const lane = roadLanes[i];
      const yaw = lane.dirZ > 0 ? 0 : Math.PI;
      this.spawnCar(pool[i % pool.length], lane.x, 0.1, -85 + (i % 2) * 105, yaw, { isAI: true });
    }

    const alts = [22, 34, 48, 62, 78];
    for (let i = 0; i < 14; i++) {
      const alt = alts[i % alts.length];
      const laneX = (i % 2 === 0 ? 1 : -1) * (8 + (i % 3) * 12);
      const dir = i % 2 === 0 ? -1 : 1;
      const z = -155 + ((i * 37) % 310);
      this.spawnCar(pool[i % pool.length], laneX, alt, z, dir > 0 ? 0 : Math.PI, {
        flying: true,
        isAI: true,
        isSkyTraffic: true,
        cruiseAlt: alt,
      });
    }
  }

  spawnShockwave(pos, color = 0xff6b35, maxRadius = 18) {
    const geo = new THREE.RingGeometry(0.9, 1.8, 28);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    this.scene.add(m);
    this.shockwaves.push({ mesh: m, life: 0.52, maxLife: 0.52, maxRadius });
  }

  spawnBurst(pos, color = 0x24e6ff, count = 14, speed = 18) {
    const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          (Math.random() - 0.25) * speed,
          (Math.random() - 0.5) * speed
        ),
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  spawnContrail(car) {
    const color = car.boosting ? 0xff2ea6 : car.spec.thrusterColor || 0x24e6ff;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: car.boosting ? 0.85 : 0.55 });
    const geo = new THREE.BoxGeometry(0.16, 0.12, 1.35);
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const rx = fz;
    const rz = -fx;
    const back = -car.spec.l * 0.5 - 0.35;
    for (const side of [-car.spec.w * 0.42, car.spec.w * 0.42]) {
      const m = new THREE.Mesh(geo, mat.clone());
      m.position.set(
        car.group.position.x + fx * back + rx * side,
        car.group.position.y + 0.52 + car.spec.h * 0.48,
        car.group.position.z + fz * back + rz * side
      );
      m.rotation.y = car.yaw;
      this.scene.add(m);
      this.contrails.push({ mesh: m, life: 0.42, maxLife: 0.42 });
    }
  }

  switchCarType(car, nextType) {
    if (!car || !SPECS[nextType] || car.type === nextType) return car;
    const pos = car.group.position.clone();
    const { yaw, vx, vy, vz, flying, boost } = car;
    const wasHost = this.spotHost === car;
    if (wasHost) {
      car.bodyTilt.remove(this.playerSpot, this.playerSpot.target);
      this.spotHost = null;
    }
    this.scene.remove(car.group);
    const idx = this.vehicles.indexOf(car);
    if (idx !== -1) this.vehicles.splice(idx, 1);

    const next = this.spawnCar(nextType, pos.x, pos.y, pos.z, yaw, { flying });
    next.vx = vx;
    next.vy = vy;
    next.vz = vz;
    next.boost = boost;
    next.speed = Math.hypot(vx, vy, vz);
    this.spawnBurst(pos.clone().add(new THREE.Vector3(0, 1, 0)), next.spec.thrusterColor, 18, 16);
    return next;
  }

  updateLockTarget(car, npcs) {
    this.lockedTarget = null;
    if (!car) return;
    const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    let bestScore = Infinity;

    const consider = (pos, kind) => {
      const to = pos.clone().sub(car.group.position);
      const dist = to.length();
      if (dist < 4 || dist > 135) return;
      const flat = new THREE.Vector3(to.x, 0, to.z);
      if (flat.lengthSq() < 0.01) return;
      flat.normalize();
      const dot = fwd.dot(flat);
      if (dot < 0.72) return; // ~44 deg forward cone
      const score = dist * (1.35 - dot * 0.6);
      if (score < bestScore) {
        bestScore = score;
        this.lockedTarget = { pos: pos.clone(), kind, dist };
      }
    };

    for (const v of this.vehicles) {
      if (v.isPolice && v.isChasing) consider(v.group.position.clone().add(new THREE.Vector3(0, 0.9, 0)), 'INTERCEPTOR');
    }
    if (npcs && npcs.drones) {
      for (const d of npcs.drones) consider(d.group.position, 'DRONE');
    }
    if (npcs && npcs.heli && npcs.heli.active) {
      consider(npcs.heli.group.position, 'HELI');
    }
  }

  firePlasma(car, audio) {
    if (!car || this.fireCooldown > 0) return;
    this.fireCooldown = 0.16;
    if (audio && audio.playPlasma) audio.playPlasma();

    const dir = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    const right = new THREE.Vector3(dir.z, 0, -dir.x);
    const color = car.spec.thrusterColor || 0x24e6ff;

    for (const side of [-0.95, 0.95]) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 2.2),
        new THREE.MeshBasicMaterial({ color })
      );
      const start = car.group.position
        .clone()
        .addScaledVector(dir, 2.8)
        .addScaledVector(right, side)
        .add(new THREE.Vector3(0, 1.0, 0));
      mesh.position.copy(start);

      let vel;
      if (this.lockedTarget) {
        const aimDir = this.lockedTarget.pos.clone().sub(start).normalize();
        vel = aimDir.multiplyScalar(155);
        mesh.lookAt(start.clone().add(vel));
      } else {
        const aimDir = new THREE.Vector3(dir.x, Math.max(-0.25, Math.min(0.25, car.vy * 0.012)), dir.z).normalize();
        vel = aimDir.multiplyScalar(148);
        mesh.rotation.y = car.yaw;
      }

      this.scene.add(mesh);
      this.bolts.push({
        mesh,
        vel,
        life: 1.15,
      });
    }
    this.shake = Math.max(this.shake, 0.16);
  }

  findNearest(pos, maxDist = 6.5) {
    let best = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = v.group.position.distanceTo(pos);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  ensurePoliceCars(wanted, playerPos) {
    const desired = wanted >= 4 ? 4 : wanted >= 2 ? 3 : wanted >= 1 ? 2 : 0;
    const active = this.vehicles.filter((v) => v.isPolice && v.isChasing);
    if (active.length < desired) {
      const sx = playerPos.x + (Math.random() - 0.5) * 90;
      const sz = playerPos.z + (Math.random() < 0.5 ? -80 : 80);
      const sy = Math.max(playerPos.y + 8, 22);
      this.spawnCar('police', sx, sy, sz, 0, { flying: true, isAI: true, isChasing: true });
    } else if (wanted === 0) {
      for (const v of this.vehicles) {
        if (v.isChasing) v.isChasing = false;
      }
    }
  }

  updateProjectiles(dt, npcs, onKill) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      let hit = false;

      // Hit police interceptors
      for (let j = this.vehicles.length - 1; j >= 0; j--) {
        const v = this.vehicles[j];
        if (!v.isPolice) continue;
        if (b.mesh.position.distanceTo(v.group.position) < 3.6) {
          v.hp -= 32;
          hit = true;
          this.spawnBurst(b.mesh.position, 0xffae34, 8, 12);
          if (v.hp <= 0) {
            this.spawnBurst(v.group.position, 0xff3355, 22, 26);
            this.spawnShockwave(v.group.position, 0xff3355, 19);
            this.scene.remove(v.group);
            this.vehicles.splice(j, 1);
            if (onKill) onKill('INTERCEPTOR', 400);
          }
          break;
        }
      }

      // Hit aerial drones
      if (!hit && npcs && npcs.drones) {
        for (let j = npcs.drones.length - 1; j >= 0; j--) {
          const d = npcs.drones[j];
          if (b.mesh.position.distanceTo(d.group.position) < 3.2) {
            d.hp -= 35;
            hit = true;
            this.spawnBurst(b.mesh.position, 0x24e6ff, 8, 14);
            if (d.hp <= 0) {
              this.spawnBurst(d.group.position, 0xff8f3a, 20, 24);
              this.spawnShockwave(d.group.position, 0x24e6ff, 15);
              this.scene.remove(d.group);
              npcs.drones.splice(j, 1);
              if (onKill) onKill('DRONE', 300);
            }
            break;
          }
        }
      }

      // Hit police helicopter
      if (!hit && npcs && npcs.heli && npcs.heli.active) {
        if (b.mesh.position.distanceTo(npcs.heli.group.position) < 6.2) {
          npcs.damageHeli(35);
          hit = true;
          this.spawnBurst(b.mesh.position, 0xffae34, 10, 16);
          if (!npcs.heli.active) {
            this.spawnShockwave(npcs.heli.group.position, 0xffae34, 28);
            if (onKill) onKill('HELICOPTER', 1200);
          }
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.bolts.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 10 * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Update fading neon wingtip contrails
    for (let i = this.contrails.length - 1; i >= 0; i--) {
      const c = this.contrails[i];
      c.life -= dt;
      const ratio = Math.max(0, c.life / c.maxLife);
      c.mesh.material.opacity = ratio * 0.65;
      c.mesh.scale.set(ratio, ratio, 1);
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        c.mesh.material.dispose();
        this.contrails.splice(i, 1);
      }
    }

    // Update expanding horizontal explosion shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      const scale = 1 + t * sw.maxRadius;
      sw.mesh.scale.set(scale, scale, 1);
      sw.mesh.material.opacity = (1 - t) * 0.85;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  update(dt, keys, player, camera, mouseDown = false, audio = null, npcs = null, onEvent = null) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);

    // Move dynamic headlight SpotLight & neon underglow onto player's active car
    if (player.vehicle && this.spotHost !== player.vehicle) {
      this.spotHost = player.vehicle;
      this.playerSpot.position.set(0, 1.25, player.vehicle.spec.l * 0.46);
      this.playerSpot.target.position.set(0, 0.1, player.vehicle.spec.l * 0.5 + 26);
      this.underGlow.position.set(0, 0.15, 0);
      this.underGlow.color.setHex(player.vehicle.spec.thrusterColor || 0x24e6ff);
      player.vehicle.bodyTilt.add(this.playerSpot, this.playerSpot.target, this.underGlow);
    }
    if (player.vehicle) {
      this.underGlow.intensity = player.vehicle.boosting ? 28 : player.vehicle.flying ? 18 : 8;
    }

    // Soft lock-on targeting & plasma cannons while driving/flying
    this.updateLockTarget(player.vehicle, npcs);
    if (player.vehicle && mouseDown) {
      this.firePlasma(player.vehicle, audio);
      if (npcs) npcs.addWanted(0.06);
    }

    // Contrails behind flying player car
    this.contrailTimer -= dt;
    if (player.vehicle && player.vehicle.flying && (player.vehicle.speed > 14 || player.vehicle.boosting) && this.contrailTimer <= 0) {
      this.spawnContrail(player.vehicle);
      this.contrailTimer = player.vehicle.boosting ? 0.032 : 0.055;
    }

    this.updateProjectiles(dt, npcs, (kind, bonus) => {
      player.cash += bonus;
      if (audio && audio.playExplosion) audio.playExplosion();
      if (onEvent) onEvent(`${kind} DESTROYED`, `+$${bonus}`);
    });

    for (const v of this.vehicles) {
      let throttle = 0;
      let steer = 0;
      let climb = 0;
      let wantBoost = false;
      let handbrake = false;

      if (v === player.vehicle) {
        throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
        wantBoost = keys.has('ShiftLeft') || keys.has('ShiftRight');

        if (v.flying) {
          climb = (keys.has('Space') ? 1 : 0) - (keys.has('KeyC') || keys.has('ControlLeft') ? 1 : 0);
        } else {
          handbrake = keys.has('Space');
          if (keys.has('Space') && v.speed < 2) {
            v.flying = true;
            climb = 1;
          }
        }
      } else if (v.isChasing) {
        const dx = player.pos.x - v.group.position.x;
        const dy = player.pos.y + 2 - v.group.position.y;
        const dz = player.pos.z - v.group.position.z;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = Math.max(-1, Math.min(1, diff * 2.5));
        throttle = Math.hypot(dx, dz) > 12 ? 0.92 : -0.1;
        v.flying = player.pos.y > 3 || v.group.position.y > 2;
        climb = Math.max(-1, Math.min(1, dy * 0.2));
      } else if (v.isSkyTraffic) {
        throttle = 0.72;
        climb = (v.cruiseAlt - v.group.position.y) * 0.25;
        if (v.group.position.z > 180) v.group.position.z = -180;
        if (v.group.position.z < -180) v.group.position.z = 180;
      } else if (v.isAI) {
        throttle = v.speed < 18 ? 0.65 : 0;
        if (v.group.position.z > 155) v.group.position.z = -155;
        if (v.group.position.z < -155) v.group.position.z = 155;
      }

      v.boosting = v === player.vehicle && wantBoost && v.boost > 4 && throttle > 0;
      if (v.boosting) {
        v.boost = Math.max(0, v.boost - dt * 26);
        this.shake = Math.max(this.shake, 0.08);
      } else {
        v.boost = Math.min(100, v.boost + dt * 16);
      }

      const maxSpd = (v.flying ? v.spec.flySpeed : v.spec.maxSpeed) * (v.boosting ? 1.5 : 1.0);
      const accel = v.spec.accel * (v.boosting ? 2.15 : v.flying ? 1.38 : 1.0);

      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = fz;
      const rz = -fx;

      let fVel = v.vx * fx + v.vz * fz;
      let lVel = v.vx * rx + v.vz * rz;

      if (throttle > 0) fVel += throttle * accel * dt;
      else if (throttle < 0) fVel += throttle * accel * (fVel > 1 ? 1.35 : 0.6) * dt;
      else fVel *= Math.exp(-(v.flying ? 1.1 : 1.9) * dt);

      if (handbrake) {
        fVel *= Math.exp(-3.2 * dt);
        if (v === player.vehicle && !v.flying && Math.abs(lVel) > 5 && Math.abs(fVel) > 10) {
          this.driftTimer += dt;
          if (Math.random() < dt * 22) {
            this.spawnBurst(v.group.position.clone().add(new THREE.Vector3(0, 0.35, 0)), 0xffae34, 2, 8);
          }
          if (this.driftTimer > 1.25 && onEvent) {
            const bonus = 150;
            player.cash += bonus;
            this.driftTimer = 0;
            onEvent('STREET DRIFT', `+$${bonus}`);
          }
        }
      } else if (v === player.vehicle) {
        this.driftTimer = Math.max(0, this.driftTimer - dt * 1.5);
      }
      fVel = Math.max(-maxSpd * 0.35, Math.min(maxSpd, fVel));

      const steerFactor = v.flying
        ? Math.max(0.45, Math.min(1, Math.abs(fVel) / 10))
        : Math.min(1, Math.abs(fVel) / 6.5) * (fVel >= -0.2 ? 1 : -1);
      v.yaw += steer * v.spec.turn * (handbrake ? 1.42 : 1) * steerFactor * dt;
      lVel *= Math.exp(-(v.flying ? 3.8 : handbrake ? 1.7 : 7.8) * dt);

      const nfx = Math.sin(v.yaw);
      const nfz = Math.cos(v.yaw);
      v.vx = nfx * fVel + nfz * lVel;
      v.vz = nfz * fVel - nfx * lVel;

      if (v.flying) {
        const targetVy = climb * (v.boosting ? 28 : 20);
        v.vy += (targetVy - v.vy) * (1 - Math.exp(-5.5 * dt));
      } else {
        v.vy = 0;
      }

      v.speed = Math.hypot(v.vx, v.vy, v.vz);
      v.group.position.x += v.vx * dt;
      v.group.position.z += v.vz * dt;
      v.group.position.y += v.vy * dt;

      const surfaceY = Math.max(0.08, getSurfaceHeight(v.group.position.x, v.group.position.z, v.group.position.y, 2.8));
      v.wasFlying = v.flying;
      if (v.flying) {
        if (v.group.position.y < surfaceY + 0.78 && climb < 0) {
          v.flying = false;
          v.group.position.y = surfaceY;
          v.vy = 0;
          if (v === player.vehicle && surfaceY > 15 && onEvent) {
            player.cash += 250;
            onEvent('ROOFTOP LANDING', '+$250');
          }
        } else {
          v.group.position.y = Math.max(surfaceY + 0.9, Math.min(175, v.group.position.y));
        }
      } else if (v.group.position.y > surfaceY + 0.15) {
        v.vy -= 26 * dt;
        v.group.position.y += v.vy * dt;
        if (v.group.position.y <= surfaceY) {
          v.group.position.y = surfaceY;
          v.vy = 0;
        }
      } else {
        v.group.position.y = surfaceY;
        v.vy = 0;
      }

      // Ocean rescue: auto-engage hover thrusters if a ground car drops into water
      if (v === player.vehicle && v.group.position.y < -1.1 && !v.flying) {
        v.flying = true;
        v.vy = 10;
        if (onEvent) onEvent('HOVER AUTO-ENGAGE', 'HYDRO-SAFE');
      }

      if (resolveCircleAABB(v.group.position, v.radius, v.group.position.y)) {
        if (v === player.vehicle && v.speed > 18) {
          this.shake = Math.max(this.shake, 0.35);
          this.spawnBurst(v.group.position, 0xffb838, 6, 12);
        }
        v.vx *= -0.35;
        v.vz *= -0.35;
      }

      v.group.rotation.y = v.yaw;

      const targetRoll = -steer * (v.flying ? 0.36 : 0.065) * steerFactor;
      const targetPitch = v.flying ? Math.max(-0.28, Math.min(0.28, -v.vy * 0.015)) : -throttle * 0.025;
      v.bodyTilt.rotation.z += (targetRoll - v.bodyTilt.rotation.z) * (1 - Math.exp(-9 * dt));
      v.bodyTilt.rotation.x += (targetPitch - v.bodyTilt.rotation.x) * (1 - Math.exp(-8 * dt));

      const targetWheelFold = v.flying ? Math.PI * 0.48 : 0;
      const spin = fVel * dt * 2.2;
      for (let i = 0; i < v.wheels.length; i++) {
        const wPivot = v.wheels[i];
        wPivot.rotation.z += ((i % 2 === 0 ? targetWheelFold : -targetWheelFold) - wPivot.rotation.z) * (1 - Math.exp(-10 * dt));
        if (!v.flying) {
          wPivot.children[0].rotation.x += spin;
          if (i < 2) wPivot.rotation.y = steer * 0.42;
        }
        v.thrusters[i].visible = v.flying;
      }

      for (const fl of v.exhausts) {
        fl.visible = v.flying && (throttle > 0 || v.boosting);
        if (fl.visible) {
          const s = (v.boosting ? 2.1 : 0.9) + Math.random() * 0.4;
          fl.scale.set(v.boosting ? 1.35 : 0.92, s, v.boosting ? 1.35 : 0.92);
        }
      }

      const braking = throttle < 0 || handbrake;
      for (const bl of v.brakeLights) bl.material.color.setHex(braking ? 0xff2244 : 0x7a0f1f);

      if (v.isPolice && v.redBar && v.blueBar) {
        v.sirenPhase += dt * 14;
        const on = Math.sin(v.sirenPhase) > 0;
        v.redBar.material.color.setHex(on ? 0xff2244 : 0x330812);
        v.blueBar.material.color.setHex(!on ? 0x2299ff : 0x081e36);
        if (v.redLight && v.blueLight) {
          v.redLight.intensity = on ? 16 : 0;
          v.blueLight.intensity = !on ? 16 : 0;
        }
      }
    }

    if (this.nearMissCooldown > 0) this.nearMissCooldown -= dt;

    // Stunt bonuses: Stratosphere altitude & high-speed Near-Miss buzz
    if (player.vehicle && !this.stratosphereAwarded && player.vehicle.group.position.y * 3.28 >= 350) {
      this.stratosphereAwarded = true;
      player.cash += 350;
      if (onEvent) onEvent('STRATOSPHERE REACHED', '+$350');
    }

    // Vehicle-to-vehicle bump separation + sparks + near-miss detection
    for (let i = 0; i < this.vehicles.length; i++) {
      const a = this.vehicles[i];
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const b = this.vehicles[j];
        const dy = Math.abs(a.group.position.y - b.group.position.y);
        if (dy > 3.2) continue;
        const dx = b.group.position.x - a.group.position.x;
        const dz = b.group.position.z - a.group.position.z;
        const dist = Math.hypot(dx, dz);
        const minDist = a.radius + b.radius;

        if (
          this.nearMissCooldown <= 0 &&
          (a === player.vehicle || b === player.vehicle) &&
          dist > minDist &&
          dist < minDist + 3.4 &&
          player.vehicle.speed > 28
        ) {
          this.nearMissCooldown = 2.6;
          player.cash += 200;
          if (onEvent) onEvent('NEAR MISS', '+$200');
        }

        if (dy > 2.4) continue;
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const push = (minDist - dist) * 0.5;
          a.group.position.x -= nx * push;
          a.group.position.z -= nz * push;
          b.group.position.x += nx * push;
          b.group.position.z += nz * push;
          const rel = Math.hypot(a.vx - b.vx, a.vz - b.vz);
          if (rel > 8) {
            const impulse = Math.min(18, rel * 0.35);
            a.vx -= nx * impulse;
            a.vz -= nz * impulse;
            b.vx += nx * impulse;
            b.vz += nz * impulse;
            if (a === player.vehicle || b === player.vehicle) {
              this.shake = Math.max(this.shake, 0.24);
              const mid = a.group.position.clone().lerp(b.group.position, 0.5).add(new THREE.Vector3(0, 1.0, 0));
              this.spawnBurst(mid, 0xffc857, 6, 12);
            }
          }
        }
      }
    }

    // Dynamic chase camera with subtle shake, climb pitch tracking & boost FOV surge
    if (player.vehicle) {
      const pv = player.vehicle;
      const dist = (pv.flying ? 12.6 : 10.8) + Math.min(4.8, pv.speed * 0.06);
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      const climbOffset = pv.flying ? Math.max(-2.6, Math.min(2.6, -pv.vy * 0.11)) : 0;
      const camPos = new THREE.Vector3(
        pv.group.position.x - Math.sin(pv.yaw) * dist + sx,
        pv.group.position.y + (pv.flying ? 4.8 : 4.2) + Math.min(1.5, pv.speed * 0.02) + climbOffset + sy,
        pv.group.position.z - Math.cos(pv.yaw) * dist
      );
      const look = new THREE.Vector3(
        pv.group.position.x + Math.sin(pv.yaw) * 12,
        pv.group.position.y + 1.4 + (pv.flying ? pv.vy * 0.08 : 0),
        pv.group.position.z + Math.cos(pv.yaw) * 12
      );
      camera.position.lerp(camPos, 1 - Math.exp(-8.5 * dt));
      camera.lookAt(look);
      player.yaw = pv.yaw + Math.PI;

      const targetFov = pv.boosting ? 80 : pv.flying ? 69 : 64;
      if (Math.abs(camera.fov - targetFov) > 0.15) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }
    }
  }
}
