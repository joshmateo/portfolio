// Glitch: Halftone Matrix Skull + Signal-Slice Glitch Engine
// - Renders the Original Halftone Matrix Skull & Crossbones, Skull + Contours, Fluted Contours, or uploaded images
// - Pre-rasterizes razor-sharp Retina buffers + chromatic split channel layers when object params change
// - Performs zero-blur per-slice horizontal band displacement
// - Discrete Hz stutter clock + burst duty gating + true vector <clipPath> SVG export
// - Author-only repo persistence via local dev server

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const LAB_SLUG = 'glitch';
const SPECIMENS_URL = `/labs/${LAB_SLUG}/specimens.json`;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Precomputed Original Halftone Matrix Skull & Crossbones dot field (canonical 240x200 space, centered at 120,100)
const HALFTONE_SKULL_DOTS = (() => {
  const dots = [];
  const step = 7.5;
  for (let y = 26; y <= 174; y += step) {
    for (let x = 36; x <= 204; x += step) {
      const dx = (x - 120) / 51;
      const dy = (y - 77) / 47;
      const craniumD = Math.hypot(dx, dy);
      const inCranium = craniumD <= 1.0 && y <= 113;
      const cheekL = Math.hypot((x - 84) / 20, (y - 98) / 14) <= 1.0;
      const cheekR = Math.hypot((x - 156) / 20, (y - 98) / 14) <= 1.0;
      const inCheek = (cheekL || cheekR) && y <= 115;
      const inJaw = x >= 94 && x <= 146 && y >= 106 && y <= 142;
      const toothGap = y > 122 && (Math.abs(x - 107) < 2.2 || Math.abs(x - 120) < 2.2 || Math.abs(x - 133) < 2.2);

      const b1 = Math.abs((y - 144) - (x - 120) * 0.31) < 6.2 && x >= 44 && x <= 196;
      const b2 = Math.abs((y - 144) + (x - 120) * 0.31) < 6.2 && x >= 44 && x <= 196;
      const end1 = Math.hypot(x - 46, y - 121) < 9.5 || Math.hypot(x - 194, y - 167) < 9.5;
      const end2 = Math.hypot(x - 46, y - 167) < 9.5 || Math.hypot(x - 194, y - 121) < 9.5;
      const inBones = b1 || b2 || end1 || end2;

      const eL = Math.hypot(x - 98, y - 84) < 13.5;
      const eR = Math.hypot(x - 142, y - 84) < 13.5;
      const inEye = eL || eR;
      const eyeCoreL = Math.abs(x - 98) + Math.abs(y - 84) < 7.2;
      const eyeCoreR = Math.abs(x - 142) + Math.abs(y - 84) < 7.2;
      const inNose = Math.abs(x - 120) < (y - 94) * 0.48 && y >= 96 && y <= 111;

      if (eyeCoreL || eyeCoreR) {
        dots.push({ x, y, r: 2.8, op: 1, kind: 'eye' });
      } else if ((inCranium || inCheek || (inJaw && !toothGap)) && !inEye && !inNose) {
        const dist = Math.min(1, Math.hypot((x - 102) / 64, (y - 58) / 70));
        const rim = Math.max(0, Math.min(1, (craniumD - 0.72) / 0.28));
        const shade = Math.min(1, 0.22 + dist * 0.68 + rim * 0.28);
        dots.push({ x, y, r: 1.1 + shade * 2.1, op: 0.92, kind: 'skull' });
      } else if (inBones && !inCranium && !inJaw && !inCheek) {
        dots.push({ x, y, r: 1.5, op: 0.45, kind: 'bone' });
      }
    }
  }
  return dots;
})();

const PALETTES = {
  'float-light': {
    bg: '#f3f1ec',
    ink: '#131519',
    muted: 'rgba(19, 21, 25, 0.25)',
    accent: '#8b3d6c',
    chanA: '#b83276',
    chanB: '#0c7c72',
    grid: 'rgba(19, 21, 25, 0.075)',
    scan: 'rgba(19, 21, 25, 0.08)',
  },
  'float-dark': {
    bg: '#0c0d0f',
    ink: '#eef1f6',
    muted: 'rgba(238, 241, 246, 0.28)',
    accent: '#c472a2',
    chanA: '#e0589c',
    chanB: '#5ce6d8',
    grid: 'rgba(238, 241, 246, 0.065)',
    scan: 'rgba(0, 0, 0, 0.34)',
  },
  ink: {
    bg: '#0c0d0f',
    ink: '#eef1f6',
    muted: 'rgba(238, 241, 246, 0.28)',
    accent: '#c472a2',
    chanA: '#e0589c',
    chanB: '#5ce6d8',
    grid: 'rgba(238, 241, 246, 0.065)',
    scan: 'rgba(0, 0, 0, 0.34)',
  },
  paper: {
    bg: '#f3f1ec',
    ink: '#131519',
    muted: 'rgba(19, 21, 25, 0.25)',
    accent: '#8b3d6c',
    chanA: '#b83276',
    chanB: '#0c7c72',
    grid: 'rgba(19, 21, 25, 0.075)',
    scan: 'rgba(19, 21, 25, 0.08)',
  },
};

const isFloatPalette = (pal) => pal === 'float-light' || pal === 'float-dark';
const getSiteFloatPalette = () => (
  document.documentElement.getAttribute('data-theme') === 'paper' ? 'float-light' : 'float-dark'
);

const PRESETS = [
  {
    id: 'skull-rest-slice',
    label: 'Skull Rest Slice',
    badge: 'SKULL REST SLICE',
    state: {
      palette: 'float-dark',
      object: 'skull',
      objectScale: 1.05,
      strokeWeight: 1.5,
      objectAngle: 0,
      accentMix: 1.0,
      mode: 'bands',
      sliceCount: 18,
      bandDensity: 0.2,
      shearX: 0.45,
      driftY: 0.05,
      prismStretch: 0.1,
      centerFocus: 0.45,
      chromatic: 0.3,
      dropout: 0.0,
      stutterHz: 8.5,
      burstDuty: 0.42,
      jitter: 0.2,
      scanlines: 0.15,
      seed: 2048,
    },
  },
  {
    id: 'skull-rattle',
    label: 'Skull Rattle',
    badge: 'SKULL RATTLE BURST',
    state: {
      palette: 'float-dark',
      object: 'skull',
      objectScale: 1.1,
      strokeWeight: 1.6,
      objectAngle: -4,
      accentMix: 1.0,
      mode: 'bands',
      sliceCount: 26,
      bandDensity: 0.55,
      shearX: 0.95,
      driftY: 0.35,
      prismStretch: 0.25,
      centerFocus: 0.35,
      chromatic: 0.85,
      dropout: 0.1,
      stutterHz: 15.0,
      burstDuty: 0.78,
      jitter: 0.45,
      scanlines: 0.3,
      seed: 3104,
    },
  },
  {
    id: 'chromatic-tear',
    label: 'Chromatic Tear',
    badge: 'CHROMATIC RGB TEAR',
    state: {
      palette: 'float-dark',
      object: 'skull',
      objectScale: 1.12,
      strokeWeight: 1.7,
      objectAngle: 3,
      accentMix: 1.0,
      mode: 'bands',
      sliceCount: 38,
      bandDensity: 0.65,
      shearX: 1.25,
      driftY: 0.15,
      prismStretch: 0.35,
      centerFocus: 0.25,
      chromatic: 1.25,
      dropout: 0.15,
      stutterHz: 12.0,
      burstDuty: 0.85,
      jitter: 0.55,
      scanlines: 0.45,
      seed: 6290,
    },
  },
];

