import * as THREE from 'three';
import { LANE_OFFSET, ROAD_XS, ROAD_ZS, resolveCircleAABB } from './world.js';

const CAR_SPECS = {
  sports: {
    name: 'SPORTS COUPE',
    bodyColor: [0xff2ea6, 0x24e6ff, 0xff5a36],
    w: 2.3,
    l: 4.8,
    h: 0.72,
    cabH: 0.56,
    cabL: 2.0,
    maxSpeed: 40,
    accel: 24,
    turn: 2.4,
    openTop: false,
  },
  muscle: {
    name: 'MUSCLE CAR',
    bodyColor: [0xff8f3a, 0xd63644, 0xf7d154],
    w: 2.45,
    l: 5.1,
    h: 0.82,
    cabH: 0.62,
    cabL: 2.25,
    maxSpeed: 35,
    accel: 22,
    turn: 2.1,
    openTop: false,
  },
  convertible: {
    name: 'CONVERTIBLE',
    bodyColor: [0x2cd4c9, 0xf7e1c1, 0xff70c3],
    w: 2.25,
    l: 4.65,
    h: 0.74,
    cabH: 0.42,
    cabL: 1.9,
    maxSpeed: 34,
    accel: 20,
    turn: 2.3,
    openTop: true,
  },
  police: {
    name: 'VCPD CRUISER',
    bodyColor: [0x1b1e2c],
    w: 2.35,
    l: 5.0,
    h: 0.8,
    cabH: 0.64,
    cabL: 2.4,
    maxSpeed: 37,
    accel: 23,
    turn: 2.35,
    openTop: false,
    isPolice: true,
  },
};

function buildCarMesh(spec) {
  const group = new THREE.Group();
  const color = spec.bodyColor[Math.floor(Math.random() * spec.bodyColor.length)];
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a263a, roughness: 0.12, metalness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181f, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd8dbe2, metalness: 0.7, roughness: 0.25 });

  // Main chassis
  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.l), bodyMat);
  body.position.y = 0.52 + spec.h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Police white center panel
  if (spec.isPolice) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w + 0.04, spec.h * 0.92, spec.l * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.45 })
    );
    stripe.position.y = 0.52 + spec.h * 0.5;
    group.add(stripe);
  }

  // Cabin / Windshield
  if (spec.openTop) {
    const wind = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.86, 0.52, 0.16), glassMat);
    wind.position.set(0, 0.52 + spec.h + 0.2, 0.75);
    wind.rotation.x = -0.35;
    group.add(wind);

    const interior = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.78, 0.28, spec.cabL * 0.85),
      new THREE.MeshStandardMaterial({ color: 0x6e2e40, roughness: 0.9 })
    );
    interior.position.set(0, 0.52 + spec.h + 0.05, -0.15);
    group.add(interior);
  } else {
    const cabMat = spec.isPolice ? new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.42 }) : bodyMat;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.86, spec.cabH, spec.cabL), cabMat);
    cabin.position.set(0, 0.52 + spec.h + spec.cabH * 0.5, -0.18);
    cabin.castShadow = true;
    group.add(cabin);

    const winBand = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.88, spec.cabH * 0.68, spec.cabL * 0.82), glassMat);
    winBand.position.set(0, 0.52 + spec.h + spec.cabH * 0.52, -0.18);
    group.add(winBand);
  }

  // Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff5cc });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.1), headMat);
    hl.position.set(sx * (spec.w * 0.34), 0.52 + spec.h * 0.62, spec.l * 0.5 + 0.02);
    group.add(hl);
  }

  // Brake lights
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0x66111c });
  const brakeLights = [];
  for (const sx of [-1, 1]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.1), brakeMat.clone());
    bl.position.set(sx * (spec.w * 0.34), 0.52 + spec.h * 0.62, -spec.l * 0.5 - 0.02);
    group.add(bl);
    brakeLights.push(bl);
  }

  // Flashing Police Lightbar
  let redBar = null;
  let blueBar = null;
  if (spec.isPolice) {
    const barY = 0.52 + spec.h + spec.cabH + 0.14;
    redBar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0xff2848 }));
    redBar.position.set(-0.38, barY, -0.1);
    blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0x249dff }));
    blueBar.position.set(0.38, barY, -0.1);
    group.add(redBar, blueBar);
  }

  // Wheels
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 8);
  rimGeo.rotateZ(Math.PI / 2);

  const wPos = [
    [-spec.w * 0.5, 0.44, spec.l * 0.31],
    [spec.w * 0.5, 0.44, spec.l * 0.31],
    [-spec.w * 0.5, 0.44, -spec.l * 0.31],
    [spec.w * 0.5, 0.44, -spec.l * 0.31],
  ];
  for (const [wx, wy, wz] of wPos) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(tire, rim);
    group.add(pivot);
    wheels.push(pivot);
  }

  return { group, wheels, brakeLights, redBar, blueBar };
}

