import * as THREE from 'three';
import type { GraphicsQuality } from '../types/flight.ts';

function getQualityScale(quality: GraphicsQuality): number {
  if (quality === 'low') return 0.5;
  if (quality === 'high') return 2;
  return 1;
}

function clampTexSize(base: number, quality: GraphicsQuality, maxTexSize: number): number {
  const scaled = Math.round(base * getQualityScale(quality));
  return Math.max(64, Math.min(maxTexSize, scaled));
}

function createSeededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function applyTextureDefaults(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createRunwayTexture(
  labelA: string,
  labelB: string,
  lengthUnits: number,
  displacedStartRatio: number,
  displacedEndRatio: number,
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const width = clampTexSize(512, quality, maxTexSize);
  const height = clampTexSize(2048, quality, Math.min(4096, maxTexSize));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(labelA.charCodeAt(0) * 131 + labelB.charCodeAt(0));

  const baseW = 512;
  const baseH = 4096;
  ctx.save();
  ctx.scale(width / baseW, height / baseH);

  // Base asphalt with realistic aggregate noise
  ctx.fillStyle = '#1b1f27';
  ctx.fillRect(0, 0, baseW, baseH);

  const grainCount = quality === 'high' ? 42000 : quality === 'low' ? 9000 : 22000;
  for (let i = 0; i < grainCount; i++) {
    const x = rng() * baseW;
    const y = rng() * baseH;
    const v = 20 + Math.floor(rng() * 22);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    ctx.fillRect(x, y, quality === 'high' ? 1.2 : 2, quality === 'high' ? 1.8 : 3);
  }

  // Asphalt longitudinal paving seams
  ctx.strokeStyle = 'rgba(10, 12, 17, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 64; x < baseW; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, baseH);
    ctx.stroke();
  }

  // Runway blast shoulders
  ctx.fillStyle = '#282d36';
  ctx.fillRect(0, 0, 42, baseH);
  ctx.fillRect(baseW - 42, 0, 42, baseH);

  // Shoulder chevron markings
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
  ctx.lineWidth = 3;
  for (let y = 40; y < baseH - 40; y += 140) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(38, y + 26);
    ctx.moveTo(baseW - 8, y);
    ctx.lineTo(baseW - 38, y + 26);
    ctx.stroke();
  }

  // Side white edge lines
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(46, 20, 9, baseH - 40);
  ctx.fillRect(baseW - 55, 20, 9, baseH - 40);

  const startThreshY = Math.round(displacedStartRatio * baseH) + 45;
  const endThreshY = baseH - Math.round(displacedEndRatio * baseH) - 45;

  // Displaced threshold arrows
  if (displacedStartRatio > 0.02) {
    ctx.fillStyle = '#e2e8f0';
    for (let y = 90; y < startThreshY - 60; y += 110) {
      ctx.beginPath();
      ctx.moveTo(baseW / 2, y + 48);
      ctx.lineTo(baseW / 2 - 24, y + 12);
      ctx.lineTo(baseW / 2 - 8, y + 12);
      ctx.lineTo(baseW / 2 - 8, y - 22);
      ctx.lineTo(baseW / 2 + 8, y - 22);
      ctx.lineTo(baseW / 2 + 8, y + 12);
      ctx.lineTo(baseW / 2 + 24, y + 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46, startThreshY - 14, baseW - 92, 14);
  }

  if (displacedEndRatio > 0.02) {
    ctx.fillStyle = '#e2e8f0';
    for (let y = baseH - 90; y > endThreshY + 60; y -= 110) {
      ctx.beginPath();
      ctx.moveTo(baseW / 2, y - 48);
      ctx.lineTo(baseW / 2 - 24, y - 12);
      ctx.lineTo(baseW / 2 - 8, y - 12);
      ctx.lineTo(baseW / 2 - 8, y + 22);
      ctx.lineTo(baseW / 2 + 8, y + 22);
      ctx.lineTo(baseW / 2 + 8, y - 12);
      ctx.lineTo(baseW / 2 + 24, y - 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(46, endThreshY, baseW - 92, 14);
  }

  // Piano keys at thresholds
  const drawPianoKeys = (yTop: number) => {
    ctx.fillStyle = '#f8fafc';
    const keyCount = 10;
    const usableW = baseW - 128;
    const step = usableW / keyCount;
    for (let i = 0; i < keyCount; i++) {
      if (i === 4 || i === 5) continue;
      ctx.fillRect(64 + i * step + 4, yTop, step - 12, 90);
    }
  };

  drawPianoKeys(startThreshY + 12);
  drawPianoKeys(endThreshY - 102);

  // Runway designation numerals
  const drawDesignator = (text: string, yCenter: number, flip: boolean) => {
    ctx.save();
    ctx.translate(baseW / 2, yCenter);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 88px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  drawDesignator(labelA, startThreshY + 185, true);
  drawDesignator(labelB, endThreshY - 185, false);

  // Heavy touchdown rubber skid marks
  const drawSkidZone = (yStart: number, dir: number) => {
    const count = quality === 'high' ? 85 : 55;
    for (let i = 0; i < count; i++) {
      const offsetX = baseW / 2 + (rng() - 0.5) * 155;
      const y = yStart + dir * (190 + rng() * 580);
      const len = 70 + rng() * 160;
      ctx.fillStyle = `rgba(5, 7, 10, ${0.24 + rng() * 0.34})`;
      ctx.fillRect(offsetX, y, 3.5 + rng() * 4.5, len);
    }
  };
  drawSkidZone(startThreshY, 1);
  drawSkidZone(endThreshY, -1);

  // Touchdown zone bars + Aiming point blocks
  const drawTouchdownMarkers = (yAnchor: number, dir: number) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(baseW / 2 - 120, yAnchor + dir * 320, 42, 130);
    ctx.fillRect(baseW / 2 + 78, yAnchor + dir * 320, 42, 130);

    for (const d of [180, 490, 620, 750]) {
      const y = dir > 0 ? yAnchor + d : yAnchor - d - 70;
      ctx.fillRect(baseW / 2 - 115, y, 16, 70);
      ctx.fillRect(baseW / 2 - 88, y, 16, 70);
      ctx.fillRect(baseW / 2 + 72, y, 16, 70);
      ctx.fillRect(baseW / 2 + 99, y, 16, 70);
    }
  };
  drawTouchdownMarkers(startThreshY, 1);
  drawTouchdownMarkers(endThreshY, -1);

  // Centerline dashed white stripes
  ctx.fillStyle = '#f8fafc';
  const dashCount = Math.round(lengthUnits / 5.5);
  const dashStep = (endThreshY - 250 - (startThreshY + 250)) / dashCount;
  for (let y = startThreshY + 260; y < endThreshY - 260; y += dashStep) {
    ctx.fillRect(baseW / 2 - 6, y, 12, dashStep * 0.54);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true);
}

export function createApronTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(4207);

  ctx.save();
  ctx.scale(size / 512, size / 512);

  ctx.fillStyle = '#38414e';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete aggregate speckle in high quality
  if (quality === 'high') {
    for (let i = 0; i < 6000; i++) {
      const v = 48 + Math.floor(rng() * 24);
      ctx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 14})`;
      ctx.fillRect(rng() * 512, rng() * 512, 1.4, 1.4);
    }
  }

  // Concrete slab expansion joints
  ctx.strokeStyle = 'rgba(15, 20, 28, 0.5)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Realistic aircraft stand concrete weathering & tire marks
  for (let i = 0; i < 160; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const r = 10 + rng() * 28;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(15, 19, 25, 0.10)' : 'rgba(115, 128, 145, 0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted parking stand boxes: red safety boundary + white GSE staging
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 512 - 48, 512 - 48);

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, 82, 46);
  ctx.strokeRect(512 - 124, 42, 82, 46);

  // Yellow nosewheel lead-in line & aircraft stop bars
  ctx.fillStyle = '#eab308';
  ctx.fillRect(256 - 3, 0, 6, 512);
  for (const barY of [150, 195, 245]) {
    ctx.fillRect(256 - 26, barY, 52, 4);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 18, 18);
}

export function createTerrainTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(1024, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(8842);

  ctx.save();
  ctx.scale(size / 1024, size / 1024);

  // Castilian dry plateau base
  ctx.fillStyle = '#1b221e';
  ctx.fillRect(0, 0, 1024, 1024);

  // Agricultural parcels, dry olive groves & airfield grass medians
  const parcelCount = quality === 'high' ? 1100 : quality === 'low' ? 320 : 650;
  for (let i = 0; i < parcelCount; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const w = 14 + rng() * 78;
    const h = 14 + rng() * 78;
    const colors = [
      'rgba(34, 46, 34, 0.48)',
      'rgba(52, 56, 39, 0.36)',
      'rgba(24, 32, 29, 0.48)',
      'rgba(66, 61, 44, 0.3)',
      'rgba(28, 40, 32, 0.42)',
    ];
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y, w, h);

    // Agricultural furrow & terrace lines on larger parcels in medium/high
    if (quality !== 'low' && w > 42 && i % 3 === 0) {
      ctx.strokeStyle = 'rgba(20, 26, 20, 0.25)';
      ctx.lineWidth = 1;
      for (let fy = y + 4; fy < y + h - 3; fy += 5) {
        ctx.beginPath();
        ctx.moveTo(x + 2, fy);
        ctx.lineTo(x + w - 2, fy);
        ctx.stroke();
      }
    }
  }

  // Dry scrub mottling & micro earth/grass noise for close-up terrain sharpness
  const microCount = quality === 'high' ? 28000 : quality === 'medium' ? 8000 : 1800;
  for (let i = 0; i < microCount; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const r = quality === 'high' ? 0.9 + rng() * 2.1 : 1.5 + rng() * 2.5;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(58, 66, 46, 0.22)'
        : i % 3 === 1
          ? 'rgba(22, 29, 24, 0.28)'
          : 'rgba(84, 74, 54, 0.18)';
    ctx.fillRect(x, y, r, r);
  }

  // Subtle unpaved perimeter gravel paths & drainage ditches
  if (quality === 'high') {
    ctx.strokeStyle = 'rgba(78, 72, 58, 0.22)';
    ctx.lineWidth = 2;
    for (let p = 0; p < 18; p++) {
      const px = rng() * 1024;
      const py = rng() * 1024;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + (rng() - 0.5) * 140, py + (rng() - 0.5) * 140, px + (rng() - 0.5) * 240, py + (rng() - 0.5) * 240);
      ctx.stroke();
    }
  }

  // Subtle radar coordinate grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 1024; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  const repeat = quality === 'high' ? 36 : quality === 'low' ? 14 : 20;
  return applyTextureDefaults(tex, maxAnisotropy, true, repeat, repeat);
}

export function createTerrainMicroDetailTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(512, quality, Math.min(2048, maxTexSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(7319);

  // Neutral-warm base (~138) so multiplying by 1.82 in shader preserves macro luminance
  ctx.fillStyle = '#8b8d83';
  ctx.fillRect(0, 0, size, size);

  // Draw crisp seamless toroidal stones, soil clods, cracks & dry grass blades
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 44;
    const gShift = (rng() - 0.5) * 14;
    data[i] = Math.max(40, Math.min(235, 138 + n + 4));
    data[i + 1] = Math.max(40, Math.min(235, 141 + n + gShift));
    data[i + 2] = Math.max(35, Math.min(220, 126 + n - 4));
    data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  // Sharp dry grass tufts & limestone grit (wrapped across tile borders)
  const tuftCount = quality === 'high' ? 4200 : 1800;
  ctx.lineWidth = quality === 'high' ? 1.15 : 1.0;
  for (let i = 0; i < tuftCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const isGrass = i % 3 !== 0;
    const color = isGrass
      ? i % 2 === 0
        ? 'rgba(112, 134, 82, 0.55)'
        : 'rgba(166, 152, 98, 0.48)'
      : 'rgba(205, 198, 178, 0.52)';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px < -8 || px > size + 8 || py < -8 || py > size + 8) continue;
        if (isGrass) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + (rng() - 0.5) * 6, py - 2 - rng() * 5);
          ctx.moveTo(px, py);
          ctx.lineTo(px + (rng() - 0.5) * 7, py - 1 - rng() * 4);
          ctx.stroke();
        } else {
          const r = 1 + rng() * 2.2;
          ctx.fillRect(px, py, r, r);
        }
      }
    }
  }

  // Crisp soil desiccation fissures
  const crackCount = quality === 'high' ? 220 : 90;
  ctx.strokeStyle = 'rgba(54, 48, 38, 0.42)';
  ctx.lineWidth = 1;
  for (let i = 0; i < crackCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const dx1 = (rng() - 0.5) * 28;
    const dy1 = (rng() - 0.5) * 28;
    const dx2 = dx1 + (rng() - 0.5) * 24;
    const dy2 = dy1 + (rng() - 0.5) * 24;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx1, y + dy1);
    ctx.lineTo(x + dx2, y + dy2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createTerrainNormalTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(512, quality, Math.min(1024, maxTexSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(9911);

  // Tileable multi-frequency heightfield -> Sobel normal map
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      const macro =
        Math.sin(nx * 2 + Math.cos(ny * 3)) * 0.35 +
        Math.cos(ny * 4 - nx * 2) * 0.25 +
        Math.sin(nx * 9 + ny * 7) * 0.16;
      const micro = (rng() - 0.5) * 0.85;
      h[y * size + x] = macro + micro;
    }
  }

  // Stamp pebble & clump height bumps seamlessly
  const pebbleCount = quality === 'high' ? 2800 : 1200;
  for (let i = 0; i < pebbleCount; i++) {
    const cx = Math.floor(rng() * size);
    const cy = Math.floor(rng() * size);
    const rad = 1 + Math.floor(rng() * 3);
    const amp = (rng() > 0.35 ? 1 : -0.8) * (0.6 + rng() * 0.9);
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        const px = (cx + dx + size) % size;
        const py = (cy + dy + size) % size;
        h[py * size + px] += amp;
      }
    }
  }

  const img = ctx.createImageData(size, size);
  const out = img.data;
  const strength = quality === 'high' ? 2.4 : 1.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const dX = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dY = (h[yp * size + x] - h[ym * size + x]) * strength;
      const len = Math.hypot(dX, dY, 1.0);
      const nx = -dX / len;
      const ny = -dY / len;
      const nz = 1.0 / len;

      const idx = (y * size + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  const repeat = quality === 'high' ? 320 : 160;
  return applyTextureDefaults(tex, maxAnisotropy, false, repeat, repeat);
}

export function createAirfieldInfieldTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(1024, quality, Math.min(2048, maxTexSize));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(5527);

  ctx.save();
  ctx.scale(size / 1024, size / 1024);

  // Mediterranean Madrid-Barajas mowed airfield grass & dry gravel base
  ctx.fillStyle = '#253123';
  ctx.fillRect(0, 0, 1024, 1024);

  // Alternating maintenance mower lanes
  const laneW = 64;
  for (let x = 0; x < 1024; x += laneW) {
    ctx.fillStyle = (x / laneW) % 2 === 0 ? 'rgba(54, 72, 42, 0.34)' : 'rgba(28, 38, 25, 0.32)';
    ctx.fillRect(x, 0, laneW, 1024);
  }

  // Dry Spanish summer soil/gravel patches
  for (let i = 0; i < 420; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const w = 10 + rng() * 44;
    const h = 10 + rng() * 44;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(78, 74, 52, 0.24)' : 'rgba(42, 54, 34, 0.28)';
    ctx.fillRect(x, y, w, h);
  }

  // Sharp fine grass blades & limestone grit
  const bladeCount = quality === 'high' ? 42000 : quality === 'medium' ? 16000 : 4000;
  for (let i = 0; i < bladeCount; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(84, 106, 58, 0.38)'
        : i % 3 === 1
          ? 'rgba(132, 122, 82, 0.28)'
          : 'rgba(24, 34, 22, 0.42)';
    ctx.fillRect(x, y, 1.4, 2.6);
  }

  // Subtle airfield drainage lines
  ctx.strokeStyle = 'rgba(20, 26, 18, 0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 32; y < 1024; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  const repeat = quality === 'high' ? 28 : 16;
  return applyTextureDefaults(tex, maxAnisotropy, true, repeat, repeat);
}

export function createRoadTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const width = clampTexSize(128, quality, maxTexSize);
  const height = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(width / 128, height / 512);

  ctx.fillStyle = '#1d222b';
  ctx.fillRect(0, 0, 128, 512);

  // Highway shoulder lines
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(8, 0, 4, 512);
  ctx.fillRect(128 - 12, 0, 4, 512);

  // Center median barrier line
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(128 / 2 - 2, 0, 4, 512);

  // Dashed lane lines
  ctx.fillStyle = '#cbd5e1';
  for (let y = 0; y < 512; y += 44) {
    ctx.fillRect(128 * 0.28, y, 3, 22);
    ctx.fillRect(128 * 0.72, y, 3, 22);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createBambooWaveRoofTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const width = clampTexSize(512, quality, maxTexSize);
  const height = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(4048);

  ctx.save();
  ctx.scale(width / 512, height / 512);

  // Warm Spanish golden-ochre bamboo lath ceiling & zinc-titanium upper seam blend
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 0);
  baseGrad.addColorStop(0, '#c69353');
  baseGrad.addColorStop(0.5, '#d7a96d');
  baseGrad.addColorStop(1, '#c28d4d');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine bamboo slats with natural tone variation
  for (let y = 0; y < 512; y += 5) {
    const tone = (rng() - 0.5) * 18;
    ctx.fillStyle =
      y % 10 === 0
        ? `rgba(${92 + tone}, ${60 + tone * 0.6}, 24, 0.32)`
        : `rgba(${242 + tone * 0.5}, ${208 + tone * 0.5}, 152, 0.24)`;
    ctx.fillRect(0, y, 512, 2);
  }

  // White structural steel arch ribs & panel joints
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.fillRect(x, 0, 5, 512);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(x + 5, 0, 2, 512);
  }

  // Subtle standing-seam ridge highlights along wave crests
  ctx.fillStyle = 'rgba(255, 251, 235, 0.16)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 6);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 10, 3);
}

export function createTaxiwayTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const width = clampTexSize(256, quality, maxTexSize);
  const height = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(3319);

  ctx.save();
  ctx.scale(width / 256, height / 512);

  ctx.fillStyle = '#242b35';
  ctx.fillRect(0, 0, 256, 512);

  // Fine asphalt grain
  const grainCount = quality === 'high' ? 14000 : quality === 'low' ? 2800 : 6500;
  for (let i = 0; i < grainCount; i++) {
    const x = rng() * 256;
    const y = rng() * 512;
    const v = 30 + Math.floor(rng() * 18);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    ctx.fillRect(x, y, quality === 'high' ? 1.2 : 2, quality === 'high' ? 1.2 : 2);
  }

  // Worn central rubber tire path
  const tireGrad = ctx.createLinearGradient(256 * 0.2, 0, 256 * 0.8, 0);
  tireGrad.addColorStop(0, 'rgba(15, 19, 25, 0)');
  tireGrad.addColorStop(0.5, 'rgba(10, 14, 20, 0.34)');
  tireGrad.addColorStop(1, 'rgba(15, 19, 25, 0)');
  ctx.fillStyle = tireGrad;
  ctx.fillRect(256 * 0.2, 0, 256 * 0.6, 512);

  // Crisp double-yellow edge stripes + dark asphalt bevel
  ctx.fillStyle = 'rgba(15, 20, 28, 0.45)';
  ctx.fillRect(0, 0, 10, 512);
  ctx.fillRect(256 - 10, 0, 10, 512);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.52)';
  ctx.fillRect(11, 0, 3, 512);
  ctx.fillRect(16, 0, 3, 512);
  ctx.fillRect(256 - 14, 0, 3, 512);
  ctx.fillRect(256 - 19, 0, 3, 512);

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createTaxiwayCoreTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const width = clampTexSize(256, quality, maxTexSize);
  const height = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(3321);

  ctx.save();
  ctx.scale(width / 256, height / 512);

  ctx.fillStyle = '#242b35';
  ctx.fillRect(0, 0, 256, 512);

  const grainCount = quality === 'high' ? 14000 : quality === 'low' ? 2800 : 6500;
  for (let i = 0; i < grainCount; i++) {
    const x = rng() * 256;
    const y = rng() * 512;
    const v = 30 + Math.floor(rng() * 18);
    ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    ctx.fillRect(x, y, quality === 'high' ? 1.2 : 2, quality === 'high' ? 1.2 : 2);
  }

  // Worn central rubber tire path without yellow edge stripes (clean intersections)
  const tireGrad = ctx.createLinearGradient(256 * 0.18, 0, 256 * 0.82, 0);
  tireGrad.addColorStop(0, 'rgba(15, 19, 25, 0)');
  tireGrad.addColorStop(0.5, 'rgba(10, 14, 20, 0.34)');
  tireGrad.addColorStop(1, 'rgba(15, 19, 25, 0)');
  ctx.fillStyle = tireGrad;
  ctx.fillRect(256 * 0.18, 0, 256 * 0.64, 512);

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createFanBladeTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const S = clampTexSize(256, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(S / 256, S / 256);

  ctx.fillStyle = '#0b1019';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;
  // Wide-chord curved titanium fan blades
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const grad = ctx.createLinearGradient(0, -10, 0, -256 * 0.46);
    grad.addColorStop(0, '#475569');
    grad.addColorStop(0.5, '#94a3b8');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.quadraticCurveTo(10, -256 * 0.24, 5, -256 * 0.46);
    ctx.lineTo(-7, -256 * 0.46);
    ctx.quadraticCurveTo(-2, -256 * 0.24, -4, -18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Spinner hub + white spiral swirl
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 1.3);
  ctx.stroke();

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRadarRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 26, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface GateAtlasHandle {
  texture: THREE.CanvasTexture;
  cols: number;
  rows: number;
  getUVRect: (label: string) => { u0: number; u1: number; v0: number; v1: number } | null;
}

export function createGateNumberAtlasTexture(
  labels: string[],
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): GateAtlasHandle {
  const uniqueLabels = Array.from(new Set(labels.map((l) => l.trim()).filter(Boolean)));
  const cols = 22;
  const rows = Math.max(1, Math.ceil(uniqueLabels.length / cols));
  const width = clampTexSize(2048, quality, maxTexSize);
  const height = clampTexSize(2048, quality, maxTexSize);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const cellW = width / cols;
  const cellH = height / rows;
  const indexMap = new Map<string, number>();

  uniqueLabels.forEach((label, idx) => {
    indexMap.set(label, idx);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = col * cellW;
    const y = row * cellH;

    // Dark tarmac sign plate with high-contrast aviation yellow border
    const padX = cellW * 0.08;
    const padY = cellH * 0.14;
    const bw = cellW - padX * 2;
    const bh = cellH - padY * 2;

    ctx.fillStyle = '#0b1220';
    ctx.beginPath();
    ctx.roundRect(x + padX, y + padY, bw, bh, Math.max(4, Math.round(cellW * 0.08)));
    ctx.fill();

    ctx.lineWidth = Math.max(2, width / 680);
    ctx.strokeStyle = '#facc15';
    ctx.stroke();

    // Crisp bold gate code
    const fontSize = label.length >= 4 ? Math.floor(bh * 0.48) : Math.floor(bh * 0.56);
    ctx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(label, x + cellW / 2, y + cellH / 2 + 1, bw * 0.88);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(16, maxAnisotropy);
  texture.needsUpdate = true;

  return {
    texture,
    cols,
    rows,
    getUVRect: (label: string) => {
      const idx = indexMap.get(label.trim());
      if (idx === undefined) return null;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const padU = 0.05 / cols;
      const padV = 0.05 / rows;
      return {
        u0: col / cols + padU,
        u1: (col + 1) / cols - padU,
        v0: 1 - (row + 1) / rows + padV,
        v1: 1 - row / rows - padV,
      };
    },
  };
}

export interface AirfieldSignSpec {
  id: string;
  text: string;
  kind: 'mandatory' | 'location' | 'direction';
}

export function createAirfieldSignsAtlasTexture(
  specs: AirfieldSignSpec[],
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): GateAtlasHandle {
  const cols = 4;
  const rows = Math.max(1, Math.ceil(specs.length / cols));
  const width = clampTexSize(1024, quality, maxTexSize);
  const height = clampTexSize(1024, quality, maxTexSize);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const cellW = width / cols;
  const cellH = height / rows;
  const indexMap = new Map<string, number>();

  specs.forEach((spec, idx) => {
    indexMap.set(spec.id, idx);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = col * cellW;
    const y = row * cellH;
    const padX = cellW * 0.04;
    const padY = cellH * 0.08;
    const bw = cellW - padX * 2;
    const bh = cellH - padY * 2;

    if (spec.kind === 'mandatory') {
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(x + padX, y + padY, bw, bh);
      ctx.lineWidth = Math.max(3, width / 260);
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(x + padX + 3, y + padY + 3, bw - 6, bh - 6);
      ctx.fillStyle = '#ffffff';
    } else if (spec.kind === 'location') {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(x + padX, y + padY, bw, bh);
      ctx.lineWidth = Math.max(3, width / 260);
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(x + padX + 3, y + padY + 3, bw - 6, bh - 6);
      ctx.fillStyle = '#facc15';
    } else {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(x + padX, y + padY, bw, bh);
      ctx.lineWidth = Math.max(3, width / 260);
      ctx.strokeStyle = '#090d16';
      ctx.strokeRect(x + padX + 3, y + padY + 3, bw - 6, bh - 6);
      ctx.fillStyle = '#090d16';
    }

    const fontSize = spec.text.length >= 6 ? Math.floor(bh * 0.44) : Math.floor(bh * 0.56);
    ctx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.text, x + cellW / 2, y + cellH / 2 + 1, bw * 0.88);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(16, maxAnisotropy);
  texture.needsUpdate = true;

  return {
    texture,
    cols,
    rows,
    getUVRect: (id: string) => {
      const idx = indexMap.get(id.trim());
      if (idx === undefined) return null;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const padU = 0.04 / cols;
      const padV = 0.08 / rows;
      return {
        u0: col / cols + padU,
        u1: (col + 1) / cols - padU,
        v0: 1 - (row + 1) / rows + padV,
        v1: 1 - row / rows - padV,
      };
    },
  };
}

export function createCorrugatedAluminumRoofTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createSeededRng(1230);

  ctx.save();
  ctx.scale(size / 512, size / 512);

  ctx.fillStyle = '#9aa6b5';
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 16) {
    const shade = Math.round((rng() - 0.5) * 14);
    ctx.fillStyle = `rgb(${152 + shade}, ${163 + shade}, ${178 + shade})`;
    ctx.fillRect(x, 0, 14, 512);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.28)';
    ctx.fillRect(x + 14, 0, 2, 512);
  }

  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(0, y, 512, 2);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.22)';
    ctx.fillRect(0, y + 2, 512, 2);
  }

  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = 'rgba(51, 65, 85, 0.08)';
    ctx.fillRect(rng() * 512, rng() * 512, 18 + rng() * 44, 10 + rng() * 28);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createTerminalCurtainWallTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(size / 512, size / 512);

  const glassGrad = ctx.createLinearGradient(0, 0, 0, 512);
  glassGrad.addColorStop(0, '#38bdf8');
  glassGrad.addColorStop(0.45, '#0284c7');
  glassGrad.addColorStop(0.5, '#0f172a');
  glassGrad.addColorStop(0.58, '#bae6fd');
  glassGrad.addColorStop(1, '#0369a1');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillRect(0, 236, 512, 42);
  ctx.fillRect(0, 488, 512, 24);

  ctx.fillStyle = 'rgba(254, 243, 199, 0.34)';
  ctx.fillRect(0, 42, 512, 18);
  ctx.fillRect(0, 294, 512, 18);

  ctx.fillStyle = '#334155';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 0, 3, 512);
  }
  ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 512, 2);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createParkingDeckTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const size = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(size / 512, size / 512);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 512);

  for (let level = 0; level < 5; level++) {
    const y = level * 102;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, y + 54, 512, 42);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, y + 90, 512, 6);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    ctx.fillRect(0, y + 18, 512, 8);
  }

  ctx.fillStyle = '#cbd5e1';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 12, 512);
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}

export function createTerminalSignAtlasTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): GateAtlasHandle {
  const entries = [
    { id: 'T4', title: 'T4', sub: 'ADOLFO SUÁREZ', accent: '#f59e0b' },
    { id: 'T4S', title: 'T4S', sub: 'SATÉLITE', accent: '#38bdf8' },
    { id: 'T1', title: 'T1', sub: 'INTERNACIONAL', accent: '#22c55e' },
    { id: 'T2', title: 'T2', sub: 'SCHENGEN', accent: '#38bdf8' },
    { id: 'T3', title: 'T3', sub: 'DIQUE NORTE', accent: '#a855f7' },
    { id: 'AENA', title: 'MADRID · BARAJAS', sub: 'LEMD / MAD', accent: '#22c55e' },
  ];
  const cols = 3;
  const rows = 2;
  const width = clampTexSize(1024, quality, maxTexSize);
  const height = clampTexSize(512, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const cellW = width / cols;
  const cellH = height / rows;
  const indexMap = new Map<string, number>();

  entries.forEach((entry, idx) => {
    indexMap.set(entry.id, idx);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = col * cellW;
    const y = row * cellH;
    const pad = 10;
    const bw = cellW - pad * 2;
    const bh = cellH - pad * 2;

    ctx.fillStyle = '#09111f';
    ctx.beginPath();
    ctx.roundRect(x + pad, y + pad, bw, bh, 12);
    ctx.fill();

    ctx.lineWidth = Math.max(3, width / 260);
    ctx.strokeStyle = entry.accent;
    ctx.stroke();

    ctx.fillStyle = entry.accent;
    ctx.fillRect(x + pad + 14, y + pad + 14, 14, bh - 28);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const titleSize = entry.title.length > 4 ? Math.floor(bh * 0.22) : Math.floor(bh * 0.44);
    ctx.font = `900 ${titleSize}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(entry.title, x + pad + 42, y + bh * 0.46, bw - 56);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 ${Math.floor(bh * 0.16)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(entry.sub, x + pad + 42, y + bh * 0.78, bw - 56);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(16, maxAnisotropy);
  texture.needsUpdate = true;

  return {
    texture,
    cols,
    rows,
    getUVRect: (id: string) => {
      const idx = indexMap.get(id.trim());
      if (idx === undefined) return null;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const padU = 0.02 / cols;
      const padV = 0.03 / rows;
      return {
        u0: col / cols + padU,
        u1: (col + 1) / cols - padU,
        v0: 1 - (row + 1) / rows + padV,
        v1: 1 - row / rows - padV,
      };
    },
  };
}

export function createHangarDoorTexture(
  maxAnisotropy: number,
  quality: GraphicsQuality = 'medium',
  maxTexSize = 8192,
): THREE.CanvasTexture {
  const width = clampTexSize(512, quality, maxTexSize);
  const height = clampTexSize(256, quality, maxTexSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(width / 512, height / 256);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 256);

  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 2, 24, 60, 224);
    for (let rx = x + 6; rx < x + 58; rx += 6) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillRect(rx, 26, 2, 220);
    }
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x + 8, 42, 48, 36);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.fillRect(x + 8, 42, 48, 36);
  }

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillStyle = '#0f172a';
  for (let x = -18; x < 512; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 14, 0);
    ctx.lineTo(x + 4, 18);
    ctx.lineTo(x - 10, 18);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  return applyTextureDefaults(tex, maxAnisotropy, true, 1, 1);
}




