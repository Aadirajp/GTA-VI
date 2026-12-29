import * as THREE from 'three';
import {
  createAnimatedTV,
  createBrickTexture,
  createDirtTexture,
  createGrassTexture,
  createHelipadTexture,
  createHighwaySignTexture,
  createSkyscraperTextures,
  createVerticalBannerTexture,
  createWetAsphaltTextures,
} from './textures.js';

export const colliders = []; // { minX, maxX, minZ, maxZ, height }
export const buildingMeshes = [];
export const roadLanes = [];
export const helipads = []; // { x, y, z, w, d }

export const WORLD_HALF_X = 225;
export const WORLD_HALF_Z = 225;

export const HIGHWAY_X = 0;
export const HIGHWAY_HALF = 12;
export const CROSS_ZS = [-120, -40, 40, 120];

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

// Returns the highest solid surface at (x, z) that is at or below currentY + stepAllowance.
// Enables cars AND the player to land, drive, and walk on EVERY skyscraper roof, skybridge, & pier!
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
  const geo = new THREE.SphereGeometry(620, 32, 20);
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
  return { mesh: new THREE.Mesh(geo, mat), mat };
}

function buildStarfield() {
  const count = 900;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 480 + Math.random() * 70;
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r + 40;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0xeaf4ff, size: 1.6, transparent: true, opacity: 0.78, fog: false });
  return new THREE.Points(geo, mat);
}

