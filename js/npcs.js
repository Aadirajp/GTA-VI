import * as THREE from 'three';
import { getTerrainHeight, helipads } from './world.js';

const BASE_RING_SPOTS = [
  { x: 0, y: 18, z: -25, val: 500 },
  { x: 0, y: 26, z: -85, val: 500 },
  { x: 0, y: 40, z: -135, val: 750 },
  { x: -38, y: 66, z: -60, val: 1000 },
  { x: -120, y: 44, z: -30, val: 1000 },
  { x: -136, y: 58, z: 18, val: 1250 },
  { x: -115, y: 38, z: 85, val: 750 },
  { x: 0, y: 24, z: 100, val: 500 },
  { x: 46, y: 62, z: 65, val: 1000 },
  { x: 108, y: 30, z: 42, val: 750 },
  { x: 158, y: 26, z: 0, val: 900 },
  { x: 64, y: 70, z: -90, val: 1250 },
];

function buildHelicopter() {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.4, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a5a7a, roughness: 0.12, metalness: 0.85 });

  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 6.2), darkMat));
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 2.0), glassMat);
  nose.position.set(0, -0.1, 3.2);
  g.add(nose);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 6.4), darkMat);
  tail.position.set(0, 0.4, -5.8);
  g.add(tail);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.45, 0.2);
  mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.12, 0.45), darkMat));
  mainRotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 11.5), darkMat));
  g.add(mainRotor);

  const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.3), darkMat);
  tailRotor.position.set(0.55, 0.5, -8.8);
  g.add(tailRotor);

  const redStrobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2244 })
  );
  redStrobe.position.set(0, 1.1, -8.8);
  g.add(redStrobe);

  const coneGeo = new THREE.ConeGeometry(8.5, 38, 16, 1, true);
  coneGeo.translate(0, -19, 0);
  const cone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  cone.position.set(0, -1.0, 2.5);
  g.add(cone);

  const searchSpot = new THREE.SpotLight(0xeef6ff, 100, 90, 0.34, 0.65, 1.2);
  searchSpot.position.set(0, -1.2, 2.5);
  g.add(searchSpot, searchSpot.target);

  return { group: g, mainRotor, tailRotor, cone, searchSpot };
}

function buildDrone() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.1, 0),
    new THREE.MeshStandardMaterial({ color: 0x1a1e2c, metalness: 0.78, roughness: 0.25 })
  );
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2244 })
  );
  eye.position.set(0, 0, 0.9);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.65, 0.12, 6, 16),
    new THREE.MeshBasicMaterial({ color: 0x249dff })
  );
  ring.rotation.x = Math.PI * 0.5;
  g.add(body, eye, ring);
  return { group: g, eye, ring };
}

