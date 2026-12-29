import * as THREE from 'three';
import {
  createBrickTexture,
  createDirtTexture,
  createGrassTexture,
  createHighwaySignTexture,
  createSkyscraperTextures,
  createWetAsphaltTextures,
} from './textures.js';

export const colliders = []; // { minX, maxX, minZ, maxZ, height }
export const buildingMeshes = [];
export const roadLanes = []; // exact highway & avenue lane lines
export const sidewalkPaths = [];

export const WORLD_HALF_X = 210;
export const WORLD_HALF_Z = 220;

// Highway runs north-south at x = 0 (4 lanes, width 24)
export const HIGHWAY_X = 0;
export const HIGHWAY_HALF = 12;
// Side cross streets run east-west at these Z coordinates
export const CROSS_ZS = [-120, -40, 40, 120];
export const CITY_SIDE_XS = [-68, 68];

// Smooth analytical terrain height:
// - Flat downtown city center (x in [-115, 115])
// - Sloped northern/western hills overlooking downtown (x < -105 or z < -150)
// - Coastline slope downward east (x > 120)
export function getTerrainHeight(x, z) {
  let h = 0;
  // Western hills behind the LEONIDA sign
  if (x < -105) {
    const t = Math.min(1, (-105 - x) / 95);
    h += t * t * 34 + Math.sin(z * 0.045) * 3.8 * t;
  }
  // North ridge
  if (z < -150) {
    const t = Math.min(1, (-150 - z) / 70);
    h += t * t * 24 + Math.cos(x * 0.04) * 2.5 * t;
  }
  // Eastern coastline slope into ocean
  if (x > 112) {
    const t = Math.min(1, (x - 112) / 48);
    h -= t * 4.5;
  }
  return h;
}

function buildSkyDome() {
  const geo = new THREE.SphereGeometry(560, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x090b22) },
      midColor: { value: new THREE.Color(0x3a2159) },
      horizonColor: { value: new THREE.Color(0xd96b4d) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y;
        float t1 = smoothstep(-0.05, 0.22, h);
        float t2 = smoothstep(0.18, 0.78, h);
        vec3 col = mix(horizonColor, midColor, t1);
        col = mix(col, topColor, t2);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createPineTree(x, z, scale = 1) {
  const g = new THREE.Group();
  const y = getTerrainHeight(x, z);
  g.position.set(x, y, z);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * scale, 0.42 * scale, 3.2 * scale, 6),
    new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 })
  );
  trunk.position.y = 1.6 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const needleMat = new THREE.MeshStandardMaterial({ color: 0x1b3a29, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry((2.4 - i * 0.55) * scale, (3.4 - i * 0.35) * scale, 7),
      needleMat
    );
    cone.position.y = (3.6 + i * 2.1) * scale;
    cone.castShadow = true;
    g.add(cone);
  }
  return g;
}

function createHighwayGantry(zPos, topText, subText) {
  const g = new THREE.Group();
  g.position.set(HIGHWAY_X, 0, zPos);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x454c58, metalness: 0.65, roughness: 0.4 });
  for (const sx of [-13.6, 13.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 10.6, 8), steelMat);
    post.position.set(sx, 5.3, 0);
    post.castShadow = true;
    g.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(28.2, 0.55, 0.55), steelMat);
  beam.position.set(0, 10.2, 0);
  g.add(beam);

  const signTex = createHighwaySignTexture(topText, subText);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x206644,
    emissiveMap: signTex,
    emissiveIntensity: 0.55,
    roughness: 0.5,
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(14.5, 4.2, 0.45), signMat);
  board.position.set(0, 10.6, 0.35);
  g.add(board);

  return g;
}

function createHillsideSign(scene) {
  const letters = ['L', 'E', 'O', 'N', 'I', 'D', 'A'];
  const startZ = -42;
  const xPos = -148;

  for (let i = 0; i < letters.length; i++) {
    const lz = startZ + i * 13.5;
    const ly = getTerrainHeight(xPos, lz) + 6.5;

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 160;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 160);
    ctx.fillStyle = '#fff5e6';
    ctx.font = '900 132px Impact, Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letters[i], 64, 84);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 14.5),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
    );
    panel.position.set(xPos, ly, lz);
    panel.rotation.y = Math.PI * 0.5;
    scene.add(panel);

    // Subtle backlight glow
    const glow = new THREE.PointLight(0xffb56b, 3, 28);
    glow.position.set(xPos + 3, ly, lz);
    scene.add(glow);
  }
}