// Deterministic fast PRNG (Mulberry32)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(a, b, seed) {
  let h = (seed ^ Math.imul(a + 37, 0x27d4eb2d) ^ Math.imul(b + 101, 0x165667b1)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// Live Workbench State
const state = {
  ...PRESETS[0].state,
  activePreset: PRESETS[0].id,
  playing: !reducedMotion,
  pointerMode: 'off',
  showGrid: false,
  showGuides: false,
  stageSize: '4-3',
};

let uploadedImg = null;
let uploadedImgName = '';

// DOM Elements (refreshed on each mount for AJAX navigation)
let mainCanvas = null;
let canvasWrap = null;
let mainGrid = null;
let presetMount = null;
let presetBadgeEl = null;
let bigNumEl = null;
let flowDotEl = null;
let flowStatusEl = null;
let plateTitleEl = null;
let plateFormulaEl = null;
let objectCodeEl = null;
let statSlicesEl = null;
let statActiveEl = null;
let statShiftEl = null;
let statSeedEl = null;
let saveNameInput = null;
let saveFeedbackEl = null;
let specimenGridEl = null;
let mainCtx = null;
let labAbort = null;
let labRo = null;
let labIo = null;
let labThemeMo = null;
let mountGen = 0;
let mutationChain = Promise.resolve();

function enqueueMutation(task) {
  mutationChain = mutationChain.then(task, task);
  return mutationChain;
}

function queryDom() {
  mainCanvas = document.querySelector('[data-gl-canvas]');
  canvasWrap = document.querySelector('[data-canvas-wrap]');
  mainGrid = document.querySelector('[data-main-grid]');
  presetMount = document.querySelector('[data-preset-mount]');
  presetBadgeEl = document.querySelector('[data-preset-badge]');
  bigNumEl = document.querySelector('[data-gl-big-num]');
  flowDotEl = document.querySelector('[data-flow-dot]');
  flowStatusEl = document.querySelector('[data-flow-status]');
  plateTitleEl = document.querySelector('[data-plate-title]');
  plateFormulaEl = document.querySelector('[data-plate-formula]');
  objectCodeEl = document.querySelector('[data-object-code]');
  statSlicesEl = document.querySelector('[data-stat-slices]');
  statActiveEl = document.querySelector('[data-stat-active]');
  statShiftEl = document.querySelector('[data-stat-shift]');
  statSeedEl = document.querySelector('[data-stat-seed]');
  saveNameInput = document.querySelector('[data-save-name]');
  saveFeedbackEl = document.querySelector('[data-save-feedback]');
  specimenGridEl = document.querySelector('[data-specimen-grid]');
  mainCtx = mainCanvas ? mainCanvas.getContext('2d') : null;
}

// Pre-rendered crisp Retina offscreen subject buffers (main + chromatic channel A + chromatic channel B)
const srcCanvas = document.createElement('canvas');
const srcCtx = srcCanvas.getContext('2d');
const chanACanvas = document.createElement('canvas');
const chanACtx = chanACanvas.getContext('2d');
const chanBCanvas = document.createElement('canvas');
const chanBCtx = chanBCanvas.getContext('2d');
const workCanvas = document.createElement('canvas');
const workCtx = workCanvas.getContext('2d');

let cssW = 960;
let cssH = 720;
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let subjectDirty = true;
let isVisible = true;
let rafId = 0;
let flowTime = 0;
let lastFrameTs = 0;
let burstImpulse = 0;

const pointer = {
  active: false,
  x: 0.5,
  y: 0.5,
  vx: 0,
  vy: 0,
};

// Cached slice descriptors from most recent render (reused for exact WYSIWYG vector SVG export!)
let lastSlices = [];

// -------------------------------------------------------------------------
// 1. VECTOR SUBJECT RENDERING (Retina Offscreen Buffers)
// -------------------------------------------------------------------------
function drawContourRings(ctx, w, h, pal, modeColor, phase = 0, weight = 1.4) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const rings = 13;

  for (let i = 0; i < rings; i += 1) {
    const f = i / (rings - 1);
    const baseR = minDim * (0.11 + f * 0.33);
    ctx.save();
    ctx.translate(cx, cy + (f - 0.5) * minDim * 0.08);
    ctx.rotate((f - 0.5) * 0.38);
    ctx.beginPath();
    const steps = 96;
    for (let s = 0; s <= steps; s += 1) {
      const th = (s / steps) * TAU;
      const wave = 1
        + 0.16 * Math.cos(4 * th + f * 2.1 + phase)
        + 0.08 * Math.sin(7 * th - f * 1.7);
      const r = baseR * wave;
      const px = Math.cos(th) * r * 1.08;
      const py = Math.sin(th) * r * 0.88;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const isFocal = i === 5 || i === 9;
    if (modeColor) {
      ctx.strokeStyle = modeColor;
      ctx.globalAlpha = isFocal ? 0.9 : (0.22 + Math.sin(f * Math.PI) * 0.42);
    } else {
      ctx.strokeStyle = isFocal && state.accentMix > 0.15 ? pal.accent : pal.ink;
      ctx.globalAlpha = isFocal ? (0.55 + state.accentMix * 0.45) : (0.18 + Math.sin(f * Math.PI) * 0.45);
    }
    ctx.lineWidth = (isFocal ? weight * 1.35 : weight * 0.82);
    ctx.stroke();
    ctx.restore();
  }
}

function drawWireframeSkull(ctx, w, h, pal, modeColor) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const unitScale = (minDim * 0.78 * state.objectScale) / 200;
  const dotBoost = Math.max(0.55, Math.min(1.45, state.strokeWeight / 1.5));
  const fillMain = modeColor || pal.ink;
  const fillAccent = modeColor || (state.accentMix > 0.05 ? pal.accent : pal.ink);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.objectAngle * DEG);
  ctx.scale(unitScale, unitScale);
  ctx.translate(-120, -100);

  // 1. Crossbones dots (softened structural density)
  ctx.fillStyle = fillMain;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
    const d = HALFTONE_SKULL_DOTS[i];
    if (d.kind !== 'bone') continue;
    const r = d.r * dotBoost;
    ctx.moveTo(d.x + r, d.y);
    ctx.arc(d.x, d.y, r, 0, TAU);
  }
  ctx.fill();

  // 2. Cranium, cheekbones & jaw halftone matrix
  ctx.fillStyle = fillMain;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
    const d = HALFTONE_SKULL_DOTS[i];
    if (d.kind !== 'skull') continue;
    const r = d.r * dotBoost;
    ctx.moveTo(d.x + r, d.y);
    ctx.arc(d.x, d.y, r, 0, TAU);
  }
  ctx.fill();

  // 3. Eye-core accent dots
  if (state.accentMix > 0.02 || modeColor) {
    ctx.fillStyle = fillAccent;
    ctx.globalAlpha = modeColor ? 0.95 : Math.min(1, state.accentMix);
    ctx.beginPath();
    for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
      const d = HALFTONE_SKULL_DOTS[i];
      if (d.kind !== 'eye') continue;
      const r = d.r * dotBoost;
      ctx.moveTo(d.x + r, d.y);
      ctx.arc(d.x, d.y, r, 0, TAU);
    }
    ctx.fill();
  }

  ctx.restore();
}

