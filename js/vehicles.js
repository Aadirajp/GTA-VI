import * as THREE from 'three';
import { getSurfaceHeight, getTerrainHeight, resolveCircleAABB, roadLanes } from './world.js';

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
    maxSpeed: 46,
    flySpeed: 72,
    accel: 30,
    turn: 2.4,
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
    maxSpeed: 50,
    flySpeed: 80,
    accel: 34,
    turn: 2.65,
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
    maxSpeed: 38,
    accel: 24,
    flySpeed: 64,
    turn: 2.0,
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
    maxSpeed: 45,
    flySpeed: 74,
    accel: 29,
    turn: 2.5,
    isPolice: true,
  },
};

function buildVehicleMesh(spec, attachSpotLight = false) {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.color,
    roughness: 0.2,
    metalness: 0.48,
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
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.12), headMat);
    hl.position.set(sx * spec.w * 0.33, 0.52 + spec.h * 0.55, spec.l * 0.5 + 0.02);
    bodyTilt.add(hl);
  }

  // Glowing red brake/tail lights
  const brakeLights = [];
  for (const sx of [-1, 1]) {
    const bl = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.2, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xcc1128 })
    );
    bl.position.set(sx * spec.w * 0.32, 0.52 + spec.h * 0.58, -spec.l * 0.5 - 0.02);
    bodyTilt.add(bl);
    brakeLights.push(bl);
  }

  // Rear afterburner jet flames (bloom when flying/boosting!)
  const exhausts = [];
  for (const sx of [-0.62, 0.62]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 1.45, 8),
      new THREE.MeshBasicMaterial({ color: spec.thrusterColor, transparent: true, opacity: 0.9 })
    );
    flame.rotation.x = -Math.PI * 0.5;
    flame.position.set(sx, 0.52 + spec.h * 0.48, -spec.l * 0.5 - 0.72);
    flame.visible = false;
    bodyTilt.add(flame);
    exhausts.push(flame);
  }

  // Real headlight SpotLight cone
  let spot = null;
  if (attachSpotLight) {
    spot = new THREE.SpotLight(0xfff0cc, 65, 72, 0.52, 0.55, 1.35);
    spot.position.set(0, 1.25, spec.l * 0.45);
    spot.target.position.set(0, 0.2, spec.l * 0.5 + 24);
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

    redLight = new THREE.PointLight(0xff2244, 0, 20);
    redLight.position.set(-0.5, barY + 0.5, 0);
    blueLight = new THREE.PointLight(0x2299ff, 0, 20);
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
  const glowGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.16, 10);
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

  return { group, bodyTilt, wheels, thrusters, exhausts, brakeLights, redBar, blueBar, redLight, blueLight, spot };
}

export class VehicleManager {
  constructor(scene) {
    this.scene = scene;
    this.vehicles = [];
    this.spawnInitial();
  }

  spawnCar(type, x, y, z, yaw, options = {}) {
    const spec = SPECS[type] || SPECS.deluxo;
    const m = buildVehicleMesh(spec, Boolean(options.hasSpot));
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
      flying: Boolean(options.flying),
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
    // Player starter flying Deluxo GT right on the wet highway
    this.spawnCar('deluxo', 8.8, 0.1, 14, Math.PI, { hasSpot: true });
    // Nearby parked showcase vehicles
    this.spawnCar('spinner', 3.2, 0.1, -28, Math.PI, {});
    this.spawnCar('suv', -8.8, 0.1, 34, 0, {});

    // Highway ground traffic
    const pool = ['deluxo', 'spinner', 'suv'];
    for (let i = 0; i < roadLanes.length; i++) {
      const lane = roadLanes[i];
      const yaw = lane.dirZ > 0 ? 0 : Math.PI;
      this.spawnCar(pool[i % pool.length], lane.x, 0.1, -85 + (i % 2) * 105, yaw, { isAI: true });
    }

    // Sci-Fi Sky Traffic cruising at multiple altitudes between the skyscrapers!
    const alts = [22, 34, 48, 62];
    for (let i = 0; i < 12; i++) {
      const alt = alts[i % alts.length];
      const laneX = (i % 2 === 0 ? 1 : -1) * (8 + (i % 3) * 11);
      const dir = i % 2 === 0 ? -1 : 1;
      const z = -150 + ((i * 37) % 300);
      this.spawnCar(pool[i % pool.length], laneX, alt, z, dir > 0 ? 0 : Math.PI, {
        flying: true,
        isAI: true,
        isSkyTraffic: true,
        cruiseAlt: alt,
      });
    }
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
    const desired = wanted >= 3 ? 3 : wanted >= 1 ? 2 : 0;
    const active = this.vehicles.filter((v) => v.isPolice && v.isChasing);
    if (active.length < desired) {
      const sx = playerPos.x + (Math.random() - 0.5) * 90;
      const sz = playerPos.z + (Math.random() < 0.5 ? -80 : 80);
      const sy = Math.max(playerPos.y + 8, 22);
      this.spawnCar('police', sx, sy, sz, 0, {
        flying: true,
        isAI: true,
        isChasing: true,
      });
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
          // Holding Space while stationary or pressing G takes off smoothly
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
        if (v.group.position.z > 175) v.group.position.z = -175;
        if (v.group.position.z < -175) v.group.position.z = 175;
      } else if (v.isAI) {
        throttle = v.speed < 18 ? 0.65 : 0;
        if (v.group.position.z > 150) v.group.position.z = -150;
        if (v.group.position.z < -150) v.group.position.z = 150;
      }

      // Boost energy management
      v.boosting = v === player.vehicle && wantBoost && v.boost > 4 && throttle > 0;
      if (v.boosting) v.boost = Math.max(0, v.boost - dt * 28);
      else v.boost = Math.min(100, v.boost + dt * 16);

      const maxSpd = (v.flying ? v.spec.flySpeed : v.spec.maxSpeed) * (v.boosting ? 1.48 : 1.0);
      const accel = v.spec.accel * (v.boosting ? 2.1 : v.flying ? 1.35 : 1.0);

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
        const targetVy = climb * (v.boosting ? 26 : 19);
        v.vy += (targetVy - v.vy) * (1 - Math.exp(-5.5 * dt));
      } else {
        v.vy = 0;
      }