export class VehicleManager {
  constructor(scene) {
    this.scene = scene;
    this.vehicles = [];
    this.spawnTraffic();
  }

  spawnCar(type, x, z, yaw, isAI = true, isChasing = false) {
    const spec = CAR_SPECS[type] || CAR_SPECS.sports;
    const mesh = buildCarMesh(spec);
    mesh.group.position.set(x, 0.04, z);
    mesh.group.rotation.y = yaw;
    this.scene.add(mesh.group);

    const v = {
      type,
      name: spec.name,
      spec,
      group: mesh.group,
      wheels: mesh.wheels,
      brakeLights: mesh.brakeLights,
      redBar: mesh.redBar,
      blueBar: mesh.blueBar,
      speed: 0,
      steer: 0,
      yaw,
      vx: 0,
      vz: 0,
      radius: 1.95,
      isPolice: Boolean(spec.isPolice),
      isAI,
      isChasing,
      sirenPhase: Math.random() * 10,
      turnCooldown: 0,
      aiAxis: Math.abs(Math.sin(yaw)) > 0.5 ? 'x' : 'z',
    };
    this.vehicles.push(v);
    return v;
  }

  spawnTraffic() {
    // Player starter Sports Coupe parked right on Ocean Drive near spawn
    this.spawnCar('sports', 120 - LANE_OFFSET, 14, Math.PI, false, false);

    // Spawn ambient traffic strictly on road lanes (never inside buildings)
    const types = ['sports', 'muscle', 'convertible', 'muscle', 'convertible'];
    let idx = 0;

    for (const rx of ROAD_XS) {
      this.spawnCar(types[idx++ % types.length], rx + LANE_OFFSET, -30, Math.PI, true, false);
      this.spawnCar(types[idx++ % types.length], rx - LANE_OFFSET, 42, 0, true, false);
    }
    for (const rz of ROAD_ZS) {
      if (rz === 0) continue;
      this.spawnCar(types[idx++ % types.length], -36, rz + LANE_OFFSET, Math.PI * 0.5, true, false);
      this.spawnCar(types[idx++ % types.length], 40, rz - LANE_OFFSET, -Math.PI * 0.5, true, false);
    }
  }

  findNearest(pos, maxDist = 5.5) {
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
    const desired = wanted >= 4 ? 3 : wanted >= 2 ? 2 : 0;
    const active = this.vehicles.filter((v) => v.isPolice && v.isChasing);
    if (active.length < desired) {
      const rx = ROAD_XS[Math.floor(Math.random() * ROAD_XS.length)];
      const rz = ROAD_ZS[Math.floor(Math.random() * ROAD_ZS.length)];
      if (Math.hypot(rx - playerPos.x, rz - playerPos.z) > 48) {
        this.spawnCar('police', rx + LANE_OFFSET, rz, 0, true, true);
      }
    } else if (wanted === 0) {
      for (let i = this.vehicles.length - 1; i >= 0; i--) {
        const v = this.vehicles[i];
        if (v.isChasing) {
          v.isChasing = false;
        }
      }
    }
  }