export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];
    this.cashPickups = [];
    this.rings = [];
    this.repairs = [];
    this.drones = [];
    this.ringsCollected = 0;
    this.wave = 1;
    this.nextRingDist = 0;
    this.nearestRingAngle = null;
    this.evadeProgress = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.wanted = 0;
    this.wantedScore = 0;
    this.evadeTimer = 0;
    this.inSight = false;

    const hMesh = buildHelicopter();
    hMesh.group.visible = false;
    scene.add(hMesh.group);
    this.heli = {
      ...hMesh,
      active: false,
      hp: 260,
      orbitAngle: 0,
      fireCooldown: 1.5,
    };

    // Vertical sky beacon beam marking the nearest uncollected Sky Ring
    const beaconGeo = new THREE.CylinderGeometry(0.55, 1.8, 170, 12, 1, true);
    beaconGeo.translate(0, 85, 0);
    this.ringBeacon = new THREE.Mesh(
      beaconGeo,
      new THREE.MeshBasicMaterial({
        color: 0x24e6ff,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scene.add(this.ringBeacon);

    this.spawnSkyRings(1);
    this.spawnRooftopRepairs();
  }

  spawnSkyRings(waveNum = 1) {
    for (const r of this.rings) this.scene.remove(r.mesh);
    this.rings.length = 0;
    this.ringsCollected = 0;
    this.wave = waveNum;

    const ringGeo = new THREE.TorusGeometry(7.0, 0.42, 10, 28);
    for (let i = 0; i < BASE_RING_SPOTS.length; i++) {
      const sp = BASE_RING_SPOTS[i];
      const yOff = ((waveNum - 1) * 7) % 24;
      const color = i % 3 === 0 ? 0x24e6ff : i % 3 === 1 ? 0xff2ea6 : 0xffb838;
      const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color }));
      mesh.position.set(sp.x, sp.y + yOff, sp.z);
      this.scene.add(mesh);

      this.rings.push({
        mesh,
        color,
        x: sp.x,
        y: sp.y + yOff,
        z: sp.z,
        val: sp.val + (waveNum - 1) * 200,
        collected: false,
        phase: i * 0.65,
      });
    }
  }

  spawnRooftopRepairs() {
    for (const rp of this.repairs) this.scene.remove(rp.mesh);
    this.repairs.length = 0;

    const boxGeo = new THREE.BoxGeometry(1.8, 1.8, 1.8);
    const mat = new THREE.MeshBasicMaterial({ color: 0x38ff8c });
    for (let i = 0; i < helipads.length; i += 2) {
      const pad = helipads[i];
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.position.set(pad.x, pad.y + 1.9, pad.z);
      this.scene.add(mesh);
      this.repairs.push({ mesh, cooldown: 0 });
    }
  }

  reset() {
    this.wanted = 0;
    this.wantedScore = 0;
    this.evadeTimer = 0;
    this.inSight = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.heli.active = false;
    this.heli.group.visible = false;
    this.heli.hp = 260;
    for (const d of this.drones) this.scene.remove(d.group);
    this.drones.length = 0;
    this.spawnSkyRings(1);
    this.spawnRooftopRepairs();
  }

  addWanted(amount) {
    this.wantedScore = Math.min(5, this.wantedScore + amount);
    this.wanted = Math.min(5, Math.max(1, Math.ceil(this.wantedScore)));
    this.evadeTimer = 0;
    this.inSight = true;
  }

  panicNearby() {}
  damageNPC() {}

  damageHeli(dmg) {
    if (!this.heli.active) return;
    this.heli.hp -= dmg;
    if (this.heli.hp <= 0) {
      this.heli.active = false;
      this.heli.group.visible = false;
      this.heli.hp = 260;
    }
  }

  update(dt, player, onPlayerHit, onRingCollect, onEvent, onRepair = null) {
    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Sky Rings + Combos + Infinite Waves + Nearest Ring Beacon
    let nearestRing = null;
    let nearestDist = Infinity;
    for (const r of this.rings) {
      if (r.collected) continue;
      r.phase += dt * 1.9;
      r.mesh.rotation.y += dt * 1.25;
      r.mesh.position.y = r.y + Math.sin(r.phase) * 1.1;

      const dist = player.pos.distanceTo(r.mesh.position);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestRing = r;
      }

      if (dist < 8.8) {
        r.collected = true;
        r.mesh.visible = false;
        this.ringsCollected += 1;
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
        this.comboTimer = 12;
        const reward = r.val * Math.min(4, this.combo);
        player.cash += reward;
        if (player.vehicle) player.vehicle.boost = 100;
        if (onRingCollect) onRingCollect(this.combo, r.mesh.position.clone(), r.color);
        if (onEvent) {
          onEvent(
            this.combo > 1 ? `SKY RING • ×${this.combo} COMBO` : 'SKY RING CLEARED',
            `+$${reward.toLocaleString()}`
          );
        }
      }
    }

    if (nearestRing) {
      this.nextRingDist = Math.round(nearestDist);
      this.nearestRingAngle = Math.atan2(-(nearestRing.x - player.pos.x), -(nearestRing.z - player.pos.z));
      this.ringBeacon.visible = true;
      this.ringBeacon.position.set(nearestRing.x, Math.max(0, nearestRing.y - 45), nearestRing.z);
      this.ringBeacon.material.color.setHex(nearestRing.color);
      this.ringBeacon.material.opacity = 0.12 + 0.06 * Math.sin(performance.now() * 0.004);
    } else {
      this.nextRingDist = 0;
      this.nearestRingAngle = null;
      this.ringBeacon.visible = false;
    }

    if (this.rings.length > 0 && this.ringsCollected >= this.rings.length) {
      const bonus = 5000 * this.wave;
      player.cash += bonus;
      if (onEvent) onEvent(`WAVE ${this.wave} COMPLETE`, `+$${bonus.toLocaleString()}`);
      this.spawnSkyRings(this.wave + 1);
    }

    // Rooftop Repair / Armor Crates
    for (const rp of this.repairs) {
      if (rp.cooldown > 0) {
        rp.cooldown -= dt;
        rp.mesh.visible = rp.cooldown <= 0;
        continue;
      }
      rp.mesh.rotation.y += dt * 1.8;
      rp.mesh.rotation.x += dt * 1.1;
      if (player.pos.distanceTo(rp.mesh.position) < 5.5) {
        player.health = 100;
        player.armor = 100;
        if (player.vehicle) player.vehicle.boost = 100;
        rp.cooldown = 25;
        rp.mesh.visible = false;
        if (onRepair) onRepair(rp.mesh.position.clone());
        if (onEvent) onEvent('REPAIR & ARMOR', '+100%');
      }
    }

    // Evasion cooldown
    if (this.wanted > 0 && !this.heli.active && this.drones.length === 0) {
      this.evadeTimer += dt;
      this.evadeProgress = Math.min(1, this.evadeTimer / 11);
      if (this.evadeTimer > 11) {
        this.wantedScore = Math.max(0, this.wantedScore - 1);
        this.wanted = Math.ceil(this.wantedScore);
        this.evadeTimer = 0;
        this.evadeProgress = 0;
      }
    } else {
      this.evadeProgress = 0;
    }

    // 2+ Stars Aerial Police Drones
    const desiredDrones = this.wanted >= 4 ? 4 : this.wanted >= 2 ? 2 : 0;
    if (this.drones.length < desiredDrones && Math.random() < dt * 0.9) {
      const d = buildDrone();
      const angle = Math.random() * Math.PI * 2;
      d.group.position.set(
        player.pos.x + Math.cos(angle) * 52,
        Math.max(player.pos.y + 12, 26),
        player.pos.z + Math.sin(angle) * 52
      );
      this.scene.add(d.group);
      this.drones.push({ ...d, hp: 65, angle, fireCooldown: 1.4 + Math.random() });
    }

    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      if (this.wanted === 0) {
        this.scene.remove(d.group);
        this.drones.splice(i, 1);
        continue;
      }
      d.angle += dt * (1.2 + i * 0.15);
      const tx = player.pos.x + Math.cos(d.angle) * (18 + i * 4);
      const tz = player.pos.z + Math.sin(d.angle) * (18 + i * 4);
      const ty = Math.max(player.pos.y + 6, getTerrainHeight(tx, tz) + 12);
      d.group.position.lerp(new THREE.Vector3(tx, ty, tz), 1 - Math.exp(-3.2 * dt));
      d.group.lookAt(player.pos);
      d.ring.rotation.z += dt * 5;

      d.fireCooldown -= dt;
      if (d.fireCooldown <= 0 && !player.dead) {
        d.fireCooldown = 1.65;
        player.spawnTracer(
          d.group.position.clone(),
          player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 1.0, (Math.random() - 0.5) * 1.6)),
          0xff2e55
        );
        if (Math.random() < 0.42) onPlayerHit(5);
      }
    }

    // 3+ Stars Police Helicopter
    if (this.wanted >= 3) {
      if (!this.heli.active) {
        this.heli.active = true;
        this.heli.group.visible = true;
        this.heli.hp = 260;
      }
      this.heli.orbitAngle += dt * 0.45;
      const hx = player.pos.x + Math.cos(this.heli.orbitAngle) * 34;
      const hz = player.pos.z + Math.sin(this.heli.orbitAngle) * 34;
      const hy = Math.max(player.pos.y + 18, getTerrainHeight(hx, hz) + 28);
      this.heli.group.position.lerp(new THREE.Vector3(hx, hy, hz), 1 - Math.exp(-3 * dt));
      this.heli.group.lookAt(player.pos.x, hy - 2, player.pos.z);

      this.heli.mainRotor.rotation.y += dt * 26;
      this.heli.tailRotor.rotation.x += dt * 32;
      const localTarget = this.heli.group.worldToLocal(player.pos.clone());
      this.heli.searchSpot.target.position.copy(localTarget);
      this.heli.cone.lookAt(player.pos);
      this.heli.cone.rotateX(-Math.PI * 0.5);

      this.heli.fireCooldown -= dt;
      if (this.heli.fireCooldown <= 0 && !player.dead) {
        this.heli.fireCooldown = 1.5;
        const start = this.heli.group.position.clone().add(new THREE.Vector3(0, -1, 1.5));
        const end = player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.2, (Math.random() - 0.5) * 2.4));
        player.spawnTracer(start, end, 0xff4455);
        if (Math.random() < 0.45) onPlayerHit(6);
      }
    } else if (this.heli.active) {
      this.heli.active = false;
      this.heli.group.visible = false;
    }
  }
}