function drawSwissReticle(ctx, w, h, pal, modeColor) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h) * 0.36 * state.objectScale;
  const lw = state.strokeWeight * (Math.min(w, h) / 640);
  const mainCol = modeColor || pal.ink;
  const accCol = modeColor || (state.accentMix > 0.1 ? pal.accent : pal.ink);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.objectAngle * DEG);

  // Outer Swiss bounding square + corner registration ticks
  ctx.strokeStyle = mainCol;
  ctx.lineWidth = lw * 1.1;
  ctx.strokeRect(-minDim, -minDim * 0.78, minDim * 2, minDim * 1.56);

  // Concentric calibration rings
  const radii = [0.22, 0.46, 0.68];
  for (let i = 0; i < radii.length; i += 1) {
    ctx.beginPath();
    ctx.arc(0, 0, minDim * radii[i], 0, TAU);
    ctx.strokeStyle = i === 1 ? accCol : mainCol;
    ctx.lineWidth = i === 1 ? lw * 1.4 : lw * 0.9;
    ctx.stroke();
  }

  // Orthogonal crosshairs + 24 radial ticks
  ctx.beginPath();
  ctx.moveTo(-minDim * 1.08, 0);
  ctx.lineTo(minDim * 1.08, 0);
  ctx.moveTo(0, -minDim * 0.88);
  ctx.lineTo(0, minDim * 0.88);
  ctx.strokeStyle = mainCol;
  ctx.lineWidth = lw * 0.85;
  ctx.stroke();

  for (let a = 0; a < 24; a += 1) {
    const th = (a / 24) * TAU;
    const r0 = minDim * 0.68;
    const r1 = minDim * (a % 6 === 0 ? 0.82 : 0.74);
    ctx.beginPath();
    ctx.moveTo(Math.cos(th) * r0, Math.sin(th) * r0);
    ctx.lineTo(Math.cos(th) * r1, Math.sin(th) * r1);
    ctx.stroke();
  }

  // Brutalist Specimen Typography
  ctx.fillStyle = mainCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${Math.round(minDim * 0.34)}px "IBM Plex Mono", monospace`;
  ctx.fillText('GL·02', 0, -minDim * 0.02);

  ctx.fillStyle = accCol;
  ctx.font = `500 ${Math.round(minDim * 0.11)}px "IBM Plex Mono", monospace`;
  ctx.fillText('SIGNAL SPECIMEN', 0, minDim * 0.56);

  ctx.restore();
}

function drawUploadedImage(ctx, w, h, modeColor = null) {
  if (!uploadedImg || !uploadedImg.naturalWidth || !uploadedImg.naturalHeight) return;
  const maxW = w * 0.72 * state.objectScale;
  const maxH = h * 0.72 * state.objectScale;
  const aspect = uploadedImg.naturalWidth / uploadedImg.naturalHeight;
  let drawW = maxW;
  let drawH = drawW / aspect;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(state.objectAngle * DEG);
  ctx.drawImage(uploadedImg, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  if (modeColor) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = modeColor;
    ctx.fillRect(-drawW * 0.55, -drawH * 0.55, drawW * 1.1, drawH * 1.1);
  }
  ctx.restore();
}

function drawSubjectToContext(ctx, w, h, pal, modeColor = null) {
  ctx.clearRect(0, 0, w, h);
  if (state.object === 'custom-image' && uploadedImg) {
    drawUploadedImage(ctx, w, h, modeColor);
  } else if (state.object === 'skull') {
    drawWireframeSkull(ctx, w, h, pal, modeColor);
  } else if (state.object === 'skull-contours') {
    drawContourRings(ctx, w, h, pal, modeColor, 0.35, state.strokeWeight * (Math.min(w, h) / 640));
    drawWireframeSkull(ctx, w, h, pal, modeColor);
  } else {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(state.objectAngle * DEG);
    ctx.scale(state.objectScale, state.objectScale);
    ctx.translate(-w * 0.5, -h * 0.5);
    drawContourRings(ctx, w, h, pal, modeColor, 0.8, state.strokeWeight * 1.1 * (Math.min(w, h) / 640));
    ctx.restore();
  }
}

function ensureSubjectBuffers() {
  const pw = Math.max(1, Math.round(cssW * dpr));
  const ph = Math.max(1, Math.round(cssH * dpr));
  if (srcCanvas.width !== pw || srcCanvas.height !== ph) {
    srcCanvas.width = pw;
    srcCanvas.height = ph;
    chanACanvas.width = pw;
    chanACanvas.height = ph;
    chanBCanvas.width = pw;
    chanBCanvas.height = ph;
    workCanvas.width = pw;
    workCanvas.height = ph;
    subjectDirty = true;
  }
  if (!subjectDirty) return;

  const pal = PALETTES[state.palette] || PALETTES[getSiteFloatPalette()];
  drawSubjectToContext(srcCtx, pw, ph, pal, null);
  drawSubjectToContext(chanACtx, pw, ph, pal, pal.chanA);
  drawSubjectToContext(chanBCtx, pw, ph, pal, pal.chanB);
  subjectDirty = false;
}

// -------------------------------------------------------------------------
// 2. SLICE SOLVER & GLITCH COMPOSITOR
// -------------------------------------------------------------------------
function computeSlices(w, h, timeSec, pointerState, captureForExport = false) {
  const count = Math.max(3, Math.round(state.sliceCount));
  const stepHz = Math.max(1, state.stutterHz);
  const tickIndex = Math.floor(timeSec * stepHz);
  const cyclePhase = (timeSec * stepHz) % 1;

  // Burst envelope: combines periodic rest/burst duty gate with manual burstImpulse
  const burstCycle = ((timeSec * 0.85) % 1);
  const inDuty = state.burstDuty >= 0.98 || burstCycle < state.burstDuty;
  const gateEnv = Math.min(1.4, (inDuty ? 1 : 0) + burstImpulse);

  const slices = [];
  let activeCount = 0;
  let maxShiftPx = 0;

  const maxDxBase = w * 0.14 * state.shearX;
  const maxDyBase = h * 0.1 * state.driftY;

  if (state.mode === 'mosaic') {
    const cols = Math.max(3, Math.min(24, count));
    const rows = Math.max(3, Math.min(24, Math.round(count * (h / Math.max(1, w)))));
    const cellW = w / cols;
    const cellH = h / rows;

    for (let ry = 0; ry < rows; ry += 1) {
      for (let cx = 0; cx < cols; cx += 1) {
        const idx = ry * cols + cx;
        const nx = (cx + 0.5) / cols;
        const ny = (ry + 0.5) / rows;
        const distCenter = Math.hypot(nx - 0.5, ny - 0.5) * 1.414;
        const focusWeight = 1 - state.centerFocus * Math.min(1, distCenter * 1.15);

        const rAct = hash2(idx, tickIndex, state.seed);
        const rDx = hash2(idx + 19, tickIndex, state.seed + 7) * 2 - 1;
        const rDy = hash2(idx + 47, tickIndex, state.seed + 13) * 2 - 1;
        const rDrop = hash2(idx + 83, tickIndex, state.seed + 29);

        let ptrBoost = 0;
        let ptrDx = 0;
        let ptrDy = 0;
        let ptrScale = 1;
        if (pointerState.active && state.pointerMode !== 'off') {
          const pdx = nx - pointerState.x;
          const pdy = ny - pointerState.y;
          const pd = Math.hypot(pdx, pdy);
          if (pd < 0.28) {
            const fall = 1 - pd / 0.28;
            ptrBoost = fall;
            if (state.pointerMode === 'tear') {
              ptrDx = (rDx * 0.7 + pointerState.vx * 1.4) * w * 0.11 * fall;
              ptrDy = rDy * h * 0.05 * fall;
            } else if (state.pointerMode === 'prism') {
              ptrScale = 1 + 0.28 * fall;
              ptrDx = -pdx * w * 0.08 * fall;
            } else if (state.pointerMode === 'repel') {
              const inv = pd > 0.001 ? 1 / pd : 0;
              ptrDx = pdx * inv * w * 0.08 * fall;
              ptrDy = pdy * inv * h * 0.08 * fall;
            }
          }
        }

        const isActive = (gateEnv > 0.02 && rAct < state.bandDensity) || ptrBoost > 0.08;
        const dropped = isActive && state.dropout > 0.01 && rDrop < state.dropout * 0.65;
        let dx = 0;
        let dy = 0;
        let sxScale = 1;
        if (isActive) {
          const jit = state.jitter * (Math.sin(cyclePhase * TAU + idx) * 0.35);
          dx = (rDx + jit) * maxDxBase * focusWeight * gateEnv + ptrDx;
          dy = rDy * maxDyBase * focusWeight * gateEnv + ptrDy;
          sxScale = (1 + (rDx * 0.22 * state.prismStretch * gateEnv)) * ptrScale;
          activeCount += 1;
          const mag = Math.hypot(dx, dy);
          if (mag > maxShiftPx) maxShiftPx = mag;
        }

        if (captureForExport || isActive || state.chromatic > 0.01) {
          slices.push({
            x: cx * cellW,
            y: ry * cellH,
            w: cellW + 0.5,
            h: cellH + 0.5,
            dx,
            dy,
            scaleX: sxScale,
            scaleY: 1,
            active: isActive,
            dropped,
          });
        } else {
          slices.push({
            x: cx * cellW,
            y: ry * cellH,
            w: cellW + 0.5,
            h: cellH + 0.5,
            dx: 0,
            dy: 0,
            scaleX: 1,
            scaleY: 1,
            active: false,
            dropped: false,
          });
        }
      }
    }
    return { slices, activeCount, maxShiftPx, totalSlices: cols * rows };
  }

  const vertical = state.mode === 'fluted';
  const span = vertical ? w : h;
  const bandSize = span / count;

  for (let i = 0; i < count; i += 1) {
    const u = (i + 0.5) / count;
    const distFromCenter = Math.abs(u - 0.5) * 2;
    const focusWeight = 1 - state.centerFocus * Math.min(1, distFromCenter * 0.95);

    const rAct = hash2(i, tickIndex, state.seed);
    const rSigned = hash2(i + 31, tickIndex, state.seed + 11) * 2 - 1;
    const rOrtho = hash2(i + 67, tickIndex, state.seed + 23) * 2 - 1;
    const rDrop = hash2(i + 113, tickIndex, state.seed + 41);

    // Fluted columns also carry a smooth optical harmonic carrier wave
    const flutedWave = vertical
      ? Math.sin(u * TAU * 3 + timeSec * (state.playing ? 2.1 : 0))
      : 0;

    let ptrBoost = 0;
    let ptrDx = 0;
    let ptrDy = 0;
    let ptrStretch = 1;
    if (pointerState.active && state.pointerMode !== 'off') {
      const pu = vertical ? pointerState.x : pointerState.y;
      const distP = Math.abs(u - pu);
      if (distP < 0.22) {
        const fall = 1 - distP / 0.22;
        ptrBoost = fall;
        if (state.pointerMode === 'tear') {
          const dir = rSigned >= 0 ? 1 : -1;
          if (vertical) {
            ptrDy = (dir * 0.6 + pointerState.vy * 1.5) * h * 0.12 * fall;
            ptrDx = rOrtho * w * 0.03 * fall;
          } else {
            ptrDx = (dir * 0.6 + pointerState.vx * 1.5) * w * 0.14 * fall;
            ptrDy = rOrtho * h * 0.02 * fall;
          }
        } else if (state.pointerMode === 'prism') {
          ptrStretch = 1 + 0.34 * fall;
          if (vertical) ptrDy = Math.sin(fall * Math.PI) * h * 0.05;
          else ptrDx = Math.sin(fall * Math.PI) * w * 0.05;
        } else if (state.pointerMode === 'repel') {
          const sign = u >= pu ? 1 : -1;
          if (vertical) ptrDx = sign * w * 0.06 * fall;
          else ptrDy = sign * h * 0.06 * fall;
        }
      }
    }

    const isActive = (gateEnv > 0.02 && rAct < state.bandDensity) || ptrBoost > 0.06;
    const dropped = isActive && state.dropout > 0.01 && rDrop < state.dropout * 0.7;

    let dx = 0;
    let dy = 0;
    let scaleX = 1;
    let scaleY = 1;

    if (isActive) {
      const micro = state.jitter * Math.sin(timeSec * 37 + i * 3.7) * 0.28;
      if (vertical) {
        dx = (rOrtho * 0.45 + flutedWave * 0.35) * maxDxBase * focusWeight * gateEnv + ptrDx;
        dy = (rSigned + flutedWave * 0.55 + micro) * (maxDyBase + w * 0.04 * state.shearX) * focusWeight * gateEnv + ptrDy;
        scaleX = (1 + rOrtho * 0.28 * state.prismStretch * gateEnv) * ptrStretch;
      } else {
        dx = (rSigned + micro) * maxDxBase * focusWeight * gateEnv + ptrDx;
        dy = rOrtho * maxDyBase * 0.5 * focusWeight * gateEnv + ptrDy;
        scaleX = (1 + rSigned * 0.24 * state.prismStretch * gateEnv) * ptrStretch;
      }
      activeCount += 1;
      const mag = Math.hypot(dx, dy);
      if (mag > maxShiftPx) maxShiftPx = mag;
    }

    if (vertical) {
      slices.push({
        x: i * bandSize,
        y: 0,
        w: bandSize + 0.6,
        h,
        dx,
        dy,
        scaleX,
        scaleY,
        active: isActive,
        dropped,
      });
    } else {
      slices.push({
        x: 0,
        y: i * bandSize,
        w,
        h: bandSize + 0.6,
        dx,
        dy,
        scaleX,
        scaleY,
        active: isActive,
        dropped,
      });
    }
  }

  return { slices, activeCount, maxShiftPx, totalSlices: count };
}

function drawSlicedPass(targetCtx, sourceA, sourceB, sourceMain, slices, scaleDpr, rgbPx) {
  for (let i = 0; i < slices.length; i += 1) {
    const s = slices[i];
    if (s.dropped) continue;

    const sx = s.x * scaleDpr;
    const sy = s.y * scaleDpr;
    const sw = s.w * scaleDpr;
    const sh = s.h * scaleDpr;

    const dw = sw * s.scaleX;
    const dh = sh * s.scaleY;
    const baseDx = (s.x + s.dx) * scaleDpr - (dw - sw) * 0.5;
    const baseDy = (s.y + s.dy) * scaleDpr - (dh - sh) * 0.5;

    // Chromatic split channels on active or globally split bands
    const bandRgb = rgbPx * (s.active ? 1.0 : 0.22);
    if (bandRgb > 0.45) {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(sx, sy, sw, sh);
      targetCtx.clip();

      targetCtx.globalAlpha = s.active ? 0.82 : 0.42;
      targetCtx.drawImage(sourceA, sx, sy, sw, sh, baseDx - bandRgb, baseDy, dw, dh);
      targetCtx.drawImage(sourceB, sx, sy, sw, sh, baseDx + bandRgb, baseDy, dw, dh);
      targetCtx.globalAlpha = 1;
      targetCtx.drawImage(sourceMain, sx, sy, sw, sh, baseDx, baseDy, dw, dh);
      targetCtx.restore();
    } else {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(sx, sy, sw, sh);
      targetCtx.clip();
      targetCtx.drawImage(sourceMain, sx, sy, sw, sh, baseDx, baseDy, dw, dh);
      targetCtx.restore();
    }
  }
}

function renderStage(nowSec = flowTime) {
  if (!mainCtx || !mainCanvas) return;
  ensureSubjectBuffers();

  const pal = PALETTES[state.palette] || PALETTES[getSiteFloatPalette()];
  const isGlassPlate = isFloatPalette(state.palette);
  const pw = mainCanvas.width;
  const ph = mainCanvas.height;

  mainCtx.save();
  if (isGlassPlate) {
    mainCtx.clearRect(0, 0, pw, ph);
  } else {
    mainCtx.fillStyle = pal.bg;
    mainCtx.fillRect(0, 0, pw, ph);
  }

  // Optional 1U architectural calibration grid
  if (state.showGrid) {
    const step = Math.round(48 * dpr);
    mainCtx.strokeStyle = pal.grid;
    mainCtx.lineWidth = 1;
    mainCtx.beginPath();
    for (let x = step; x < pw; x += step) {
      mainCtx.moveTo(x + 0.5, 0);
      mainCtx.lineTo(x + 0.5, ph);
    }
    for (let y = step; y < ph; y += step) {
      mainCtx.moveTo(0, y + 0.5);
      mainCtx.lineTo(pw, y + 0.5);
    }
    mainCtx.stroke();
  }

  const result = computeSlices(cssW, cssH, nowSec, pointer, false);
  lastSlices = result.slices;
  const rgbPx = state.chromatic * 9.5 * dpr;

  if (state.mode === 'cross') {
    // Pass 1: Horizontal slice pass into workCanvas
    workCtx.clearRect(0, 0, pw, ph);
    drawSlicedPass(workCtx, chanACanvas, chanBCanvas, srcCanvas, result.slices, dpr, rgbPx);

    // Pass 2: Orthogonal vertical fluted shear pass onto mainCtx
    const colCount = Math.max(4, Math.round(state.sliceCount * 0.65));
    const colW = cssW / colCount;
    const stepHz = Math.max(1, state.stutterHz);
    const tickIndex = Math.floor(nowSec * stepHz) + 97;
    const burstCycle = ((nowSec * 0.85) % 1);
    const inDuty = state.burstDuty >= 0.98 || burstCycle < state.burstDuty;
    const gateEnv = Math.min(1.35, (inDuty ? 1 : 0) + burstImpulse);

    for (let c = 0; c < colCount; c += 1) {
      const rAct = hash2(c, tickIndex, state.seed + 503);
      const rDy = hash2(c + 17, tickIndex, state.seed + 617) * 2 - 1;
      const sx = c * colW * dpr;
      const sw = (colW + 0.6) * dpr;
      const dy = (gateEnv > 0.02 && rAct < state.bandDensity * 0.8)
        ? rDy * cssH * 0.055 * state.driftY * gateEnv * dpr
        : 0;
      mainCtx.drawImage(workCanvas, sx, 0, sw, ph, sx, dy, sw, ph);
    }
  } else {
    drawSlicedPass(mainCtx, chanACanvas, chanBCanvas, srcCanvas, result.slices, dpr, rgbPx);
  }

  // Micro-jitter horizontal signal hairlines during active bursts
  if (state.jitter > 0.04 && result.activeCount > 0) {
    const rng = mulberry32(state.seed + Math.floor(nowSec * Math.max(1, state.stutterHz)) * 131);
    const lineCount = Math.round(state.jitter * 10);
    for (let j = 0; j < lineCount; j += 1) {
      const ly = Math.floor(rng() * ph);
      const lx = Math.floor(rng() * pw * 0.7);
      const lw = Math.floor((0.08 + rng() * 0.28) * pw);
      mainCtx.fillStyle = j % 2 === 0 ? pal.chanA : pal.chanB;
      mainCtx.globalAlpha = 0.22 * state.jitter;
      mainCtx.fillRect(lx, ly, lw, Math.max(1, Math.round(dpr)));
    }
    mainCtx.globalAlpha = 1;
  }

  // CRT / Optical Raster Scanlines
  if (state.scanlines > 0.02) {
    const pitch = Math.max(3, Math.round(4 * dpr));
    mainCtx.fillStyle = pal.scan;
    mainCtx.globalAlpha = Math.min(0.85, state.scanlines * 0.8);
    for (let y = 0; y < ph; y += pitch) {
      mainCtx.fillRect(0, y, pw, Math.max(1, Math.round(dpr * 0.9)));
    }
    mainCtx.globalAlpha = 1;
  }

  // Optional Slice Boundary Guides
  if (state.showGuides) {
    mainCtx.strokeStyle = pal.accent;
    mainCtx.lineWidth = Math.max(1, dpr * 0.8);
    for (let i = 0; i < result.slices.length; i += 1) {
      const s = result.slices[i];
      mainCtx.globalAlpha = s.active ? 0.55 : 0.14;
      mainCtx.strokeRect(s.x * dpr + 0.5, s.y * dpr + 0.5, s.w * dpr, s.h * dpr);
    }
    mainCtx.globalAlpha = 1;
  }

  mainCtx.restore();

  // Telemetry readout update
  if (statSlicesEl) statSlicesEl.textContent = String(result.totalSlices);
  if (statActiveEl) statActiveEl.textContent = String(result.activeCount);
  if (statShiftEl) statShiftEl.textContent = `${result.maxShiftPx.toFixed(1)}px`;
  if (statSeedEl) statSeedEl.textContent = String(state.seed);
}

// -------------------------------------------------------------------------
// 3. THUMBNAIL RENDERER FOR SAVED & CURATED SPECIMEN CARDS
// -------------------------------------------------------------------------
function renderThumbnailCanvas(canvasEl, specState) {
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  const w = 360;
  const h = 270;
  canvasEl.width = w;
  canvasEl.height = h;

  const prev = { ...state };
  Object.assign(state, specState);

  const pal = PALETTES[state.palette] || PALETTES[getSiteFloatPalette()];
  const tMain = document.createElement('canvas');
  tMain.width = w;
  tMain.height = h;
  const tA = document.createElement('canvas');
  tA.width = w;
  tA.height = h;
  const tB = document.createElement('canvas');
  tB.width = w;
  tB.height = h;

  drawSubjectToContext(tMain.getContext('2d'), w, h, pal, null);
  drawSubjectToContext(tA.getContext('2d'), w, h, pal, pal.chanA);
  drawSubjectToContext(tB.getContext('2d'), w, h, pal, pal.chanB);

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);

  // Sample a deterministic active burst timestamp so thumbnail showcases the glitch cleanly
  const prevDuty = state.burstDuty;
  state.burstDuty = 1.0;
  const res = computeSlices(w, h, 1.37, { active: false, x: 0.5, y: 0.5, vx: 0, vy: 0 }, false);
  state.burstDuty = prevDuty;

  drawSlicedPass(ctx, tA, tB, tMain, res.slices, 1, state.chromatic * 6.5);

  if (state.scanlines > 0.04) {
    ctx.fillStyle = pal.scan;
    ctx.globalAlpha = Math.min(0.75, state.scanlines * 0.65);
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.globalAlpha = 1;
  }

  Object.assign(state, prev);
  subjectDirty = true;
}

// -------------------------------------------------------------------------
// 4. TRUE VECTOR <clipPath> SVG EXPORT
// -------------------------------------------------------------------------
function buildSubjectSvgGroup(w, h, pal, overrideColor = null) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const mainCol = overrideColor || pal.ink;
  const accCol = overrideColor || (state.accentMix > 0.05 ? pal.accent : pal.ink);
  const fillBg = overrideColor ? 'none' : pal.bg;
  const parts = [];

  if (state.object === 'custom-image' && uploadedImg && uploadedImg.naturalWidth && uploadedImg.naturalHeight) {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tCtx = tmp.getContext('2d');
    if (tCtx) {
      drawUploadedImage(tCtx, w, h, overrideColor || null);
      const dataUrl = tmp.toDataURL('image/png');
      parts.push(`<image href="${dataUrl}" x="0" y="0" width="${w}" height="${h}" />`);
    }
    return parts.join('');
  }

  if (state.object === 'skull-contours' || state.object === 'fluted-contours') {
    const rings = 13;
    const weight = state.strokeWeight * (minDim / 640);
    const phase = state.object === 'fluted-contours' ? 0.8 : 0.35;
    const wrapOpen = state.object === 'fluted-contours'
      ? `<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${state.objectAngle}) scale(${state.objectScale}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})">`
      : '<g>';
    parts.push(wrapOpen);
    for (let i = 0; i < rings; i += 1) {
      const f = i / (rings - 1);
      const baseR = minDim * (0.11 + f * 0.33);
      const ty = cy + (f - 0.5) * minDim * 0.08;
      const rotDeg = ((f - 0.5) * 0.38 * 180) / Math.PI;
      const pts = [];
      for (let s = 0; s <= 84; s += 1) {
        const th = (s / 84) * TAU;
        const wave = 1 + 0.16 * Math.cos(4 * th + f * 2.1 + phase) + 0.08 * Math.sin(7 * th - f * 1.7);
        const r = baseR * wave;
        pts.push(`${(Math.cos(th) * r * 1.08).toFixed(2)},${(Math.sin(th) * r * 0.88).toFixed(2)}`);
      }
      const isFocal = i === 5 || i === 9;
      const col = isFocal && !overrideColor && state.accentMix > 0.15 ? accCol : mainCol;
      const alpha = isFocal ? 0.9 : (0.22 + Math.sin(f * Math.PI) * 0.42);
      const sw = isFocal ? weight * 1.35 : weight * 0.82;
      parts.push(`<polygon points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-opacity="${alpha.toFixed(2)}" stroke-width="${sw.toFixed(2)}" transform="translate(${cx.toFixed(2)} ${ty.toFixed(2)}) rotate(${rotDeg.toFixed(2)})" />`);
    }
    parts.push('</g>');
  }

  if (state.object === 'skull' || state.object === 'skull-contours') {
    const unitScale = (minDim * 0.78 * state.objectScale) / 200;
    const dotBoost = Math.max(0.55, Math.min(1.45, state.strokeWeight / 1.5));
    const eyeOp = overrideColor ? '0.95' : Math.min(1, state.accentMix).toFixed(2);
    parts.push(`<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${state.objectAngle}) scale(${unitScale.toFixed(4)}) translate(-120 -100)">`);
    for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
      const d = HALFTONE_SKULL_DOTS[i];
      if (d.kind === 'eye' && !overrideColor && state.accentMix <= 0.02) continue;
      const col = d.kind === 'eye' ? accCol : mainCol;
      const op = d.kind === 'eye' ? eyeOp : d.op.toFixed(2);
      parts.push(`<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${(d.r * dotBoost).toFixed(2)}" fill="${col}" fill-opacity="${op}" />`);
    }
    parts.push('</g>');
  } else if (state.object === 'swiss-reticle') {
    const r = minDim * 0.36 * state.objectScale;
    const lw = state.strokeWeight * (minDim / 640);
    parts.push(`<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${state.objectAngle})">`);
    parts.push(`<rect x="${(-r).toFixed(2)}" y="${(-r * 0.78).toFixed(2)}" width="${(r * 2).toFixed(2)}" height="${(r * 1.56).toFixed(2)}" fill="none" stroke="${mainCol}" stroke-width="${(lw * 1.1).toFixed(2)}" />`);
    parts.push(`<circle cx="0" cy="0" r="${(r * 0.22).toFixed(2)}" fill="none" stroke="${mainCol}" stroke-width="${(lw * 0.9).toFixed(2)}" />`);
    parts.push(`<circle cx="0" cy="0" r="${(r * 0.46).toFixed(2)}" fill="none" stroke="${accCol}" stroke-width="${(lw * 1.4).toFixed(2)}" />`);
    parts.push(`<circle cx="0" cy="0" r="${(r * 0.68).toFixed(2)}" fill="none" stroke="${mainCol}" stroke-width="${(lw * 0.9).toFixed(2)}" />`);
    parts.push(`<line x1="${(-r * 1.08).toFixed(2)}" y1="0" x2="${(r * 1.08).toFixed(2)}" y2="0" stroke="${mainCol}" stroke-width="${(lw * 0.85).toFixed(2)}" />`);
    parts.push(`<line x1="0" y1="${(-r * 0.88).toFixed(2)}" x2="0" y2="${(r * 0.88).toFixed(2)}" stroke="${mainCol}" stroke-width="${(lw * 0.85).toFixed(2)}" />`);
    parts.push(`<text x="0" y="0" fill="${mainCol}" font-family="IBM Plex Mono, monospace" font-size="${Math.round(r * 0.34)}" font-weight="500" text-anchor="middle" dominant-baseline="central">GL·02</text>`);
    parts.push('</g>');
  }

  return parts.join('');
}