  update(dt, keys, player, camera) {
    for (const v of this.vehicles) {
      let throttle = 0;
      let steer = 0;
      let handbrake = false;

      if (v === player.vehicle) {
        throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
        handbrake = keys.has('Space');
      } else if (v.isChasing) {
        const dx = player.pos.x - v.group.position.x;
        const dz = player.pos.z - v.group.position.z;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = Math.max(-1, Math.min(1, diff * 2.2));
        const dist = Math.hypot(dx, dz);
        throttle = dist > 11 ? 0.85 : -0.15;
      } else if (v.isAI) {
        throttle = v.speed < 12.5 ? 0.65 : 0;
        v.turnCooldown -= dt;
        // Turn gently at road intersections
        if (v.turnCooldown <= 0) {
          const nearX = ROAD_XS.some((rx) => Math.abs(v.group.position.x - rx) < 4.5);
          const nearZ = ROAD_ZS.some((rz) => Math.abs(v.group.position.z - rz) < 4.5);
          if (nearX && nearZ) {
            if (Math.random() < 0.35) {
              v.yaw += Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5;
            }
            v.turnCooldown = 2.6;
          }
        }
        // Keep within map road bounds
        if (Math.abs(v.group.position.x) > 128 || Math.abs(v.group.position.z) > 128) {
          v.yaw += Math.PI;
          v.group.position.x = Math.max(-124, Math.min(124, v.group.position.x));
          v.group.position.z = Math.max(-124, Math.min(124, v.group.position.z));
          v.turnCooldown = 2.0;
        }
      }

      // Apply forward/lateral physics
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = fz;
      const rz = -fx;

      let fVel = v.vx * fx + v.vz * fz;
      let lVel = v.vx * rx + v.vz * rz;

      if (throttle > 0) fVel += throttle * v.spec.accel * dt;
      else if (throttle < 0) fVel += throttle * v.spec.accel * (fVel > 1 ? 1.25 : 0.6) * dt;
      else fVel *= Math.exp(-2.1 * dt);

      if (handbrake) fVel *= Math.exp(-3.4 * dt);

      fVel = Math.max(-v.spec.maxSpeed * 0.38, Math.min(v.spec.maxSpeed, fVel));

      const steerFactor = Math.min(1, Math.abs(fVel) / 6.5) * (fVel >= -0.2 ? 1 : -1);
      const driftBoost = handbrake ? 1.38 : 1;
      v.yaw += steer * v.spec.turn * driftBoost * steerFactor * dt;

      const grip = handbrake ? 1.8 : 7.5;
      lVel *= Math.exp(-grip * dt);

      const nfx = Math.sin(v.yaw);
      const nfz = Math.cos(v.yaw);
      const nrx = nfz;
      const nrz = -nfx;

      v.vx = nfx * fVel + nrx * lVel;
      v.vz = nfz * fVel + nrz * lVel;
      v.speed = Math.hypot(v.vx, v.vz);

      v.group.position.x += v.vx * dt;
      v.group.position.z += v.vz * dt;
      v.group.rotation.y = v.yaw;

      // Building AABB collision bounce
      if (resolveCircleAABB(v.group.position, v.radius)) {
        v.vx *= -0.35;
        v.vz *= -0.35;
        if (v.isAI && !v.isChasing) v.yaw += Math.PI * 0.5;
      }

      // Spin wheels
      const spin = fVel * dt * 2.1;
      for (let i = 0; i < v.wheels.length; i++) {
        v.wheels[i].children[0].rotation.x += spin;
        if (i < 2) v.wheels[i].rotation.y = steer * 0.42;
      }

      // Brake lights
      const braking = throttle < 0 || handbrake;
      for (const bl of v.brakeLights) {
        bl.material.color.setHex(braking ? 0xff2644 : 0x5c111b);
      }

      // Police lightbar flash
      if (v.isPolice && v.redBar && v.blueBar) {
        v.sirenPhase += dt * 13;
        const on = Math.sin(v.sirenPhase) > 0;
        v.redBar.material.color.setHex(on ? 0xff2848 : 0x3a0f18);
        v.blueBar.material.color.setHex(!on ? 0x249dff : 0x0f243b);
      }
    }

    // Vehicle-to-vehicle bump separation
    for (let i = 0; i < this.vehicles.length; i++) {
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const a = this.vehicles[i];
        const b = this.vehicles[j];
        const dx = b.group.position.x - a.group.position.x;
        const dz = b.group.position.z - a.group.position.z;
        const dist = Math.hypot(dx, dz);
        const minD = a.radius + b.radius - 0.35;
        if (dist > 0.01 && dist < minD) {
          const nx = dx / dist;
          const nz = dz / dist;
          const push = (minD - dist) * 0.5;
          a.group.position.x -= nx * push;
          a.group.position.z -= nz * push;
          b.group.position.x += nx * push;
          b.group.position.z += nz * push;
          a.vx -= nx * 3.5;
          a.vz -= nz * 3.5;
          b.vx += nx * 3.5;
          b.vz += nz * 3.5;
        }
      }
    }

    // Driving follow camera
    if (player.vehicle) {
      const pv = player.vehicle;
      const dist = 11.2 + Math.min(3.5, pv.speed * 0.08);
      const camPos = new THREE.Vector3(
        pv.group.position.x - Math.sin(pv.yaw) * dist,
        pv.group.position.y + 4.8 + Math.min(1.4, pv.speed * 0.03),
        pv.group.position.z - Math.cos(pv.yaw) * dist
      );
      const look = new THREE.Vector3(
        pv.group.position.x + Math.sin(pv.yaw) * 7,
        pv.group.position.y + 1.5,
        pv.group.position.z + Math.cos(pv.yaw) * 7
      );
      camera.position.lerp(camPos, 1 - Math.exp(-8.5 * dt));
      camera.lookAt(look);
      player.yaw = pv.yaw + Math.PI;
    }
  }
}
