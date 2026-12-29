import * as THREE from 'three';
import { createCharacterMesh } from './player.js';
import { resolveCircleAABB, sidewalkPaths } from './world.js';

const OUTFIT_COLORS = [0xff69b4, 0x24e6ff, 0xffae34, 0xf2f0eb, 0x9b72f2, 0xff7043];

export class NPCManager {
  constructor(scene) {
    this.scene = scene;
    this.npcs = [];
    this.cashPickups = [];
    this.wanted = 0; // 0..5
    this.wantedScore = 0;
    this.evadeTimer = 0;
    this.inSight = false;
    this.spawnPedestrians(26);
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
  }

  spawnPedestrians(count) {
    for (let i = 0; i < count; i++) {
      const path = sidewalkPaths[i % sidewalkPaths.length];
      const t = Math.random();
      const x = path.x1 + (path.x2 - path.x1) * t;
      const z = path.z1 + (path.z2 - path.z1) * t;
      const rig = createCharacterMesh(OUTFIT_COLORS[i % OUTFIT_COLORS.length], 0xe8e4dc);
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

    const rig = createCharacterMesh(0x1e2c4a, 0x171d2c);
    // Police cap visor
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffd15c })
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
      fireCooldown: 0.9 + Math.random() * 0.6,
    });
  }

  dropCash(pos, amount = 100) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.22, 0.4),
      new THREE.MeshBasicMaterial({ color: 0x7effa6 })
    );
    mesh.position.set(pos.x, 0.62, pos.z);
    this.scene.add(mesh);
    this.cashPickups.push({ mesh, amount, phase: Math.random() * 6 });
  }

  addWanted(amount) {
    this.wantedScore = Math.min(5, this.wantedScore + amount);
    this.wanted = Math.min(5, Math.max(1, Math.ceil(this.wantedScore)));
    this.evadeTimer = 0;
    this.inSight = true;
  }

  panicNearby(origin, radius = 38) {
    for (const n of this.npcs) {
      if (n.dead || n.isPolice) continue;
      if (Math.hypot(n.rig.group.position.x - origin.x, n.rig.group.position.z - origin.z) < radius) {
        n.panicTimer = 6.5;
      }
    }
  }

  damageNPC(npc, damage) {
    if (npc.dead) return;
    npc.hp -= damage;
    npc.panicTimer = 8;
    if (npc.hp <= 0) {
      npc.dead = true;
      // Ragdoll/fall flat onto sidewalk
      npc.rig.group.rotation.x = -Math.PI * 0.48;
      npc.rig.group.position.y = 0.42;
      this.dropCash(npc.rig.group.position, npc.isPolice ? 200 : 75 + Math.floor(Math.random() * 125));
      this.addWanted(npc.isPolice ? 1.1 : 0.75);
    } else if (npc.isPolice) {
      this.addWanted(0.5);
    }
  }

  update(dt, player, onPlayerHit) {
    // 1. Maintain police spawn count based on wanted stars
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
      this.inSight = closest < 58;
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

    // 2. Update pedestrians & police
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
          const speed = 6.2;
          p.x += (dx / dist) * speed * dt;
          p.z += (dz / dist) * speed * dt;
          resolveCircleAABB(p, 0.52);
          n.walkCycle += dt * 10;
          const sw = Math.sin(n.walkCycle) * 0.55;
          n.rig.leftLegPivot.rotation.x = sw;
          n.rig.rightLegPivot.rotation.x = -sw;
        } else {
          n.rig.leftLegPivot.rotation.x *= 0.8;
          n.rig.rightLegPivot.rotation.x *= 0.8;
        }

        // Aim & shoot back at player
        n.rig.rightArmPivot.rotation.x = -Math.PI * 0.45;
        n.fireCooldown -= dt;
        if (dist < 42 && n.fireCooldown <= 0 && !player.dead) {
          n.fireCooldown = 1.0 + Math.random() * 0.7;
          const start = new THREE.Vector3(p.x, p.y + 1.4, p.z);
          const end = new THREE.Vector3(
            player.pos.x + (Math.random() - 0.5) * 0.8,
            player.pos.y + 1.3 + (Math.random() - 0.5) * 0.6,
            player.pos.z + (Math.random() - 0.5) * 0.8
          );
          player.spawnTracer(start, end, 0xff3b5c);
          if (Math.random() < (player.vehicle ? 0.35 : 0.62)) {
            onPlayerHit(7 + this.wanted * 1.5);
          }
        }
      } else if (n.panicTimer > 0) {
        n.panicTimer -= dt;
        const dx = p.x - player.pos.x;
        const dz = p.z - player.pos.z;
        const dist = Math.max(0.1, Math.hypot(dx, dz));
        const speed = 7.4;
        p.x += (dx / dist) * speed * dt;
        p.z += (dz / dist) * speed * dt;
        resolveCircleAABB(p, 0.48);
        n.rig.group.rotation.y = Math.atan2(dx, dz);
        n.walkCycle += dt * 13;
        const sw = Math.sin(n.walkCycle) * 0.72;
        n.rig.leftLegPivot.rotation.x = sw;
        n.rig.rightLegPivot.rotation.x = -sw;
        n.rig.leftArmPivot.rotation.x = -2.2;
        n.rig.rightArmPivot.rotation.x = -2.2;
      } else if (n.path) {
        const len = Math.hypot(n.path.x2 - n.path.x1, n.path.z2 - n.path.z1);
        const speed = 2.4;
        n.t += (speed / len) * n.dir * dt;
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

    // 3. Cash pickups
    for (let i = this.cashPickups.length - 1; i >= 0; i--) {
      const c = this.cashPickups[i];
      c.phase += dt * 3;
      c.mesh.rotation.y += dt * 2.4;
      c.mesh.position.y = 0.62 + Math.sin(c.phase) * 0.14;
      if (c.mesh.position.distanceTo(player.pos) < (player.vehicle ? 3.5 : 2.1)) {
        player.cash += c.amount;
        this.scene.remove(c.mesh);
        this.cashPickups.splice(i, 1);
      }
    }
  }
}
