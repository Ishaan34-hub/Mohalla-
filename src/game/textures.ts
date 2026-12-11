import * as THREE from 'three';

function createSeededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface ProceduralTextureSet {
  asphaltRoad: THREE.CanvasTexture;
  asphaltCross: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  paverWalk: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  indianSoilGrass: THREE.CanvasTexture;
  plasterCream: THREE.CanvasTexture;
  plasterOchre: THREE.CanvasTexture;
  plasterTerracotta: THREE.CanvasTexture;
  plasterMint: THREE.CanvasTexture;
  plasterSky: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  corrugatedTin: THREE.CanvasTexture;
  speedBreaker: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeAsphaltTextures(maxAniso: number, highRes: boolean) {
  const size = highRes ? 1024 : 512;
  const s = size / 512;
  const rand = createSeededRandom(101);

  // Straight road segment (lanes along V/Y, road width along U/X)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = size;
  roadCanvas.height = size;
  const rctx = roadCanvas.getContext('2d')!;

  const crossCanvas = document.createElement('canvas');
  crossCanvas.width = size;
  crossCanvas.height = size;
  const cctx = crossCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roctx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base dark weathered Indian bitumen asphalt
  rctx.fillStyle = '#2d3033';
  rctx.fillRect(0, 0, size, size);
  roctx.fillStyle = '#c8c8c8';
  roctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Tire wear tracks on left & right lanes
  const trackGrad = rctx.createLinearGradient(0, 0, size, 0);
  trackGrad.addColorStop(0, 'rgba(18,20,22,0.22)');
  trackGrad.addColorStop(0.18, 'rgba(15,17,19,0.38)');
  trackGrad.addColorStop(0.32, 'rgba(18,20,22,0.12)');
  trackGrad.addColorStop(0.5, 'rgba(25,27,29,0.0)');
  trackGrad.addColorStop(0.68, 'rgba(18,20,22,0.12)');
  trackGrad.addColorStop(0.82, 'rgba(15,17,19,0.38)');
  trackGrad.addColorStop(1, 'rgba(18,20,22,0.22)');
  rctx.fillStyle = trackGrad;
  rctx.fillRect(0, 0, size, size);

  // Fine stone aggregate & dust near edges
  const speckCount = highRes ? 34000 : 16000;
  for (let i = 0; i < speckCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 35 + Math.floor(rand() * 48);
    const sz = (rand() < 0.85 ? 1.5 : 2.5) * s;
    rctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    rctx.fillRect(x, y, sz, sz);

    const bv = 96 + Math.floor(rand() * 82);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Dusty sand/grit along road shoulders (authentic Indian roadside edges)
  const dustW = 56 * s;
  const leftDust = rctx.createLinearGradient(0, 0, dustW, 0);
  leftDust.addColorStop(0, 'rgba(138, 118, 92, 0.58)');
  leftDust.addColorStop(1, 'rgba(138, 118, 92, 0)');
  rctx.fillStyle = leftDust;
  rctx.fillRect(0, 0, dustW, size);

  const rightDust = rctx.createLinearGradient(size - dustW, 0, size, 0);
  rightDust.addColorStop(0, 'rgba(138, 118, 92, 0)');
  rightDust.addColorStop(1, 'rgba(138, 118, 92, 0.58)');
  rctx.fillStyle = rightDust;
  rctx.fillRect(size - dustW, 0, dustW, size);

  // Subtle asphalt cracks
  rctx.strokeStyle = 'rgba(14,15,16,0.55)';
  rctx.lineWidth = 1.4 * s;
  for (let c = 0; c < 6; c++) {
    rctx.beginPath();
    let cx = 70 * s + rand() * (size - 140 * s);
    let cy = rand() * size;
    rctx.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (rand() - 0.5) * 26 * s;
      cy += (14 + rand() * 18) * s;
      rctx.lineTo(cx, cy);
    }
    rctx.stroke();
  }

  // Copy clean base road to intersection canvas before adding lane stripes
  cctx.drawImage(roadCanvas, 0, 0);

  // Yellow shoulder lines & dashed white center line on straight road
  rctx.fillStyle = 'rgba(232, 185, 49, 0.85)';
  rctx.fillRect(22 * s, 0, 8 * s, size);
  rctx.fillRect(size - 30 * s, 0, 8 * s, size);

  rctx.fillStyle = 'rgba(238, 238, 232, 0.88)';
  for (let y = 18 * s; y < size; y += 96 * s) {
    rctx.fillRect(size / 2 - 5 * s, y, 10 * s, 52 * s);
  }

  // Roughness: tire tracks slightly smoother
  roctx.fillStyle = 'rgba(145,145,145,0.45)';
  roctx.fillRect(85 * s, 0, 55 * s, size);
  roctx.fillRect(size - 140 * s, 0, 55 * s, size);

  // Zebra stripes on cross intersection edges (subtle stop lines)
  cctx.fillStyle = 'rgba(232, 232, 224, 0.45)';
  for (let i = 48 * s; i < size - 48 * s; i += 36 * s) {
    cctx.fillRect(i, 10 * s, 18 * s, 24 * s);
    cctx.fillRect(i, size - 34 * s, 18 * s, 24 * s);
  }

  return {
    asphaltRoad: finalizeTexture(roadCanvas, true, maxAniso),
    asphaltCross: finalizeTexture(crossCanvas, true, maxAniso),
    asphaltRoughness: finalizeTexture(roughCanvas, false, maxAniso),
    asphaltBump: finalizeTexture(bumpCanvas, false, maxAniso),
  };
}

function makePaverTexture(maxAniso: number, highRes: boolean) {
  const size = highRes ? 1024 : 512;
  const s = size / 512;
  const rand = createSeededRandom(202);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  ctx.fillStyle = '#6f6b64';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#383838';
  bctx.fillRect(0, 0, size, size);

  const cols = 12;
  const rows = 16;
  const w = size / cols;
  const h = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const offset = (r % 2) * (w * 0.5);
      const x = ((c * w + offset) % size);
      const isTerracotta = (r + c) % 3 === 0;
      const jitter = Math.floor((rand() - 0.5) * 16);
      if (isTerracotta) {
        ctx.fillStyle = `rgb(${155 + jitter}, ${88 + jitter}, ${72 + jitter})`;
      } else {
        const g = 138 + jitter;
        ctx.fillStyle = `rgb(${g}, ${g - 3}, ${g - 7})`;
      }
      const pad = 2 * s;
      ctx.fillRect(x + pad, r * h + pad, w - pad * 2, h - pad * 2);
      bctx.fillStyle = '#cfcfcf';
      bctx.fillRect(x + pad, r * h + pad, w - pad * 2, h - pad * 2);
    }
  }

  // Subtle grime & dust speckles
  const dustCount = highRes ? 8000 : 4000;
  for (let i = 0; i < dustCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(40,35,30,0.14)' : 'rgba(215,205,190,0.12)';
    ctx.fillRect(x, y, 2 * s, 2 * s);
  }

  return {
    paverWalk: finalizeTexture(canvas, true, maxAniso, 1, 1),
    paverBump: finalizeTexture(bump, false, maxAniso, 1, 1),
  };
}

