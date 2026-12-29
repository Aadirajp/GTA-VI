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
    this.fireCooldown = 0;
    this.shake = 0;

    // Single dynamic headlight SpotLight that attaches to the player's current car
    this.playerSpot = new THREE.SpotLight(0xfff0cc, 72, 82, 0.54, 0.55, 1.3);
    this.spotHost = null;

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
      mesh.rotation.y = car.yaw;
      this.scene.add(mesh);
      this.bolts.push({
        mesh,
        vel: dir.clone().multiplyScalar(145).add(new THREE.Vector3(0, car.vy * 0.5, 0)),
        life: 1.1,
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
          if (!npcs.heli.active && onKill) onKill('HELICOPTER', 1200);
        }
      }

      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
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
  }

  update(dt, keys, player, camera, mouseDown = false, audio = null, npcs = null, onEvent = null) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);

    // Move dynamic headlight SpotLight onto player's active car
    if (player.vehicle && this.spotHost !== player.vehicle) {
      this.spotHost = player.vehicle;
      this.playerSpot.position.set(0, 1.25, player.vehicle.spec.l * 0.46);
      this.playerSpot.target.position.set(0, 0.1, player.vehicle.spec.l * 0.5 + 26);
      player.vehicle.bodyTilt.add(this.playerSpot, this.playerSpot.target);
    }

    // Plasma cannons while driving/flying
    if (player.vehicle && mouseDown) {
      this.firePlasma(player.vehicle, audio);
      if (npcs) npcs.addWanted(0.06);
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

      if (handbrake) fVel *= Math.exp(-3.2 * dt);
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

    // Dynamic chase camera with subtle shake & boost FOV surge
    if (player.vehicle) {
      const pv = player.vehicle;
      const dist = (pv.flying ? 12.6 : 10.8) + Math.min(4.8, pv.speed * 0.06);
      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      const camPos = new THREE.Vector3(
        pv.group.position.x - Math.sin(pv.yaw) * dist + sx,
        pv.group.position.y + (pv.flying ? 4.8 : 4.2) + Math.min(1.5, pv.speed * 0.02) + sy,
        pv.group.position.z - Math.cos(pv.yaw) * dist
      );
      const look = new THREE.Vector3(
        pv.group.position.x + Math.sin(pv.yaw) * 12,
        pv.group.position.y + 1.4,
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
