export const WORLD_SIZE = 4800;

const MINIMAP_SIZE = 180;
const buildings = []; // { x, y, w, h, hLevel, color, trim, neon }
const streetlights = []; // { x, y, color }
const neonStrips = []; // { x, y, w, h, color }

// Deterministic PRNG so the world is identical every load
function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rand = createRng(6022026);

// Leonida Keys islands
const KEY_ISLANDS = [
  { x: 3580, y: 3920, rx: 320, ry: 170 },
  { x: 2780, y: 4080, rx: 300, ry: 165 },
  { x: 1960, y: 4180, rx: 280, ry: 155 },
  { x: 1160, y: 4080, rx: 250, ry: 145 },
];

// Lake Leonida in Ambrosia
const LAKE_CENTER = { x: 2280, y: 2050, rx: 340, ry: 250 };

// Bridge rectangles (override deep water check)
const BRIDGES = [
  // Mainland Vice City south to Key 1
  { x: 3520, y: 3320, w: 120, h: 660 },
  // Key 1 to Key 2
  { x: 2980, y: 3960, w: 420, h: 96 },
  // Key 2 to Key 3
  { x: 2150, y: 4065, w: 460, h: 96 },
  // Key 3 to Key 4
  { x: 1320, y: 4080, w: 460, h: 96 },
  // Key 4 north-west causeway to Grassrivers
  { x: 1120, y: 3360, w: 100, h: 660 },
];

export const REGION_ACCENTS = {
  'Vice City': '#ff2ea6',
  'Leonida Keys': '#24e6ff',
  'Grassrivers': '#8ec85b',
  'Port Gellhorn': '#ffae34',
  'Ambrosia': '#f7d154',
  'Mount Kalaga': '#54c28e',
};

export function getRegionAt(x, y) {
  if (y >= 3580) return 'Leonida Keys';
  if (y < 1280) return 'Mount Kalaga';
  if (x >= 2950 && y >= 1100) return 'Vice City';
  if (x < 1920 && y >= 2480) return 'Grassrivers';
  if (x < 1580 && y >= 1280 && y < 2480) return 'Port Gellhorn';
  return 'Ambrosia';
}

export function getSpawnPoint() {
  // Vice City Ocean Drive avenue
  return { x: 3490, y: 2420, angle: -Math.PI / 2 };
}

export function getCollectibleSpots() {
  return [
    // Vice City (3)
    { x: 3820, y: 1860, kind: 'flamingo' },
    { x: 3485, y: 2740, kind: 'cash' },
    { x: 3980, y: 2980, kind: 'flamingo' },
    // Leonida Keys (3)
    { x: 3580, y: 3920, kind: 'flamingo' },
    { x: 2780, y: 4080, kind: 'cash' },
    { x: 1160, y: 4080, kind: 'flamingo' },
    // Grassrivers (2)
    { x: 960, y: 3040, kind: 'cash' },
    { x: 1560, y: 2860, kind: 'flamingo' },
    // Port Gellhorn (2)
    { x: 640, y: 1760, kind: 'cash' },
    { x: 920, y: 2240, kind: 'flamingo' },
    // Ambrosia (3)
    { x: 2040, y: 1620, kind: 'cash' },
    { x: 2660, y: 2440, kind: 'cash' },
    { x: 2280, y: 2860, kind: 'flamingo' },
    // Mount Kalaga (2)
    { x: 1420, y: 660, kind: 'flamingo' },
    { x: 2940, y: 580, kind: 'cash' },
  ];
}

