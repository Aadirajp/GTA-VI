import * as THREE from 'three';
import { buildingMeshes, resolveCircleAABB } from './world.js';

export const WEAPONS = [
  {
    id: 'pistol',
    name: 'PISTOL',
    magSize: 12,
    reserveStart: 84,
    fireRate: 0.24,
    reloadTime: 1.0,
    damage: 28,
    spread: 0.012,
    pellets: 1,
    range: 110,
    color: 0xffd15c,
    recoil: 0.025,
    barrelLen: 0.48,
  },
  {
    id: 'smg',
    name: 'UZI SMG',
    magSize: 30,
    reserveStart: 150,
    fireRate: 0.085,
    reloadTime: 1.25,
    damage: 16,
    spread: 0.036,
    pellets: 1,
    range: 95,
    color: 0x24e6ff,
    recoil: 0.018,
    barrelLen: 0.62,
  },
  {
    id: 'shotgun',
    name: 'SHOTGUN',
    magSize: 8,
    reserveStart: 40,
    fireRate: 0.68,
    reloadTime: 1.45,
    damage: 20,
    spread: 0.095,
    pellets: 6,
    range: 46,
    color: 0xff8f3a,
    recoil: 0.065,
    barrelLen: 0.92,
  },
];

function createHawaiianShirtTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1cc5c9';
  ctx.fillRect(0, 0, 64, 64);
  const colors = ['#ff2ea6', '#ffd15c', '#ffffff'];
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = colors[i % colors.length];
    const x = (i * 19) % 60;
    const y = (i * 29) % 60;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCharacterMesh(shirtColor = null, pantsColor = 0xf2f0eb) {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.78 });
  const shirtMat = shirtColor
    ? new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 })
    : new THREE.MeshStandardMaterial({ map: createHawaiianShirtTexture(), roughness: 0.75 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x261a14, roughness: 0.9 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.34), shirtMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  group.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.4), skinMat);
  head.position.y = 1.84;
  head.castShadow = true;
  group.add(head);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.16, 0.43), hairMat);
  hair.position.y = 2.02;
  group.add(hair);

  // Sunglasses
  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.08, 0.06),
    new THREE.MeshBasicMaterial({ color: 0x11111a })
  );
  shades.position.set(0, 1.87, 0.21);
  group.add(shades);

  // Arms pivoted at shoulder
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.54, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.66, 0.2), skinMat);
  leftArm.position.y = -0.3;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.54, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.66, 0.2), skinMat);
  rightArm.position.y = -0.3;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);
  group.add(rightArmPivot);

  // Legs pivoted at hip
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.17, 0.88, 0);
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.26), pantsMat);
  leftLeg.position.y = -0.43;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.17, 0.88, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.26), pantsMat);
  rightLeg.position.y = -0.43;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  group.add(rightLegPivot);

  return {
    group,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
  };
}