function exportSvgSnapshot(customState = null, filenameSlug = 'glitch-specimen') {
  const prev = { ...state };
  if (customState) Object.assign(state, customState);

  const w = 960;
  const h = 720;
  const pal = PALETTES[state.palette] || PALETTES[getSiteFloatPalette()];
  const prevDuty = state.burstDuty;
  if (customState) state.burstDuty = 1.0;
  const res = customState
    ? computeSlices(w, h, 1.37, { active: false, x: 0.5, y: 0.5, vx: 0, vy: 0 }, true)
    : computeSlices(w, h, flowTime, pointer, true);
  if (customState) state.burstDuty = prevDuty;

  const defs = [];
  defs.push(`<g id="subj-main">${buildSubjectSvgGroup(w, h, pal, null)}</g>`);
  if (state.chromatic > 0.01) {
    defs.push(`<g id="subj-a">${buildSubjectSvgGroup(w, h, pal, pal.chanA)}</g>`);
    defs.push(`<g id="subj-b">${buildSubjectSvgGroup(w, h, pal, pal.chanB)}</g>`);
  }

  const body = [`<rect width="${w}" height="${h}" fill="${pal.bg}" />`];
  const rgbShift = state.chromatic * 9.5;

  for (let i = 0; i < res.slices.length; i += 1) {
    const s = res.slices[i];
    if (s.dropped) continue;
    const clipId = `gl-clip-${i}`;
    defs.push(`<clipPath id="${clipId}"><rect x="${s.x.toFixed(2)}" y="${s.y.toFixed(2)}" width="${s.w.toFixed(2)}" height="${s.h.toFixed(2)}" /></clipPath>`);

    const cx = s.x + s.w * 0.5;
    const cy = s.y + s.h * 0.5;
    const tx = s.dx;
    const ty = s.dy;
    const xform = s.scaleX !== 1
      ? `translate(${(tx + cx * (1 - s.scaleX)).toFixed(2)} ${ty.toFixed(2)}) scale(${s.scaleX.toFixed(4)} 1)`
      : `translate(${tx.toFixed(2)} ${ty.toFixed(2)})`;

    body.push(`<g clip-path="url(#${clipId})">`);
    const bandRgb = rgbShift * (s.active ? 1 : 0.22);
    if (bandRgb > 0.45 && state.chromatic > 0.01) {
      const op = s.active ? '0.82' : '0.42';
      body.push(`<use href="#subj-a" opacity="${op}" transform="translate(${(-bandRgb).toFixed(2)} 0) ${xform}" />`);
      body.push(`<use href="#subj-b" opacity="${op}" transform="translate(${bandRgb.toFixed(2)} 0) ${xform}" />`);
    }
    body.push(`<use href="#subj-main" transform="${xform}" />`);
    body.push('</g>');
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n<defs>${defs.join('')}</defs>\n${body.join('\n')}\n</svg>`;

  if (customState) {
    Object.assign(state, prev);
    subjectDirty = true;
  }

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenameSlug}-${state.seed}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportPngSnapshot() {
  if (!mainCanvas) return;
  renderStage(flowTime);
  const url = mainCanvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `glitch-${state.object}-${state.seed}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// -------------------------------------------------------------------------
// 5. UI SYNC, PRESETS & SAVED SPECIMEN MATRIX
// -------------------------------------------------------------------------
const OBJECT_META = {
  skull: { label: 'WIREFRAME SKULL', code: 'SKULL' },
  'skull-contours': { label: 'SKULL + CONTOURS', code: 'HERO' },
  'fluted-contours': { label: 'FLUTED CONTOURS', code: 'PRISM' },
  'custom-image': { label: 'UPLOADED IMAGE', code: 'IMAGE' },
};

const MODE_META = {
  bands: 'HORIZ BANDS',
  fluted: 'FLUTED COLS',
  mosaic: 'MOSAIC SHARDS',
  cross: 'CROSS-SHEAR',
};

function formatReadout(key, val) {
  const num = Number(val);
  if (key === 'objectAngle') return `${num.toFixed(1)}°`;
  return num.toFixed(1);
}

function syncControlsFromState() {
  document.querySelectorAll('[data-param]').forEach((input) => {
    const key = input.getAttribute('data-param');
    if (key in state) {
      input.value = String(state[key]);
      const out = document.querySelector(`[data-out="${key}"]`);
      if (out) out.textContent = formatReadout(key, state[key]);
    }
  });

  document.querySelectorAll('[data-palette]').forEach((btn) => {
    const key = btn.getAttribute('data-palette');
    const active = key === 'float'
      ? isFloatPalette(state.palette)
      : key === state.palette;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-object]').forEach((btn) => {
    const active = btn.getAttribute('data-object') === state.object;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const uploadTrigger = document.querySelector('[data-action="upload-image"]');
  if (uploadTrigger) {
    const active = state.object === 'custom-image' && Boolean(uploadedImg);
    uploadTrigger.classList.toggle('is-active', active);
    uploadTrigger.setAttribute('aria-pressed', String(active));
    uploadTrigger.textContent = active && uploadedImgName
      ? `IMG · ${uploadedImgName.slice(0, 12)}`
      : '+ Upload Image';
  }

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    const active = btn.getAttribute('data-mode') === state.mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-preset-id]').forEach((btn) => {
    const active = btn.getAttribute('data-preset-id') === state.activePreset;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-pointer-mode]').forEach((btn) => {
    const active = btn.getAttribute('data-pointer-mode') === state.pointerMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-stage-size]').forEach((btn) => {
    const active = btn.getAttribute('data-stage-size') === state.stageSize;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  document.querySelectorAll('[data-flow-toggle]').forEach((btn) => {
    const isPlayBtn = btn.getAttribute('data-flow-toggle') === 'play';
    const active = isPlayBtn ? state.playing : !state.playing;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (flowStatusEl) flowStatusEl.textContent = state.playing ? 'ACTIVE' : 'PAUSED';
  if (flowDotEl) flowDotEl.style.opacity = state.playing ? '1' : '0.35';

  const objInfo = OBJECT_META[state.object] || OBJECT_META.skull;
  const modeLabel = MODE_META[state.mode] || 'HORIZ BANDS';
  if (objectCodeEl) objectCodeEl.textContent = objInfo.code;
  if (plateTitleEl) {
    plateTitleEl.textContent = `GLITCH · ${objInfo.label} · ${modeLabel} (${Math.round(state.sliceCount)})`;
  }

  const activePresetObj = PRESETS.find((p) => p.id === state.activePreset);
  if (presetBadgeEl) {
    presetBadgeEl.textContent = activePresetObj ? activePresetObj.badge : 'CUSTOM SIGNAL';
  }
  if (bigNumEl) bigNumEl.textContent = '02';

  if (plateFormulaEl) {
    if (state.mode === 'fluted') {
      plateFormulaEl.textContent = `col(x_k, ${state.stutterHz.toFixed(1)}Hz) = ${objInfo.code}(x_k * stretch, y + dy_k) + RGB(+-${state.chromatic.toFixed(1)})`;
    } else if (state.mode === 'mosaic') {
      plateFormulaEl.textContent = `cell(i, j, ${state.stutterHz.toFixed(1)}Hz) = ${objInfo.code}(x + dx_ij, y + dy_ij) * gate(${state.burstDuty.toFixed(1)})`;
    } else {
      plateFormulaEl.textContent = `slice(y_k, ${state.stutterHz.toFixed(1)}Hz) = ${objInfo.code}(x + dx_k * gate, y) + RGB(+-${state.chromatic.toFixed(1)})`;
    }
  }

  const pal = PALETTES[state.palette] || PALETTES[getSiteFloatPalette()];
  if (canvasWrap) {
    const isGlassPlate = isFloatPalette(state.palette);
    canvasWrap.dataset.glassPlate = state.palette === 'float-light'
      ? 'light'
      : state.palette === 'float-dark'
        ? 'dark'
        : 'solid';
    canvasWrap.style.background = isGlassPlate ? '' : pal.bg;
  }
}

function applyPresetById(presetId) {
  const found = PRESETS.find((p) => p.id === presetId);
  if (!found) return;
  Object.assign(state, found.state);
  // Always follow the active site theme's frosted glass plate polarity
  state.palette = getSiteFloatPalette();
  state.activePreset = found.id;
  subjectDirty = true;
  burstImpulse = 0.65;
  syncControlsFromState();
  requestRender();
}

let savedSpecimens = [];
let isAuthorMode = false;
let specimensLoaded = false;

async function detectAuthorMode() {
  const host = window.location.hostname;
  if (host !== '127.0.0.1' && host !== 'localhost') return false;
  try {
    const res = await fetch('/__lab-specimens/status', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.author);
  } catch {
    return false;
  }
}

async function fetchSavedSpecimens() {
  try {
    const res = await fetch(SPECIMENS_URL, { cache: 'no-store' });
    if (!res.ok) return { ok: false, list: [] };
    const parsed = await res.json();
    if (!Array.isArray(parsed)) return { ok: false, list: [] };
    return { ok: true, list: parsed };
  } catch {
    return { ok: false, list: [] };
  }
}

async function persistAuthorSpecimens(list) {
  try {
    const res = await fetch(`/__lab-specimens/${LAB_SLUG}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Labs-Author': '1',
      },
      body: JSON.stringify(list),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function snapshotCurrentState() {
  return {
    palette: state.palette,
    object: state.object,
    objectScale: state.objectScale,
    strokeWeight: state.strokeWeight,
    objectAngle: state.objectAngle,
    accentMix: state.accentMix,
    mode: state.mode,
    sliceCount: state.sliceCount,
    bandDensity: state.bandDensity,
    shearX: state.shearX,
    driftY: state.driftY,
    prismStretch: state.prismStretch,
    centerFocus: state.centerFocus,
    chromatic: state.chromatic,
    dropout: state.dropout,
    stutterHz: state.stutterHz,
    burstDuty: state.burstDuty,
    jitter: state.jitter,
    scanlines: state.scanlines,
    seed: state.seed,
  };
}

function renderSpecimenMatrix() {
  const band = document.querySelector('[data-gallery-band]');
  if (!specimenGridEl) return;

  if (savedSpecimens.length === 0) {
    if (band) band.hidden = true;
    specimenGridEl.replaceChildren();
    return;
  }
  if (band) band.hidden = false;

  const frag = document.createDocumentFragment();
  savedSpecimens.forEach((item, idx) => {
    const card = {
      id: item.id,
      num: `FIG. ${String(idx + 1).padStart(2, '0')}`,
      name: item.name,
      meta: item.meta || 'GLITCH STUDY',
      desc: item.desc || '',
      state: item.state,
    };

    const article = document.createElement('article');
    article.className = 'gl-specimen-card';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'gl-specimen-canvas-btn';
    previewBtn.setAttribute('aria-label', `Load ${card.name} in Glitch stage`);

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.className = 'gl-specimen-canvas';
    previewBtn.appendChild(thumbCanvas);

    const body = document.createElement('div');
    body.className = 'gl-specimen-body';

    const topRow = document.createElement('div');
    topRow.className = 'gl-specimen-top';

    const numSpan = document.createElement('span');
    numSpan.className = 'gl-specimen-num';
    numSpan.textContent = card.num;
    topRow.appendChild(numSpan);

    const metaSpan = document.createElement('span');
    metaSpan.className = 'gl-specimen-meta';
    metaSpan.textContent = card.meta;
    topRow.appendChild(metaSpan);

    const h3 = document.createElement('h3');
    h3.className = 'gl-specimen-name';
    h3.textContent = card.name;

    const desc = document.createElement('p');
    desc.className = 'gl-specimen-desc';
    desc.textContent = card.desc;

    const actions = document.createElement('div');
    actions.className = 'gl-specimen-actions';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'gl-btn';
    loadBtn.textContent = 'Load in Editor';

    const svgBtn = document.createElement('button');
    svgBtn.type = 'button';
    svgBtn.className = 'gl-btn';
    svgBtn.textContent = 'SVG ↗';

    const loadAction = () => {
      Object.assign(state, card.state);
      state.activePreset = '';
      subjectDirty = true;
      burstImpulse = 0.7;
      syncControlsFromState();
      requestRender();
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    };

    previewBtn.addEventListener('click', loadAction);
    loadBtn.addEventListener('click', loadAction);
    svgBtn.addEventListener('click', () => {
      const slug = card.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      exportSvgSnapshot(card.state, slug || 'glitch-specimen');
    });

    actions.appendChild(loadBtn);
    actions.appendChild(svgBtn);

    if (isAuthorMode) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'gl-btn';
      delBtn.style.flex = '0 0 auto';
      delBtn.setAttribute('aria-label', `Delete saved specimen ${card.name}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        const gen = mountGen;
        enqueueMutation(async () => {
          if (gen !== mountGen) return;
          const next = savedSpecimens.filter((x) => x.id !== card.id);
          const ok = await persistAuthorSpecimens(next);
          if (gen !== mountGen) return;
          if (ok) {
            savedSpecimens = next;
            renderSpecimenMatrix();
          } else if (saveFeedbackEl) {
            saveFeedbackEl.textContent = 'DELETE FAILED (LOCAL DEV SERVER REQUIRED)';
          }
        });
      });
      actions.appendChild(delBtn);
    }

    body.appendChild(topRow);
    body.appendChild(h3);
    body.appendChild(desc);
    body.appendChild(actions);

    article.appendChild(previewBtn);
    article.appendChild(body);
    frag.appendChild(article);

    renderThumbnailCanvas(thumbCanvas, card.state);
  });

  specimenGridEl.replaceChildren(frag);
}