// Connected waypoint loops for ambient traffic
const TRAFFIC_ROUTES = [
  // Vice City outer loop
  [
    { x: 3180, y: 1540 },
    { x: 3820, y: 1540 },
    { x: 3820, y: 3260 },
    { x: 3180, y: 3260 },
  ],
  // Vice City central avenue
  [
    { x: 3490, y: 1540 },
    { x: 3490, y: 3260 },
    { x: 3820, y: 3260 },
    { x: 3820, y: 1540 },
  ],
  // Mainland Grand Highway (Ambrosia -> Vice -> Port Gellhorn -> Kalaga)
  [
    { x: 1180, y: 1380 },
    { x: 3180, y: 1380 },
    { x: 3180, y: 2460 },
    { x: 1180, y: 2460 },
  ],
  // Keys Causeway Run
  [
    { x: 3580, y: 3260 },
    { x: 3580, y: 4008 },
    { x: 1170, y: 4128 },
    { x: 1170, y: 3260 },
    { x: 3180, y: 3260 },
  ],
  // Port Gellhorn coastal strip
  [
    { x: 760, y: 1420 },
    { x: 1180, y: 1420 },
    { x: 1180, y: 2420 },
    { x: 760, y: 2420 },
  ],
  // Mount Kalaga loop
  [
    { x: 1180, y: 1380 },
    { x: 1380, y: 680 },
    { x: 2420, y: 520 },
    { x: 3180, y: 820 },
    { x: 3180, y: 1380 },
  ],
];

export function getTrafficRoutes() {
  return TRAFFIC_ROUTES;
}

export function isOnBridge(x, y) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (x >= b.x - 10 && x <= b.x + b.w + 10 && y >= b.y - 10 && y <= b.y + b.h + 10) {
      return true;
    }
  }
  return false;
}

export function isWater(x, y) {
  if (isOnBridge(x, y)) return false;

  // Deep ocean east of Vice City coastline
  const coastX = 4110 + Math.sin(y * 0.0028) * 55;
  if (x > coastX) return true;

  // West ocean off Port Gellhorn
  if (x < 420 + Math.sin(y * 0.0032) * 35 && y > 1180 && y < 3420) return true;

  // South ocean containing Leonida Keys
  if (y > 3490 + Math.sin(x * 0.0022) * 45) {
    for (const isl of KEY_ISLANDS) {
      const dx = (x - isl.x) / (isl.rx + 18);
      const dy = (y - isl.y) / (isl.ry + 18);
      if (dx * dx + dy * dy <= 1) return false;
    }
    return true;
  }

  // Lake Leonida in Ambrosia
  const ldx = (x - LAKE_CENTER.x) / LAKE_CENTER.rx;
  const ldy = (y - LAKE_CENTER.y) / LAKE_CENTER.ry;
  if (ldx * ldx + ldy * ldy < 0.94) return true;

  return false;
}

