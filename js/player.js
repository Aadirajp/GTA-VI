import * as THREE from 'three';
import { buildingMeshes, getSurfaceHeight, resolveCircleAABB } from './world.js';

export const WEAPONS = [
  {
    id: 'rifle',
    name: 'CARBINE RIFLE',
    magSize: 30,
    reserveStart: 150,
    fireRate: 0.1,
    reloadTime: 1.35,
    damage: 24,
    spread: 0.014,
    pellets: 1,
    range: 145,
    color: 0xffd07a,
    recoil: 0.022,
    len: 0.95,
  },
  {
    id: 'pistol',
    name: '9MM PISTOL',
    magSize: 12,
    reserveStart: 84,
    fireRate: 0.24,
    reloadTime: 0.95,
    damage: 30,
    spread: 0.01,
    pellets: 1,
    range: 115,
    color: 0xffbe55,
    recoil: 0.028,
    len: 0.48,
  },
  {
    id: 'shotgun',
    name: 'COMBAT SHOTGUN',
    magSize: 8,
    reserveStart: 40,
    fireRate: 0.65,
    reloadTime: 1.5,
    damage: 20,
    spread: 0.09,
    pellets: 6,
    range: 52,
    color: 0xff8b3d,
    recoil: 0.068,
    len: 1.05,
  },
];

export function createCharacterMesh(jacketColor = 0x222633, pantsColor = 0x181c26) {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdda984, roughness: 0.78 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.34), jacketMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.38), skinMat);
  head.position.y = 1.84;
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.BoxGeometry(0.41, 0.14, 0.41),
    new THREE.MeshStandardMaterial({ color: 0x1d1614, roughness: 0.9 })
  );
  hair.position.y = 2.01;
  group.add(hair);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.55, 0);
  const la = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.65, 0.19), jacketMat);
  la.position.y = -0.3;
  leftArmPivot.add(la);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.55, 0);
  const ra = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.65, 0.19), jacketMat);
  ra.position.y = -0.3;
  rightArmPivot.add(ra);
  group.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.17, 0.88, 0);
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.25), pantsMat);
  ll.position.y = -0.43;
  leftLegPivot.add(ll);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.17, 0.88, 0);
  const rl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.25), pantsMat);
  rl.position.y = -0.43;
  rightLegPivot.add(rl);
  group.add(rightLegPivot);

  return { group, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot };
}

function buildViewmodel() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1c2028, metalness: 0.78, roughness: 0.3 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x2c2320, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.56), metal);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), metal);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.02, -0.44);
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.06), metal);
  sight.position.set(0, 0.08, -0.14);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.08), gripMat);
  mag.position.set(0, -0.13, -0.1);
  mag.rotation.x = 0.18;

  const flash = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.22, 6),
    new THREE.MeshBasicMaterial({ color: 0xffd07a, transparent: true, opacity: 0.9 })
  );
  flash.rotation.x = -Math.PI * 0.5;
  flash.position.set(0, 0.02, -0.68);
  flash.visible = false;

  g.add(body, barrel, sight, mag, flash);
  return { group: g, barrel, flash };
}

