import * as THREE from 'three';

function setupRepeat(tex, rx = 1, ry = 1) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  return tex;
}

// 1. Wet dark asphalt with subtle specular puddle reflections & lane markings
export function createWetAsphaltTextures(lanes = 4) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Roughness canvas (darker = shinier wet puddle)
  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 512;
  const rctx = rc.getContext('2d');

  ctx.fillStyle = '#181a22';
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#757575';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet puddle streaks (low roughness = glossy reflections)
  for (let i = 0; i < 18; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 28 + Math.random() * 68;
    const ry = 40 + Math.random() * 110;
    const g = rctx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    g.addColorStop(0, '#141414');
    g.addColorStop(1, 'rgba(117,117,117,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();

    ctx.fillStyle = 'rgba(12, 16, 26, 0.35)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Solid outer edge lines
  ctx.fillStyle = 'rgba(235, 240, 248, 0.85)';
  ctx.fillRect(14, 0, 7, 512);
  ctx.fillRect(491, 0, 7, 512);

  // Center double amber line
  ctx.fillStyle = 'rgba(255, 194, 72, 0.92)';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed lane dividers for 4-lane highway
  if (lanes >= 4) {
    ctx.fillStyle = 'rgba(230, 236, 246, 0.72)';
    for (let y = 16; y < 512; y += 96) {
      ctx.fillRect(130, y, 5, 48);
      ctx.fillRect(377, y, 5, 48);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rc);
  return {
    map: setupRepeat(map, 1, 1),
    roughnessMap: setupRepeat(roughnessMap, 1, 1),
  };
}

// 2. High-rise skyscraper facade with lit/unlit emissive window grids
export function createSkyscraperTextures(seed = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 512;
  const ectx = ec.getContext('2d');

  const baseShades = ['#1b202e', '#1f1d2b', '#17232c', '#222132'];
  ctx.fillStyle = baseShades[seed % baseShades.length];
  ctx.fillRect(0, 0, 256, 512);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  // Structural mullion bands
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 512; y += 24) ctx.fillRect(0, y, 256, 2);

  const glowColors = ['#ffdca3', '#a8e8ff', '#ffe9c2', '#ff8fd0', '#70e2ff'];
  for (let row = 0; row < 20; row++) {
    const floorLitBias = 0.28 + ((row * 3 + seed * 7) % 5) * 0.1;
    for (let col = 0; col < 10; col++) {
      const hash = Math.sin((row + 1) * 12.9898 + (col + 1) * 78.233 + seed * 43.1) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const wx = 10 + col * 24;
      const wy = 12 + row * 25;
      if (frac < floorLitBias) {
        const gCol = glowColors[(row + col + seed) % glowColors.length];
        ctx.fillStyle = gCol;
        ctx.fillRect(wx, wy, 15, 13);
        ectx.fillStyle = gCol;
        ectx.fillRect(wx, wy, 15, 13);
      } else {
        ctx.fillStyle = '#121622';
        ctx.fillRect(wx, wy, 15, 13);
      }
    }
  }

  // Penthouse accent band
  const accent = glowColors[seed % glowColors.length];
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 5);
  ectx.fillStyle = accent;
  ectx.fillRect(0, 0, 256, 5);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return {
    map: setupRepeat(map, 1, 1),
    emissiveMap: setupRepeat(emissiveMap, 1, 1),
  };
}

// 3. Brick alley wall texture
export function createBrickTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#2c2526';
  ctx.fillRect(0, 0, 256, 256);

  const bw = 32;
  const bh = 16;
  for (let y = 0; y < 256; y += bh) {
    const off = ((y / bh) % 2) * (bw / 2);
    for (let x = -bw; x < 256; x += bw) {
      const shade = 78 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${shade + 22}, ${shade - 10}, ${shade - 18})`;
      ctx.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return setupRepeat(tex, 3, 2);
}

// 4. Dirt mountain trail texture
export function createDirtTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 1 + Math.random() * 3;
    ctx.fillStyle = Math.random() < 0.5 ? '#70563c' : '#4a3726';
    ctx.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return setupRepeat(tex, 8, 8);
}

// 5. Grass / wildflower hillside texture
export function createGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#253b26';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = i % 9 === 0 ? '#3f5d32' : i % 2 === 0 ? '#2d472c' : '#1f3220';
    ctx.fillRect(x, y, 2, 3);
  }
  // Sparse tiny wildflowers
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#d8c27a' : '#c6a2c9';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return setupRepeat(tex, 18, 18);
}

// 6. Green overhead highway gantry sign texture
export function createHighwaySignTexture(topText, subText) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0c5f3f';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#eef7f1';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#f2faf5';
  ctx.font = 'bold 46px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 256, 78);

  ctx.font = 'bold 28px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#ffe07a';
  ctx.fillText(subText, 256, 124);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 7. Animated giant billboard / TV screen texture for Schenghen City
export function createAnimatedTV(theme = 'schenghen') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  function draw(time) {
    const w = 512;
    const h = 256;
    if (theme === 'schenghen') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0d1028');
      grad.addColorStop(0.55, '#3b124d');
      grad.addColorStop(1, '#09344a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Animated equalizer bars
      for (let i = 0; i < 20; i++) {
        const bh = 24 + Math.abs(Math.sin(time * 3.1 + i * 0.55)) * 74;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(36, 230, 255, 0.45)' : 'rgba(255, 46, 166, 0.45)';
        ctx.fillRect(16 + i * 24, h - 46 - bh, 16, bh);
      }

      // Main glowing title
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 52px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCHENGHEN CITY', w / 2, 102);

      ctx.fillStyle = '#24e6ff';
      ctx.font = '700 22px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText('SKYLINE DISTRICT  •  AIRSPACE OPEN', w / 2, 144);

      // Scrolling news ticker bar
      ctx.fillStyle = '#ff2ea6';
      ctx.fillRect(0, h - 42, w, 42);
      ctx.fillStyle = '#fff5fc';
      ctx.font = 'bold 20px "Helvetica Neue", Arial, sans-serif';
      const msg = 'LIVE: WET WEATHER ADVISORY  •  HOVER LANES CLEAR  •  WELCOME TO SCHENGHEN CITY    ';
      const scroll = ((time * 90) % 720);
      ctx.textAlign = 'left';
      ctx.fillText(msg + msg, 12 - scroll, h - 14);
    } else {
      // Synthwave / Neo-Tokyo cyber ad screen
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#120829');
      grad.addColorStop(0.65, '#ff2ea6');
      grad.addColorStop(1, '#ffae34');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Pulsing sun
      const pulse = 54 + Math.sin(time * 2.2) * 5;
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.arc(w / 2, 132, pulse, 0, Math.PI * 2);
      ctx.fill();

      // Horizon scanlines
      ctx.strokeStyle = 'rgba(18, 8, 41, 0.72)';
      ctx.lineWidth = 4;
      for (let y = 148; y < h; y += 14) {
        const off = (time * 18) % 14;
        ctx.beginPath();
        ctx.moveTo(0, y + off);
        ctx.lineTo(w, y + off);
        ctx.stroke();
      }

      ctx.fillStyle = '#090b18';
      ctx.font = '900 48px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DELUXO  GT', w / 2, 66);
    }

    // Subtle CRT scanline sheen
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

    tex.needsUpdate = true;
  }

  draw(0);
  return { texture: tex, draw };
}

// 8. Rooftop helipad texture
export function createHelipadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1b1f29';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#ffb838';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#24e6ff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f4f6fa';
  ctx.font = '900 116px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
