import * as THREE from 'three';

// Clean mathematical city grid constants
export const ROAD_XS = [-120, -60, 0, 60, 120];
export const ROAD_ZS = [-120, -60, 0, 60, 120];
export const ROAD_HALF = 7; // 14-unit wide asphalt
export const LANE_OFFSET = 3.5; // Right-hand lane center
export const SIDEWALK_OUTER = 11.5; // 4.5-unit raised sidewalk on each side
export const WORLD_MIN = -142;
export const WORLD_MAX_X = 166; // Beach edge before deep ocean
export const WORLD_MAX_Z = 142;

export const colliders = []; // { minX, maxX, minZ, maxZ, height }
export const buildingMeshes = [];
export const roadLanes = []; // { x, z, dirX, dirZ, axis }
export const sidewalkPaths = []; // { x1, z1, x2, z2, axis }

// Deterministic RNG
function makeRng(seed = 1986) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createWindowTexture(baseHex, litHex, neonHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle horizontal Art Deco molding bands
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 128, 3);
  }

  // Glowing window grid
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = ((row * 7 + col * 13) % 5) !== 0;
      ctx.fillStyle = lit ? litHex : '#2a2342';
      ctx.fillRect(8 + col * 19, 10 + row * 20, 12, 11);
    }
  }

  // Top neon trim stripe
  ctx.fillStyle = neonHex;
  ctx.fillRect(0, 0, 128, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createPalmTree(x, z, scale = 1) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Slightly curved segmented trunk
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c573c, roughness: 0.92 });
  const leanX = (Math.random() - 0.5) * 0.45;
  const leanZ = (Math.random() - 0.5) * 0.45;
  let py = 0;
  let px = 0;
  let pz = 0;
  for (let i = 0; i < 4; i++) {
    const h = 2.0 * scale;
    const rTop = (0.34 - i * 0.05) * scale;
    const rBot = (0.42 - i * 0.05) * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 6), trunkMat);
    seg.position.set(px + leanX * 0.25, py + h / 2, pz + leanZ * 0.25);
    seg.rotation.z = -leanX * 0.14;
    seg.rotation.x = leanZ * 0.14;
    seg.castShadow = true;
    group.add(seg);
    py += h * 0.94;
    px += leanX * 0.36;
    pz += leanZ * 0.36;
  }

  // Fronds crown
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2f9e59, roughness: 0.78 });
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const angle = (i / fronds) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    pivot.rotation.y = angle;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95 * scale, 0.16 * scale, 3.8 * scale), frondMat);
    blade.position.set(0, 0.05 * scale, 1.85 * scale);
    blade.rotation.x = 0.32;
    blade.castShadow = true;
    pivot.add(blade);
    group.add(pivot);
  }

  return group;
}

function createStreetlight(x, z, rotY = 0, neonColor = 0xff2ea6) {
  const g = new THREE.Group();
  g.position.set(x, 0.22, z);
  g.rotation.y = rotY;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3552, metalness: 0.5, roughness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 6), poleMat);
  pole.position.y = 3.8;
  pole.castShadow = true;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 2.2), poleMat);
  arm.position.set(0, 7.55, 1.0);
  g.add(arm);

  const lamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.22, 0.9),
    new THREE.MeshBasicMaterial({ color: neonColor })
  );
  lamp.position.set(0, 7.4, 1.9);
  g.add(lamp);

  return g;
}

