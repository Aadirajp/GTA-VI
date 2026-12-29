import * as THREE from 'three';
import {
  createAnimatedTV,
  createBrickTexture,
  createDirtTexture,
  createGrassTexture,
  createHelipadTexture,
  createHighwaySignTexture,
  createSkyscraperTextures,
  createWetAsphaltTextures,
} from './textures.js';

export const colliders = []; // { minX, maxX, minZ, maxZ, height }
export const buildingMeshes = [];
export const roadLanes = [];
export const sidewalkPaths = [];

export const WORLD_HALF_X = 220;
export const WORLD_HALF_Z = 225;

export const HIGHWAY_X = 0;
export const HIGHWAY_HALF = 12;
export const CROSS_ZS = [-120, -40, 40, 120];

// Analytical ground terrain height (flat downtown, sloped west hills, east coastline)
export function getTerrainHeight(x, z) {
  let h = 0;
  if (x < -118) {
    const t = Math.min(1, (-118 - x) / 92);
    h += t * t * 34 + Math.sin(z * 0.045) * 3.8 * t;
  }
  if (z < -155) {
    const t = Math.min(1, (-155 - z) / 70);
    h += t * t * 24 + Math.cos(x * 0.04) * 2.5 * t;
  }
  if (x > 118) {
    const t = Math.min(1, (x - 118) / 48);
    h -= t * 4.5;
  }
  return h;
}

// Returns the highest walkable/landable surface at (x, z) that is at or below currentY + stepAllowance.
// Enables cars AND the player to land, drive, and walk on EVERY skyscraper roof!
export function getSurfaceHeight(x, z, currentY = 0, stepAllowance = 2.8) {
  let h = getTerrainHeight(x, z);
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (x >= b.minX - 0.35 && x <= b.maxX + 0.35 && z >= b.minZ - 0.35 && z <= b.maxZ + 0.35) {
      if (currentY + stepAllowance >= b.height && b.height > h) {
        h = b.height;
      }
    }
  }
  return h;
}

function buildSkyDome() {
  const geo = new THREE.SphereGeometry(580, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x070a1c) },
      midColor: { value: new THREE.Color(0x3a1c5c) },
      horizonColor: { value: new THREE.Color(0xe66a4e) },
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

// Procedural neon city reflection environment map (makes wet asphalt, glass towers & clearcoat cars shine!)
function createCityEnvironment(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16122c);

  const panels = [
    { pos: [0, 30, -40], size: [60, 14, 1], color: 0xff9448 },
    { pos: [40, 18, 0], size: [1, 22, 60], color: 0x24e6ff },
    { pos: [-40, 22, 0], size: [1, 22, 60], color: 0xff2ea6 },
    { pos: [0, 48, 0], size: [80, 1, 80], color: 0x5c3aa8 },
    { pos: [0, -10, 0], size: [80, 1, 80], color: 0x1a1e2c },
  ];
  for (const p of panels) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]),
      new THREE.MeshBasicMaterial({ color: p.color })
    );
    m.position.set(p.pos[0], p.pos[1], p.pos[2]);
    envScene.add(m);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}

function createPineTree(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, getTerrainHeight(x, z), z);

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

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x454c58, metalness: 0.72, roughness: 0.32 });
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
    emissiveIntensity: 0.65,
    roughness: 0.45,
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(14.5, 4.2, 0.45), signMat);
  board.position.set(0, 10.6, 0.35);
  g.add(board);

  return g;
}

function createHillsideSign(scene) {
  const letters = ['S', 'C', 'H', 'E', 'N', 'G', 'H', 'E', 'N'];
  const startZ = -58;
  const xPos = -152;

  for (let i = 0; i < letters.length; i++) {
    const lz = startZ + i * 13.5;
    const ly = getTerrainHeight(xPos, lz) + 6.5;

    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 160;
    const ctx = c.getContext('2d');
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
  }
}

