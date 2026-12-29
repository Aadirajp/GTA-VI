import * as THREE from 'three';
import { getTerrainHeight, resolveCircleAABB, roadLanes } from './world.js';

const SPECS = {
  muscle: {
    name: 'MUSCLE GT',
    color: 0xcc1f32,
    stripe: 0xd9dde6,
    w: 2.35,
    l: 5.0,
    h: 0.78,
    cabH: 0.56,
    cabL: 2.15,
    maxSpeed: 40,
    accel: 26,
    turn: 2.3,
  },
  sports: {
    name: 'SPORTS COUPE',
    color: 0x24d8ff,
    stripe: 0xffffff,
    w: 2.28,
    l: 4.75,
    h: 0.68,
    cabH: 0.52,
    cabL: 1.95,
    maxSpeed: 44,
    accel: 28,
    turn: 2.55,
  },
  suv: {
    name: 'ARMORED SUV',
    color: 0x111319,
    stripe: null,
    w: 2.65,
    l: 5.6,
    h: 1.05,
    cabH: 0.86,
    cabL: 3.35,
    maxSpeed: 33,
    accel: 20,
    turn: 1.9,
  },
  police: {
    name: 'LPD CRUISER',
    color: 0x151822,
    stripe: null,
    w: 2.35,
    l: 5.0,
    h: 0.8,
    cabH: 0.62,
    cabL: 2.35,
    maxSpeed: 39,
    accel: 25,
    turn: 2.4,
    isPolice: true,
  },
};

function buildVehicleMesh(spec, attachSpotLight = false) {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f1624, roughness: 0.1, metalness: 0.85 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe0e5ee, metalness: 0.8, roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.l), paintMat);
  body.position.y = 0.52 + spec.h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  bodyTilt.add(body);

  if (spec.stripe) {
    const st = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, spec.h + 0.02, spec.l + 0.02),
      new THREE.MeshStandardMaterial({ color: spec.stripe, roughness: 0.28, metalness: 0.5 })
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

  // Glowing headlights (triggers bloom)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.12), headMat);
    hl.position.set(sx * spec.w * 0.33, 0.52 + spec.h * 0.55, spec.l * 0.5 + 0.02);
    bodyTilt.add(hl);
  }

  // Glowing red brake/tail lights
  const brakeLights = [];
  for (const sx of [-1, 1]) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.2, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xaa1124 })
    );
    bl.position.set(sx * spec.w * 0.32, 0.52 + spec.h * 0.58, -spec.l * 0.5 - 0.02);
    bodyTilt.add(bl);
    brakeLights.push(bl);
  }

  // Optional real headlight SpotLight cone
  let spot = null;
  if (attachSpotLight) {
    spot = new THREE.SpotLight(0xfff0cc, 55, 65, 0.5, 0.55, 1.4);
    spot.position.set(0, 1.25, spec.l * 0.45);
    spot.target.position.set(0, 0.2, spec.l * 0.5 + 22);
    bodyTilt.add(spot, spot.target);
  }

  // Police flashing lightbar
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

    redLight = new THREE.PointLight(0xff2244, 0, 18);
    redLight.position.set(-0.5, barY + 0.5, 0);
    blueLight = new THREE.PointLight(0x2299ff, 0, 18);
    blueLight.position.set(0.5, barY + 0.5, 0);
    bodyTilt.add(redLight, blueLight);
  }

  // Wheels
  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.34, 12);
  wGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 8);
  rGeo.rotateZ(Math.PI / 2);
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
    group.add(pivot);
    wheels.push(pivot);
  }

  return { group, bodyTilt, wheels, brakeLights, redBar, blueBar, redLight, blueLight, spot };
}

export class VehicleManager {
  constructor(scene) {
    this.scene = scene;
    this.vehicles = [];
    this.spawnInitial();
  }

  spawnCar(type, x, z, yaw, isAI = true, isChasing = false, hasSpot = false) {
    const spec = SPECS[type] || SPECS.muscle;
    const m = buildVehicleMesh(spec, hasSpot);
    m.group.position.set(x, Math.max(0.08, getTerrainHeight(x, z)), z);
    m.group.rotation.y = yaw;
    this.scene.add(m.group);

    const v = {
      type,
      name: spec.name,
      spec,
      group: m.group,
      bodyTilt: m.bodyTilt,
      wheels: m.wheels,
      brakeLights: m.brakeLights,
      redBar: m.redBar,
      blueBar: m.blueBar,
      redLight: m.redLight,
      blueLight: m.blueLight,
      speed: 0,
      yaw,
      vx: 0,
      vz: 0,
      radius: 2.0,
      isPolice: Boolean(spec.isPolice),
      isAI,
      isChasing,
      sirenPhase: Math.random() * 10,
      laneDir: Math.cos(yaw) >= 0 ? 1 : -1,
    };
    this.vehicles.push(v);
    return v;
  }

  spawnInitial() {
    // Player starter Red Muscle Car with silver stripe & real headlight cone
    this.spawnCar('muscle', 8.8, 12, Math.PI, false, false, true);
    // Nearby showcase cars along highway shoulder/lanes
    this.spawnCar('sports', 3.2, -32, Math.PI, false, false, false);
    this.spawnCar('suv', -8.8, 36, 0, false, false, false);

    // Active highway traffic cruising exact lane waypoints
    const pool = ['muscle', 'sports', 'suv'];
    for (let i = 0; i < roadLanes.length; i++) {
      const lane = roadLanes[i];
      for (let j = 0; j < 2; j++) {
        const z = -95 + j * 110 + (i % 2) * 35;
        const yaw = lane.dirZ > 0 ? 0 : Math.PI;
        this.spawnCar(pool[(i + j) % pool.length], lane.x, z, yaw, true, false, false);
      }
    }
  }