function saveCurrentSpecimen() {
  if (!isAuthorMode || !specimensLoaded) {
    if (saveFeedbackEl) saveFeedbackEl.textContent = 'SPECIMENS FAILED TO LOAD (SAVE BLOCKED TO PROTECT REPO)';
    return;
  }
  if (state.object === 'custom-image') {
    if (saveFeedbackEl) saveFeedbackEl.textContent = 'UPLOADED IMAGES CANNOT BE SAVED TO REPO (USE EXPORT PNG / SVG)';
    return;
  }
  const gen = mountGen;
  const rawName = saveNameInput ? saveNameInput.value.trim() : '';
  const objInfo = OBJECT_META[state.object] || OBJECT_META.skull;
  const modeLabel = MODE_META[state.mode] || 'BANDS';
  const capturedMeta = `${modeLabel} · ${Math.round(state.sliceCount)}`;
  const capturedDesc = `${objInfo.label} at ${state.stutterHz.toFixed(1)} Hz stutter, shear ${state.shearX.toFixed(1)}, chromatic RGB ${state.chromatic.toFixed(1)}, seed ${state.seed}.`;
  const capturedState = snapshotCurrentState();

  enqueueMutation(async () => {
    if (gen !== mountGen) return;
    const fallbackName = `${objInfo.code} ${modeLabel} #${String(savedSpecimens.length + 1).padStart(2, '0')}`;
    const finalName = rawName || fallbackName;
    const entry = {
      id: `glitch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: finalName,
      meta: capturedMeta,
      desc: capturedDesc,
      state: capturedState,
    };

    const next = [entry, ...savedSpecimens].slice(0, 24);
    const ok = await persistAuthorSpecimens(next);
    if (gen !== mountGen) return;
    if (!ok) {
      if (saveFeedbackEl) saveFeedbackEl.textContent = 'SAVE FAILED (LOCAL DEV SERVER REQUIRED)';
      return;
    }
    savedSpecimens = next;
    if (saveNameInput) saveNameInput.value = '';
    if (saveFeedbackEl) {
      saveFeedbackEl.textContent = `SAVED "${finalName.toUpperCase()}" TO REPO`;
      setTimeout(() => {
        if (gen === mountGen && saveFeedbackEl) saveFeedbackEl.textContent = '';
      }, 2600);
    }
    renderSpecimenMatrix();
  });
}

// -------------------------------------------------------------------------
// 6. ANIMATION LOOP, EVENTS & DEEP-LINK INITIALIZATION
// -------------------------------------------------------------------------
function resizeStage() {
  if (!mainCanvas || !canvasWrap) return;
  const rect = canvasWrap.getBoundingClientRect();
  cssW = Math.max(300, Math.round(rect.width));
  cssH = Math.max(240, Math.round(rect.height));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  mainCanvas.width = Math.round(cssW * dpr);
  mainCanvas.height = Math.round(cssH * dpr);
  subjectDirty = true;
  renderStage(flowTime);
}

function tick(ts) {
  rafId = 0;
  if (!isVisible || document.hidden) return;

  const dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
  lastFrameTs = ts;

  if (state.playing) {
    flowTime += dt;
  }
  if (burstImpulse > 0.005) {
    burstImpulse = Math.max(0, burstImpulse - dt * 2.4);
  }
  pointer.vx *= 0.86;
  pointer.vy *= 0.86;

  renderStage(flowTime);

  if (state.playing || burstImpulse > 0.005 || pointer.active) {
    rafId = requestAnimationFrame(tick);
  }
}

function requestRender() {
  if (!rafId && isVisible && !document.hidden) {
    lastFrameTs = 0;
    rafId = requestAnimationFrame(tick);
  }
}

function bindEvents() {
  // Mount Preset Buttons
  if (presetMount) {
    const frag = document.createDocumentFragment();
    PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gl-btn${p.id === state.activePreset ? ' is-active' : ''}`;
      btn.setAttribute('data-preset-id', p.id);
      btn.textContent = p.label;
      btn.addEventListener('click', () => applyPresetById(p.id));
      frag.appendChild(btn);
    });
    presetMount.replaceChildren(frag);
  }

  // Flow Play / Pause
  document.querySelectorAll('[data-flow-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.playing = btn.getAttribute('data-flow-toggle') === 'play';
      syncControlsFromState();
      if (state.playing) requestRender();
    });
  });

  // Palette buttons (Float Glass follows site theme; Ink / Paper are solid plates)
  document.querySelectorAll('[data-palette]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-palette');
      state.palette = key === 'float' ? getSiteFloatPalette() : key;
      state.activePreset = '';
      subjectDirty = true;
      syncControlsFromState();
      renderStage(flowTime);
    });
  });

  // Subject Object buttons
  document.querySelectorAll('[data-object]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.object = btn.getAttribute('data-object');
      state.activePreset = '';
      subjectDirty = true;
      burstImpulse = 0.55;
      syncControlsFromState();
      requestRender();
    });
  });

  // Slice Topology buttons
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.getAttribute('data-mode');
      state.activePreset = '';
      burstImpulse = 0.55;
      syncControlsFromState();
      requestRender();
    });
  });

  // Pointer Field mode buttons
  document.querySelectorAll('[data-pointer-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pointerMode = btn.getAttribute('data-pointer-mode');
      syncControlsFromState();
    });
  });

  // Range Sliders
  const objectParams = new Set(['objectScale', 'strokeWeight', 'objectAngle', 'accentMix']);
  document.querySelectorAll('[data-param]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.getAttribute('data-param');
      state[key] = parseFloat(input.value);
      state.activePreset = '';
      if (objectParams.has(key)) subjectDirty = true;
      const out = document.querySelector(`[data-out="${key}"]`);
      if (out) out.textContent = formatReadout(key, state[key]);
      syncControlsFromState();
      renderStage(flowTime);
    });
  });

  // Slice Count Steppers
  document.querySelectorAll('[data-step-slices]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = parseInt(btn.getAttribute('data-step-slices'), 10) || 0;
      state.sliceCount = Math.max(3, Math.min(64, Math.round(state.sliceCount + delta)));
      state.activePreset = '';
      syncControlsFromState();
      renderStage(flowTime);
    });
  });

  // Stage Aspect Ratio & Toggles
  document.querySelectorAll('[data-stage-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = btn.getAttribute('data-stage-size');
      state.stageSize = size;
      document.querySelectorAll('[data-stage-size]').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      if (canvasWrap) {
        canvasWrap.classList.toggle('is-16-9', size === '16-9');
        canvasWrap.classList.toggle('is-tall', size === 'tall');
        canvasWrap.classList.toggle('is-wide', size === 'wide');
      }
      if (mainGrid) {
        mainGrid.classList.toggle('is-expanded', size === 'wide');
      }
      resizeStage();
    });
  });

  document.querySelectorAll('[data-toggle]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const which = chk.getAttribute('data-toggle');
      if (which === 'grid') state.showGrid = chk.checked;
      if (which === 'guides') state.showGuides = chk.checked;
      renderStage(flowTime);
    });
  });

  const uploadInput = document.querySelector('[data-upload-image]');
  const uploadBtn = document.querySelector('[data-action="upload-image"]');
  if (uploadInput) {
    uploadInput.addEventListener('change', () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          uploadedImg = img;
          uploadedImgName = file.name;
          state.object = 'custom-image';
          state.activePreset = '';
          subjectDirty = true;
          if (uploadBtn) uploadBtn.classList.add('is-active');
          syncControlsFromState();
          requestRender();
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
      uploadInput.value = '';
    });
  }

  // Actions: Burst, Randomize, Reset, PNG, SVG, Save Specimen, Upload Image
  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-action');
      if (act === 'upload-image') {
        uploadInput?.click();
      } else if (act === 'trigger-burst') {
        flowTime += 0.37;
        burstImpulse = 1.15;
        requestRender();
      } else if (act === 'randomize') {
        state.seed = 1000 + Math.floor(Math.random() * 8999);
        state.mode = 'bands';
        state.sliceCount = 8 + Math.floor(Math.random() * 44);
        state.bandDensity = Number((0.15 + Math.random() * 0.7).toFixed(2));
        state.shearX = Number((0.25 + Math.random() * 1.25).toFixed(2));
        state.driftY = Number((Math.random() * 0.7).toFixed(2));
        state.prismStretch = Number((Math.random() * 0.5).toFixed(2));
        state.chromatic = Number((Math.random() * 1.1).toFixed(2));
        state.stutterHz = Number((4 + Math.floor(Math.random() * 16)).toFixed(1));
        state.burstDuty = Number((0.3 + Math.random() * 0.7).toFixed(2));
        state.activePreset = '';
        burstImpulse = 0.9;
        syncControlsFromState();
        requestRender();
      } else if (act === 'reset') {
        applyPresetById('skull-rest-slice');
      } else if (act === 'export-png') {
        exportPngSnapshot();
      } else if (act === 'export-svg') {
        exportSvgSnapshot(null, `glitch-${state.object}`);
      } else if (act === 'save-specimen') {
        saveCurrentSpecimen();
      }
    });
  });

  if (saveNameInput) {
    saveNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveCurrentSpecimen();
      }
    });
  }

  // Click canvas to pulse a discrete signal burst (pointer hover field removed)
  if (canvasWrap) {
    canvasWrap.addEventListener('click', () => {
      canvasWrap.classList.add('is-interacting');
      flowTime += 0.29;
      burstImpulse = 1.1;
      requestRender();
    });
  }

  // Resize & Zero-Idle-CPU Offscreen/Tab Pausing
  labAbort = new AbortController();
  const { signal } = labAbort;

  labRo = new ResizeObserver(() => resizeStage());
  if (canvasWrap) labRo.observe(canvasWrap);

  if (mainCanvas && 'IntersectionObserver' in window) {
    labIo = new IntersectionObserver((entries) => {
      isVisible = entries.some((entry) => entry.isIntersecting);
      if (isVisible && state.playing) requestRender();
    }, { threshold: 0.05 });
    labIo.observe(mainCanvas);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isVisible && state.playing) {
      requestRender();
    }
  }, { signal });
}

function initFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const presetParam = params.get('preset');
  if (presetParam && PRESETS.some((p) => p.id === presetParam)) {
    applyPresetById(presetParam);
  } else {
    syncControlsFromState();
  }
}

function teardownGlitch() {
  mountGen += 1;
  if (labAbort) {
    labAbort.abort();
    labAbort = null;
  }
  if (labRo) {
    labRo.disconnect();
    labRo = null;
  }
  if (labIo) {
    labIo.disconnect();
    labIo = null;
  }
  if (labThemeMo) {
    labThemeMo.disconnect();
    labThemeMo = null;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  lastFrameTs = 0;
}

export function mount() {
  teardownGlitch();
  queryDom();
  if (!mainCanvas || !mainCtx) return;
  subjectDirty = true;
  isVisible = true;
  pointer.active = false;
  if (!PALETTES[state.palette] || isFloatPalette(state.palette)) {
    state.palette = getSiteFloatPalette();
  }
  labThemeMo = new MutationObserver(() => {
    if (!isFloatPalette(state.palette)) return;
    const nextPal = getSiteFloatPalette();
    if (state.palette !== nextPal) {
      state.palette = nextPal;
      subjectDirty = true;
      syncControlsFromState();
      renderStage(flowTime);
    }
  });
  labThemeMo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  bindEvents();
  initFromQuery();
  resizeStage();
  window.__labsTeardown = teardownGlitch;
  const gen = mountGen;
  specimensLoaded = false;
  Promise.all([fetchSavedSpecimens(), detectAuthorMode()]).then(([result, author]) => {
    if (gen !== mountGen) return;
    specimensLoaded = result.ok;
    savedSpecimens = result.list;
    isAuthorMode = author;
    const saveBar = document.querySelector('[data-author-save]');
    if (saveBar) saveBar.hidden = !(isAuthorMode && specimensLoaded);
    renderSpecimenMatrix();
  });
  if (state.playing) requestRender();
}

mount();
