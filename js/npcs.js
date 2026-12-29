import * as THREE from 'three';
import { createCharacterMesh } from './player.js';
import { getTerrainHeight, resolveCircleAABB, sidewalkPaths } from './world.js';

const OUTFITS = [0x4c5870, 0x8a3a4a, 0x2f6b64, 0x70583c, 0x5b4675, 0x3b4048];

function buildHelicopter() {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.4, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a5a7a, roughness: 0.12, metalness: 0.85 });

  // Fuselage
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 6.2), darkMat);
  g.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 2.0), glassMat);
  nose.position.set(0, -0.1, 3.2);
  g.add(nose);

  // Tail boom
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 6.4), darkMat);
  tail.position.set(0, 0.4, -5.8);
  g.add(tail);

  // Main spinning rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.45, 0.2);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.12, 0.45), darkMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 11.5), darkMat);
  mainRotor.add(b1, b2);
  g.add(mainRotor);

  // Tail rotor
  const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.3), darkMat);
  tailRotor.position.set(0.55, 0.5, -8.8);
  g.add(tailRotor);

  // Aviation strobe lights (bloom!)
  const redStrobe = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff2244 })
  );
  redStrobe.position.set(0, 1.1, -8.8);
  g.add(redStrobe);

  // Volumetric-style searchlight cone pointing down
  const coneGeo = new THREE.ConeGeometry(8.5, 36, 16, 1, true);
  coneGeo.translate(0, -18, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xe6f2ff,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(0, -1.0, 2.5);
  g.add(cone);

  const searchSpot = new THREE.SpotLight(0xeef6ff, 95, 78, 0.32, 0.65, 1.2);
  searchSpot.position.set(0, -1.2, 2.5);
  g.add(searchSpot, searchSpot.target);

  return { group: g, mainRotor, tailRotor, cone, searchSpot };
}