export class PlayerController {
  constructor(scene, camera, audio) {
    this.scene = scene;
    this.camera = camera;
    this.audio = audio;

    const rig = createCharacterMesh(null, 0x26324d);
    this.mesh = rig.group;
    this.rig = rig;
    this.mesh.position.set(120, 0.24, 30);
    scene.add(this.mesh);

    // Held gun mesh attached to right arm
    this.gunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.14, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x1a1a22, metalness: 0.7, roughness: 0.35 })
    );
    this.gunMesh.position.set(0, -0.58, 0.28);
    this.rig.rightArmPivot.add(this.gunMesh);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb84a, 0, 12);
    this.muzzleLight.position.set(0, -0.55, 0.75);
    this.rig.rightArmPivot.add(this.muzzleLight);
    this.muzzleTimer = 0;

    // Tracers & hit sparks pool
    this.tracers = [];
    this.sparks = [];
    this.raycaster = new THREE.Raycaster();

    this.reset();
  }

  reset() {
    this.mesh.position.set(120, 0.24, 24);
    this.mesh.visible = true;
    this.velY = 0;
    this.grounded = true;
    this.yaw = Math.PI; // Looking North along Ocean Drive
    this.pitch = -0.14;
    this.walkCycle = 0;
    this.health = 100;
    this.armor = 100;
    this.cash = 0;
    this.dead = false;
    this.vehicle = null;
    this.recoilKick = 0;

    this.weaponIdx = 0;
    this.mag = WEAPONS.map((w) => w.magSize);
    this.reserve = WEAPONS.map((w) => w.reserveStart);
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.updateGunShape();
  }

  get pos() {
    return this.mesh.position;
  }

  get currentWeapon() {
    return WEAPONS[this.weaponIdx];
  }

  switchWeapon(idx) {
    if (idx < 0 || idx >= WEAPONS.length || idx === this.weaponIdx) return;
    this.weaponIdx = idx;
    this.reloadTimer = 0;
    this.updateGunShape();
  }

  updateGunShape() {
    const w = this.currentWeapon;
    this.gunMesh.scale.set(1, w.id === 'shotgun' ? 1.25 : 1, w.barrelLen / 0.56);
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
      const absorb = Math.min(this.armor, amount);
      this.armor -= absorb;
      amount -= absorb;
    }
    if (amount > 0) {
      this.health = Math.max(0, this.health - amount);
    }
    if (this.health <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  spawnTracer(start, end, color) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08 });
  }

  spawnSpark(pos, color = 0xffd15c) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.18),
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.sparks.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6),
      life: 0.22,
    });
  }

  shoot(npcs, onHitNPC) {
    if (this.dead || this.vehicle || this.fireCooldown > 0 || this.reloadTimer > 0) return false;
    const w = this.currentWeapon;
    if (this.mag[this.weaponIdx] <= 0) {
      this.startReload();
      return false;
    }

    this.mag[this.weaponIdx] -= 1;
    this.fireCooldown = w.fireRate;
    this.recoilKick = w.recoil;
    this.muzzleTimer = 0.055;
    this.muzzleLight.intensity = 5.5;
    this.audio.playShot(w.id);

    const muzzlePos = new THREE.Vector3();
    this.gunMesh.getWorldPosition(muzzlePos);

    // Collect shootable target meshes
    const targets = [...buildingMeshes];
    const npcMeshMap = new Map();
    for (const n of npcs) {
      if (n.dead) continue;
      n.rig.group.traverse((child) => {
        if (child.isMesh) {
          targets.push(child);
          npcMeshMap.set(child, n);
        }
      });
    }

    for (let p = 0; p < w.pellets; p++) {
      const sx = (Math.random() - 0.5) * w.spread;
      const sy = (Math.random() - 0.5) * w.spread;
      this.raycaster.setFromCamera(new THREE.Vector2(sx, sy), this.camera);
      this.raycaster.far = w.range;

      const hits = this.raycaster.intersectObjects(targets, false);
      let endPoint;
      if (hits.length > 0) {
        const hit = hits[0];
        endPoint = hit.point;
        const npc = npcMeshMap.get(hit.object);
        if (npc) {
          this.spawnSpark(hit.point, 0xff2ea6);
          if (onHitNPC) onHitNPC(npc, w.damage, hit.point);
        } else {
          this.spawnSpark(hit.point, w.color);
        }
      } else {
        endPoint = this.raycaster.ray.origin.clone().addScaledVector(this.raycaster.ray.direction, w.range);
      }
      this.spawnTracer(muzzlePos, endPoint, w.color);
    }

    if (this.mag[this.weaponIdx] === 0) this.startReload();
    return true;
  }

  updateEffects(dt) {
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleLight.intensity = 0;
    }
    this.recoilKick = Math.max(0, this.recoilKick - dt * 0.28);

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / 0.08);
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
      s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.22));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  update(dt, keys, mouseDown, npcs, onHitNPC) {
    this.updateEffects(dt);
    if (this.dead) return;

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

    if (this.vehicle) {
      this.mesh.visible = false;
      this.mesh.position.copy(this.vehicle.group.position);
      return;
    }

    this.mesh.visible = true;

    // Movement relative to camera yaw
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();

    if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
    if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
    if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);

    const moving = move.lengthSq() > 0.001;
    const sprinting = moving && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
    const speed = sprinting ? 14.5 : 8.8;

    if (moving) {
      move.normalize();
      this.mesh.position.addScaledVector(move, speed * dt);
      resolveCircleAABB(this.mesh.position, 0.55);
      this.walkCycle += dt * (sprinting ? 14 : 9.5);
    }

    // Face camera aim direction for crisp third-person shooting
    this.mesh.rotation.y = this.yaw + Math.PI;

    // Jump & gravity
    if (keys.has('Space') && this.grounded) {
      this.velY = 8.8;
      this.grounded = false;
    }
    this.velY -= 24 * dt;
    this.mesh.position.y += this.velY * dt;
    const floorY = 0.24;
    if (this.mesh.position.y <= floorY) {
      this.mesh.position.y = floorY;
      this.velY = 0;
      this.grounded = true;
    }

    // Limb swing animations
    if (moving && this.grounded) {
      const swing = Math.sin(this.walkCycle) * (sprinting ? 0.72 : 0.48);
      this.rig.leftLegPivot.rotation.x = swing;
      this.rig.rightLegPivot.rotation.x = -swing;
      this.rig.leftArmPivot.rotation.x = -swing * 0.75;
    } else {
      this.rig.leftLegPivot.rotation.x *= 0.82;
      this.rig.rightLegPivot.rotation.x *= 0.82;
      this.rig.leftArmPivot.rotation.x *= 0.82;
    }

    // Right arm aims forward holding weapon
    this.rig.rightArmPivot.rotation.x = -Math.PI * 0.48 + this.pitch * 0.55 - this.recoilKick * 2.4;

    if (mouseDown) {
      this.shoot(npcs, onHitNPC);
    }

    // Over-the-shoulder third-person camera
    const camDist = 6.2;
    const shoulder = 1.15;
    const camPos = new THREE.Vector3(
      this.mesh.position.x + Math.sin(this.yaw) * camDist * Math.cos(this.pitch) + Math.cos(this.yaw) * shoulder,
      this.mesh.position.y + 2.35 - Math.sin(this.pitch) * camDist * 0.75,
      this.mesh.position.z + Math.cos(this.yaw) * camDist * Math.cos(this.pitch) - Math.sin(this.yaw) * shoulder
    );

    const lookTarget = new THREE.Vector3(
      this.mesh.position.x - Math.sin(this.yaw) * 14 + Math.cos(this.yaw) * shoulder * 0.4,
      this.mesh.position.y + 1.85 + Math.sin(this.pitch + this.recoilKick) * 12,
      this.mesh.position.z - Math.cos(this.yaw) * 14 - Math.sin(this.yaw) * shoulder * 0.4
    );

    this.camera.position.lerp(camPos, 1 - Math.exp(-16 * dt));
    this.camera.lookAt(lookTarget);
  }
}