function makeSoilGrassTexture(maxAniso: number, highRes: boolean) {
  const size = highRes ? 1024 : 512;
  const s = size / 512;
  const rand = createSeededRandom(303);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c5a3e';
  ctx.fillRect(0, 0, size, size);

  // Soft grass patches
  for (let i = 0; i < 55; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = (28 + rand() * 55) * s;
    const grad = ctx.createRadialGradient(x, y, 4 * s, x, y, rad);
    grad.addColorStop(0, 'rgba(72, 102, 49, 0.72)');
    grad.addColorStop(1, 'rgba(72, 102, 49, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pebbles & dry grass blades
  const pebbleCount = highRes ? 18000 : 9000;
  for (let i = 0; i < pebbleCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      rand() < 0.45
        ? 'rgba(84, 118, 54, 0.55)'
        : rand() < 0.8
          ? 'rgba(130, 106, 72, 0.45)'
          : 'rgba(170, 152, 124, 0.35)';
    ctx.fillRect(x, y, 2 * s, 3 * s);
  }

  return finalizeTexture(canvas, true, maxAniso, 24, 24);
}

function makePlasterTexture(baseHex: string, seed: number, maxAniso: number) {
  const size = 512;
  const rand = createSeededRandom(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Stucco mottled grain
  for (let i = 0; i < 11000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,30,20,0.07)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Monsoon damp weathering near bottom edge
  const damp = ctx.createLinearGradient(0, size * 0.65, 0, size);
  damp.addColorStop(0, 'rgba(40, 38, 30, 0)');
  damp.addColorStop(1, 'rgba(42, 40, 32, 0.34)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, size * 0.65, size, size * 0.35);

  // Rain streaks from top cornice
  for (let s = 0; s < 18; s++) {
    const sx = rand() * size;
    const sh = 40 + rand() * 140;
    const sg = ctx.createLinearGradient(0, 0, 0, sh);
    sg.addColorStop(0, 'rgba(35,35,30,0.22)');
    sg.addColorStop(1, 'rgba(35,35,30,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, 0, 3 + rand() * 6, sh);
  }

  return finalizeTexture(canvas, true, maxAniso, 1, 1);
}

function makePlasterBump(maxAniso: number) {
  const size = 256;
  const rand = createSeededRandom(404);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6000; i++) {
    const v = 110 + Math.floor(rand() * 36);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  return finalizeTexture(canvas, false, maxAniso, 2, 2);
}

function makeBrickTextures(maxAniso: number, highRes: boolean) {
  const size = highRes ? 1024 : 512;
  const s = size / 512;
  const rand = createSeededRandom(505);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;

  ctx.fillStyle = '#a3998b';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#3c3c3c';
  bctx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + off;
      const y = r * bh;
      const red = 148 + Math.floor((rand() - 0.5) * 32);
      const grn = 68 + Math.floor((rand() - 0.5) * 18);
      const blu = 48 + Math.floor((rand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      const pad = 2 * s;
      ctx.fillRect(x + pad, y + pad, bw - pad * 2, bh - pad * 2);
      bctx.fillStyle = '#d4d4d4';
      bctx.fillRect(x + pad, y + pad, bw - pad * 2, bh - pad * 2);
    }
  }

  return {
    brickWall: finalizeTexture(canvas, true, maxAniso, 2, 2),
    brickBump: finalizeTexture(bump, false, maxAniso, 2, 2),
  };
}

function makeRoofAndTinTextures(maxAniso: number) {
  const size = 256;
  const rand = createSeededRandom(606);

  // Mangalore terracotta roof tiles
  const roof = document.createElement('canvas');
  roof.width = size;
  roof.height = size;
  const ctx = roof.getContext('2d')!;
  ctx.fillStyle = '#8b3e2b';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 32) {
    for (let x = 0; x < size; x += 24) {
      const j = Math.floor((rand() - 0.5) * 22);
      ctx.fillStyle = `rgb(${155 + j}, ${70 + j}, ${46 + j})`;
      ctx.fillRect(x + 1, y + 1, 22, 30);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, y + 28, 24, 3);
    }
  }

  // Corrugated blue/galvanized shop awning sheet
  const tin = document.createElement('canvas');
  tin.width = size;
  tin.height = size;
  const tctx = tin.getContext('2d')!;
  for (let x = 0; x < size; x += 16) {
    const g = tctx.createLinearGradient(x, 0, x + 16, 0);
    g.addColorStop(0, '#275982');
    g.addColorStop(0.5, '#4682b4');
    g.addColorStop(1, '#1e4668');
    tctx.fillStyle = g;
    tctx.fillRect(x, 0, 16, size);
  }
  for (let i = 0; i < 600; i++) {
    tctx.fillStyle = 'rgba(130,75,45,0.22)';
    tctx.fillRect(rand() * size, rand() * size, 3, 5);
  }

  // Speed breaker chevron
  const sb = document.createElement('canvas');
  sb.width = 256;
  sb.height = 64;
  const sctx = sb.getContext('2d')!;
  sctx.fillStyle = '#1e1e1e';
  sctx.fillRect(0, 0, 256, 64);
  sctx.fillStyle = '#f5b700';
  for (let x = 0; x < 256; x += 32) {
    sctx.fillRect(x, 0, 16, 64);
  }

  // Soft contact shadow
  const cs = document.createElement('canvas');
  cs.width = 128;
  cs.height = 128;
  const csctx = cs.getContext('2d')!;
  const rad = csctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  rad.addColorStop(0, 'rgba(0,0,0,0.58)');
  rad.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  csctx.fillStyle = rad;
  csctx.fillRect(0, 0, 128, 128);

  return {
    roofTile: finalizeTexture(roof, true, maxAniso, 2, 2),
    corrugatedTin: finalizeTexture(tin, true, maxAniso, 2, 1),
    speedBreaker: finalizeTexture(sb, true, maxAniso, 2, 1),
    contactShadow: finalizeTexture(cs, true, 1, 1, 1),
  };
}

export function createSignboardTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  textColor: string,
  borderColor: string,
  maxAniso = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.font = 'bold 40px "Chakra Petch", sans-serif';
  ctx.fillText(title, 256, 74, 460);

  ctx.fillStyle = borderColor;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 120, 460);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createPlateTexture(plateText: string, maxAniso = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, 28, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('IND', 4, 42);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(plateText, 142, 42);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextureSet(
  maxAnisotropy: number,
  highRes = true
): ProceduralTextureSet {
  const asphalt = makeAsphaltTextures(maxAnisotropy, highRes);
  const paver = makePaverTexture(maxAnisotropy, highRes);
  const indianSoilGrass = makeSoilGrassTexture(maxAnisotropy, highRes);
  const plasterCream = makePlasterTexture('#e6d7bd', 401, maxAnisotropy);
  const plasterOchre = makePlasterTexture('#e3b464', 402, maxAnisotropy);
  const plasterTerracotta = makePlasterTexture('#cf7d61', 403, maxAnisotropy);
  const plasterMint = makePlasterTexture('#a6c9b2', 405, maxAnisotropy);
  const plasterSky = makePlasterTexture('#9bbcd1', 406, maxAnisotropy);
  const plasterBump = makePlasterBump(maxAnisotropy);
  const brick = makeBrickTextures(maxAnisotropy, highRes);
  const roof = makeRoofAndTinTextures(maxAnisotropy);

  const all = [
    asphalt.asphaltRoad,
    asphalt.asphaltCross,
    asphalt.asphaltRoughness,
    asphalt.asphaltBump,
    paver.paverWalk,
    paver.paverBump,
    indianSoilGrass,
    plasterCream,
    plasterOchre,
    plasterTerracotta,
    plasterMint,
    plasterSky,
    plasterBump,
    brick.brickWall,
    brick.brickBump,
    roof.roofTile,
    roof.corrugatedTin,
    roof.speedBreaker,
    roof.contactShadow,
  ];

  return {
    ...asphalt,
    ...paver,
    indianSoilGrass,
    plasterCream,
    plasterOchre,
    plasterTerracotta,
    plasterMint,
    plasterSky,
    plasterBump,
    ...brick,
    ...roof,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