function buildSkyDome() {
  const skyGeo = new THREE.SphereGeometry(520, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1b1240) },
      midColor: { value: new THREE.Color(0xc93b8b) },
      horizonColor: { value: new THREE.Color(0xff9448) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t1 = smoothstep(-0.04, 0.28, h);
        float t2 = smoothstep(0.24, 0.85, h);
        vec3 col = mix(horizonColor, midColor, t1);
        col = mix(col, topColor, t2);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

export function buildWorld(scene) {
  const rand = makeRng(198605);

  // Clear arrays in case of re-init
  colliders.length = 0;
  buildingMeshes.length = 0;
  roadLanes.length = 0;
  sidewalkPaths.length = 0;

  // Sunset atmosphere & fog
  scene.background = new THREE.Color(0xde6f7a);
  scene.fog = new THREE.Fog(0xdf6e82, 130, 390);
  scene.add(buildSkyDome());

  // Glowing sunset sun disc over the ocean
  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(36, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false })
  );
  sunDisc.position.set(360, 58, -110);
  sunDisc.lookAt(0, 0, 0);
  scene.add(sunDisc);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xffb5da, 0x2c2448, 0.92);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xffb36b, 1.85);
  sunLight.position.set(140, 110, -45);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 420;
  const d = 165;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Base city ground plane
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(310, 310),
    new THREE.MeshStandardMaterial({ color: 0x3f3c4e, roughness: 0.95 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.set(0, -0.02, 0);
  baseGround.receiveShadow = true;
  scene.add(baseGround);

  // Dark asphalt roads
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262632, roughness: 0.88 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf7d060 });

  for (const rx of ROAD_XS) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2, 0.08, 272), roadMat);
    road.position.set(rx, 0.01, 0);
    road.receiveShadow = true;
    scene.add(road);

    for (let z = -124; z <= 124; z += 12) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 5.2), lineMat);
      dash.position.set(rx, 0.02, z);
      scene.add(dash);
    }

    // Export road lane coordinates (northbound & southbound)
    roadLanes.push({ x: rx + LANE_OFFSET, z: 0, dirX: 0, dirZ: -1, axis: 'z' });
    roadLanes.push({ x: rx - LANE_OFFSET, z: 0, dirX: 0, dirZ: 1, axis: 'z' });
  }

  for (const rz of ROAD_ZS) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(272, 0.08, ROAD_HALF * 2), roadMat);
    road.position.set(0, 0.012, rz);
    road.receiveShadow = true;
    scene.add(road);

    for (let x = -124; x <= 124; x += 12) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.09, 0.32), lineMat);
      dash.position.set(x, 0.022, rz);
      scene.add(dash);
    }

    // Export road lane coordinates (eastbound & westbound)
    roadLanes.push({ x: 0, z: rz + LANE_OFFSET, dirX: 1, dirZ: 0, axis: 'x' });
    roadLanes.push({ x: 0, z: rz - LANE_OFFSET, dirX: -1, dirZ: 0, axis: 'x' });
  }

  // Raised sidewalks & Art Deco buildings inside every city block
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x9b92a1, roughness: 0.9 });
  const palettes = [
    { base: '#f28fb0', lit: '#ffe3f1', neon: '#ff2ea6' }, // Flamingo pink
    { base: '#62c7c7', lit: '#dffeff', neon: '#24e6ff' }, // Art Deco teal
    { base: '#f5a07a', lit: '#fff0d6', neon: '#ff8f3a' }, // Coral sunset
    { base: '#f0dfbe', lit: '#fff8e0', neon: '#24e6ff' }, // Cream pastel
    { base: '#b99be8', lit: '#f0e6ff', neon: '#ff2ea6' }, // Lavender neon
  ];

  const neonColors = [0xff2ea6, 0x24e6ff, 0xff8f3a, 0xffd15c];

  for (let bx = 0; bx < ROAD_XS.length - 1; bx++) {
    for (let bz = 0; bz < ROAD_ZS.length - 1; bz++) {
      const minX = ROAD_XS[bx] + ROAD_HALF;
      const maxX = ROAD_XS[bx + 1] - ROAD_HALF;
      const minZ = ROAD_ZS[bz] + ROAD_HALF;
      const maxZ = ROAD_ZS[bz + 1] - ROAD_HALF;
      const bw = maxX - minX;
      const bd = maxZ - minZ;
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      // Raised sidewalk pad covering the block
      const pad = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.24, bd), sidewalkMat);
      pad.position.set(cx, 0.12, cz);
      pad.receiveShadow = true;
      scene.add(pad);

      // Register sidewalk pedestrian paths (strictly on raised sidewalk perimeter, clear of buildings)
      const swOff = 2.2;
      sidewalkPaths.push({ x1: minX + swOff, z1: minZ + swOff, x2: maxX - swOff, z2: minZ + swOff, axis: 'x' });
      sidewalkPaths.push({ x1: minX + swOff, z1: maxZ - swOff, x2: maxX - swOff, z2: maxZ - swOff, axis: 'x' });
      sidewalkPaths.push({ x1: minX + swOff, z1: minZ + swOff, x2: minX + swOff, z2: maxZ - swOff, axis: 'z' });
      sidewalkPaths.push({ x1: maxX - swOff, z1: minZ + swOff, x2: maxX - swOff, z2: maxZ - swOff, axis: 'z' });

      // Building footprint inset inside the sidewalk
      const padIn = 6.2;
      const areaMinX = minX + padIn;
      const areaMaxX = maxX - padIn;
      const areaMinZ = minZ + padIn;
      const areaMaxZ = maxZ - padIn;

      // Place 2 sleek Art Deco buildings per block with an alley gap between them
      const splitVert = (bx + bz) % 2 === 0;
      const gap = 3.2;
      const specs = splitVert
        ? [
            {
              x1: areaMinX,
              x2: cx - gap * 0.5,
              z1: areaMinZ,
              z2: areaMaxZ,
            },
            {
              x1: cx + gap * 0.5,
              x2: areaMaxX,
              z1: areaMinZ,
              z2: areaMaxZ,
            },
          ]
        : [
            {
              x1: areaMinX,
              x2: areaMaxX,
              z1: areaMinZ,
              z2: cz - gap * 0.5,
            },
            {
              x1: areaMinX,
              x2: areaMaxX,
              z1: cz + gap * 0.5,
              z2: areaMaxZ,
            },
          ];

      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        const w = sp.x2 - sp.x1;
        const dLen = sp.z2 - sp.z1;
        const px = (sp.x1 + sp.x2) * 0.5;
        const pz = (sp.z1 + sp.z2) * 0.5;
        // Ocean Drive strip gets classic mid-rise Art Deco; inland gets taller towers
        const isBeachfront = bx === ROAD_XS.length - 2;
        const h = isBeachfront ? 12 + rand() * 14 : 18 + rand() * 26;

        const pal = palettes[Math.floor(rand() * palettes.length)];
        const wallTex = createWindowTexture(pal.base, pal.lit, pal.neon);
        const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.7 });
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b334f, roughness: 0.85 });

        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, dLen),
          [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat]
        );
        mesh.position.set(px, 0.24 + h * 0.5, pz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        buildingMeshes.push(mesh);

        // Register solid AABB collider
        colliders.push({
          minX: sp.x1,
          maxX: sp.x2,
          minZ: sp.z1,
          maxZ: sp.z2,
          height: h + 0.24,
        });

        // Glowing neon rooftop sign / crown
        const neonColor = neonColors[Math.floor(rand() * neonColors.length)];
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.62, 1.3, 0.6),
          new THREE.MeshBasicMaterial({ color: neonColor })
        );
        sign.position.set(px, 0.24 + h + 0.75, sp.z2 - 0.8);
        scene.add(sign);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.4, 0.45, dLen + 0.4),
          new THREE.MeshBasicMaterial({ color: neonColor })
        );
        trim.position.set(px, 0.24 + h + 0.15, pz);
        scene.add(trim);
      }

      // Corner streetlights on Ocean Drive & major intersections
      if (bx === ROAD_XS.length - 2 || (bx + bz) % 2 === 0) {
        scene.add(createStreetlight(maxX - 1.2, minZ + 2.2, Math.PI * 0.5, neonColors[(bx + bz) % 4]));
        scene.add(createStreetlight(minX + 1.2, maxZ - 2.2, -Math.PI * 0.5, neonColors[(bx + bz + 1) % 4]));
      }
    }
  }

  // Sandy Ocean Beach strip (East of Ocean Drive x = 127)
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xf0d29c, roughness: 0.96 });
  const beach = new THREE.Mesh(new THREE.BoxGeometry(58, 0.3, 330), sandMat);
  beach.position.set(156, 0.02, 0);
  beach.receiveShadow = true;
  scene.add(beach);

  // Sidewalk promenade along Ocean Drive beach edge
  const prom = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.28, 286), sidewalkMat);
  prom.position.set(130, 0.12, 0);
  prom.receiveShadow = true;
  scene.add(prom);

  // Animated turquoise ocean
  const oceanGeo = new THREE.PlaneGeometry(320, 680, 28, 40);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x16b8c9,
    emissive: 0x053a4a,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.25,
    transparent: true,
    opacity: 0.92,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(324, -0.35, 0);
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // Save base vertex positions for wave animation
  const posAttr = oceanGeo.attributes.position;
  const baseZ = new Float32Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) baseZ[i] = posAttr.getZ(i);

  // Palm trees along beach strip & promenade
  for (let z = -128; z <= 128; z += 18) {
    scene.add(createPalmTree(136 + (rand() - 0.5) * 4, z + (rand() - 0.5) * 5, 0.95 + rand() * 0.35));
    if (rand() < 0.6) {
      scene.add(createPalmTree(152 + (rand() - 0.5) * 6, z + 7 + (rand() - 0.5) * 4, 0.85 + rand() * 0.3));
    }
  }

  function updateWorld(time) {
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      posAttr.setZ(i, baseZ[i] + Math.sin(vx * 0.08 + time * 1.8) * 0.36 + Math.cos(vy * 0.06 + time * 1.4) * 0.26);
    }
    posAttr.needsUpdate = true;
  }

  return { oceanMesh, sunLight, updateWorld };
}

export function resolveCircleAABB(pos, radius) {
  let hit = false;
  // Clamp to world boundaries
  if (pos.x < WORLD_MIN + radius) {
    pos.x = WORLD_MIN + radius;
    hit = true;
  } else if (pos.x > WORLD_MAX_X - radius) {
    pos.x = WORLD_MAX_X - radius;
    hit = true;
  }
  if (pos.z < WORLD_MIN + radius) {
    pos.z = WORLD_MIN + radius;
    hit = true;
  } else if (pos.z > WORLD_MAX_Z - radius) {
    pos.z = WORLD_MAX_Z - radius;
    hit = true;
  }

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      hit = true;
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        // Inside AABB fallback: push out to nearest edge
        const dLeft = Math.abs(pos.x - b.minX);
        const dRight = Math.abs(b.maxX - pos.x);
        const dTop = Math.abs(pos.z - b.minZ);
        const dBottom = Math.abs(b.maxZ - pos.z);
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) pos.x = b.minX - radius;
        else if (m === dRight) pos.x = b.maxX + radius;
        else if (m === dTop) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
  }
  return hit;
}