  findNearest(pos, maxDist = 5.6) {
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
    const desired = wanted >= 3 ? 3 : wanted >= 1 ? 2 : 0;
    const active = this.vehicles.filter((v) => v.isPolice && v.isChasing);
    if (active.length < desired) {
      const zOff = Math.random() < 0.5 ? -85 : 85;
      const sx = Math.random() < 0.5 ? 3.2 : -3.2;
      const sz = Math.max(-135, Math.min(135, playerPos.z + zOff));
      this.spawnCar('police', sx, sz, zOff > 0 ? Math.PI : 0, true, true, false);
    } else if (wanted === 0) {
      for (const v of this.vehicles) {
        if (v.isChasing) v.isChasing = false;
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
        steer = Math.max(-1, Math.min(1, diff * 2.4));
        throttle = Math.hypot(dx, dz) > 10 ? 0.88 : -0.1;
      } else if (v.isAI) {
        throttle = v.speed < 18 ? 0.68 : 0;
        if (v.group.position.z > 145) v.group.position.z = -145;
        if (v.group.position.z < -145) v.group.position.z = 145;
      }

      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = fz;
      const rz = -fx;

      let fVel = v.vx * fx + v.vz * fz;
      let lVel = v.vx * rx + v.vz * rz;

      if (throttle > 0) fVel += throttle * v.spec.accel * dt;
      else if (throttle < 0) fVel += throttle * v.spec.accel * (fVel > 1 ? 1.35 : 0.6) * dt;
      else fVel *= Math.exp(-1.9 * dt);

      if (handbrake) fVel *= Math.exp(-3.2 * dt);
      fVel = Math.max(-v.spec.maxSpeed * 0.35, Math.min(v.spec.maxSpeed, fVel));

      const steerFactor = Math.min(1, Math.abs(fVel) / 6.5) * (fVel >= -0.2 ? 1 : -1);
      v.yaw += steer * v.spec.turn * (handbrake ? 1.42 : 1) * steerFactor * dt;

      lVel *= Math.exp(-(handbrake ? 1.7 : 7.8) * dt);

      const nfx = Math.sin(v.yaw);
      const nfz = Math.cos(v.yaw);
      v.vx = nfx * fVel + nfz * lVel;
      v.vz = nfz * fVel - nfx * lVel;
      v.speed = Math.hypot(v.vx, v.vz);

      v.group.position.x += v.vx * dt;
      v.group.position.z += v.vz * dt;
      v.group.position.y = Math.max(0.08, getTerrainHeight(v.group.position.x, v.group.position.z));
      v.group.rotation.y = v.yaw;

      // Subtle suspension tilt on turns & acceleration
      v.bodyTilt.rotation.z += (-steer * 0.065 * steerFactor - v.bodyTilt.rotation.z) * (1 - Math.exp(-10 * dt));
      v.bodyTilt.rotation.x += (-throttle * 0.025 - v.bodyTilt.rotation.x) * (1 - Math.exp(-8 * dt));

      if (resolveCircleAABB(v.group.position, v.radius)) {
        v.vx *= -0.35;
        v.vz *= -0.35;
      }

      // Wheels
      const spin = fVel * dt * 2.2;
      for (let i = 0; i < v.wheels.length; i++) {
        v.wheels[i].children[0].rotation.x += spin;
        if (i < 2) v.wheels[i].rotation.y = steer * 0.42;
      }

      // Glowing brake lights
      const braking = throttle < 0 || handbrake;
      for (const bl of v.brakeLights) {
        bl.material.color.setHex(braking ? 0xff2244 : 0x7a0f1f);
      }

      // Police flashing red/blue lightbars & point light glow
      if (v.isPolice && v.redBar && v.blueBar) {
        v.sirenPhase += dt * 14;
        const on = Math.sin(v.sirenPhase) > 0;
        v.redBar.material.color.setHex(on ? 0xff2244 : 0x330812);
        v.blueBar.material.color.setHex(!on ? 0x2299ff : 0x081e36);
        if (v.redLight && v.blueLight) {
          v.redLight.intensity = on ? 14 : 0;
          v.blueLight.intensity = !on ? 14 : 0;
        }
      }
    }

    // Driving follow camera
    if (player.vehicle) {
      const pv = player.vehicle;
      const dist = 10.6 + Math.min(3.5, pv.speed * 0.08);
      const camPos = new THREE.Vector3(
        pv.group.position.x - Math.sin(pv.yaw) * dist,
        pv.group.position.y + 4.4 + Math.min(1.2, pv.speed * 0.025),
        pv.group.position.z - Math.cos(pv.yaw) * dist
      );
      const look = new THREE.Vector3(
        pv.group.position.x + Math.sin(pv.yaw) * 8,
        pv.group.position.y + 1.5,
        pv.group.position.z + Math.cos(pv.yaw) * 8
      );
      camera.position.lerp(camPos, 1 - Math.exp(-8.5 * dt));
      camera.lookAt(look);
      player.yaw = pv.yaw + Math.PI;
    }
  }
}