export class PlayerController {
  constructor(scene, camera, audio) {
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;

    // Third-person character
    this.rig = createCharacterMesh(0x1f2533, 0x131722);
    this.mesh = this.rig.group;
    scene.add(this.mesh);

    this.tpGun = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.13, 0.72),
      new THREE.MeshStandardMaterial({ color: 0x151820, metalness: 0.75, roughness: 0.3 })
    );
    this.tpGun.position.set(0, -0.58, 0.36);
    this.rig.rightArmPivot.add(this.tpGun);

    // First-person viewmodel attached to camera
    this.vm = buildViewmodel();
    this.vm.group.position.set(0.28, -0.26, -0.45);
    this.camera.add(this.vm.group);
    scene.add(this.camera);

    // Muzzle flash light (triggers bloom)
    this.muzzleLight = new THREE.PointLight(0xffb85c, 0, 18);
    this.muzzleLight.position.set(0.22, -0.18, -1.1);
    this.camera.add(this.muzzleLight);
    this.tpMuzzleLight = new THREE.PointLight(0xffb85c, 0, 16);
    this.tpMuzzleLight.position.set(0, -0.58, 0.95);
    this.rig.rightArmPivot.add(this.tpMuzzleLight);

    this.tracers = [];
    this.sparks = [];
    this.raycaster = new THREE.Raycaster();
    this.firstPerson = false;

    this.reset();
  }

  reset() {
    this.mesh.position.set(14, 0.24, 24);
    this.yaw = 0; // Looking north down the wet highway
    this.pitch = -0.05;
    this.velY = 0;
    this.grounded = true;
    this.walkCycle = 0;
    this.health = 100;
    this.armor = 100;
    this.cash = 0;
    this.dead = false;
    this.vehicle = null;
    this.recoilKick = 0;
    this.muzzleTimer = 0;
    this.weaponIdx = 0;
    this.mag = WEAPONS.map((w) => w.magSize);
    this.reserve = WEAPONS.map((w) => w.reserveStart);
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.updateWeaponShape();
  }

  get pos() {
    return this.mesh.position;
  }

  get currentWeapon() {
    return WEAPONS[this.weaponIdx];
  }

  toggleCameraMode() {
    this.firstPerson = !this.firstPerson;
  }

  switchWeapon(idx) {
    if (idx < 0 || idx >= WEAPONS.length || idx === this.weaponIdx) return;
    this.weaponIdx = idx;
    this.reloadTimer = 0;
    this.updateWeaponShape();
  }

  updateWeaponShape() {
    const w = this.currentWeapon;
    this.tpGun.scale.set(1, 1, w.len / 0.72);
    this.vm.barrel.scale.set(1, w.len / 0.95, 1);
  }

  startReload() {
    if (this.reloadTimer > 0) return;
    const w = this.currentWeapon;
    if (this.mag[this.weaponIdx] >= w.magSize || this.reserve[this.weaponIdx] <= 0) return;
    this.reloadTimer = w.reloadTime;
    this.audio.playReload();
  }

  takeDamage(amount) {
    if (this.dead) return false;
    if (this.armor > 0) {
      const abs = Math.min(this.armor, amount);
      this.armor -= abs;
      amount -= abs;
    }
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  spawnTracer(start, end, color = 0xffd07a) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.085 });
  }

  spawnSpark(pos, color = 0xffd07a) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.18),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.sparks.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8),
      life: 0.24,
    });
  }

  shoot(npcs, onHitNPC, heli = null, onHitHeli = null) {
    if (this.dead || this.vehicle || this.fireCooldown > 0 || this.reloadTimer > 0) return false;
    const w = this.currentWeapon;
    if (this.mag[this.weaponIdx] <= 0) {
      this.startReload();
      return false;
    }

    this.mag[this.weaponIdx] -= 1;
    this.fireCooldown = w.fireRate;
    this.recoilKick = w.recoil;
    this.muzzleTimer = 0.06;
    this.vm.flash.visible = true;
    this.muzzleLight.intensity = 10;
    this.tpMuzzleLight.intensity = 10;
    this.audio.playShot(w.id);

    const muzzlePos = new THREE.Vector3();
    if (this.firstPerson) {
      this.vm.flash.getWorldPosition(muzzlePos);
    } else {
      this.tpGun.getWorldPosition(muzzlePos);
    }

    const targets = [...buildingMeshes];
    const npcMap = new Map();
    for (const n of npcs) {
      if (n.dead) continue;
      n.rig.group.traverse((child) => {
        if (child.isMesh) {
          targets.push(child);
          npcMap.set(child, n);
        }
      });
    }
    const heliMeshes = new Set();
    if (heli && heli.active) {
      heli.group.traverse((c) => {
        if (c.isMesh) {
          targets.push(c);
          heliMeshes.add(c);
        }
      });
    }

    for (let p = 0; p < w.pellets; p++) {
      const sx = (Math.random() - 0.5) * w.spread;
      const sy = (Math.random() - 0.5) * w.spread;
      this.raycaster.setFromCamera(new THREE.Vector2(sx, sy), this.camera);
      this.raycaster.far = w.range;

      const hits = this.raycaster.intersectObjects(targets, false);
      let endPt;
      if (hits.length > 0) {
        const hit = hits[0];
        endPt = hit.point;
        if (heliMeshes.has(hit.object) && onHitHeli) {
          this.spawnSpark(hit.point, 0xff8f3a);
          onHitHeli(w.damage);
        } else {
          const npc = npcMap.get(hit.object);
          if (npc) {
            this.spawnSpark(hit.point, 0xff3355);
            if (onHitNPC) onHitNPC(npc, w.damage);
          } else {
            this.spawnSpark(hit.point, w.color);
          }
        }
      } else {
        endPt = this.raycaster.ray.origin.clone().addScaledVector(this.raycaster.ray.direction, w.range);
      }
      this.spawnTracer(muzzlePos, endPt, w.color);
    }

    if (this.mag[this.weaponIdx] === 0) this.startReload();
    return true;
  }

  updateEffects(dt) {
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.vm.flash.visible = false;
        this.muzzleLight.intensity = 0;
        this.tpMuzzleLight.intensity = 0;
      }
    }
    this.recoilKick = Math.max(0, this.recoilKick - dt * 0.25);

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / 0.085);
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.y -= 18 * dt;
      s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.24));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  update(dt, keys, mouseDown, ads, npcs, onHitNPC, heli, onHitHeli) {
    this.updateEffects(dt);
    if (this.dead) {
      this.vm.group.visible = false;
      return;
    }

    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const w = this.currentWeapon;
        const need = w.magSize - this.mag[this.weaponIdx];
        const take = Math.min(need, this.reserve[this.weaponIdx]);
        this.mag[this.weaponIdx] += take;
        this.reserve[this.weaponIdx] -= take;
      }
    }

    // ADS smooth FOV zoom
    const targetFov = !this.vehicle && ads ? (this.firstPerson ? 44 : 50) : 64;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-12 * dt));
      this.camera.updateProjectionMatrix();
    }

    if (this.vehicle) {
      this.mesh.visible = false;
      this.vm.group.visible = false;
      this.mesh.position.copy(this.vehicle.group.position);
      return;
    }

    // Movement
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);

    const moving = move.lengthSq() > 0.001;
    const sprinting = moving && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !ads;
    const speed = sprinting ? 14.5 : ads ? 5.8 : 8.8;

    if (moving) {
      move.normalize();
      this.mesh.position.addScaledVector(move, speed * dt);
      resolveCircleAABB(this.mesh.position, 0.55, this.mesh.position.y);
      this.walkCycle += dt * (sprinting ? 14 : 9);
    }

    // Walk on streets, hills, skybridge, AND skyscraper rooftops!
    // Hold Space while airborne for slow-fall jetpack glide
    const groundY = Math.max(0.24, getSurfaceHeight(this.mesh.position.x, this.mesh.position.z, this.mesh.position.y, 2.2));
    if (keys.has('Space') && this.grounded) {
      this.velY = 9.0;
      this.grounded = false;
    } else if (keys.has('Space') && !this.grounded && this.velY < 2.2) {
      this.velY = Math.min(2.2, this.velY + 34 * dt);
      if (Math.random() < dt * 24) {
        this.spawnSpark(this.mesh.position.clone().add(new THREE.Vector3(0, 0.35, 0)), 0x24e6ff);
      }
    } else {
      this.velY -= 24 * dt;
    }
    this.mesh.position.y += this.velY * dt;
    if (this.mesh.position.y <= groundY) {
      this.mesh.position.y = groundY;
      this.velY = 0;
      this.grounded = true;
    }

    this.mesh.rotation.y = this.yaw + Math.PI;

    // Camera positioning: 1st person vs 3rd person
    if (this.firstPerson) {
      this.mesh.visible = false;
      this.vm.group.visible = true;
      const eyePos = new THREE.Vector3(this.mesh.position.x, this.mesh.position.y + 1.82, this.mesh.position.z);
      this.camera.position.copy(eyePos);

      const euler = new THREE.Euler(this.pitch + this.recoilKick, this.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);

      // Viewmodel sway, ADS & reload tilt
      const targetX = ads ? 0 : 0.28;
      const targetY = ads ? -0.17 : -0.26 + Math.sin(this.walkCycle) * (moving ? 0.014 : 0);
      const targetZ = -0.45 + this.recoilKick * 2.2;
      this.vm.group.position.x += (targetX - this.vm.group.position.x) * (1 - Math.exp(-14 * dt));
      this.vm.group.position.y += (targetY - this.vm.group.position.y) * (1 - Math.exp(-14 * dt));
      this.vm.group.position.z += (targetZ - this.vm.group.position.z) * (1 - Math.exp(-18 * dt));
      this.vm.group.rotation.x = this.reloadTimer > 0 ? -0.55 : this.recoilKick * 2.8;
    } else {
      this.mesh.visible = true;
      this.vm.group.visible = false;

      if (moving && this.grounded) {
        const sw = Math.sin(this.walkCycle) * (sprinting ? 0.72 : 0.45);
        this.rig.leftLegPivot.rotation.x = sw;
        this.rig.rightLegPivot.rotation.x = -sw;
        this.rig.leftArmPivot.rotation.x = -sw * 0.7;
      } else {
        this.rig.leftLegPivot.rotation.x *= 0.82;
        this.rig.rightLegPivot.rotation.x *= 0.82;
        this.rig.leftArmPivot.rotation.x *= 0.82;
      }
      this.rig.rightArmPivot.rotation.x = -Math.PI * 0.48 + this.pitch * 0.55 - this.recoilKick * 2.4;

      const camDist = ads ? 4.1 : 6.0;
      const shoulder = ads ? 1.05 : 1.15;
      const targetCam = new THREE.Vector3(
        this.mesh.position.x + Math.sin(this.yaw) * camDist * Math.cos(this.pitch) + Math.cos(this.yaw) * shoulder,
        this.mesh.position.y + 2.35 - Math.sin(this.pitch) * camDist * 0.75,
        this.mesh.position.z + Math.cos(this.yaw) * camDist * Math.cos(this.pitch) - Math.sin(this.yaw) * shoulder
      );
      const look = new THREE.Vector3(
        this.mesh.position.x - Math.sin(this.yaw) * 18,
        this.mesh.position.y + 1.85 + Math.sin(this.pitch + this.recoilKick) * 14,
        this.mesh.position.z - Math.cos(this.yaw) * 18
      );
      this.camera.position.lerp(targetCam, 1 - Math.exp(-16 * dt));
      this.camera.lookAt(look);
    }

    if (mouseDown) {
      this.shoot(npcs, onHitNPC, heli, onHitHeli);
    }
  }
}