export function buildWorld(scene, renderer = null) {
  colliders.length = 0;
  buildingMeshes.length = 0;
  roadLanes.length = 0;
  sidewalkPaths.length = 0;

  if (renderer) {
    scene.environment = createCityEnvironment(renderer);
  }

  scene.background = new THREE.Color(0x16122c);
  scene.fog = new THREE.FogExp2(0x19142c, 0.0028);
  const sky = buildSkyDome();
  scene.add(sky);

  // Glowing moon (bloom)
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(15, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffeacc, fog: false })
  );
  moon.position.set(-280, 175, -240);
  scene.add(moon);

  // Twilight lighting
  const hemi = new THREE.HemisphereLight(0x9a82d8, 0x20182b, 0.85);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xffa46b, 1.5);
  dirLight.position.set(-140, 130, -90);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 20;
  dirLight.shadow.camera.far = 450;
  const s = 165;
  dirLight.shadow.camera.left = -s;
  dirLight.shadow.camera.right = s;
  dirLight.shadow.camera.top = s;
  dirLight.shadow.camera.bottom = -s;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  // Terrain mesh
  const grassTex = createGrassTexture();
  const terrainGeo = new THREE.PlaneGeometry(480, 500, 72, 72);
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
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.0 })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Wet mirror-like dark asphalt main highway
  const hwTex = createWetAsphaltTextures(4);
  hwTex.map.repeat.set(1, 14);
  hwTex.roughnessMap.repeat.set(1, 14);
  const hwMat = new THREE.MeshStandardMaterial({
    map: hwTex.map,
    roughnessMap: hwTex.roughnessMap,
    roughness: 0.24,
    metalness: 0.58,
    envMapIntensity: 1.45,
  });
  const highway = new THREE.Mesh(new THREE.BoxGeometry(HIGHWAY_HALF * 2, 0.14, 350), hwMat);
  highway.position.set(HIGHWAY_X, 0.02, 0);
  highway.receiveShadow = true;
  scene.add(highway);

  for (const laneOff of [-8.8, -3.2, 3.2, 8.8]) {
    roadLanes.push({ x: HIGHWAY_X + laneOff, dirZ: laneOff > 0 ? -1 : 1, axis: 'z' });
  }

  scene.add(createHighwayGantry(-75, 'SCHENGHEN  ↑', 'DOWNTOWN CORE  •  SKYWAY'));
  scene.add(createHighwayGantry(75, 'COASTLINE  →', 'EXIT 4  EUROPA PLAZA'));

  // Cross streets (reflective wet asphalt)
  const csTex = createWetAsphaltTextures(2);
  csTex.map.repeat.set(1, 8);
  csTex.roughnessMap.repeat.set(1, 8);
  const csMat = new THREE.MeshStandardMaterial({
    map: csTex.map,
    roughnessMap: csTex.roughnessMap,
    roughness: 0.28,
    metalness: 0.52,
    envMapIntensity: 1.35,
  });

  const swMat = new THREE.MeshStandardMaterial({ color: 0x4b505f, roughness: 0.65, metalness: 0.25 });
  for (const rz of CROSS_ZS) {
    const street = new THREE.Mesh(new THREE.BoxGeometry(198, 0.12, 14), csMat);
    street.position.set(0, 0.015, rz);
    street.receiveShadow = true;
    scene.add(street);

    for (const sz of [rz - 9.2, rz + 9.2]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(196, 0.26, 4.4), swMat);
      sw.position.set(0, 0.12, sz);
      sw.receiveShadow = true;
      scene.add(sw);
      sidewalkPaths.push({ x1: -88, z1: sz, x2: -17, z2: sz });
      sidewalkPaths.push({ x1: 17, z1: sz, x2: 88, z2: sz });
    }
  }

  // Warm Streetlights along highway
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3240, metalness: 0.72, roughness: 0.35 });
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
        new THREE.BoxGeometry(1.0, 0.24, 0.58),
        new THREE.MeshBasicMaterial({ color: 0xffd280 })
      );
      bulb.position.set(px - side * 2.2, 8.45, z);
      scene.add(bulb);
      if (Math.abs(z) <= 88 && (Math.abs(z) % 88 === 0 || z === -44 || z === 44)) {
        const pool = new THREE.PointLight(0xffb85c, 24, 38, 1.7);
        pool.position.set(px - side * 2.2, 7.6, z);
        scene.add(pool);
      }
    }
  }

  // === SCHENGHEN CITY DENSE SKYLINE (20+ glass towers + landable rooftop helipads + skybridge!) ===
  const helipadTex = createHelipadTexture();
  const helipadMat = new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.5, metalness: 0.25 });
  const brickMat = new THREE.MeshStandardMaterial({ map: createBrickTexture(), roughness: 0.88 });
  const roofBaseMat = new THREE.MeshStandardMaterial({ color: 0x1b202e, roughness: 0.55, metalness: 0.4 });
  const neonColors = [0x24e6ff, 0xff2ea6, 0xffae34, 0x7effa6];

  const tvs = [];
  const tvMain = createAnimatedTV('schenghen');
  const tvAd = createAnimatedTV('deluxo');
  tvs.push(tvMain, tvAd);

  let seed = 1;
  function addSkyscraper(x1, x2, z1, z2, h, hasHelipad = false, tvTex = null, isBrick = false) {
    const w = x2 - x1;
    const dLen = z2 - z1;
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;

    let wallMat;
    if (isBrick) {
      wallMat = brickMat;
    } else {
      const tex = createSkyscraperTextures(seed++);
      wallMat = new THREE.MeshStandardMaterial({
        map: tex.map,
        emissive: 0xffffff,
        emissiveMap: tex.emissiveMap,
        emissiveIntensity: 1.25,
        roughness: 0.16,
        metalness: 0.72,
        envMapIntensity: 1.5,
      });
    }

    const topMat = hasHelipad ? helipadMat : roofBaseMat;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, dLen),
      [wallMat, wallMat, topMat, roofBaseMat, wallMat, wallMat]
    );
    mesh.position.set(cx, h * 0.5, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    buildingMeshes.push(mesh);

    // Solid AABB collider with exact rooftop height for landing cars & walking!
    colliders.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2, height: h });

    // Glowing neon rooftop perimeter trim
    const neonCol = neonColors[seed % neonColors.length];
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.5, dLen + 0.5),
      new THREE.MeshBasicMaterial({ color: neonCol })
    );
    trim.position.set(cx, h + 0.15, cz);
    scene.add(trim);

    // Optional giant animated TV billboard mounted on highway-facing facade
    if (tvTex) {
      const tvW = Math.min(26, w * 0.86);
      const tvH = tvW * 0.5;
      const tvMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(tvW, tvH),
        new THREE.MeshBasicMaterial({ map: tvTex.texture })
      );
      const faceSide = cx < 0 ? 1 : -1;
      tvMesh.position.set(cx + faceSide * (w * 0.5 + 0.35), Math.min(h - 10, 30), cz);
      tvMesh.rotation.y = faceSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      scene.add(tvMesh);
    }

    // Tall illuminated spire on supertalls
    if (h >= 72) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.65, 16, 6),
        new THREE.MeshStandardMaterial({ color: 0x2f3646, metalness: 0.8, roughness: 0.25 })
      );
      spire.position.set(cx, h + 8, cz);
      scene.add(spire);
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2c55 })
      );
      tip.position.set(cx, h + 16.2, cz);
      scene.add(tip);
    }
  }

  for (const side of [-1, 1]) {
    for (let bz = 0; bz < CROSS_ZS.length - 1; bz++) {
      const zMin = CROSS_ZS[bz] + 13;
      const zMax = CROSS_ZS[bz + 1] - 13;
      const zMid = (zMin + zMax) * 0.5;
      const hSpan = (zMax - zMin) * 0.42;

      // Inner Ring: Soaring glass supertalls right beside the wet highway
      const ix1 = side < 0 ? -48 : 20;
      const ix2 = side < 0 ? -20 : 48;
      const h1 = 48 + ((seed * 19) % 48); // 48..95 units tall
      const putTV = bz === 1 ? tvMain : bz === 0 && side === 1 ? tvAd : null;
      addSkyscraper(ix1, ix2, zMid - hSpan, zMid + hSpan, h1, true, putTV, false);

      // Middle Ring: Varied modern high-rises
      const mx1 = side < 0 ? -82 : 54;
      const mx2 = side < 0 ? -54 : 82;
      const h2 = 34 + ((seed * 23) % 46);
      addSkyscraper(mx1, mx2, zMid - hSpan * 0.85, zMid + hSpan * 0.85, h2, bz === 1, null, false);

      // Outer Ring: Mid-rise brick/cyber warehouses flanking hills & coastline
      const ox1 = side < 0 ? -108 : 88;
      const ox2 = side < 0 ? -88 : 108;
      const h3 = 20 + ((seed * 13) % 24);
      addSkyscraper(ox1, ox2, zMid - hSpan * 0.72, zMid + hSpan * 0.72, h3, false, null, true);
    }
  }

  // Iconic Neon Skybridge arching over the main wet highway at z = 0!
  const bridge = new THREE.Mesh(
    new THREE.BoxGeometry(40, 2.2, 7.5),
    new THREE.MeshStandardMaterial({ color: 0x1e2536, metalness: 0.78, roughness: 0.25 })
  );
  bridge.position.set(0, 32, 0);
  scene.add(bridge);
  colliders.push({ minX: -20, maxX: 20, minZ: -3.75, maxZ: 3.75, height: 33.1 });

  // Glowing side TV strips on the skybridge
  for (const sz of [-3.9, 3.9]) {
    const tvStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 1.5),
      new THREE.MeshBasicMaterial({ map: tvMain.texture, side: THREE.DoubleSide })
    );
    tvStrip.position.set(0, 32, sz);
    scene.add(tvStrip);
  }

  // Winding dirt mountain trail across the western hills
  const dirtMat = new THREE.MeshStandardMaterial({ map: createDirtTexture(), roughness: 0.96 });
  for (let z = -125; z <= 125; z += 14) {
    const tx = -128 - Math.sin(z * 0.032) * 14;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.25, 16), dirtMat);
    seg.position.set(tx, getTerrainHeight(tx, z) + 0.06, z);
    seg.receiveShadow = true;
    scene.add(seg);
  }

  createHillsideSign(scene);

  // Pine trees & boulders on the hills
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x45434c, roughness: 0.95 });
  for (let i = 0; i < 65; i++) {
    const tx = -205 + Math.random() * 82;
    const tz = -155 + Math.random() * 310;
    if (Math.abs(tx - (-128 - Math.sin(tz * 0.032) * 14)) < 11) continue;
    scene.add(createPineTree(tx, tz, 0.85 + Math.random() * 0.7));
    if (i % 4 === 0) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + Math.random() * 1.4, 0), rockMat);
      rock.position.set(tx + 5, getTerrainHeight(tx + 5, tz) + 0.4, tz);
      scene.add(rock);
    }
  }

  // Reflective ocean along east coastline
  const oceanGeo = new THREE.PlaneGeometry(340, 560, 24, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(
    oceanGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0b425c,
      emissive: 0x062436,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.86,
      envMapIntensity: 1.7,
      transparent: true,
      opacity: 0.94,
    })
  );
  ocean.position.set(290, -1.6, 0);
  scene.add(ocean);

  const oPos = oceanGeo.attributes.position;
  const oBaseY = new Float32Array(oPos.count);
  for (let i = 0; i < oPos.count; i++) oBaseY[i] = oPos.getY(i);

  let tvAccum = 0;
  function updateWorld(time, targetPos) {
    sky.position.copy(targetPos);
    for (let i = 0; i < oPos.count; i++) {
      oPos.setY(
        i,
        oBaseY[i] + Math.sin(oPos.getX(i) * 0.06 + time * 1.6) * 0.35 + Math.cos(oPos.getZ(i) * 0.05 + time * 1.2) * 0.25
      );
    }
    oPos.needsUpdate = true;

    // Update animated TV billboards at ~15 FPS (silky & zero GPU overhead!)
    if (time - tvAccum > 0.066) {
      tvAccum = time;
      for (const tv of tvs) tv.draw(time);
    }
  }

  return { updateWorld };
}

// Solid horizontal AABB collision that respects building height so you can fly OVER and LAND ON every roof!
export function resolveCircleAABB(pos, radius, entityY = null) {
  const yCheck = entityY !== null ? entityY : pos.y;
  let hit = false;
  if (pos.x < -WORLD_HALF_X + radius) {
    pos.x = -WORLD_HALF_X + radius;
    hit = true;
  } else if (pos.x > 136 - radius) {
    pos.x = 136 - radius;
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
    // Skip horizontal wall collision when clearly above the roof!
    if (yCheck >= b.height - 1.35) continue;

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
        const dL = Math.abs(pos.x - b.minX);
        const dR = Math.abs(b.maxX - pos.x);
        const dT = Math.abs(pos.z - b.minZ);
        const dB = Math.abs(b.maxZ - pos.z);
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) pos.x = b.minX - radius;
        else if (m === dR) pos.x = b.maxX + radius;
        else if (m === dT) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
  }
  return hit;
}
