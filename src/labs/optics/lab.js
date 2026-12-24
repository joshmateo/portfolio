const ASCII_RAMP = ' .·:-=+*#%@';
const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%+-/:';
const ALL_MODES = ['sculpt', 'contour', 'ascii', 'dots', 'photo'];
const LAB_SLUG = 'optics';
const SPECIMENS_URL = '/labs/optics/specimens.json';

const DEFAULTS = {
  baseMode: 'sculpt',
  hover: ['ascii', 'dots'],
  densityCurve: 'coarse-to-fine',
  cvEnabled: true,
  levels: 32,
  smooth: 3,
  stroke: 1.6,
  contrast: 1.2,
  flowSpeed: 0.5,
  plum: 'off',
  radius: 0.12,
  density: 1.4,
  slip: 0.0,
  cadence: 95,
};

const CV_ANCHORS = [
  { id: 'OPTICS-01',  u: 0.47, v: 0.22, bw: 0.21, bh: 0.075, dx: -0.23, dy: -0.045, delay: 0.00 },
  { id: 'SIGNAL-02',  u: 0.42, v: 0.31, bw: 0.17, bh: 0.068, dx: -0.22, dy:  0.035, delay: 0.10 },
  { id: 'PROFILE-03', u: 0.66, v: 0.27, bw: 0.10, bh: 0.105, dx:  0.17, dy: -0.040, delay: 0.18 },
  { id: 'CRAFT-04',   u: 0.66, v: 0.68, bw: 0.18, bh: 0.135, dx:  0.18, dy:  0.020, delay: 0.26 },
  { id: 'INK-05',     u: 0.90, v: 0.90, bw: 0.13, bh: 0.125, dx: -0.19, dy: -0.055, delay: 0.34 },
];

function hash2(c, r, seed) {
  let n = Math.imul(c, 374761393) + Math.imul(r, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function decodeText(target, progress, seed) {
  if (progress >= 1) return target;
  if (progress <= 0) return '';
  const locked = Math.floor(progress * target.length);
  let out = target.slice(0, locked);
  const revealLen = Math.min(target.length, locked + 3);
  for (let i = locked; i < revealLen; i += 1) {
    const ch = target[i];
    if (ch === ' ' || ch === '-' || ch === '.') { out += ch; continue; }
    out += SCRAMBLE_CHARS[Math.floor(hash2(i * 13, seed, 7) * SCRAMBLE_CHARS.length)];
  }
  return out;
}

function blurField(src, w, h, passes = 1) {
  const kernel = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136];
  let a = new Float32Array(src);
  let b = new Float32Array(w * h);
  for (let p = 0; p < passes; p += 1) {
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let sum = 0;
        for (let k = -2; k <= 2; k += 1) {
          sum += a[y * w + Math.max(0, Math.min(w - 1, x + k))] * kernel[k + 2];
        }
        b[y * w + x] = sum;
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let sum = 0;
        for (let k = -2; k <= 2; k += 1) {
          sum += b[Math.max(0, Math.min(h - 1, y + k)) * w + x] * kernel[k + 2];
        }
        a[y * w + x] = sum;
      }
    }
  }
  return a;
}

