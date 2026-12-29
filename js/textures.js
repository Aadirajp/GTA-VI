import * as THREE from 'three';

function setupRepeat(tex, rx = 1, ry = 1) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  return tex;
}

// 1. Wet dark asphalt with mirror-like specular puddles & crisp painted lane markings
export function createWetAsphaltTextures(lanes = 4) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const rc = document.createElement('canvas');
  rc.width = 512;
  rc.height = 512;
  const rctx = rc.getContext('2d');

  ctx.fillStyle = '#141720';
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#626262';
  rctx.fillRect(0, 0, 512, 512);

  // Fine asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 18 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Glossy wet rain puddles (very dark roughness = crisp reflections)
  for (let i = 0; i < 24; i++) {
    const px = Math.random() * 512;
    const py = Math.random() * 512;
    const rx = 28 + Math.random() * 76;
    const ry = 44 + Math.random() * 120;
    const g = rctx.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
    g.addColorStop(0, '#080808');
    g.addColorStop(0.7, '#1b1b1b');
    g.addColorStop(1, 'rgba(98,98,98,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();

    ctx.fillStyle = 'rgba(10, 14, 24, 0.42)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer edge stripes
  ctx.fillStyle = 'rgba(235, 242, 252, 0.88)';
  ctx.fillRect(14, 0, 7, 512);
  ctx.fillRect(491, 0, 7, 512);

  // Double amber center line
  ctx.fillStyle = 'rgba(255, 196, 70, 0.95)';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Lane dashes for 4-lane highway
  if (lanes >= 4) {
    ctx.fillStyle = 'rgba(225, 236, 250, 0.78)';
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

// 2. High-rise skyscraper facade with glowing emissive window grids
export function createSkyscraperTextures(seed = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 512;
  const ectx = ec.getContext('2d');

  const baseShades = ['#151a28', '#1b1829', '#122029', '#1d1c2e', '#162332'];
  ctx.fillStyle = baseShades[seed % baseShades.length];
  ctx.fillRect(0, 0, 256, 512);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  // Horizontal architectural louvers
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 512; y += 24) ctx.fillRect(0, y, 256, 2);

  const glowColors = ['#ffdca3', '#7de6ff', '#ffe9c2', '#ff6ec7', '#63d9ff', '#ffae52'];
  for (let row = 0; row < 20; row++) {
    const floorLitBias = 0.3 + ((row * 3 + seed * 7) % 5) * 0.1;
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
        ctx.fillStyle = '#0f1320';
        ctx.fillRect(wx, wy, 15, 13);
      }
    }
  }

  // Penthouse crown neon stripe
  const accent = glowColors[seed % glowColors.length];
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 6);
  ectx.fillStyle = accent;
  ectx.fillRect(0, 0, 256, 6);

  // Mid-height architectural glow band
  ctx.fillRect(0, 252, 256, 3);
  ectx.fillRect(0, 252, 256, 3);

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

  ctx.fillStyle = '#272022';
  ctx.fillRect(0, 0, 256, 256);

  const bw = 32;
  const bh = 16;
  for (let y = 0; y < 256; y += bh) {
    const off = ((y / bh) % 2) * (bw / 2);
    for (let x = -bw; x < 256; x += bw) {
      const shade = 72 + Math.floor(Math.random() * 32);
      ctx.fillStyle = `rgb(${shade + 24}, ${shade - 8}, ${shade - 16})`;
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
    ctx.fillStyle = Math.random() < 0.5 ? '#70563c' : '#4a3726';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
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
  ctx.fillStyle = '#203622';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 9 === 0 ? '#3f5d32' : i % 2 === 0 ? '#284228' : '#1b2e1c';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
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

  ctx.fillStyle = '#0a593b';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#eef7f1';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#f2faf5';
  ctx.font = 'bold 46px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 256, 78);

  ctx.font = 'bold 26px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#ffe07a';
  ctx.fillText(subText, 256, 124);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 7. Animated giant billboard / TV screens for Schenghen City (4 themes!)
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
      grad.addColorStop(0, '#0a0d24');
      grad.addColorStop(0.55, '#3b124d');
      grad.addColorStop(1, '#08324a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 20; i++) {
        const bh = 22 + Math.abs(Math.sin(time * 3.1 + i * 0.55)) * 78;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(36, 230, 255, 0.45)' : 'rgba(255, 46, 166, 0.45)';
        ctx.fillRect(16 + i * 24, h - 46 - bh, 16, bh);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 50px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCHENGHEN CITY', w / 2, 100);

      ctx.fillStyle = '#24e6ff';
      ctx.font = '700 22px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText('AIRSPACE DISTRICT  •  ALL LANES OPEN', w / 2, 142);

      ctx.fillStyle = '#ff2ea6';
      ctx.fillRect(0, h - 42, w, 42);
      ctx.fillStyle = '#fff5fc';
      ctx.font = 'bold 20px "Helvetica Neue", Arial, sans-serif';
      const msg = 'LIVE: RAIN ADVISORY  •  HELIPADS ACTIVE  •  BOOST RINGS ONLINE  •  SCHENGHEN TV    ';
      const scroll = (time * 95) % 820;
      ctx.textAlign = 'left';
      ctx.fillText(msg + msg, 12 - scroll, h - 14);
    } else if (theme === 'deluxo') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#120829');
      grad.addColorStop(0.65, '#ff2ea6');
      grad.addColorStop(1, '#ffae34');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const pulse = 54 + Math.sin(time * 2.2) * 5;
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.arc(w / 2, 134, pulse, 0, Math.PI * 2);
      ctx.fill();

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
    } else if (theme === 'radar') {
      ctx.fillStyle = '#06151c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(36, 230, 255, 0.25)';
      ctx.lineWidth = 2;
      for (let r = 30; r <= 120; r += 30) {
        ctx.beginPath();
        ctx.arc(140, 128, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Sweeping radar beam
      const a = time * 1.8;
      ctx.strokeStyle = '#24e6ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(140, 128);
      ctx.lineTo(140 + Math.cos(a) * 120, 128 + Math.sin(a) * 120);
      ctx.stroke();

      ctx.fillStyle = '#7effa6';
      ctx.font = '700 22px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('ATC RADAR // LIVE', 280, 62);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px monospace';
      ctx.fillText('ALT 0-500 FT', 280, 114);
      ctx.fillStyle = '#ffb838';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('WIND: 14 KT NE', 280, 156);
      ctx.fillStyle = '#ff2ea6';
      ctx.fillText('SKY RINGS: ACTIVE', 280, 194);
    } else {
      // Euro-Neon Club / Visualizer banner
      ctx.fillStyle = '#0b0818';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 32; i++) {
        const y = 128 + Math.sin(time * 4.2 + i * 0.45) * 68;
        ctx.fillStyle = i % 2 === 0 ? '#24e6ff' : '#ff2ea6';
        ctx.fillRect(i * 16 + 2, Math.min(y, 128), 10, Math.abs(y - 128) + 6);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EUROPA SKYLINE', w / 2, 54);
      ctx.fillStyle = '#ffae34';
      ctx.font = '700 20px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText('MIDNIGHT  FREQUENCY  104.8 FM', w / 2, 232);
    }

    // Subtle scanline overlay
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

  ctx.fillStyle = '#181c26';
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

// 9. Vertical cyberpunk neon street banner
export function createVerticalBannerTexture(text, colorA = '#ff2ea6', colorB = '#24e6ff') {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 384;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, colorA);
  g.addColorStop(1, colorB);
  ctx.fillStyle = '#0d1020';
  ctx.fillRect(0, 0, 96, 384);
  ctx.strokeStyle = g;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 88, 376);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = text.split('');
  const step = 320 / Math.max(1, chars.length);
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], 48, 46 + i * step);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