export function buildWorld(scene) {
  colliders.length = 0;
  buildingMeshes.length = 0;
  roadLanes.length = 0;
  sidewalkPaths.length = 0;

  // Dramatic twilight fog + sky dome
  scene.background = new THREE.Color(0x1b1730);
  scene.fog = new THREE.FogExp2(0x1c1830, 0.0034);
  const sky = buildSkyDome();
  scene.add(sky);

  // Glowing moon for bloom
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(14, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffeacc, fog: false })
  );
  moon.position.set(-280, 165, -240);
  scene.add(moon);

  // Warm sunset/purple twilight lighting
  const hemi = new THREE.HemisphereLight(0x8a75c4, 0x241d2e, 0.72);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xff9f68, 1.35);
  dirLight.position.set(-140, 115, -90);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 20;
  dirLight.shadow.camera.far = 420;
  const s = 150;
  dirLight.shadow.camera.left = -s;
  dirLight.shadow.camera.right = s;
  dirLight.shadow.camera.top = s;
  dirLight.shadow.camera.bottom = -s;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  // Procedural terrain mesh (hills, flat city, coastal slope)
  const grassTex = createGrassTexture();
  const terrainGeo = new THREE.PlaneGeometry(460, 480, 72, 72);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, getTerrainHeight(vx, vz) - 0.08);
  }
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0.0 })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Wet dark asphalt main highway (4 lanes north-south)
  const hwTex = createWetAsphaltTextures(4);
  hwTex.map.repeat.set(1, 14);
  hwTex.roughnessMap.repeat.set(1, 14);
  const hwMat = new THREE.MeshStandardMaterial({
    map: hwTex.map,
    roughnessMap: hwTex.roughnessMap,
    roughness: 0.42,
    metalness: 0.28,
  });
  const highway = new THREE.Mesh(new THREE.BoxGeometry(HIGHWAY_HALF * 2, 0.14, 340), hwMat);
  highway.position.set(HIGHWAY_X, 0.02, 0);
  highway.receiveShadow = true;
  scene.add(highway);

  // Export highway lane waypoints
  for (const laneOff of [-8.8, -3.2, 3.2, 8.8]) {
    roadLanes.push({
      x: HIGHWAY_X + laneOff,
      dirZ: laneOff > 0 ? -1 : 1,
      axis: 'z',
    });
  }

  // Green overhead highway gantry signs
  scene.add(createHighwayGantry(-75, 'DOWNTOWN  ↑', 'LEONIDA HILLS  ←'));
  scene.add(createHighwayGantry(75, 'COASTLINE  →', 'EXIT 4  VINEWOOD'));

  // Cross streets (wet 2-lane asphalt)
  const csTex = createWetAsphaltTextures(2);
  csTex.map.repeat.set(1, 8);
  csTex.roughnessMap.repeat.set(1, 8);
  const csMat = new THREE.MeshStandardMaterial({
    map: csTex.map,
    roughnessMap: csTex.roughnessMap,
    roughness: 0.48,
    metalness: 0.24,
  });

  for (const rz of CROSS_ZS) {
    const street = new THREE.Mesh(new THREE.BoxGeometry(176, 0.12, 14), csMat);
    street.position.set(0, 0.015, rz);
    street.receiveShadow = true;
    scene.add(street);

    // Sidewalks flanking each cross street
    const swMat = new THREE.MeshStandardMaterial({ color: 0x525663, roughness: 0.88 });
    for (const sz of [rz - 9.2, rz + 9.2]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(172, 0.26, 4.4), swMat);
      sw.position.set(0, 0.12, sz);
      sw.receiveShadow = true;
      scene.add(sw);
      sidewalkPaths.push({ x1: -76, z1: sz, x2: -17, z2: sz });
      sidewalkPaths.push({ x1: 17, z1: sz, x2: 76, z2: sz });
    }
  }

  // Highway sidewalks
  const swMat = new THREE.MeshStandardMaterial({ color: 0x525663, roughness: 0.88 });
  for (const sx of [-14.4, 14.4]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.26, 330), swMat);
    sw.position.set(sx, 0.12, 0);
    sw.receiveShadow = true;
    scene.add(sw);
    sidewalkPaths.push({ x1: sx, z1: -145, x2: sx, z2: 145 });
  }

  // Warm Streetlights casting glowing pools on the wet highway
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3240, metalness: 0.65, roughness: 0.45 });
  for (let z = -132; z <= 132; z += 44) {
    for (const side of [-1, 1]) {
      const px = side * 14.2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 8.6, 6), poleMat);
      pole.position.set(px, 4.4, z);
      scene.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.18), poleMat);
      arm.position.set(px - side * 1.2, 8.6, z);
      scene.add(arm);

      const bulb = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.24, 0.55),
        new THREE.MeshBasicMaterial({ color: 0xffd280 })
      );
      bulb.position.set(px - side * 2.2, 8.45, z);
      scene.add(bulb);

      // Keep real PointLights selective so framerate stays locked at 60 FPS
      if (Math.abs(z) <= 88 && (Math.abs(z) % 88 === 0 || z === -44 || z === 44)) {
        const pool = new THREE.PointLight(0xffb85c, 22, 34, 1.8);
        pool.position.set(px - side * 2.2, 7.6, z);
        scene.add(pool);
      }
    }
  }

  // Glowing Downtown Skyscrapers & Brick Side-Alley Buildings
  const brickTex = createBrickTexture();
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.92 });

  let seed = 1;
  for (const side of [-1, 1]) {
    for (let bz = 0; bz < CROSS_ZS.length - 1; bz++) {
      const zMin = CROSS_ZS[bz] + 13;
      const zMax = CROSS_ZS[bz + 1] - 13;
      const zMid = (zMin + zMax) * 0.5;
      const dLen = zMax - zMin;

      // Front skyscraper block near highway
      const x1 = side < 0 ? -52 : 20;
      const x2 = side < 0 ? -20 : 52;
      const w = x2 - x1;
      const h = 38 + ((seed * 17) % 44);
      const tex = createSkyscraperTextures(seed++);
      const towerMat = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissive: 0xffffff,
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 1.15,
        roughness: 0.35,
        metalness: 0.45,
      });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x1a1e2a, roughness: 0.8 });

      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, dLen * 0.88),
        [towerMat, towerMat, roofMat, roofMat, towerMat, towerMat]
      );
      tower.position.set((x1 + x2) * 0.5, h * 0.5, zMid);
      tower.castShadow = true;
      tower.receiveShadow = true;
      scene.add(tower);
      buildingMeshes.push(tower);

      colliders.push({
        minX: x1,
        maxX: x2,
        minZ: zMid - dLen * 0.44,
        maxZ: zMid + dLen * 0.44,
        height: h,
      });

      // Rooftop aviation beacon (triggers bloom!)
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 8, 8),
        new THREE.MeshBasicMaterial({ color: seed % 2 === 0 ? 0xff2c55 : 0x24d8ff })
      );
      beacon.position.set((x1 + x2) * 0.5, h + 1.4, zMid);
      scene.add(beacon);

      // Brick side-alley warehouse behind each skyscraper
      const ax1 = side < 0 ? -94 : 62;
      const ax2 = side < 0 ? -62 : 94;
      const ah = 14 + ((seed * 7) % 12);
      const alley = new THREE.Mesh(new THREE.BoxGeometry(ax2 - ax1, ah, dLen * 0.68), brickMat);
      alley.position.set((ax1 + ax2) * 0.5, ah * 0.5, zMid);
      alley.castShadow = true;
      alley.receiveShadow = true;
      scene.add(alley);
      buildingMeshes.push(alley);

      colliders.push({
        minX: ax1,
        maxX: ax2,
        minZ: zMid - dLen * 0.34,
        maxZ: zMid + dLen * 0.34,
        height: ah,
      });
    }
  }

  // Winding dirt mountain trail across the western hills
  const dirtTex = createDirtTexture();
  const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.96 });
  for (let z = -125; z <= 125; z += 14) {
    const tx = -124 - Math.sin(z * 0.032) * 14;
    const ty = getTerrainHeight(tx, z);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.25, 16), dirtMat);
    seg.position.set(tx, ty + 0.06, z);
    seg.receiveShadow = true;
    scene.add(seg);
  }

  // Giant backlit hillside sign "LEONIDA"
  createHillsideSign(scene);

  // Pine trees & boulders lining the hills
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x45434c, roughness: 0.95 });
  for (let i = 0; i < 65; i++) {
    const tx = -195 + Math.random() * 88;
    const tz = -155 + Math.random() * 310;
    if (Math.abs(tx - (-124 - Math.sin(tz * 0.032) * 14)) < 11) continue;
    scene.add(createPineTree(tx, tz, 0.85 + Math.random() * 0.7));

    if (i % 4 === 0) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + Math.random() * 1.4, 0), rockMat);
      rock.position.set(tx + 5, getTerrainHeight(tx + 5, tz) + 0.4, tz);
      rock.castShadow = true;
      scene.add(rock);
    }
  }

  // Coastline ocean water (East edge)
  const oceanGeo = new THREE.PlaneGeometry(340, 560, 24, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0b3f57,
    emissive: 0x062030,
    emissiveIntensity: 0.45,
    roughness: 0.14,
    metalness: 0.7,
    transparent: true,
    opacity: 0.92,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(290, -1.6, 0);
  scene.add(ocean);

  const oPos = oceanGeo.attributes.position;
  const oBaseY = new Float32Array(oPos.count);
  for (let i = 0; i < oPos.count; i++) oBaseY[i] = oPos.getY(i);

  function updateWorld(time, targetPos) {
    sky.position.copy(targetPos);
    for (let i = 0; i < oPos.count; i++) {
      oPos.setY(
        i,
        oBaseY[i] + Math.sin(oPos.getX(i) * 0.06 + time * 1.6) * 0.35 + Math.cos(oPos.getZ(i) * 0.05 + time * 1.2) * 0.25
      );
    }
    oPos.needsUpdate = true;
  }

  return { updateWorld };
}

export function resolveCircleAABB(pos, radius) {
  let hit = false;
  if (pos.x < -WORLD_HALF_X + radius) {
    pos.x = -WORLD_HALF_X + radius;
    hit = true;
  } else if (pos.x > 132 - radius) {
    pos.x = 132 - radius;
    hit = true;
  }
  if (pos.z < -WORLD_HALF_Z + radius) {
    pos.z = -WORLD_HALF_Z + radius;
    hit = true;
  } else if (pos.z > WORLD_HALF_Z - radius) {
    pos.z = WORLD_HALF_Z - radius;
    hit = true;
  }

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < radius * radius) {
      hit = true;
      const dist = Math.sqrt(dSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        pos.x = b.maxX + radius;
      }
    }
  }
  return hit;
}