export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];
    this.cashPickups = [];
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

    this.spawnPedestrians(22);
  }

  reset() {
    for (const c of this.cashPickups) this.scene.remove(c.mesh);
    this.cashPickups.length = 0;
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      if (this.npcs[i].isPolice) {
        this.scene.remove(this.npcs[i].rig.group);
        this.npcs.splice(i, 1);
      }
    }
    this.wanted = 0;
    this.wantedScore = 0;
    this.evadeTimer = 0;
    this.inSight = false;
    this.heli.active = false;
    this.heli.group.visible = false;
    this.heli.hp = 260;
  }

  spawnPedestrians(count) {
    for (let i = 0; i < count; i++) {
      const path = sidewalkPaths[i % sidewalkPaths.length];
      const t = Math.random();
      const x = path.x1 + (path.x2 - path.x1) * t;
      const z = path.z1 + (path.z2 - path.z1) * t;
      const rig = createCharacterMesh(OUTFITS[i % OUTFITS.length], 0x202430);
      rig.group.position.set(x, 0.24, z);
      this.scene.add(rig.group);

      this.npcs.push({
        rig,
        path,
        t,
        dir: Math.random() < 0.5 ? 1 : -1,
        hp: 40,
        dead: false,
        panicTimer: 0,
        walkCycle: Math.random() * 10,
        isPolice: false,
        fireCooldown: 0,
      });
    }
  }

  spawnCop(playerPos) {
    const path = sidewalkPaths[Math.floor(Math.random() * sidewalkPaths.length)];
    const x = path.x1 + (path.x2 - path.x1) * Math.random();
    const z = path.z1 + (path.z2 - path.z1) * Math.random();
    if (Math.hypot(x - playerPos.x, z - playerPos.z) < 22) return;

    const rig = createCharacterMesh(0x162238, 0x0e131f);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffd066 })
    );
    badge.position.set(0.16, 1.38, 0.19);
    rig.group.add(badge);
    rig.group.position.set(x, 0.24, z);
    this.scene.add(rig.group);

    this.npcs.push({
      rig,
      hp: 85,
      dead: false,
      panicTimer: 0,
      walkCycle: Math.random() * 10,
      isPolice: true,
      fireCooldown: 0.9 + Math.random() * 0.5,
    });
  }

  dropCash(pos, amount = 120) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.22, 0.42),
      new THREE.MeshBasicMaterial({ color: 0x7effa6 })
    );
    mesh.position.set(pos.x, pos.y + 0.55, pos.z);
    this.scene.add(mesh);
    this.cashPickups.push({ mesh, amount, phase: Math.random() * 6 });
  }

  addWanted(amount) {
    this.wantedScore = Math.min(5, this.wantedScore + amount);
    this.wanted = Math.min(5, Math.max(1, Math.ceil(this.wantedScore)));
    this.evadeTimer = 0;
    this.inSight = true;
  }

  panicNearby(origin, radius = 42) {
    for (const n of this.npcs) {
      if (n.dead || n.isPolice) continue;
      if (Math.hypot(n.rig.group.position.x - origin.x, n.rig.group.position.z - origin.z) < radius) {
        n.panicTimer = 6.5;
      }
    }
  }

  damageNPC(npc, dmg) {
    if (npc.dead) return;
    npc.hp -= dmg;
    npc.panicTimer = 8;
    if (npc.hp <= 0) {
      npc.dead = true;
      npc.rig.group.rotation.x = -Math.PI * 0.48;
      npc.rig.group.position.y = Math.max(0.4, getTerrainHeight(npc.rig.group.position.x, npc.rig.group.position.z) + 0.2);
      this.dropCash(npc.rig.group.position, npc.isPolice ? 220 : 80 + Math.floor(Math.random() * 140));
      this.addWanted(npc.isPolice ? 1.15 : 0.85);
    } else if (npc.isPolice) {
      this.addWanted(0.5);
    }
  }

  damageHeli(dmg) {
    if (!this.heli.active) return;
    this.heli.hp -= dmg;
    if (this.heli.hp <= 0) {
      this.heli.active = false;
      this.heli.group.visible = false;
      this.heli.hp = 260;
      this.dropCash(new THREE.Vector3(this.heli.group.position.x, 0.3, this.heli.group.position.z), 500);
    }
  }

  update(dt, player, onPlayerHit) {
    // Police spawning & evasion cooldown
    if (this.wanted > 0) {
      const aliveCops = this.npcs.filter((n) => n.isPolice && !n.dead);
      const targetCops = Math.min(7, this.wanted + 1);
      if (aliveCops.length < targetCops && Math.random() < dt * 1.1) {
        this.spawnCop(player.pos);
      }

      let closest = Infinity;
      for (const c of aliveCops) {
        const d = c.rig.group.position.distanceTo(player.pos);
        if (d < closest) closest = d;
      }
      this.inSight = closest < 62 || this.heli.active;
      if (!this.inSight) {
        this.evadeTimer += dt;
        if (this.evadeTimer > 9) {
          this.wantedScore = Math.max(0, this.wantedScore - 1);
          this.wanted = Math.ceil(this.wantedScore);
          this.evadeTimer = 0;
        }
      } else {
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
      this.heli.orbitAngle += dt * 0.42;
      const hx = player.pos.x + Math.cos(this.heli.orbitAngle) * 32;
      const hz = player.pos.z + Math.sin(this.heli.orbitAngle) * 32;
      const hy = Math.max(30, getTerrainHeight(hx, hz) + 28);
      this.heli.group.position.lerp(new THREE.Vector3(hx, hy, hz), 1 - Math.exp(-3 * dt));
      this.heli.group.lookAt(player.pos.x, hy - 2, player.pos.z);

      this.heli.mainRotor.rotation.y += dt * 24;
      this.heli.tailRotor.rotation.x += dt * 30;
      this.heli.searchSpot.target.position.set(0, -hy, 18);

      // Helicopter fires down at player
      this.heli.fireCooldown -= dt;
      if (this.heli.fireCooldown <= 0 && !player.dead) {
        this.heli.fireCooldown = 1.45;
        const start = this.heli.group.position.clone().add(new THREE.Vector3(0, -1, 1.5));
        const end = player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.2, (Math.random() - 0.5) * 2.2));
        player.spawnTracer(start, end, 0xff4455);
        if (Math.random() < 0.48) onPlayerHit(6);
      }
    } else if (this.heli.active) {
      this.heli.active = false;
      this.heli.group.visible = false;
    }

    // Pedestrians & ground police
    for (const n of this.npcs) {
      if (n.dead) continue;
      const p = n.rig.group.position;

      if (n.isPolice) {
        if (this.wanted === 0) continue;
        const dx = player.pos.x - p.x;
        const dz = player.pos.z - p.z;
        const dist = Math.hypot(dx, dz);
        n.rig.group.rotation.y = Math.atan2(dx, dz);

        if (dist > 14) {
          p.x += (dx / dist) * 6.4 * dt;
          p.z += (dz / dist) * 6.4 * dt;
          resolveCircleAABB(p, 0.52);
          p.y = Math.max(0.24, getTerrainHeight(p.x, p.z));
          n.walkCycle += dt * 10;
          const sw = Math.sin(n.walkCycle) * 0.55;
          n.rig.leftLegPivot.rotation.x = sw;
          n.rig.rightLegPivot.rotation.x = -sw;
        }
        n.rig.rightArmPivot.rotation.x = -Math.PI * 0.45;

        n.fireCooldown -= dt;
        if (dist < 46 && n.fireCooldown <= 0 && !player.dead) {
          n.fireCooldown = 1.05 + Math.random() * 0.65;
          player.spawnTracer(
            new THREE.Vector3(p.x, p.y + 1.4, p.z),
            new THREE.Vector3(player.pos.x + (Math.random() - 0.5) * 0.9, player.pos.y + 1.3, player.pos.z + (Math.random() - 0.5) * 0.9),
            0xff3355
          );
          if (Math.random() < (player.vehicle ? 0.34 : 0.62)) {
            onPlayerHit(7 + this.wanted * 1.4);
          }
        }
      } else if (n.panicTimer > 0) {
        n.panicTimer -= dt;
        const dx = p.x - player.pos.x;
        const dz = p.z - player.pos.z;
        const dist = Math.max(0.1, Math.hypot(dx, dz));
        p.x += (dx / dist) * 7.5 * dt;
        p.z += (dz / dist) * 7.5 * dt;
        resolveCircleAABB(p, 0.48);
        p.y = Math.max(0.24, getTerrainHeight(p.x, p.z));
        n.rig.group.rotation.y = Math.atan2(dx, dz);
        n.walkCycle += dt * 13;
        const sw = Math.sin(n.walkCycle) * 0.7;
        n.rig.leftLegPivot.rotation.x = sw;
        n.rig.rightLegPivot.rotation.x = -sw;
        n.rig.leftArmPivot.rotation.x = -2.2;
        n.rig.rightArmPivot.rotation.x = -2.2;
      } else if (n.path) {
        const len = Math.hypot(n.path.x2 - n.path.x1, n.path.z2 - n.path.z1);
        n.t += (2.4 / len) * n.dir * dt;
        if (n.t >= 1) {
          n.t = 1;
          n.dir = -1;
        } else if (n.t <= 0) {
          n.t = 0;
          n.dir = 1;
        }
        p.x = n.path.x1 + (n.path.x2 - n.path.x1) * n.t;
        p.z = n.path.z1 + (n.path.z2 - n.path.z1) * n.t;
        n.rig.group.rotation.y = Math.atan2((n.path.x2 - n.path.x1) * n.dir, (n.path.z2 - n.path.z1) * n.dir);
        n.walkCycle += dt * 6;
        const sw = Math.sin(n.walkCycle) * 0.4;
        n.rig.leftLegPivot.rotation.x = sw;
        n.rig.rightLegPivot.rotation.x = -sw;
        n.rig.leftArmPivot.rotation.x = -sw * 0.6;
        n.rig.rightArmPivot.rotation.x = sw * 0.6;
      }
    }

    // Cash pickups
    for (let i = this.cashPickups.length - 1; i >= 0; i--) {
      const c = this.cashPickups[i];
      c.phase += dt * 3;
      c.mesh.rotation.y += dt * 2.5;
      if (c.mesh.position.distanceTo(player.pos) < (player.vehicle ? 3.8 : 2.3)) {
        player.cash += c.amount;
        this.scene.remove(c.mesh);
        this.cashPickups.splice(i, 1);
      }
    }
  }
}