function extractMarchingSquares(field, w, h, levels) {
  const result = [];
  for (let li = 0; li < levels.length; li += 1) {
    const thr = levels[li];
    const segs = [];
    for (let y = 0; y < h - 1; y += 1) {
      for (let x = 0; x < w - 1; x += 1) {
        const v0 = field[y * w + x];
        const v1 = field[y * w + x + 1];
        const v2 = field[(y + 1) * w + x + 1];
        const v3 = field[(y + 1) * w + x];
        const code = (v0 >= thr ? 8 : 0) | (v1 >= thr ? 4 : 0) | (v2 >= thr ? 2 : 0) | (v3 >= thr ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const interp = (a, b) => (Math.abs(b - a) < 1e-5 ? 0.5 : (thr - a) / (b - a));
        const top    = [x + interp(v0, v1), y];
        const right  = [x + 1, y + interp(v1, v2)];
        const bottom = [x + interp(v3, v2), y + 1];
        const left   = [x, y + interp(v0, v3)];
        const push = (p, q) => segs.push(p[0] / (w - 1), p[1] / (h - 1), q[0] / (w - 1), q[1] / (h - 1));
        switch (code) {
          case 1: case 14: push(left, bottom); break;
          case 2: case 13: push(bottom, right); break;
          case 3: case 12: push(left, right); break;
          case 4: case 11: push(top, right); break;
          case 5: push(left, top); push(bottom, right); break;
          case 6: case 9: push(top, bottom); break;
          case 7: case 8: push(left, top); break;
          case 10: push(left, bottom); push(top, right); break;
          default: break;
        }
      }
    }
    result.push({ level: thr, idx: li, segs });
  }
  return result;
}

export function mount() {
  if (typeof window.__labsTeardown === 'function') {
    try { window.__labsTeardown(); } catch { /* ignore */ }
  }

  const canvas = document.querySelector('[data-op-canvas]');
  const canvasWrap = document.querySelector('[data-canvas-wrap]');
  const mainGrid = document.querySelector('[data-main-grid]');
  if (!canvas || !canvasWrap) return;

  const ctx = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = new AbortController();
  const { signal } = ac;

  const statState = document.querySelector('[data-op-state]');
  const statSubject = document.querySelector('[data-stat-subject]');
  const statLevels = document.querySelector('[data-stat-levels]');
  const statCells = document.querySelector('[data-stat-cells]');
  const uploadInput = document.querySelector('[data-upload-image]');
  const authorSaveBar = document.querySelector('[data-author-save]');
  const saveNameInput = document.querySelector('[data-save-name]');
  const saveFeedbackEl = document.querySelector('[data-save-feedback]');
  const galleryBand = document.querySelector('[data-gallery-band]');
  const specimenGrid = document.querySelector('[data-specimen-grid]');

  let isAuthorMode = false;
  let specimensLoaded = false;
  let savedSpecimens = [];

  const state = {
    baseMode: DEFAULTS.baseMode,
    hoverSet: new Set(DEFAULTS.hover),
    densityCurve: DEFAULTS.densityCurve,
    cvEnabled: DEFAULTS.cvEnabled,
    levels: DEFAULTS.levels,
    smooth: DEFAULTS.smooth,
    stroke: DEFAULTS.stroke,
    contrast: DEFAULTS.contrast,
    flowSpeed: DEFAULTS.flowSpeed,
    playing: !reducedMotion,
    plum: DEFAULTS.plum,
    radius: DEFAULTS.radius,
    density: DEFAULTS.density,
    slip: DEFAULTS.slip,
    cadence: DEFAULTS.cadence,
  };

  let srcImg = null;
  let imgReady = false;
  let isCustomImage = false;
  let imgAspect = 682 / 1024;
  let sampleW = 220;
  let sampleH = 330;
  let rawLuma = null;
  let smoothLuma = null;
  let contourPolylines = [];
  let flowPhase = 0;
  let lastFlowTime = 0;
  let lastContourStepTime = 0;
  let frameRect = { x: 0, y: 0, w: 0, h: 0 };
  let coverCrop = { sx: 0, sy: 0, sw: 682, sh: 1024 };
  const layers = { sculpt: null, contour: null, ascii: null, dots: null, photo: null, colorPhoto: null };

  const tileAnim = new Map();
  let targetU = 0.5, targetV = 0.36;
  let smoothU = 0.5, smoothV = 0.36;
  let targetStrength = 0, pullStrength = 0;
  let pointerInside = false;
  let scrambleSeed = 1;
  let lastScrambleTick = 0;
  let introStartTime = 0;
  let introActive = false;
  let rafId = 0;
  let destroyed = false;

  function isInkTheme() {
    return document.documentElement.getAttribute('data-theme') !== 'paper';
  }

  function themeColors() {
    const ink = isInkTheme();
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue('--bg').trim() || (ink ? '#0c0d0f' : '#f4f3ee');
    const plum = cs.getPropertyValue('--accent-plum').trim() || (ink ? '#a86eb4' : '#8a4b96');
    // Match transparent stop RGB to bg so radial dissolves never fringe in Paper or Ink mode
    const bgZero = ink ? 'rgba(12,13,15,0)' : 'rgba(244,243,238,0)';
    return {
      ink,
      bg,
      bgZero,
      fgRgb: ink ? '242,241,237' : '18,19,22',
      plum,
    };
  }

  // Full-bleed container fill with object-fit: cover crop anchored near upper portrait (focusY = 0.24)
  function computeFrameRect(vw, vh) {
    const nw = srcImg?.naturalWidth || 682;
    const nh = srcImg?.naturalHeight || 1024;
    const boxAspect = vw / Math.max(1, vh);
    const natAspect = nw / Math.max(1, nh);

    let sx = 0, sy = 0, sw = nw, sh = nh;
    if (boxAspect > natAspect) {
      // Container wider than image -> bias near top (0.06) so the crown of the head never clips
      sh = nw / boxAspect;
      sy = Math.max(0, Math.min(nh - sh, (nh - sh) * 0.06));
    } else {
      sw = nh * boxAspect;
      sx = (nw - sw) * 0.5;
    }
    coverCrop = { sx, sy, sw, sh };
    return { x: 0, y: 0, w: Math.round(vw), h: Math.round(vh) };
  }

  function analyzePortrait() {
    const off = document.createElement('canvas');
    off.width = sampleW;
    off.height = sampleH;
    const octx = off.getContext('2d');
    octx.drawImage(srcImg, coverCrop.sx, coverCrop.sy, coverCrop.sw, coverCrop.sh, 0, 0, sampleW, sampleH);
    const raw = octx.getImageData(0, 0, sampleW, sampleH).data;
    rawLuma = new Float32Array(sampleW * sampleH);

    for (let y = 0; y < sampleH; y += 1) {
      const ny = y / sampleH;
      for (let x = 0; x < sampleW; x += 1) {
        const nx = x / sampleW;
        const i = (y * sampleW + x) * 4;
        let l = (0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2]) / 255;
        if (!isCustomImage) {
          // Map container (nx, ny) back into source image coordinates so portrait tuning stays accurate on any aspect!
          const srcU = (coverCrop.sx + nx * coverCrop.sw) / (srcImg.naturalWidth || 682);
          const srcV = (coverCrop.sy + ny * coverCrop.sh) / (srcImg.naturalHeight || 1024);
          const rightFade = srcU > 0.72 && srcV < 0.46 ? Math.max(0.04, 1 - ((srcU - 0.72) / 0.14)) : 1;
          const leftFade = srcU < 0.22 && srcV < 0.44 ? Math.max(0.04, srcU / 0.22) : 1;
          l *= rightFade * leftFade;
          if (srcV < 0.45 && srcU > 0.24 && srcU < 0.72) l = Math.pow(l, 0.88) * 1.10;
          else if (srcV >= 0.46) l *= 0.86;
        }
        rawLuma[y * sampleW + x] = Math.max(0, Math.min(1, l));
      }
    }
    recomputeContours();
  }

  function recomputeContours() {
    if (!rawLuma) return;
    const contrasted = new Float32Array(sampleW * sampleH);
    for (let i = 0; i < rawLuma.length; i += 1) {
      let l = rawLuma[i];
      if (state.contrast !== 1.0) {
        l = Math.max(0, Math.min(1, (l - 0.5) * state.contrast + 0.5));
      }
      contrasted[i] = l;
    }
    smoothLuma = state.smooth > 0 ? blurField(contrasted, sampleW, sampleH, state.smooth) : contrasted;
    extractCurrentContours(flowPhase);
    if (statLevels) statLevels.textContent = String(state.levels);
  }

  // Always extract from full-res smoothLuma so contours stay identically smooth before, during, and after intro!
  function extractCurrentContours(phase = 0) {
    if (!smoothLuma) return;
    const step = 0.88 / (state.levels + 1);
    const wrapped = ((phase % 1) + 1) % 1;
    const wholeSteps = Math.floor(phase);
    const levels = [];
    const worldIndices = [];
    for (let i = 0; i <= state.levels + 1; i += 1) {
      const thr = 0.045 + (i - 1 + wrapped) * step;
      if (thr > 0.035 && thr < 0.94) {
        levels.push(thr);
        worldIndices.push(i - wholeSteps);
      }
    }
    const extracted = extractMarchingSquares(smoothLuma, sampleW, sampleH, levels);
    extracted.forEach((iso, idx) => {
      iso.worldIdx = worldIndices[idx];
    });
    contourPolylines = extracted;
  }

  function renderContourBuffer() {
    if (!imgReady || !contourPolylines.length || frameRect.w < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rw = frameRect.w;
    const rh = frameRect.h;
    const { bg, fgRgb, plum } = themeColors();

    const c = layers.sculpt || document.createElement('canvas');
    c.width = rw * dpr;
    c.height = rh * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = bg;
    g.fillRect(0, 0, rw, rh);

    g.lineCap = 'round';
    g.lineJoin = 'round';
    contourPolylines.forEach((iso) => {
      // Normalized elevation 0..1 directly from continuous threshold (zero jump when indices shift!)
      const t = Math.max(0, Math.min(1, (iso.level - 0.045) / 0.88));
      // Smooth boundary envelope so entering/exiting contours fade gracefully in and out
      const edgeFade = Math.min(1, (iso.level - 0.035) / 0.06, (0.94 - iso.level) / 0.06);
      const wIdx = typeof iso.worldIdx === 'number' ? iso.worldIdx : iso.idx;
      const isMajor = ((wIdx % 6) + 6) % 6 === 0;
      const usePlum =
        (state.plum === 'every6' && isMajor) ||
        (state.plum === 'highlights' && t > 0.72);
      g.beginPath();
      const s = iso.segs;
      for (let i = 0; i < s.length; i += 4) {
        g.moveTo(s[i] * rw, s[i + 1] * rh);
        g.lineTo(s[i + 2] * rw, s[i + 3] * rh);
      }
      const alpha = (isMajor ? (0.36 + t * 0.58) : (0.11 + t * 0.46)) * edgeFade;
      g.strokeStyle = usePlum ? plum : `rgba(${fgRgb}, ${alpha.toFixed(2)})`;
      g.lineWidth = (isMajor ? (0.85 + t * 0.45) : (0.45 + t * 0.35)) * state.stroke;
      g.stroke();
    });
    layers.sculpt = c;
  }

  function rebuildLayers() {
    if (!imgReady) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = Math.max(1, canvasWrap.clientWidth);
    const vh = Math.max(1, canvasWrap.clientHeight);
    canvas.width = vw * dpr;
    canvas.height = vh * dpr;
    frameRect = computeFrameRect(vw, vh);
    if (frameRect.w < 2 || frameRect.h < 2) return;

    // Match sample grid aspect ratio to the full-bleed container so cover crop stays razor-sharp
    sampleW = 220;
    sampleH = Math.max(100, Math.min(360, Math.round(sampleW * (frameRect.h / frameRect.w))));
    analyzePortrait();

    const rw = frameRect.w;
    const rh = frameRect.h;
    const { ink, bg, fgRgb } = themeColors();

    const qtBaseCols = 16;
    const qtBaseRows = Math.max(6, Math.round(qtBaseCols * (rh / rw)));
    const fineCols = qtBaseCols * 4;
    const fineRows = qtBaseRows * 4;

    // 0. Contour (Marching Squares)
    renderContourBuffer();

    // 1. ASCII (aligned 1:1 to quadtree cells)
    {
      const c = document.createElement('canvas');
      c.width = rw * dpr;
      c.height = rh * dpr;
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, rw, rh);

      const stepX = rw / fineCols;
      const stepY = rh / fineRows;
      const fontSz = Math.max(6, Math.min(stepX, stepY) * 0.88);
      g.font = `500 ${fontSz.toFixed(1)}px "IBM Plex Mono", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';

      for (let r = 0; r < fineRows; r += 1) {
        const v = (r + 0.5) / fineRows;
        const sy = Math.min(sampleH - 1, Math.floor(v * sampleH));
        for (let col = 0; col < fineCols; col += 1) {
          const u = (col + 0.5) / fineCols;
          const sx = Math.min(sampleW - 1, Math.floor(u * sampleW));
          const l = rawLuma[sy * sampleW + sx];
          if (l < 0.09) continue;
          const glyph = ASCII_RAMP[Math.min(ASCII_RAMP.length - 1, Math.floor(l * ASCII_RAMP.length))];
          if (glyph === ' ') continue;
          g.fillStyle = `rgba(${fgRgb}, ${(0.24 + l * 0.76).toFixed(2)})`;
          g.fillText(glyph, (col + 0.5) * stepX, (r + 0.5) * stepY);
        }
      }
      layers.ascii = c;
    }

    // 2. Engrave (136 continuous variable-weight Swiss lines)
    {
      const c = document.createElement('canvas');
      c.width = rw * dpr;
      c.height = rh * dpr;
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, rw, rh);

      const numLines = 136;
      const stepY = rh / numLines;
      const xSamples = 180;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (let li = 0; li < numLines; li += 1) {
        const v = (li + 0.5) / numLines;
        const sy = Math.min(sampleH - 1, Math.floor(v * sampleH));
        const baseY = (li + 0.5) * stepY;
        let prevX = 0, prevY = baseY, hasPrev = false;
        for (let xi = 0; xi <= xSamples; xi += 1) {
          const u = xi / xSamples;
          const sx = Math.min(sampleW - 1, Math.floor(u * sampleW));
          const l = smoothLuma[sy * sampleW + sx];
          const px = u * rw;
          const py = baseY - l * stepY * 0.72;
          if (l < 0.055) { hasPrev = false; continue; }
          if (hasPrev) {
            g.beginPath();
            g.moveTo(prevX, prevY);
            g.lineTo(px, py);
            g.strokeStyle = `rgba(${fgRgb}, ${(0.14 + Math.pow(l, 0.92) * 0.84).toFixed(2)})`;
            g.lineWidth = 0.28 + Math.pow(l, 1.15) * (stepY * 0.52);
            g.stroke();
          }
          prevX = px;
          prevY = py;
          hasPrev = true;
        }
      }
      layers.contour = c;
    }

    // 3. Dots (aligned 1:1 to quadtree cells)
    {
      const c = document.createElement('canvas');
      c.width = rw * dpr;
      c.height = rh * dpr;
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, rw, rh);

      const stepX = rw / fineCols;
      const stepY = rh / fineRows;
      const maxR = Math.min(stepX, stepY) * 0.40;
      for (let r = 0; r < fineRows; r += 1) {
        const v = (r + 0.5) / fineRows;
        const sy = Math.min(sampleH - 1, Math.floor(v * sampleH));
        for (let col = 0; col < fineCols; col += 1) {
          const u = (col + 0.5) / fineCols;
          const sx = Math.min(sampleW - 1, Math.floor(u * sampleW));
          const l = rawLuma[sy * sampleW + sx];
          if (l < 0.09) continue;
          const rad = Math.max(0.7, Math.pow(l, 0.92) * maxR);
          g.beginPath();
          g.arc((col + 0.5) * stepX, (r + 0.5) * stepY, rad, 0, Math.PI * 2);
          g.fillStyle = `rgba(${fgRgb}, ${(0.24 + l * 0.76).toFixed(2)})`;
          g.fill();
        }
      }
      layers.dots = c;
    }

    // 4. Grayscale Photo
    {
      const c = document.createElement('canvas');
      c.width = rw * dpr;
      c.height = rh * dpr;
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, rw, rh);
      g.filter = ink ? 'grayscale(100%) contrast(1.22) brightness(0.96)' : 'grayscale(100%) contrast(1.15)';
      g.drawImage(srcImg, coverCrop.sx, coverCrop.sy, coverCrop.sw, coverCrop.sh, 0, 0, rw, rh);
      g.filter = 'none';
      layers.photo = c;
    }

    // 5. Color Photo (intro starting plate, full-bleed cover crop)
    {
      const c = document.createElement('canvas');
      c.width = rw * dpr;
      c.height = rh * dpr;
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = bg;
      g.fillRect(0, 0, rw, rh);
      g.filter = ink ? 'contrast(1.08) saturate(1.05)' : 'contrast(1.04)';
      g.drawImage(srcImg, coverCrop.sx, coverCrop.sy, coverCrop.sw, coverCrop.sh, 0, 0, rw, rh);
      g.filter = 'none';
      layers.colorPhoto = c;
    }
  }

  function drawVariableDensityScramble(g) {
    const { x, y, w, h } = frameRect;
    const altModes = ALL_MODES.filter((m) => m !== state.baseMode);
    const aspect = w / h;
    const sigma = state.radius;
    const inv2Sig2 = 1 / (2 * sigma * sigma);
    const { bg, fgRgb } = themeColors();

    const baseCols = 16;
    const baseRows = Math.max(6, Math.round(baseCols * (h / w)));
    const fineCols = baseCols * 4;
    const fineRows = baseRows * 4;

    tileAnim.forEach((st) => { st.target = 0; });

    function activateAtomicCell(fc, fr, modePick, slipX) {
      const u = (fc + 0.5) / fineCols;
      const v = (fr + 0.5) / fineRows;
      const sy = Math.min(sampleH - 1, Math.floor(v * sampleH));
      const sx = Math.min(sampleW - 1, Math.floor(u * sampleW));
      // Unified threshold matching render threshold (0.09) on smoothLuma -> zero blank cutout squares!
      const lCheck = (smoothLuma || rawLuma)[sy * sampleW + sx];
      if (lCheck < 0.09) return;

      const key = `${fc}:${fr}`;
      const prev = tileAnim.get(key);
      if (prev) {
        prev.target = 1;
        prev.mode = modePick;
        prev.slipX += (slipX - prev.slipX) * 0.2;
      } else {
        const speedMul = 0.72 + hash2(fc * 11, fr * 23, 71) * 0.66;
        tileAnim.set(key, {
          scale: reducedMotion ? 1 : 0.001,
          target: 1,
          mode: modePick,
          fc, fr, fineCols, fineRows,
          slipX,
          speedMul,
        });
      }
    }

    function visitCell(c, r, depth, cols, rows) {
      const u = (c + 0.5) / cols;
      const v = (r + 0.5) / rows;
      const du = (smoothU - u) * aspect;
      const dv = smoothV - v;
      const intensity = Math.exp(-(du * du + dv * dv) * inv2Sig2) * pullStrength;
      if (intensity < 0.06) return;

      // Never reject coarse 4x4/2x2 blocks by a single center pixel (prevents straight edge walls!);
      // per-cell luminance filtering happens cleanly inside activateAtomicCell().
      const sizeJitter = hash2(c + depth * 31, r + depth * 67, 42);
      const wantSubdivide = state.densityCurve === 'coarse-to-fine'
        ? (depth === 0 && (intensity < 0.72 || sizeJitter > 0.38)) ||
          (depth === 1 && (intensity < 0.42 || sizeJitter > 0.45))
        : (depth === 0 && (intensity > 0.24 || sizeJitter > 0.72)) ||
          (depth === 1 && (intensity > 0.54 || sizeJitter > 0.72));

      if (wantSubdivide && depth < 2) {
        const nc = cols * 2;
        const nr = rows * 2;
        visitCell(c * 2,     r * 2,     depth + 1, nc, nr);
        visitCell(c * 2 + 1, r * 2,     depth + 1, nc, nr);
        visitCell(c * 2,     r * 2 + 1, depth + 1, nc, nr);
        visitCell(c * 2 + 1, r * 2 + 1, depth + 1, nc, nr);
        return;
      }

      const rnd = hash2(c + depth * 97, r + depth * 53, 19);
      if (rnd > Math.pow(intensity, 0.88) * (1.05 * state.density)) return;

      const pool = state.hoverSet.size > 0 ? [...state.hoverSet] : altModes;
      const cellTick = Math.floor((scrambleSeed + c * 3 + r * 7) / 3);
      const modePick = pool[Math.floor(hash2(c + 19, r + 37 + depth * 11, cellTick) * pool.length)];
      const slipX = (hash2(c + 5, r + 9, 13) - 0.5) * (state.slip * 2) * (intensity * intensity);

      const span = 1 << (2 - depth);
      const fc0 = c * span;
      const fr0 = r * span;
      for (let dy = 0; dy < span; dy += 1) {
        for (let dx = 0; dx < span; dx += 1) {
          activateAtomicCell(fc0 + dx, fr0 + dy, modePick, slipX);
        }
      }
    }

    if (pullStrength > 0.02) {
      for (let r = 0; r < baseRows; r += 1) {
        for (let c = 0; c < baseCols; c += 1) {
          visitCell(c, r, 0, baseCols, baseRows);
        }
      }
    }

    let activeCount = 0;
    let stillAnimating = false;
    const baseIn = reducedMotion ? 1 : 0.13;
    const baseOut = reducedMotion ? 1 : 0.10;

    tileAnim.forEach((st, key) => {
      const rate = (st.target > st.scale ? baseIn : baseOut) * st.speedMul;
      st.scale += (st.target - st.scale) * Math.min(1, rate);
      if (st.target === 0 && st.scale < 0.015) {
        tileAnim.delete(key);
        return;
      }
      if (Math.abs(st.target - st.scale) > 0.008) stillAnimating = true;
      activeCount += 1;

      const srcLayer = layers[st.mode];
      if (!srcLayer) return;

      const easedScale = 1 - Math.pow(1 - Math.max(0, Math.min(1, st.scale)), 3);
      const cw = w / st.fineCols;
      const ch = h / st.fineRows;
      const cellX = x + st.fc * cw;
      const cellY = y + st.fr * ch;
      const cx = cellX + cw * 0.5;
      const cy = cellY + ch * 0.5;
      const drawW = cw * easedScale;
      const drawH = ch * easedScale;

      // Direct vector rendering for ASCII & Dots -> zero clipped edges, clean square cell knockout
      if (st.mode === 'dots' || st.mode === 'ascii') {
        const u = (st.fc + 0.5) / st.fineCols;
        const v = (st.fr + 0.5) / st.fineRows;
        const sy = Math.min(sampleH - 1, Math.floor(v * sampleH));
        const sx = Math.min(sampleW - 1, Math.floor(u * sampleW));
        const baseL = (smoothLuma || rawLuma)[sy * sampleW + sx];
        if (baseL < 0.09) return;

        g.fillStyle = bg;
        g.fillRect(cx - drawW * 0.5 - 0.5, cy - drawH * 0.5 - 0.5, drawW + 1, drawH + 1);

        const flowMod = (state.playing && state.flowSpeed > 0 && !reducedMotion)
          ? Math.sin(flowPhase * Math.PI * 2 - (u * 5.5 + v * 4.5)) * 0.12
          : 0;
        const l = Math.max(0.09, Math.min(1, baseL + flowMod));
        const alpha = ((0.24 + l * 0.76) * easedScale).toFixed(2);
        g.fillStyle = `rgba(${fgRgb}, ${alpha})`;
        if (st.mode === 'dots') {
          const maxR = Math.min(cw, ch) * 0.40;
          const rad = Math.max(0.7, Math.pow(l, 0.92) * maxR) * easedScale;
          g.beginPath();
          g.arc(cx + st.slipX, cy, rad, 0, Math.PI * 2);
          g.fill();
        } else {
          const idx = Math.max(1, Math.min(ASCII_RAMP.length - 1, Math.floor(l * ASCII_RAMP.length)));
          const glyph = ASCII_RAMP[idx];
          const fontSz = Math.max(5, Math.min(cw, ch) * 0.84) * easedScale;
          g.font = `500 ${fontSz.toFixed(1)}px "IBM Plex Mono", monospace`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(glyph, cx + st.slipX, cy);
        }
      } else {
        g.fillStyle = bg;
        g.fillRect(cx - drawW * 0.5 - 0.5, cy - drawH * 0.5 - 0.5, drawW + 1, drawH + 1);
        const sxPx = (st.fc / st.fineCols) * srcLayer.width;
        const syPx = (st.fr / st.fineRows) * srcLayer.height;
        const swPx = (1 / st.fineCols) * srcLayer.width;
        const shPx = (1 / st.fineRows) * srcLayer.height;
        g.save();
        g.beginPath();
        g.rect(cellX, cellY, cw, ch);
        g.clip();
        g.drawImage(srcLayer, sxPx, syPx, swPx, shPx, cx - drawW * 0.5 + st.slipX, cy - drawH * 0.5, drawW, drawH);
        g.restore();
      }
    });

    return { activeCount, stillAnimating };
  }

  function drawIntroDistortion(g, elapsedSec) {
    const { x, y, w, h } = frameRect;
    const colorPhoto = layers.colorPhoto;
    const target = layers[state.baseMode];

    if (elapsedSec < 0.65) {
      g.drawImage(colorPhoto, x, y, w, h);
      if (statState) statState.textContent = 'COLOR';
      return;
    }

    const p = Math.min(1, (elapsedSec - 0.65) / 0.90);
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const waveY = eased;
    const tick = Math.floor(elapsedSec * 22);

    const splitPx = Math.round(waveY * h);
    if (splitPx > 0) {
      g.drawImage(target, 0, 0, target.width, (splitPx / h) * target.height, x, y, w, splitPx);
    }
    if (splitPx < h) {
      const remH = h - splitPx;
      g.drawImage(colorPhoto, 0, (splitPx / h) * colorPhoto.height, colorPhoto.width, (remH / h) * colorPhoto.height, x, y + splitPx, w, remH);
    }

    if (p < 1) {
      if (statState) statState.textContent = `DISTORT ${(p * 100).toFixed(0)}%`;
      const bandH = 0.22;
      const rows = 28;
      const cols = 18;
      const cw = w / cols;
      const ch = h / rows;

      for (let r = 0; r < rows; r += 1) {
        const v = (r + 0.5) / rows;
        const dist = Math.abs(v - waveY);
        if (dist > bandH) continue;
        const env = 1 - dist / bandH;

        for (let c = 0; c < cols; c += 1) {
          const u = (c + 0.5) / cols;
          const sy = Math.min(sampleH - 1, Math.floor(v * sampleH));
          const sx = Math.min(sampleW - 1, Math.floor(u * sampleW));
          if (rawLuma[sy * sampleW + sx] < 0.06) continue;

          const rnd = hash2(c, r, tick);
          if (rnd > env * 0.95) continue;

          const pick = rnd < 0.34 ? layers.photo : (rnd < 0.66 ? layers.ascii : layers.dots);
          const slip = (hash2(c + 7, r + 3, tick) - 0.5) * 26 * env;
          const span = rnd > 0.62 ? 2 : 1;
          const sxPx = (c / cols) * pick.width;
          const syPx = (r / rows) * pick.height;
          const swPx = Math.min(pick.width - sxPx, (span / cols) * pick.width);
          const shPx = (1 / rows) * pick.height;
          g.drawImage(pick, sxPx, syPx, swPx, shPx, x + (c / cols) * w + slip, y + (r / rows) * h, cw * span, ch + 0.5);
        }
      }
    }
  }

  function drawCvOverlay(g, elapsedSec) {
    const { fgRgb } = themeColors();
    const fg = `rgba(${fgRgb},`;
    const { x, y, w, h } = frameRect;
    const tick = Math.floor(elapsedSec * 24);

    // Map CV anchor coordinates from source image space into the active cover-cropped container!
    const nw = srcImg?.naturalWidth || 682;
    const nh = srcImg?.naturalHeight || 1024;

    CV_ANCHORS.forEach((a) => {
      const localP = introActive
        ? Math.max(0, Math.min(1, (elapsedSec - (1.40 + a.delay)) / 0.52))
        : 1;
      if (localP <= 0) return;

      const cu = (a.u * nw - coverCrop.sx) / Math.max(1, coverCrop.sw);
      const cv = (a.v * nh - coverCrop.sy) / Math.max(1, coverCrop.sh);
      if (cu < -0.05 || cu > 1.05 || cv < -0.05 || cv > 1.05) return;

      const dist = Math.hypot((smoothU - cu) * (w / h), smoothV - cv);
      const near = !introActive && pointerInside && dist < 0.20;

      const bw = a.bw * (nw / Math.max(1, coverCrop.sw)) * w;
      const bh = a.bh * (nh / Math.max(1, coverCrop.sh)) * h;
      const bx = x + cu * w - bw * 0.5;
      const by = y + cv * h - bh * 0.5;
      const cLen = 7 * Math.min(1, localP * 2);

      g.strokeStyle = `${fg}${((near ? 0.65 : 0.28) * localP).toFixed(2)})`;
      g.lineWidth = 1;
      g.strokeRect(bx + 6, by + 6, bw - 12, bh - 12);

      g.strokeStyle = `${fg}${((near ? 0.96 : 0.68) * Math.min(1, localP * 1.4)).toFixed(2)})`;
      g.lineWidth = 1.15;
      g.beginPath();
      g.moveTo(bx, by + cLen); g.lineTo(bx, by); g.lineTo(bx + cLen, by);
      g.moveTo(bx + bw - cLen, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw, by + cLen);
      g.moveTo(bx, by + bh - cLen); g.lineTo(bx, by + bh); g.lineTo(bx + cLen, by + bh);
      g.moveTo(bx + bw - cLen, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by + bh - cLen);
      g.stroke();

      const lineP = Math.min(1, localP * 1.6);
      const rawLx = x + (cu + a.dx * (nw / Math.max(1, coverCrop.sw))) * w;
      const rawLy = y + (cv + a.dy * (nh / Math.max(1, coverCrop.sh))) * h;
      const lx = Math.max(96, Math.min(w - 96, rawLx));
      const ly = Math.max(24, Math.min(h - 28, rawLy));
      const edgeX = a.dx < 0 ? bx : bx + bw;
      const edgeY = by + bh * 0.5;
      const curLx = edgeX + (lx - edgeX) * lineP;
      const curLy = edgeY + (ly - edgeY) * Math.max(0, (lineP - 0.5) * 2);

      g.strokeStyle = `${fg}${((near ? 0.55 : 0.28) * localP).toFixed(2)})`;
      g.lineWidth = 0.85;
      g.beginPath();
      g.moveTo(edgeX, edgeY);
      g.lineTo(curLx, edgeY);
      if (lineP > 0.5) g.lineTo(lx, curLy);
      g.stroke();

      const textP = Math.max(0, (localP - 0.15) / 0.85);
      const labelTxt = decodeText(a.id, textP, tick);
      const coordTxt = decodeText(`X${a.u.toFixed(3)} Y${a.v.toFixed(3)}`, textP, tick + 19);

      g.font = '500 9.5px "IBM Plex Mono", monospace';
      g.textAlign = a.dx < 0 ? 'right' : 'left';
      g.fillStyle = `${fg}${(near ? 0.96 : 0.78).toFixed(2)})`;
      g.fillText(labelTxt, lx + (a.dx < 0 ? -4 : 4), ly - 4);
      g.font = '400 8.5px "IBM Plex Mono", monospace';
      g.fillStyle = `${fg}0.46)`;
      g.fillText(coordTxt, lx + (a.dx < 0 ? -4 : 4), ly + 7);
    });
  }

  function startIntro() {
    if (reducedMotion) {
      introActive = false;
      if (statState) statState.textContent = 'ACTIVE';
      requestDraw();
      return;
    }
    introStartTime = performance.now();
    introActive = true;
    targetStrength = 0;
    pullStrength = 0;
    tileAnim.clear();
    requestDraw();
  }

  function draw() {
    rafId = 0;
    if (destroyed || !imgReady || !layers.sculpt) return;

    const now = performance.now();
    const elapsedSec = (now - introStartTime) / 1000;

    smoothU += (targetU - smoothU) * (reducedMotion ? 1 : 0.16);
    smoothV += (targetV - smoothV) * (reducedMotion ? 1 : 0.16);
    pullStrength += (targetStrength - pullStrength) * (reducedMotion ? 1 : 0.12);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = canvas.width / dpr;
    const vh = canvas.height / dpr;
    const { bg } = themeColors();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    const { x, y, w, h } = frameRect;
    let activeCells = 0;
    let tilesAnimating = false;

    if (introActive) {
      if (elapsedSec < 1.55) {
        drawIntroDistortion(ctx, elapsedSec);
      } else {
        ctx.drawImage(layers[state.baseMode], x, y, w, h);
        if (statState) statState.textContent = 'DECODING';
      }
      if (state.cvEnabled) drawCvOverlay(ctx, elapsedSec);

      if (elapsedSec >= 2.30) {
        introActive = false;
        if (statState) statState.textContent = 'ACTIVE';
      } else {
        requestDraw();
      }
    } else {
      const flowActive = state.playing && state.flowSpeed > 0 && !reducedMotion && !document.hidden;
      if (flowActive) {
        const dt = lastFlowTime ? Math.min(0.08, (now - lastFlowTime) / 1000) : 0.016;
        lastFlowTime = now;
        // Unbounded continuous phase so animation NEVER restarts or hitches!
        flowPhase += dt * state.flowSpeed * 0.55;
        if (state.baseMode === 'sculpt' && now - lastContourStepTime >= 34) {
          lastContourStepTime = now;
          extractCurrentContours(flowPhase);
          renderContourBuffer();
        }
        const hoverTickMs = Math.max(80, state.cadence * (2.4 / Math.max(0.25, state.flowSpeed)));
        if (pullStrength > 0.05 && now - lastScrambleTick >= hoverTickMs) {
          scrambleSeed = (scrambleSeed + 1) % 9973;
          lastScrambleTick = now;
        }
      } else {
        lastFlowTime = 0;
      }

      ctx.drawImage(layers[state.baseMode], x, y, w, h);
      if (pullStrength > 0.02 || tileAnim.size > 0) {
        const res = drawVariableDensityScramble(ctx);
        activeCells = res.activeCount;
        tilesAnimating = res.stillAnimating;
      }
      if (state.cvEnabled) drawCvOverlay(ctx, 10);
      if (statState) {
        statState.textContent = activeCells > 0 ? 'BLOOMING' : (flowActive ? 'FLOWING' : 'PAUSED');
      }
    }

    if (statCells) statCells.textContent = String(activeCells).padStart(2, '0');

    const flowLoop =
      !introActive && state.playing && state.flowSpeed > 0 && !reducedMotion && !document.hidden &&
      (state.baseMode === 'sculpt' || pullStrength > 0.02 || tileAnim.size > 0);
    const moving =
      flowLoop ||
      tilesAnimating ||
      Math.abs(targetU - smoothU) > 0.0015 ||
      Math.abs(targetV - smoothV) > 0.0015 ||
      Math.abs(targetStrength - pullStrength) > 0.005;
    if (moving) requestDraw();
  }

  function requestDraw() {
    if (rafId || destroyed) return;
    rafId = requestAnimationFrame(draw);
  }

  function loadImageSource(src, label, custom = false, playIntro = false) {
    const nextImg = new Image();
    nextImg.crossOrigin = 'anonymous';
    nextImg.onload = () => {
      if (destroyed) return;
      srcImg = nextImg;
      imgReady = true;
      isCustomImage = custom;
      imgAspect = (nextImg.naturalWidth || 682) / Math.max(1, nextImg.naturalHeight || 1024);
      rawLuma = null;
      tileAnim.clear();
      if (statSubject) statSubject.textContent = label.toUpperCase();
      rebuildLayers();
      if (playIntro) {
        startIntro();
      } else {
        introActive = false;
        requestDraw();
      }
    };
    nextImg.src = src;
  }

  function syncUiFromState() {
    document.querySelectorAll('[data-flow-toggle]').forEach((b) => {
    b.addEventListener('click', () => {
      state.playing = b.getAttribute('data-flow-toggle') === 'play';
      lastFlowTime = 0;
      if (!state.playing) {
        extractCurrentContours(flowPhase);
        renderContourBuffer();
      }
      syncUiFromState();
      requestDraw();
    }, { signal });
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.playing) {
      lastFlowTime = 0;
      requestDraw();
    }
  }, { signal });

  document.querySelectorAll('[data-base]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-base') === state.baseMode);
    });
    document.querySelectorAll('[data-hover]').forEach((b) => {
      const v = b.getAttribute('data-hover');
      const on = v === 'all' ? state.hoverSet.size === 0 : state.hoverSet.has(v);
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const curveBtn = document.querySelector('[data-toggle="curve"]');
    if (curveBtn) curveBtn.textContent = state.densityCurve === 'coarse-to-fine' ? 'Coarse→Fine' : 'Fine→Coarse';
    const cvBtn = document.querySelector('[data-toggle="cv"]');
    if (cvBtn) {
      cvBtn.classList.toggle('is-active', state.cvEnabled);
      cvBtn.textContent = `CV Brackets: ${state.cvEnabled ? 'On' : 'Off'}`;
    }
    const plumBtn = document.querySelector('[data-toggle="plum"]');
    if (plumBtn) {
      const labels = { off: 'Plum Accent: Off', every6: 'Plum Accent: Every 6th', highlights: 'Plum Accent: Highlights' };
      plumBtn.textContent = labels[state.plum];
      plumBtn.classList.toggle('is-active', state.plum !== 'off');
    }

    const fmt = {
      levels: (v) => v.toFixed(1),
      smooth: (v) => v.toFixed(1),
      stroke: (v) => v.toFixed(1),
      contrast: (v) => v.toFixed(1),
      flowSpeed: (v) => v.toFixed(1),
      radius: (v) => v.toFixed(2),
      density: (v) => v.toFixed(1),
      slip: (v) => `${v.toFixed(1)}px`,
      cadence: (v) => `${v.toFixed(1)}ms`,
    };
    Object.keys(fmt).forEach((key) => {
      const inp = document.querySelector(`[data-param="${key}"]`);
      const valEl = document.querySelector(`[data-val="${key}"]`);
      if (inp) inp.value = String(state[key]);
      if (valEl) valEl.textContent = fmt[key](state[key]);
    });
    document.querySelectorAll('[data-flow-toggle]').forEach((b) => {
      const wantPlay = b.getAttribute('data-flow-toggle') === 'play';
      const on = wantPlay === state.playing;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  // Pointer & drag-drop events on stage
  canvasWrap.addEventListener('pointermove', (e) => {
    if (!imgReady || introActive) return;
    canvasWrap.classList.add('is-interacting');
    const rect = canvasWrap.getBoundingClientRect();
    const u = (e.clientX - rect.left - frameRect.x) / Math.max(1, frameRect.w);
    const v = (e.clientY - rect.top - frameRect.y) / Math.max(1, frameRect.h);
    const inside = u > -0.08 && u < 1.08 && v > -0.05 && v < 1.05;
    pointerInside = inside;
    if (inside) {
      targetU = Math.max(0, Math.min(1, u));
      targetV = Math.max(0, Math.min(1, v));
      targetStrength = 1;
      const now = performance.now();
      if (!reducedMotion && now - lastScrambleTick > state.cadence) {
        scrambleSeed = (scrambleSeed + 1) % 9973;
        lastScrambleTick = now;
      }
    } else {
      targetStrength = 0;
    }
    requestDraw();
  }, { passive: true, signal });

  canvasWrap.addEventListener('pointerleave', () => {
    pointerInside = false;
    targetStrength = 0;
    requestDraw();
  }, { signal });

  canvasWrap.addEventListener('click', () => {
    if (introActive) return;
    state.baseMode = ALL_MODES[(ALL_MODES.indexOf(state.baseMode) + 1) % ALL_MODES.length];
    syncUiFromState();
    requestDraw();
  }, { signal });

  function handleUploadedFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 22) || 'CUSTOM IMAGE';
    loadImageSource(url, cleanName, true, true);
  }

  canvasWrap.addEventListener('dragover', (e) => e.preventDefault(), { signal });
  canvasWrap.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.[0]) handleUploadedFile(e.dataTransfer.files[0]);
  }, { signal });

  if (uploadInput) {
    uploadInput.addEventListener('change', () => {
      if (uploadInput.files?.[0]) {
        handleUploadedFile(uploadInput.files[0]);
        uploadInput.value = '';
      }
    }, { signal });
  }

  // Toolbar & Inspector controls
  document.querySelectorAll('[data-flow-toggle]').forEach((b) => {
    b.addEventListener('click', () => {
      state.playing = b.getAttribute('data-flow-toggle') === 'play';
      lastFlowTime = 0;
      if (!state.playing) {
        extractCurrentContours(flowPhase);
        renderContourBuffer();
      }
      syncUiFromState();
      requestDraw();
    }, { signal });
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.playing) {
      lastFlowTime = 0;
      requestDraw();
    }
  }, { signal });

  document.querySelectorAll('[data-base]').forEach((b) => {
    b.addEventListener('click', () => {
      state.baseMode = b.getAttribute('data-base');
      introActive = false;
      syncUiFromState();
      requestDraw();
    }, { signal });
  });

  document.querySelectorAll('[data-hover]').forEach((b) => {
    b.addEventListener('click', () => {
      const val = b.getAttribute('data-hover');
      if (val === 'all') state.hoverSet.clear();
      else if (state.hoverSet.has(val)) state.hoverSet.delete(val);
      else state.hoverSet.add(val);
      syncUiFromState();
      requestDraw();
    }, { signal });
  });

  document.querySelectorAll('[data-toggle]').forEach((b) => {
    b.addEventListener('click', () => {
      const kind = b.getAttribute('data-toggle');
      if (kind === 'curve') {
        state.densityCurve = state.densityCurve === 'coarse-to-fine' ? 'fine-to-coarse' : 'coarse-to-fine';
      } else if (kind === 'cv') {
        state.cvEnabled = !state.cvEnabled;
      } else if (kind === 'plum') {
        const cycle = ['off', 'every6', 'highlights'];
        state.plum = cycle[(cycle.indexOf(state.plum) + 1) % cycle.length];
        renderContourBuffer();
      }
      syncUiFromState();
      requestDraw();
    }, { signal });
  });

  document.querySelectorAll('[data-param]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const key = inp.getAttribute('data-param');
      state[key] = parseFloat(inp.value);
      syncUiFromState();
      if (key === 'levels' || key === 'smooth' || key === 'contrast') {
        recomputeContours();
        renderContourBuffer();
      } else if (key === 'stroke') {
        renderContourBuffer();
      }
      requestDraw();
    }, { signal });
  });

  document.querySelectorAll('[data-stage-size]').forEach((b) => {
    b.addEventListener('click', () => {
      const sz = b.getAttribute('data-stage-size');
      document.querySelectorAll('[data-stage-size]').forEach((x) => x.classList.toggle('is-active', x === b));
      if (mainGrid) mainGrid.setAttribute('data-size', sz);
      requestAnimationFrame(() => {
        rebuildLayers();
        requestDraw();
      });
    }, { signal });
  });

  function exportSvgSnapshot() {
    const rw = frameRect.w || 760;
    const rh = frameRect.h || 960;
    const { bg, fgRgb, plum } = themeColors();
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rw} ${rh}" width="${rw}" height="${rh}">`,
      `<rect width="100%" height="100%" fill="${bg}"/>`,
    ];
    contourPolylines.forEach((iso) => {
      const t = Math.max(0, Math.min(1, (iso.level - 0.045) / 0.88));
      const edgeFade = Math.min(1, (iso.level - 0.035) / 0.06, (0.94 - iso.level) / 0.06);
      const wIdx = typeof iso.worldIdx === 'number' ? iso.worldIdx : iso.idx;
      const isMajor = ((wIdx % 6) + 6) % 6 === 0;
      const usePlum = (state.plum === 'every6' && isMajor) || (state.plum === 'highlights' && t > 0.72);
      const alpha = ((isMajor ? (0.36 + t * 0.58) : (0.11 + t * 0.46)) * edgeFade).toFixed(2);
      const stroke = usePlum ? plum : `rgba(${fgRgb},${alpha})`;
      const sw = ((isMajor ? (0.85 + t * 0.45) : (0.45 + t * 0.35)) * state.stroke).toFixed(2);
      const s = iso.segs;
      let d = '';
      for (let i = 0; i < s.length; i += 4) {
        d += `M${(s[i] * rw).toFixed(1)},${(s[i + 1] * rh).toFixed(1)}L${(s[i + 2] * rw).toFixed(1)},${(s[i + 3] * rh).toFixed(1)}`;
      }
      if (d) parts.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`);
    });
    parts.push('</svg>');
    const blob = new Blob([parts.join('')], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = `optics-${state.baseMode}.svg`;
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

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
      return { ok: true, list: Array.isArray(parsed) ? parsed : [] };
    } catch {
      return { ok: false, list: [] };
    }
  }

  async function persistAuthorSpecimens(list) {
    try {
      const res = await fetch(`/__lab-specimens/${LAB_SLUG}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Labs-Author': '1' },
        body: JSON.stringify(list),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  function renderSpecimenList() {
    if (!specimenGrid || !galleryBand) return;
    galleryBand.hidden = savedSpecimens.length === 0;
    specimenGrid.innerHTML = '';
    savedSpecimens.forEach((sp) => {
      const card = document.createElement('article');
      card.className = 'op-specimen-card';
      card.innerHTML = `
        <div class="op-specimen-card-head">
          <span class="op-specimen-name"></span>
          <span class="op-specimen-meta"></span>
        </div>
        <p class="op-specimen-desc"></p>
        <div class="op-specimen-actions">
          <button type="button" class="op-btn op-btn-accent" data-load-sp>Load</button>
          ${isAuthorMode ? '<button type="button" class="op-btn" data-del-sp>Delete</button>' : ''}
        </div>
      `;
      card.querySelector('.op-specimen-name').textContent = sp.name || 'Optics Study';
      card.querySelector('.op-specimen-meta').textContent = sp.meta || '';
      card.querySelector('.op-specimen-desc').textContent = sp.desc || '';
      card.querySelector('[data-load-sp]').addEventListener('click', () => {
        if (!sp.state) return;
        Object.assign(state, sp.state);
        state.hoverSet = new Set(sp.state.hover || DEFAULTS.hover);
        recomputeContours();
        renderContourBuffer();
        syncUiFromState();
        requestDraw();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, { signal });
      const delBtn = card.querySelector('[data-del-sp]');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          const next = savedSpecimens.filter((item) => item.id !== sp.id);
          const ok = await persistAuthorSpecimens(next);
          if (ok) {
            savedSpecimens = next;
            renderSpecimenList();
          }
        }, { signal });
      }
      specimenGrid.appendChild(card);
    });
  }

  async function saveCurrentSpecimen() {
    if (!isAuthorMode || !specimensLoaded) return;
    if (isCustomImage) {
      if (saveFeedbackEl) saveFeedbackEl.textContent = 'UPLOADED IMAGES CANNOT BE SAVED TO REPO (USE EXPORT PNG / SVG)';
      return;
    }
    const rawName = saveNameInput ? saveNameInput.value.trim() : '';
    const finalName = rawName || `Optics #${String(savedSpecimens.length + 1).padStart(2, '0')}`;
    const entry = {
      id: `optics-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: finalName,
      meta: `${state.levels} LVL · S${state.smooth}`,
      desc: `${state.levels} iso-levels, smooth ${state.smooth}, stroke ${state.stroke.toFixed(1)}, contrast ${state.contrast.toFixed(2)}, flow ${state.flowSpeed.toFixed(1)}.`,
      state: {
        baseMode: state.baseMode,
        hover: [...state.hoverSet],
        densityCurve: state.densityCurve,
        cvEnabled: state.cvEnabled,
        levels: state.levels,
        smooth: state.smooth,
        stroke: state.stroke,
        contrast: state.contrast,
        flowSpeed: state.flowSpeed,
        plum: state.plum,
        radius: state.radius,
        density: state.density,
        slip: state.slip,
        cadence: state.cadence,
      },
    };
    const next = [entry, ...savedSpecimens].slice(0, 24);
    const ok = await persistAuthorSpecimens(next);
    if (!ok) {
      if (saveFeedbackEl) saveFeedbackEl.textContent = 'SAVE FAILED (LOCAL DEV SERVER REQUIRED)';
      return;
    }
    savedSpecimens = next;
    if (saveNameInput) saveNameInput.value = '';
    if (saveFeedbackEl) {
      saveFeedbackEl.textContent = `SAVED "${finalName.toUpperCase()}" TO REPO`;
      setTimeout(() => { if (saveFeedbackEl) saveFeedbackEl.textContent = ''; }, 2600);
    }
    renderSpecimenList();
  }

  document.querySelectorAll('[data-action]').forEach((b) => {
    b.addEventListener('click', () => {
      const act = b.getAttribute('data-action');
      if (act === 'replay-intro') startIntro();
      else if (act === 'upload-image') uploadInput?.click();
      else if (act === 'randomize') {
        state.levels = 16 + Math.floor(Math.random() * 18) * 2;
        state.smooth = 1 + Math.floor(Math.random() * 4);
        state.stroke = Number((0.7 + Math.random() * 1.2).toFixed(1));
        state.contrast = Number((0.9 + Math.random() * 0.8).toFixed(2));
        state.plum = ['off', 'every6', 'highlights'][Math.floor(Math.random() * 3)];
        recomputeContours();
        renderContourBuffer();
        syncUiFromState();
        requestDraw();
      } else if (act === 'reset') {
        Object.assign(state, {
          baseMode: DEFAULTS.baseMode,
          densityCurve: DEFAULTS.densityCurve,
          cvEnabled: DEFAULTS.cvEnabled,
          levels: DEFAULTS.levels,
          smooth: DEFAULTS.smooth,
          stroke: DEFAULTS.stroke,
          contrast: DEFAULTS.contrast,
          flowSpeed: DEFAULTS.flowSpeed,
          playing: !reducedMotion,
          plum: DEFAULTS.plum,
          radius: DEFAULTS.radius,
          density: DEFAULTS.density,
          slip: DEFAULTS.slip,
          cadence: DEFAULTS.cadence,
        });
        state.hoverSet = new Set(DEFAULTS.hover);
        recomputeContours();
        renderContourBuffer();
        syncUiFromState();
        requestDraw();
      } else if (act === 'export-png') {
        const a = document.createElement('a');
        a.download = `optics-${state.baseMode}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      } else if (act === 'export-svg') {
        exportSvgSnapshot();
      } else if (act === 'save-specimen') {
        saveCurrentSpecimen();
      }
    }, { signal });
  });

  if (saveNameInput) {
    saveNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); saveCurrentSpecimen(); }
    }, { signal });
  }

  const ro = new ResizeObserver(() => {
    if (!imgReady || destroyed) return;
    rebuildLayers();
    requestDraw();
  });
  ro.observe(canvasWrap);

  const themeMo = new MutationObserver(() => {
    if (!imgReady || destroyed) return;
    rebuildLayers();
    requestDraw();
  });
  themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  window.__labsTeardown = () => {
    destroyed = true;
    ac.abort();
    ro.disconnect();
    themeMo.disconnect();
    if (rafId) cancelAnimationFrame(rafId);
  };

  syncUiFromState();
  loadImageSource('/media/about/josh-portrait.webp', 'JOSH MATEO', false);
  Promise.all([fetchSavedSpecimens(), detectAuthorMode()]).then(([result, author]) => {
    if (destroyed) return;
    specimensLoaded = result.ok;
    savedSpecimens = result.list;
    isAuthorMode = author;
    if (authorSaveBar) authorSaveBar.hidden = !(isAuthorMode && specimensLoaded);
    renderSpecimenList();
  });
}

mount();
