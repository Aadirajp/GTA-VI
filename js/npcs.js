import * as THREE from 'three';
import { getTerrainHeight } from './world.js';

// Glowing airborne sky-ring coordinates across Downtown, Hills (LEONIDA sign), and Coastline
const RING_SPOTS = [
  { x: 0, y: 18, z: -25, val: 500 },
  { x: 0, y: 26, z: -85, val: 500 },
  { x: 0, y: 34, z: -140, val: 750 },
  { x: -38, y: 52, z: -60, val: 1000 },
  { x: -120, y: 42, z: -30, val: 1000 },
  { x: -135, y: 56, z: 18, val: 1250 },
  { x: -115, y: 38, z: 85, val: 750 },
  { x: 0, y: 24, z: 100, val: 500 },
  { x: 46, y: 48, z: 65, val: 1000 },
  { x: 108, y: 28, z: 42, val: 750 },
  { x: 138, y: 22, z: -45, val: 750 },
  { x: 64, y: 58, z: -90, val: 1250 },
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
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2244 })
  );
  redStrobe.position.set(0, 1.1, -8.8);
  g.add(redStrobe);

  const coneGeo = new THREE.ConeGeometry(8.5, 36, 16, 1, true);
  coneGeo.translate(0, -18, 0);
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

  const searchSpot = new THREE.SpotLight(0xeef6ff, 95, 85, 0.32, 0.65, 1.2);
  searchSpot.position.set(0, -1.2, 2.5);
  g.add(searchSpot, searchSpot.target);

  return { group: g, mainRotor, tailRotor, cone, searchSpot };
}

export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = []; // Kept empty (pedestrians removed for pure flying-car open world)
    this.cashPickups = [];
    this.rings = [];
    this.ringsCollected = 0;
    this.wanted = 0;
    this.wantedScore = 0;
    this.evadeTimer = 0;
    this.inSight = false;

    // 3D Police Helicopter (activates at 3+ stars)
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

    this.spawnSkyRings();
  }

  spawnSkyRings() {
    for (const r of this.rings) this.scene.remove(r.mesh);
    this.rings.length = 0;
    this.ringsCollected = 0;

    const ringGeo = new THREE.TorusGeometry(6.8, 0.38, 10, 28);
    for (let i = 0; i < RING_SPOTS.length; i++) {
      const sp = RING_SPOTS[i];
      const color = i % 3 === 0 ? 0x24e6ff : i % 3 === 1 ? 0xff2ea6 : 0xffb838;
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.set(sp.x, sp.y, sp.z);
      this.scene.add(mesh);

      this.rings.push({
        mesh,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        val: sp.val,
        collected: false,
        phase: i * 0.65,
      });
    }
  }

  reset() {
    this.wanted = 0;
    this.wantedScore = 0;
    this.evadeTimer = 0;
    this.inSight = false;
    this.heli.active = false;
    this.heli.group.visible = false;
    this.heli.hp = 260;
    this.spawnSkyRings();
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

  update(dt, player, onPlayerHit, onRingCollect) {
    // Animate & check Sky Rings
    for (const r of this.rings) {
      if (r.collected) continue;
      r.phase += dt * 1.8;
      r.mesh.rotation.y += dt * 1.2;
      r.mesh.position.y = r.y + Math.sin(r.phase) * 1.1;

      if (player.pos.distanceTo(r.mesh.position) < 8.4) {
        r.collected = true;
        r.mesh.visible = false;
        this.ringsCollected += 1;
        player.cash += r.val;
        if (player.vehicle) player.vehicle.boost = 100;
        if (onRingCollect) onRingCollect(r);
      }
    }

    // Evasion cooldown when wanted
    if (this.wanted > 0 && !this.heli.active) {
      this.evadeTimer += dt;
      if (this.evadeTimer > 11) {
        this.wantedScore = Math.max(0, this.wantedScore - 1);
        this.wanted = Math.ceil(this.wantedScore);
        this.evadeTimer = 0;
      }
    }

    // 3+ Stars Police Helicopter overhead with searchlight cone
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
      this.heli.searchSpot.target.position.set(0, -(hy - player.pos.y), 18);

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