export function checkBuildingCollision(x, y, r) {
  // World boundary
  if (x - r < 80 || x + r > WORLD_SIZE - 80 || y - r < 80 || y + r > WORLD_SIZE - 80) {
    return true;
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const cx = Math.max(b.x, Math.min(x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(y, b.y + b.h));
    const dx = x - cx;
    const dy = y - cy;
    if (dx * dx + dy * dy < r * r) {
      return true;
    }
  }
  return false;
}

// Helper to draw a rounded rect
function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPalmTree(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(9 * scale, 10 * scale, 18 * scale, 12 * scale, 0.3, 0, Math.PI * 2);
  ctx.fill();

  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + (x * 0.01);
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#2f8c4f' : '#3ea55d';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(14 * scale, -7 * scale, 26 * scale, 0);
    ctx.quadraticCurveTo(14 * scale, 7 * scale, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#5c4028';
  ctx.beginPath();
  ctx.arc(0, 0, 4 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPineTree(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.arc(x + 6, y + 7, r * 0.95, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e4d38';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#29684b';
  ctx.beginPath();
  ctx.arc(x - r * 0.14, y - r * 0.14, r * 0.68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#388760';
  ctx.beginPath();
  ctx.arc(x - r * 0.22, y - r * 0.22, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
}

function addBuilding(ctx, x, y, w, h, color, trim = null, neon = null, elev = 12) {
  buildings.push({ x, y, w, h, color, trim, neon });

  // Soft directional drop shadow
  ctx.fillStyle = 'rgba(6, 10, 18, 0.36)';
  roundRect(ctx, x + elev, y + elev * 1.15, w, h, 6);
  ctx.fill();

  // Main rooftop
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();

  // Subtle roof inset
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  roundRect(ctx, x + 7, y + 7, Math.max(4, w - 14), Math.max(4, h - 14), 3);
  ctx.fill();

  // Roof details (AC units / skylight)
  if (w > 60 && h > 50) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 14, y + 14, 18, 12);
    ctx.fillRect(x + 38, y + 16, 12, 10);
  }

  // Border trim
  if (trim) {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.5;
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 5);
    ctx.stroke();
  }

  if (neon) {
    neonStrips.push({ x, y, w, h, color: neon });
  }
}

function drawRoadSegment(ctx, x1, y1, x2, y2, width, color = '#2b303a', dashColor = '#f4d36a') {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Sidewalk / shoulder
  ctx.strokeStyle = '#6f7785';
  ctx.lineWidth = width + 18;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Asphalt
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Center dashed line
  if (dashColor) {
    ctx.strokeStyle = dashColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 22]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDirtPath(ctx, points, width = 56) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = '#5e4b36';
  ctx.lineWidth = width + 10;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.stroke();

  ctx.strokeStyle = '#8e7352';
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,235,200,0.18)';
  ctx.lineWidth = width * 0.45;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.stroke();
  ctx.restore();
}

// Create and pre-render the entire 4800x4800 world
const worldCanvas = document.createElement('canvas');
worldCanvas.width = WORLD_SIZE;
worldCanvas.height = WORLD_SIZE;
const wctx = worldCanvas.getContext('2d');

const minimapCanvas = document.createElement('canvas');
minimapCanvas.width = MINIMAP_SIZE;
minimapCanvas.height = MINIMAP_SIZE;
const mctx = minimapCanvas.getContext('2d');

function buildWorld() {
  const ctx = wctx;

  // 1. Deep ocean background
  ctx.fillStyle = '#0c3e59';
  ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

  // Subtle ocean wave bands
  ctx.strokeStyle = 'rgba(84, 210, 232, 0.08)';
  ctx.lineWidth = 3;
  for (let y = 40; y < WORLD_SIZE; y += 90) {
    ctx.beginPath();
    for (let x = 0; x <= WORLD_SIZE; x += 120) {
      const wy = y + Math.sin(x * 0.008 + y * 0.02) * 14;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  // 2. Shallow turquoise water shelf around mainland
  ctx.fillStyle = '#1888a4';
  ctx.beginPath();
  ctx.moveTo(310, 0);
  ctx.lineTo(4260, 0);
  for (let y = 0; y <= 3620; y += 120) {
    ctx.lineTo(4210 + Math.sin(y * 0.0028) * 55, y);
  }
  for (let x = 4200; x >= 310; x -= 120) {
    ctx.lineTo(x, 3580 + Math.sin(x * 0.0022) * 45);
  }
  ctx.closePath();
  ctx.fill();

  // 3. Mainland landmass
  ctx.fillStyle = '#5c7c48'; // Base grass/land
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(4110, 0);
  for (let y = 0; y <= 3490; y += 80) {
    ctx.lineTo(4110 + Math.sin(y * 0.0028) * 55, y);
  }
  for (let x = 4110; x >= 0; x -= 80) {
    ctx.lineTo(x, 3490 + Math.sin(x * 0.0022) * 45);
  }
  ctx.closePath();
  ctx.fill();

  // West ocean cutout for Port Gellhorn
  ctx.fillStyle = '#1888a4';
  ctx.beginPath();
  ctx.moveTo(0, 1140);
  for (let y = 1140; y <= 3480; y += 90) {
    ctx.lineTo(490 + Math.sin(y * 0.0032) * 35, y);
  }
  ctx.lineTo(0, 3480);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#0c3e59';
  ctx.beginPath();
  ctx.moveTo(0, 1180);
  for (let y = 1180; y <= 3420; y += 90) {
    ctx.lineTo(400 + Math.sin(y * 0.0032) * 35, y);
  }
  ctx.lineTo(0, 3420);
  ctx.closePath();
  ctx.fill();

  // 4. Region Terrain Paints
  // Mount Kalaga (North)
  ctx.fillStyle = '#3b6246';
  ctx.fillRect(0, 0, 4120, 1320);

  // Topographic elevation rings
  const peaks = [
    { x: 1480, y: 420, r: 440 },
    { x: 2660, y: 360, r: 380 },
    { x: 860, y: 740, r: 310 },
  ];
  for (const p of peaks) {
    for (let ring = 5; ring >= 1; ring--) {
      const rr = (p.r * ring) / 5;
      ctx.fillStyle = `rgba(${56 + (5 - ring) * 18}, ${92 + (5 - ring) * 14}, ${68 + (5 - ring) * 14}, 0.55)`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rr, rr * 0.72, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 245, 225, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Ambrosia farmland grids (Center)
  ctx.fillStyle = '#6f8746';
  ctx.fillRect(1560, 1280, 1440, 2200);
  const farmColors = ['#7c9448', '#a0934a', '#647f42', '#95843f'];
  for (let gx = 1650; gx < 2850; gx += 220) {
    for (let gy = 1480; gy < 3120; gy += 200) {
      // Skip around Lake Leonida
      if (Math.hypot(gx + 90 - LAKE_CENTER.x, gy + 80 - LAKE_CENTER.y) < 420) continue;
      ctx.fillStyle = farmColors[(gx + gy) % farmColors.length];
      ctx.fillRect(gx, gy, 190, 170);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      for (let ry = gy + 18; ry < gy + 165; ry += 18) {
        ctx.beginPath();
        ctx.moveTo(gx + 6, ry);
        ctx.lineTo(gx + 184, ry);
        ctx.stroke();
      }
    }
  }

  // Lake Leonida (Center of Ambrosia)
  ctx.fillStyle = '#b9a87a';
  ctx.beginPath();
  ctx.ellipse(LAKE_CENTER.x, LAKE_CENTER.y, LAKE_CENTER.rx + 26, LAKE_CENTER.ry + 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b6e8a';
  ctx.beginPath();
  ctx.ellipse(LAKE_CENTER.x, LAKE_CENTER.y, LAKE_CENTER.rx, LAKE_CENTER.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#248db0';
  ctx.beginPath();
  ctx.ellipse(LAKE_CENTER.x - 18, LAKE_CENTER.y - 14, LAKE_CENTER.rx * 0.72, LAKE_CENTER.ry * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  // Grassrivers Swamp (Southwest)
  ctx.fillStyle = '#475939';
  ctx.fillRect(420, 2480, 1520, 1020);
  // Murky water patches
  for (let i = 0; i < 24; i++) {
    const sx = 540 + rand() * 1280;
    const sy = 2580 + rand() * 820;
    const sr = 55 + rand() * 110;
    ctx.fillStyle = i % 2 === 0 ? '#2f4b42' : '#385746';
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr, sr * (0.55 + rand() * 0.3), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    // Sawgrass rim
    ctx.strokeStyle = 'rgba(142, 200, 91, 0.28)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Port Gellhorn concrete ground (West)
  ctx.fillStyle = '#5f6468';
  ctx.fillRect(460, 1280, 1140, 1200);
  // Piers jutting west
  for (const py of [1540, 1820, 2120]) {
    ctx.fillStyle = '#4d5259';
    ctx.fillRect(280, py, 260, 74);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(280, py, 260, 74);
  }

  // Vice City concrete & beach strip (East)
  ctx.fillStyle = '#434b59';
  ctx.fillRect(2980, 1180, 980, 2320);

  // Golden beach sand strip
  ctx.fillStyle = '#e7d0a0';
  ctx.beginPath();
  ctx.moveTo(3950, 1120);
  for (let y = 1120; y <= 3500; y += 80) {
    ctx.lineTo(4110 + Math.sin(y * 0.0028) * 55, y);
  }
  ctx.lineTo(3930, 3500);
  ctx.closePath();
  ctx.fill();

  // Shoreline foam
  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (let y = 1100; y <= 3500; y += 60) {
    const fx = 4118 + Math.sin(y * 0.0028) * 55;
    if (y === 1100) ctx.moveTo(fx, y);
    else ctx.lineTo(fx, y);
  }
  ctx.stroke();

  // 5. Leonida Keys Islands (South)
  for (const isl of KEY_ISLANDS) {
    // Shallow water halo
    ctx.fillStyle = '#26b6c9';
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx + 72, isl.ry + 58, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sand border
    ctx.fillStyle = '#edd7a9';
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx + 18, isl.ry + 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lush island interior
    ctx.fillStyle = '#4e914d';
    ctx.beginPath();
    ctx.ellipse(isl.x, isl.y, isl.rx - 14, isl.ry - 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Causeway Bridges
  for (const b of BRIDGES) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(b.x + 12, b.y + 12, b.w, b.h);
    ctx.fillStyle = '#9aa3b0';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    const horizontal = b.w > b.h;
    ctx.fillStyle = '#313742';
    if (horizontal) {
      ctx.fillRect(b.x, b.y + 10, b.w, b.h - 20);
      ctx.strokeStyle = '#ffd66b';
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 22]);
      ctx.beginPath();
      ctx.moveTo(b.x + 10, b.y + b.h / 2);
      ctx.lineTo(b.x + b.w - 10, b.y + b.h / 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillRect(b.x + 10, b.y, b.w - 20, b.h);
      ctx.strokeStyle = '#ffd66b';
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 22]);
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, b.y + 10);
      ctx.lineTo(b.x + b.w / 2, b.y + b.h - 10);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 7. Dirt Trails (Mount Kalaga & Grassrivers)
  drawDirtPath(ctx, [
    [1180, 1380],
    [1160, 1020],
    [1380, 680],
    [1920, 560],
    [2420, 520],
    [2960, 680],
    [3180, 1020],
    [3180, 1380],
  ], 64);

  drawDirtPath(ctx, [
    [1180, 2460],
    [980, 2760],
    [780, 3040],
    [1160, 3360],
    [1560, 3160],
    [1740, 2780],
    [1640, 2460],
  ], 58);

  // 8. Main Paved Road Network
  // Vice City neon grid
  const vcXs = [3180, 3490, 3820];
  const vcYs = [1540, 1980, 2460, 2880, 3260];
  for (const vx of vcXs) drawRoadSegment(ctx, vx, 1280, vx, 3420, 92, '#272c38', '#f5d268');
  for (const vy of vcYs) drawRoadSegment(ctx, 3020, vy, 3920, vy, 86, '#272c38', '#f5d268');

  // Mainland East-West Highways
  drawRoadSegment(ctx, 760, 1380, 3180, 1380, 96);
  drawRoadSegment(ctx, 760, 2460, 3180, 2460, 96);
  drawRoadSegment(ctx, 1170, 3260, 3580, 3260, 90);

  // Port Gellhorn coastal strip
  drawRoadSegment(ctx, 760, 1380, 760, 2460, 88);
  drawRoadSegment(ctx, 1180, 1380, 1180, 2460, 84);

  // North-South Connectors
  drawRoadSegment(ctx, 1180, 2460, 1170, 3260, 82);
  drawRoadSegment(ctx, 1680, 1380, 1680, 2460, 74);
  drawRoadSegment(ctx, 2740, 1380, 2740, 3260, 78);

  // Road across the Keys islands
  drawRoadSegment(ctx, 3580, 3920, 3580, 4008, 72);
  drawRoadSegment(ctx, 2780, 4008, 2980, 4008, 72);
  drawRoadSegment(ctx, 2580, 4110, 2780, 4008, 72);
  drawRoadSegment(ctx, 1780, 4112, 2150, 4112, 72);
  drawRoadSegment(ctx, 1170, 4128, 1340, 4128, 72);

  // 9. Vice City Streetlights along main avenues
  for (let y = 1480; y <= 3320; y += 220) {
    streetlights.push({ x: 3876, y, color: '#ff2ea6' });
    streetlights.push({ x: 3434, y, color: '#24e6ff' });
    streetlights.push({ x: 3124, y, color: '#ffae34' });
  }
  for (let x = 900; x <= 2900; x += 360) {
    streetlights.push({ x, y: 1320, color: '#ffae34' });
    streetlights.push({ x, y: 2400, color: '#ffae34' });
  }

  // 10. Buildings across regions (placed neatly inside blocks, never blocking roads)
  // Vice City art-deco & high-rise towers
  const vcColors = ['#2e2c48', '#27364a', '#3d2a47', '#263a47', '#352b4f'];
  const vcNeon = ['#ff2ea6', '#24e6ff', '#ffae34', '#ff64c8'];
  for (let r = 0; r < vcYs.length - 1; r++) {
    const by = vcYs[r] + 72;
    const bh = vcYs[r + 1] - vcYs[r] - 144;
    // Block between 3180 and 3490
    addBuilding(ctx, 3255, by, 160, Math.min(130, bh * 0.45), vcColors[r % vcColors.length], vcNeon[r % vcNeon.length], vcNeon[r % vcNeon.length], 18);
    if (bh > 220) {
      addBuilding(ctx, 3260, by + bh - 120, 155, 118, vcColors[(r + 2) % vcColors.length], vcNeon[(r + 1) % vcNeon.length], vcNeon[(r + 1) % vcNeon.length], 15);
    }
    // Beachfront block between 3490 and 3820
    addBuilding(ctx, 3560, by + 6, 180, Math.min(140, bh * 0.48), vcColors[(r + 1) % vcColors.length], vcNeon[(r + 2) % vcNeon.length], vcNeon[(r + 2) % vcNeon.length], 22);
    if (bh > 230) {
      addBuilding(ctx, 3570, by + bh - 124, 168, 120, '#362d4e', '#24e6ff', '#24e6ff', 16);
    }
  }

  // Port Gellhorn docks, motels, shipping containers
  addBuilding(ctx, 840, 1500, 240, 96, '#7a5e52', '#ffae34', '#ffae34', 10);
  addBuilding(ctx, 850, 1680, 110, 180, '#5a6169', null, null, 12);
  addBuilding(ctx, 995, 1700, 100, 150, '#4d5b66', null, null, 12);
  // Colorful shipping containers
  const contColors = ['#c9473a', '#2e7da6', '#d9982c', '#3d8759'];
  for (let i = 0; i < 6; i++) {
    const cx = 560 + (i % 2) * 76;
    const cy = 1540 + Math.floor(i / 2) * 160;
    addBuilding(ctx, cx, cy, 56, 110, contColors[i % contColors.length], 'rgba(255,255,255,0.2)', null, 6);
  }
  // Motel block south
  addBuilding(ctx, 840, 2040, 250, 88, '#6e5058', '#ff64a8', '#ff2ea6', 10);

  // Ambrosia Industrial Refinery & Farm Barns
  addBuilding(ctx, 2810, 1620, 150, 130, '#545b63', '#f7d154', null, 14);
  addBuilding(ctx, 2820, 1810, 130, 110, '#4a5259', null, null, 12);
  addBuilding(ctx, 2820, 2020, 120, 120, '#6a727a', '#ffae34', null, 14);
  addBuilding(ctx, 1820, 2640, 160, 100, '#78483c', null, null, 10);
  addBuilding(ctx, 2320, 2660, 180, 110, '#6b5344', null, null, 10);

  // Mount Kalaga Ranger Cabins
  addBuilding(ctx, 1640, 620, 96, 68, '#6e4e35', '#966c47', null, 9);
  addBuilding(ctx, 2560, 580, 104, 72, '#5c412d', '#876346', null, 9);

  // Leonida Keys beach villas
  addBuilding(ctx, 3440, 3830, 96, 68, '#d9cfc1', '#24e6ff', '#24e6ff', 8);
  addBuilding(ctx, 2660, 4120, 104, 70, '#c8d6d6', '#ff2ea6', '#ff2ea6', 8);
  addBuilding(ctx, 1870, 4210, 110, 64, '#dfd3c3', '#ffae34', null, 8);

  // 11. Vegetation: Palm trees & Pine forests
  // Vice City beachfront palms
  for (let y = 1220; y < 3420; y += 110) {
    drawPalmTree(ctx, 3965 + rand() * 55, y + rand() * 30, 0.9 + rand() * 0.35);
  }
  // Keys palms
  for (const isl of KEY_ISLANDS) {
    for (let i = 0; i < 12; i++) {
      const a = rand() * Math.PI * 2;
      const d = 0.48 + rand() * 0.34;
      const px = isl.x + Math.cos(a) * isl.rx * d;
      const py = isl.y + Math.sin(a) * isl.ry * d;
      drawPalmTree(ctx, px, py, 0.8 + rand() * 0.35);
    }
  }
  // Mount Kalaga dense pine forest
  for (let i = 0; i < 240; i++) {
    const tx = 140 + rand() * 3840;
    const ty = 120 + rand() * 1080;
    // Keep away from the dirt trail roughly
    if (ty > 500 && ty < 760 && tx > 1100 && tx < 3100) continue;
    drawPineTree(ctx, tx, ty, 20 + rand() * 16);
  }
  // Grassrivers sparse swamp trees
  for (let i = 0; i < 65; i++) {
    const tx = 520 + rand() * 1300;
    const ty = 2560 + rand() * 820;
    drawPineTree(ctx, tx, ty, 16 + rand() * 12);
  }

  // 12. Bake Minimap Base
  mctx.drawImage(worldCanvas, 0, 0, WORLD_SIZE, WORLD_SIZE, 0, 0, MINIMAP_SIZE, MINIMAP_SIZE);
}

buildWorld();

export function drawMap(ctx, cam) {
  const halfW = cam.viewW / (2 * cam.zoom);
  const halfH = cam.viewH / (2 * cam.zoom);
  const sx = Math.max(0, Math.floor(cam.x - halfW - 10));
  const sy = Math.max(0, Math.floor(cam.y - halfH - 10));
  const ex = Math.min(WORLD_SIZE, Math.ceil(cam.x + halfW + 10));
  const ey = Math.min(WORLD_SIZE, Math.ceil(cam.y + halfH + 10));
  const sw = ex - sx;
  const sh = ey - sy;
  if (sw > 0 && sh > 0) {
    ctx.drawImage(worldCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
  }
}

export function drawNightLights(ctx, cam, nightAlpha) {
  if (nightAlpha <= 0.04) return;
  const halfW = cam.viewW / (2 * cam.zoom) + 140;
  const halfH = cam.viewH / (2 * cam.zoom) + 140;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Streetlight pools
  for (let i = 0; i < streetlights.length; i++) {
    const l = streetlights[i];
    if (Math.abs(l.x - cam.x) > halfW || Math.abs(l.y - cam.y) > halfH) continue;
    const grad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 92);
    grad.addColorStop(0, l.color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = nightAlpha * 0.42;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 92, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vice City / motel neon rooftop glow
  ctx.lineWidth = 4;
  ctx.globalAlpha = nightAlpha * 0.65;
  for (let i = 0; i < neonStrips.length; i++) {
    const n = neonStrips[i];
    if (n.x + n.w < cam.x - halfW || n.x > cam.x + halfW || n.y + n.h < cam.y - halfH || n.y > cam.y + halfH) continue;
    ctx.strokeStyle = n.color;
    ctx.shadowColor = n.color;
    ctx.shadowBlur = 18;
    roundRect(ctx, n.x, n.y, n.w, n.h, 5);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawMinimapBase(ctx) {
  ctx.drawImage(minimapCanvas, 0, 0);
}