function buildRainSystem(scene) {
  const count = 650;
  const pos = new Float32Array(count * 6);
  const meta = new Float32Array(count * 4); // ox, y, oz, speed
  for (let i = 0; i < count; i++) {
    meta[i * 4] = (Math.random() - 0.5) * 110;
    meta[i * 4 + 1] = Math.random() * 65;
    meta[i * 4 + 2] = (Math.random() - 0.5) * 110;
    meta[i * 4 + 3] = 52 + Math.random() * 24;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0x8cc8ff, transparent: true, opacity: 0.24 });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);

  return {
    lines,
    enabled: true,
    update(dt, center) {
      lines.visible = this.enabled;
      if (!this.enabled) return;
      const arr = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        meta[i * 4 + 1] -= meta[i * 4 + 3] * dt;
        if (meta[i * 4 + 1] < -12) meta[i * 4 + 1] += 76;
        const x = center.x + meta[i * 4];
        const y = center.y + meta[i * 4 + 1];
        const z = center.z + meta[i * 4 + 2];
        const idx = i * 6;
        arr[idx] = x;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
        arr[idx + 3] = x;
        arr[idx + 4] = y - 2.4;
        arr[idx + 5] = z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

function createCityEnvironment(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16122c);
  const panels = [
    { pos: [0, 30, -40], size: [64, 14, 1], color: 0xff9448 },
    { pos: [40, 18, 0], size: [1, 24, 64], color: 0x24e6ff },
    { pos: [-40, 22, 0], size: [1, 24, 64], color: 0xff2ea6 },
    { pos: [0, 48, 0], size: [88, 1, 88], color: 0x5c3aa8 },
    { pos: [0, -10, 0], size: [88, 1, 88], color: 0x161b28 },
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
    emissiveIntensity: 0.72,
    roughness: 0.42,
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
  helipads.length = 0;

  if (renderer) scene.environment = createCityEnvironment(renderer);

  scene.background = new THREE.Color(0x16122c);
  scene.fog = new THREE.FogExp2(0x19142c, 0.0026);
  const sky = buildSkyDome();
  scene.add(sky.mesh);

  const stars = buildStarfield();
  scene.add(stars);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(16, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffeacc, fog: false })
  );
  moon.position.set(-280, 175, -240);
  scene.add(moon);

  const hemi = new THREE.HemisphereLight(0x9a82d8, 0x20182b, 0.85);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xffa46b, 1.5);
  dirLight.position.set(-140, 130, -90);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 20;
  dirLight.shadow.camera.far = 460;
  const s = 165;
  dirLight.shadow.camera.left = -s;
  dirLight.shadow.camera.right = s;
  dirLight.shadow.camera.top = s;
  dirLight.shadow.camera.bottom = -s;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  // Terrain
  const terrainGeo = new THREE.PlaneGeometry(490, 510, 72, 72);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    posAttr.setY(i, getTerrainHeight(posAttr.getX(i), posAttr.getZ(i)) - 0.08);
  }
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ map: createGrassTexture(), roughness: 0.94 })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Wet mirror-like asphalt highway
  const hwTex = createWetAsphaltTextures(4);
  hwTex.map.repeat.set(1, 14);
  hwTex.roughnessMap.repeat.set(1, 14);
  const hwMat = new THREE.MeshStandardMaterial({
    map: hwTex.map,
    roughnessMap: hwTex.roughnessMap,
    roughness: 0.2,
    metalness: 0.65,
    envMapIntensity: 1.65,
  });
  const highway = new THREE.Mesh(new THREE.BoxGeometry(HIGHWAY_HALF * 2, 0.14, 360), hwMat);
  highway.position.set(HIGHWAY_X, 0.02, 0);
  highway.receiveShadow = true;
  scene.add(highway);

  for (const laneOff of [-8.8, -3.2, 3.2, 8.8]) {
    roadLanes.push({ x: HIGHWAY_X + laneOff, dirZ: laneOff > 0 ? -1 : 1, axis: 'z' });
  }

  scene.add(createHighwayGantry(-75, 'SCHENGHEN  ↑', 'DOWNTOWN CORE  •  SKYWAY'));
  scene.add(createHighwayGantry(75, 'COASTLINE  →', 'EXIT 4  EUROPA PIER'));

  // Cross streets
  const csTex = createWetAsphaltTextures(2);
  csTex.map.repeat.set(1, 8);
  csTex.roughnessMap.repeat.set(1, 8);
  const csMat = new THREE.MeshStandardMaterial({
    map: csTex.map,
    roughnessMap: csTex.roughnessMap,
    roughness: 0.24,
    metalness: 0.58,
    envMapIntensity: 1.45,
  });
  const swMat = new THREE.MeshStandardMaterial({ color: 0x4b505f, roughness: 0.6, metalness: 0.28 });
  for (const rz of CROSS_ZS) {
    const street = new THREE.Mesh(new THREE.BoxGeometry(204, 0.12, 14), csMat);
    street.position.set(0, 0.015, rz);
    street.receiveShadow = true;
    scene.add(street);

    // Sidewalks
    for (const sz of [rz - 9.2, rz + 9.2]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(202, 0.26, 4.4), swMat);
      sw.position.set(0, 0.12, sz);
      sw.receiveShadow = true;
      scene.add(sw);
    }

    // Painted white crosswalk stripes across the main wet highway
    const cwMat = new THREE.MeshBasicMaterial({ color: 0xe6eef7 });
    for (const zOff of [-8.2, 8.2]) {
      for (let x = -10.5; x <= 10.5; x += 2.6) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 2.8), cwMat);
        stripe.position.set(x, 0.04, rz + zOff);
        scene.add(stripe);
      }
    }
  }

  // Glowing highway guard-edge LED strips
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, 352),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2ea6 : 0x24e6ff })
    );
    strip.position.set(side * 12.15, 0.15, 0);
    scene.add(strip);
  }

  // Warm Streetlights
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
      if (Math.abs(z) <= 88 && (Math.abs(z) % 88 === 0 || Math.abs(z) === 44)) {
        const pool = new THREE.PointLight(0xffb85c, 24, 38, 1.7);
        pool.position.set(px - side * 2.2, 7.6, z);
        scene.add(pool);
      }
    }
  }

  // === SCHENGHEN CITY DENSE SKYLINE (20+ glass towers, TVs, banners, helipad beacons, dual skybridges) ===
  const helipadMat = new THREE.MeshStandardMaterial({ map: createHelipadTexture(), roughness: 0.45, metalness: 0.3 });
  const brickMat = new THREE.MeshStandardMaterial({ map: createBrickTexture(), roughness: 0.88 });
  const roofBaseMat = new THREE.MeshStandardMaterial({ color: 0x181d2a, roughness: 0.5, metalness: 0.45 });
  const neonColors = [0x24e6ff, 0xff2ea6, 0xffae34, 0x7effa6];

  const tvs = [
    createAnimatedTV('schenghen'),
    createAnimatedTV('deluxo'),
    createAnimatedTV('radar'),
    createAnimatedTV('club'),
  ];

  const banners = [
    createVerticalBannerTexture('EUROPA', '#24e6ff', '#ff2ea6'),
    createVerticalBannerTexture('SKYWAY', '#ffae34', '#ff2ea6'),
    createVerticalBannerTexture('NEON', '#7effa6', '#24e6ff'),
  ];

  let seed = 1;
  const strobeTips = [];
  const helipadRings = [];
  function addSkyscraper(x1, x2, z1, z2, h, hasHelipad = false, tvTex = null, isBrick = false, bannerIdx = -1) {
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
        emissiveIntensity: 1.32,
        roughness: 0.14,
        metalness: 0.78,
        envMapIntensity: 1.65,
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

    colliders.push({ minX: x1, maxX: x2, minZ: z1, maxZ: z2, height: h });

    const neonCol = neonColors[seed % neonColors.length];
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.55, dLen + 0.5),
      new THREE.MeshBasicMaterial({ color: neonCol })
    );
    trim.position.set(cx, h + 0.18, cz);
    scene.add(trim);

    // Helipad landing corner beacon lights (easy to spot from the sky!)
    if (hasHelipad) {
      helipads.push({ x: cx, y: h, z: cz, w, d: dLen });
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0x7effa6 });
      for (const bx of [x1 + 1.2, x2 - 1.2]) {
        for (const bz of [z1 + 1.2, z2 - 1.2]) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), beaconMat);
          b.position.set(bx, h + 0.65, bz);
          scene.add(b);
        }
      }
      const padRing = new THREE.Mesh(
        new THREE.TorusGeometry(Math.min(w, dLen) * 0.3, 0.22, 6, 24),
        new THREE.MeshBasicMaterial({ color: 0x7effa6, transparent: true, opacity: 0.45 })
      );
      padRing.rotation.x = Math.PI * 0.5;
      padRing.position.set(cx, h + 0.9, cz);
      scene.add(padRing);
      helipadRings.push({ mesh: padRing, phase: seed * 0.7 });
    } else {
      // Rooftop mechanical details (HVAC units + skylight vents) so roofs feel rich when flying past
      const acMat = new THREE.MeshStandardMaterial({ color: 0x262c3a, roughness: 0.65, metalness: 0.45 });
      const ventMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.4, metalness: 0.7 });
      for (let u = 0; u < 2; u++) {
        const uw = 2.6 + ((seed + u) % 3) * 0.9;
        const ud = 2.2 + (u % 2) * 1.1;
        const ac = new THREE.Mesh(new THREE.BoxGeometry(uw, 1.35, ud), acMat);
        ac.position.set(cx + (u === 0 ? -w * 0.22 : w * 0.2), h + 0.68, cz + (u === 0 ? -dLen * 0.18 : dLen * 0.16));
        scene.add(ac);
      }
      const skylight = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.45, dLen * 0.28), ventMat);
      skylight.position.set(cx, h + 0.22, cz);
      scene.add(skylight);
    }

    if (tvTex) {
      const tvW = Math.min(26, w * 0.88);
      const tvH = tvW * 0.5;
      const tvMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(tvW, tvH),
        new THREE.MeshBasicMaterial({ map: tvTex.texture })
      );
      const faceSide = cx < 0 ? 1 : -1;
      tvMesh.position.set(cx + faceSide * (w * 0.5 + 0.38), Math.min(h - 10, 30), cz);
      tvMesh.rotation.y = faceSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      scene.add(tvMesh);
    }

    if (bannerIdx >= 0) {
      const bMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 16.5),
        new THREE.MeshBasicMaterial({ map: banners[bannerIdx % banners.length], side: THREE.DoubleSide })
      );
      const faceSide = cx < 0 ? 1 : -1;
      bMesh.position.set(cx + faceSide * (w * 0.5 + 0.6), Math.min(h - 12, 22), cz + dLen * 0.38);
      bMesh.rotation.y = faceSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      scene.add(bMesh);
    }

    // Glowing street-level neon shopfront / arcade awnings facing the highway
    if (Math.abs(cx) < 42 && !isBrick) {
      const faceSide = cx < 0 ? 1 : -1;
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.35, dLen * 0.72),
        new THREE.MeshBasicMaterial({ color: neonCol })
      );
      awning.position.set(cx + faceSide * (w * 0.5 + 0.9), 4.6, cz);
      scene.add(awning);

      const glassFront = new THREE.Mesh(
        new THREE.PlaneGeometry(dLen * 0.68, 3.8),
        new THREE.MeshBasicMaterial({ color: seed % 2 === 0 ? 0xffd088 : 0x7de8ff, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      glassFront.position.set(cx + faceSide * (w * 0.5 + 0.16), 2.3, cz);
      glassFront.rotation.y = faceSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      scene.add(glassFront);
    }

    if (h >= 70) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.65, 18, 6),
        new THREE.MeshStandardMaterial({ color: 0x2f3646, metalness: 0.85, roughness: 0.2 })
      );
      spire.position.set(cx, h + 9, cz);
      scene.add(spire);
      const tipMat = new THREE.MeshBasicMaterial({ color: 0xff2c55 });
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), tipMat);
      tip.position.set(cx, h + 18.2, cz);
      scene.add(tip);
      strobeTips.push({ mesh: tip, phase: seed * 0.9 });
    }
  }

  for (const side of [-1, 1]) {
    for (let bz = 0; bz < CROSS_ZS.length - 1; bz++) {
      const zMin = CROSS_ZS[bz] + 13;
      const zMax = CROSS_ZS[bz + 1] - 13;
      const zMid = (zMin + zMax) * 0.5;
      const hSpan = (zMax - zMin) * 0.42;

      const ix1 = side < 0 ? -48 : 20;
      const ix2 = side < 0 ? -20 : 48;
      const h1 = 48 + ((seed * 19) % 48);
      const tvIdx = bz === 1 && side === -1 ? 0 : bz === 0 && side === 1 ? 1 : bz === 1 && side === 1 ? 2 : bz === 2 && side === -1 ? 3 : -1;
      addSkyscraper(ix1, ix2, zMid - hSpan, zMid + hSpan, h1, true, tvIdx >= 0 ? tvs[tvIdx] : null, false, bz + (side > 0 ? 1 : 0));

      const mx1 = side < 0 ? -82 : 54;
      const mx2 = side < 0 ? -54 : 82;
      const h2 = 34 + ((seed * 23) % 46);
      addSkyscraper(mx1, mx2, zMid - hSpan * 0.85, zMid + hSpan * 0.85, h2, bz === 1, null, false, -1);

      const ox1 = side < 0 ? -108 : 88;
      const ox2 = side < 0 ? -88 : 108;
      const h3 = 20 + ((seed * 13) % 24);
      addSkyscraper(ox1, ox2, zMid - hSpan * 0.72, zMid + hSpan * 0.72, h3, bz === 0, null, true, -1);
    }
  }

  // Dual Neon Skybridges across the main wet highway (landable!)
  for (const [bz, by, tv] of [[0, 32, tvs[0]], [-80, 44, tvs[3]]]) {
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(40, 2.2, 7.6),
      new THREE.MeshStandardMaterial({ color: 0x1e2536, metalness: 0.78, roughness: 0.25 })
    );
    bridge.position.set(0, by, bz);
    scene.add(bridge);
    colliders.push({ minX: -20, maxX: 20, minZ: bz - 3.8, maxZ: bz + 3.8, height: by + 1.1 });

    for (const sz of [bz - 3.9, bz + 3.9]) {
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 1.55),
        new THREE.MeshBasicMaterial({ map: tv.texture, side: THREE.DoubleSide })
      );
      strip.position.set(0, by, sz);
      scene.add(strip);
    }
  }

  // Coastal Pier & Glowing Lighthouse Landmark (East shoreline)
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(52, 1.4, 11),
    new THREE.MeshStandardMaterial({ color: 0x4d433b, roughness: 0.88 })
  );
  pier.position.set(148, 0.2, 0);
  scene.add(pier);
  colliders.push({ minX: 122, maxX: 174, minZ: -5.5, maxZ: 5.5, height: 0.9 });

  const lhTower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 2.4, 22, 10),
    new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.5 })
  );
  lhTower.position.set(170, 11.5, 0);
  scene.add(lhTower);
  const lhBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe699 })
  );
  lhBeacon.position.set(170, 23.5, 0);
  scene.add(lhBeacon);

  // Rotating volumetric lighthouse sweep beam over the East ocean
  const lhPivot = new THREE.Group();
  lhPivot.position.set(170, 23.5, 0);
  const lhBeamGeo = new THREE.ConeGeometry(10, 95, 14, 1, true);
  lhBeamGeo.rotateX(Math.PI * 0.5);
  lhBeamGeo.translate(0, 0, 47.5);
  const lhBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8a6,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lhBeamA = new THREE.Mesh(lhBeamGeo, lhBeamMat);
  const lhBeamB = new THREE.Mesh(lhBeamGeo, lhBeamMat);
  lhBeamB.rotation.y = Math.PI;
  lhPivot.add(lhBeamA, lhBeamB);
  scene.add(lhPivot);

  // Winding dirt mountain trail + SCHENGHEN hillside sign
  const dirtMat = new THREE.MeshStandardMaterial({ map: createDirtTexture(), roughness: 0.96 });
  for (let z = -125; z <= 125; z += 14) {
    const tx = -128 - Math.sin(z * 0.032) * 14;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.25, 16), dirtMat);
    seg.position.set(tx, getTerrainHeight(tx, z) + 0.06, z);
    seg.receiveShadow = true;
    scene.add(seg);
  }
  createHillsideSign(scene);

  // Pine trees & boulders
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

  // Reflective ocean
  const oceanGeo = new THREE.PlaneGeometry(340, 560, 24, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(
    oceanGeo,
    new THREE.MeshStandardMaterial({
      color: 0x0b425c,
      emissive: 0x062436,
      emissiveIntensity: 0.45,
      roughness: 0.07,
      metalness: 0.88,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.94,
    })
  );
  ocean.position.set(290, -1.6, 0);
  scene.add(ocean);

  const oPos = oceanGeo.attributes.position;
  const oBaseY = new Float32Array(oPos.count);
  for (let i = 0; i < oPos.count; i++) oBaseY[i] = oPos.getY(i);

  // Rotating Holographic Landmark Ring floating over downtown plaza
  const holoRing = new THREE.Mesh(
    new THREE.TorusGeometry(14, 0.45, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0x24e6ff, transparent: true, opacity: 0.72 })
  );
  holoRing.position.set(0, 74, -40);
  scene.add(holoRing);

  // 4 Sweeping Skyward Searchlight Beams from downtown skyline rooftops
  const searchBeams = [];
  const beamGeo = new THREE.ConeGeometry(12, 140, 14, 1, true);
  beamGeo.translate(0, 70, 0);
  const beamCoords = [
    [-34, 60, -80, 0x24e6ff],
    [34, 65, -80, 0xff2ea6],
    [-34, 60, 80, 0xffb838],
    [34, 65, 80, 0x24e6ff],
  ];
  for (let i = 0; i < beamCoords.length; i++) {
    const [bx, by, bz, col] = beamCoords[i];
    const bm = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.085, side: THREE.DoubleSide, depthWrite: false })
    );
    bm.position.set(bx, by, bz);
    scene.add(bm);
    searchBeams.push({ mesh: bm, phase: i * 1.6 });
  }

  // Elevated Neon Skyway Guide Chevrons along the central flight corridor
  const chevMat = new THREE.MeshBasicMaterial({ color: 0x24e6ff, transparent: true, opacity: 0.45 });
  for (let z = -120; z <= 120; z += 40) {
    const chev = new THREE.Group();
    chev.position.set(0, 20, z);
    const l = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 0.5), chevMat);
    l.position.set(-1.1, 0, 0);
    l.rotation.y = 0.55;
    const r = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 0.5), chevMat);
    r.position.set(1.1, 0, 0);
    r.rotation.y = -0.55;
    chev.add(l, r);
    scene.add(chev);
  }

  // Coastal Neon Ferris Wheel landmark beside the East Pier
  const ferris = new THREE.Group();
  ferris.position.set(148, 22, 24);
  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(16, 0.55, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xff2ea6 })
  );
  ferris.add(wheelRim);
  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(10, 0.35, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x24e6ff })
  );
  ferris.add(innerRim);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x2c3244, metalness: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 32, 0.32), spokeMat);
    spoke.rotation.z = a;
    ferris.add(spoke);
    const pod = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.8, 1.8),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffb838 : 0x7effa6 })
    );
    pod.position.set(Math.cos(a) * 16, Math.sin(a) * 16, 0);
    ferris.add(pod);
  }
  scene.add(ferris);
  const fSupport = new THREE.Mesh(new THREE.BoxGeometry(1.8, 23, 2.2), spokeMat);
  fSupport.position.set(148, 10, 24);
  scene.add(fSupport);

  // Distant horizon skyline silhouette ring (gives massive metropolis depth!)
  const silMat = new THREE.MeshBasicMaterial({ color: 0x0d1020 });
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    // Leave open ocean vista east
    if (Math.cos(ang) > 0.65) continue;
    const dist = 315 + (i % 4) * 28;
    const sh = 42 + ((i * 29) % 92);
    const sw = 18 + (i % 3) * 10;
    const sil = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sw), silMat);
    sil.position.set(Math.cos(ang) * dist, sh * 0.5 - 4, Math.sin(ang) * dist);
    scene.add(sil);
  }

  const rain = buildRainSystem(scene);

  // Elevated Maglev Sky-Train loop gliding through downtown alongside the highway
  const railMat = new THREE.MeshStandardMaterial({ color: 0x242b3c, metalness: 0.78, roughness: 0.28 });
  const railGlowMat = new THREE.MeshBasicMaterial({ color: 0x24e6ff });
  const railY = 14.5;
  const railHalfX = 16.2;
  const railHalfZ = 128;

  const railPts = [
    new THREE.Vector3(-railHalfX, railY, -railHalfZ),
    new THREE.Vector3(railHalfX, railY, -railHalfZ),
    new THREE.Vector3(railHalfX, railY, railHalfZ),
    new THREE.Vector3(-railHalfX, railY, railHalfZ),
  ];
  const railCurve = new THREE.CatmullRomCurve3(railPts, true, 'catmullrom', 0.14);
  const railTube = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 120, 0.48, 6, true), railMat);
  scene.add(railTube);
  const railLight = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 120, 0.18, 4, true), railGlowMat);
  railLight.position.y = -0.45;
  scene.add(railLight);

  // Support pillars for the elevated monorail
  for (const sx of [-railHalfX, railHalfX]) {
    for (let z = -108; z <= 108; z += 54) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, railY, 6), railMat);
      p.position.set(sx, railY * 0.5, z);
      scene.add(p);
    }
  }

  // 4-car sleek neon Maglev Sky-Train
  const trainCars = [];
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xe6edf6, metalness: 0.7, roughness: 0.22 });
  const trainWinMat = new THREE.MeshBasicMaterial({ color: 0x24e6ff });
  const trainStripeMat = new THREE.MeshBasicMaterial({ color: 0xff2ea6 });
  for (let i = 0; i < 4; i++) {
    const cg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 7.6), trainBodyMat);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.72, 6.2), trainWinMat);
    win.position.y = 0.28;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.22, 7.7), trainStripeMat);
    stripe.position.y = -0.62;
    cg.add(body, win, stripe);
    if (i === 0) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.2), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
      head.position.set(0, -0.2, 3.85);
      cg.add(head);
    }
    scene.add(cg);
    trainCars.push(cg);
  }
  let trainT = 0;

  // High-altitude drifting neon cloud / mist slabs
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0x6f5ea8, transparent: true, opacity: 0.09, depthWrite: false });
  for (let i = 0; i < 16; i++) {
    const cl = new THREE.Mesh(
      new THREE.BoxGeometry(38 + (i % 4) * 18, 3.2, 26 + (i % 3) * 14),
      cloudMat
    );
    cl.position.set((Math.random() - 0.5) * 440, 128 + (i % 4) * 16, (Math.random() - 0.5) * 440);
    scene.add(cl);
    clouds.push({ mesh: cl, speed: 3.5 + (i % 5) * 1.4 });
  }

  // Time-of-day presets (toggle with T)
  const presets = [
    { name: 'DUSK', top: 0x070a1c, mid: 0x3a1c5c, hor: 0xe66a4e, fog: 0x19142c, sun: 0xffa46b, sunI: 1.5, hemiI: 0.85, starO: 0.78 },
    { name: 'MIDNIGHT', top: 0x03050f, mid: 0x111530, hor: 0x262a52, fog: 0x0b0e1c, sun: 0x7ba4ff, sunI: 0.75, hemiI: 0.45, starO: 1.0 },
    { name: 'SUNSET', top: 0x1d1240, mid: 0xc23e74, hor: 0xff9b48, fog: 0x4f2b42, sun: 0xffb86b, sunI: 2.1, hemiI: 1.05, starO: 0.25 },
  ];
  let presetIdx = 0;

  function cycleTimeOfDay() {
    presetIdx = (presetIdx + 1) % presets.length;
    const p = presets[presetIdx];
    sky.mat.uniforms.topColor.value.setHex(p.top);
    sky.mat.uniforms.midColor.value.setHex(p.mid);
    sky.mat.uniforms.horizonColor.value.setHex(p.hor);
    scene.background.setHex(p.fog);
    scene.fog.color.setHex(p.fog);
    dirLight.color.setHex(p.sun);
    dirLight.intensity = p.sunI;
    hemi.intensity = p.hemiI;
    stars.material.opacity = p.starO;
    return p.name;
  }

  let tvAccum = 0;
  function updateWorld(time, dt, targetPos) {
    sky.mesh.position.copy(targetPos);
    stars.position.copy(targetPos);
    holoRing.rotation.y += dt * 0.45;
    holoRing.rotation.x = Math.sin(time * 0.5) * 0.25;
    ferris.rotation.z += dt * 0.22;
    lhPivot.rotation.y += dt * 0.72;

    for (const sb of searchBeams) {
      sb.mesh.rotation.z = Math.sin(time * 0.4 + sb.phase) * 0.34;
      sb.mesh.rotation.x = Math.cos(time * 0.32 + sb.phase) * 0.28;
    }

    // Blinking red aviation warning strobes on skyscraper spires
    for (const st of strobeTips) {
      const on = Math.sin(time * 4.2 + st.phase) > 0.2;
      st.mesh.material.color.setHex(on ? 0xff2c55 : 0x380812);
    }

    // Pulsing green neon landing halos above helipads
    for (const hr of helipadRings) {
      hr.mesh.material.opacity = 0.25 + 0.28 * (0.5 + 0.5 * Math.sin(time * 2.6 + hr.phase));
      const s = 0.96 + 0.06 * Math.sin(time * 2.6 + hr.phase);
      hr.mesh.scale.set(s, s, 1);
    }

    // Smoothly glide the 4-car Maglev Sky-Train around the elevated loop
    trainT = (trainT + dt * 0.038) % 1;
    for (let i = 0; i < trainCars.length; i++) {
      const u = (trainT - i * 0.014 + 1) % 1;
      const uNext = (u + 0.004) % 1;
      const pos = railCurve.getPointAt(u);
      const ahead = railCurve.getPointAt(uNext);
      trainCars[i].position.set(pos.x, pos.y + 1.35, pos.z);
      trainCars[i].lookAt(ahead.x, ahead.y + 1.35, ahead.z);
    }

    // Drifting high-altitude clouds
    for (const c of clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 260) c.mesh.position.x = -260;
    }

    for (let i = 0; i < oPos.count; i++) {
      oPos.setY(
        i,
        oBaseY[i] + Math.sin(oPos.getX(i) * 0.06 + time * 1.6) * 0.35 + Math.cos(oPos.getZ(i) * 0.05 + time * 1.2) * 0.25
      );
    }
    oPos.needsUpdate = true;

    rain.update(dt, targetPos);

    if (time - tvAccum > 0.066) {
      tvAccum = time;
      for (const tv of tvs) tv.draw(time);
    }
  }

  return {
    updateWorld,
    cycleTimeOfDay,
    toggleRain: () => {
      rain.enabled = !rain.enabled;
      return rain.enabled;
    },
    getTimeName: () => presets[presetIdx].name,
    getTrainPositions: () => trainCars.map((c) => c.position),
  };
}

export function resolveCircleAABB(pos, radius, entityY = null) {
  const yCheck = entityY !== null ? entityY : pos.y;
  let hit = false;
  if (pos.x < -WORLD_HALF_X + radius) {
    pos.x = -WORLD_HALF_X + radius;
    hit = true;
  } else if (pos.x > 176 - radius) {
    pos.x = 176 - radius;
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