      v.speed = Math.hypot(v.vx, v.vy, v.vz);

      v.group.position.x += v.vx * dt;
      v.group.position.z += v.vz * dt;
      v.group.position.y += v.vy * dt;

      const surfaceY = Math.max(0.08, getSurfaceHeight(v.group.position.x, v.group.position.z, v.group.position.y, 2.8));
      if (v.flying) {
        // Land cleanly on ANY street, hill, skybridge, OR skyscraper rooftop!
        if (v.group.position.y < surfaceY + 0.75 && climb < 0) {
          v.flying = false;
          v.group.position.y = surfaceY;
          v.vy = 0;
        } else {
          v.group.position.y = Math.max(surfaceY + 0.9, Math.min(165, v.group.position.y));
        }
      } else {
        // Smooth gravity fall when driving off a rooftop edge!
        if (v.group.position.y > surfaceY + 0.15) {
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
      }

      // Height-aware solid building collision (never clip through tall towers!)
      if (resolveCircleAABB(v.group.position, v.radius, v.group.position.y)) {
        v.vx *= -0.35;
        v.vz *= -0.35;
      }

      v.group.rotation.y = v.yaw;

      // Dynamic banking roll & nose pitch when flying or cornering
      const targetRoll = -steer * (v.flying ? 0.34 : 0.065) * steerFactor;
      const targetPitch = v.flying ? Math.max(-0.28, Math.min(0.28, -v.vy * 0.015)) : -throttle * 0.025;
      v.bodyTilt.rotation.z += (targetRoll - v.bodyTilt.rotation.z) * (1 - Math.exp(-9 * dt));
      v.bodyTilt.rotation.x += (targetPitch - v.bodyTilt.rotation.x) * (1 - Math.exp(-8 * dt));

      // Fold wheels flat into hover-thruster mode when flying!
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

      // Afterburner exhaust flame glow
      for (const fl of v.exhausts) {
        fl.visible = v.flying && (throttle > 0 || v.boosting);
        if (fl.visible) {
          const s = (v.boosting ? 1.8 : 0.85) + Math.random() * 0.35;
          fl.scale.set(v.boosting ? 1.25 : 0.9, s, v.boosting ? 1.25 : 0.9);
        }
      }

      // Brake lights
      const braking = throttle < 0 || handbrake;
      for (const bl of v.brakeLights) {
        bl.material.color.setHex(braking ? 0xff2244 : 0x7a0f1f);
      }

      // Police strobes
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

    // Dynamic chase camera with boost FOV kick
    if (player.vehicle) {
      const pv = player.vehicle;
      const dist = (pv.flying ? 12.2 : 10.6) + Math.min(4.5, pv.speed * 0.06);
      const camPos = new THREE.Vector3(
        pv.group.position.x - Math.sin(pv.yaw) * dist,
        pv.group.position.y + (pv.flying ? 4.6 : 4.2) + Math.min(1.4, pv.speed * 0.02),
        pv.group.position.z - Math.cos(pv.yaw) * dist
      );
      const look = new THREE.Vector3(
        pv.group.position.x + Math.sin(pv.yaw) * 10,
        pv.group.position.y + 1.4,
        pv.group.position.z + Math.cos(pv.yaw) * 10
      );
      camera.position.lerp(camPos, 1 - Math.exp(-8.5 * dt));
      camera.lookAt(look);
      player.yaw = pv.yaw + Math.PI;

      const targetFov = pv.boosting ? 78 : pv.flying ? 68 : 64;
      if (Math.abs(camera.fov - targetFov) > 0.15) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }
    }
  }
}
