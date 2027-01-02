const TAU = Math.PI * 2;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Real portrait topographic field for 03 Optics optical slide (matches /labs/optics/ aspect & 32-level styling 1:1)
const OPTICS_PORTRAIT = (() => {
  const state = { ready: false, w: 160, h: 100, field: null };
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const w = state.w;
    const h = state.h;
    const nw = img.naturalWidth || 682;
    const nh = img.naturalHeight || 1024;
    const boxAspect = w / h;
    const natAspect = nw / nh;
    let sx = 0, sy = 0, sw = nw, sh = nh;
    if (boxAspect > natAspect) {
      sh = nw / boxAspect;
      sy = Math.max(0, Math.min(nh - sh, (nh - sh) * 0.06));
    } else {
      sw = nh * boxAspect;
      sx = (nw - sw) * 0.5;
    }
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    octx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    const raw = octx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1) {
      const ny = y / h;
      for (let x = 0; x < w; x += 1) {
        const nx = x / w;
        const i = (y * w + x) * 4;
        let l = (0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2]) / 255;
        const srcU = (sx + nx * sw) / nw;
        const srcV = (sy + ny * sh) / nh;
        const rightFade = srcU > 0.72 && srcV < 0.46 ? Math.max(0.04, 1 - ((srcU - 0.72) / 0.14)) : 1;
        const leftFade = srcU < 0.22 && srcV < 0.44 ? Math.max(0.04, srcU / 0.22) : 1;
        l *= rightFade * leftFade;
        if (srcV < 0.45 && srcU > 0.24 && srcU < 0.72) l = Math.pow(l, 0.88) * 1.10;
        else if (srcV >= 0.46) l *= 0.86;
        l = Math.max(0, Math.min(1, (l - 0.5) * 1.2 + 0.5));
        lum[y * w + x] = l;
      }
    }
    // 3-pass Gaussian blur matching detail page Smooth: 3
    const k = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136];
    let a = lum;
    let b = new Float32Array(w * h);
    for (let pass = 0; pass < 3; pass += 1) {
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          let s = 0;
          for (let j = -2; j <= 2; j += 1) s += a[y * w + Math.max(0, Math.min(w - 1, x + j))] * k[j + 2];
          b[y * w + x] = s;
        }
      }
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          let s = 0;
          for (let j = -2; j <= 2; j += 1) s += b[Math.max(0, Math.min(h - 1, y + j)) * w + x] * k[j + 2];
          a[y * w + x] = s;
        }
      }
    }
    state.field = a;
    state.ready = true;
  };
  img.src = '/media/about/josh-portrait.webp';
  return state;
})();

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

const STUDIES = [
  {
    id: '01',
    name: 'Sculpt',
    wordTop: 'Sculpt',
    wordBot: 'Contours',
    cat: '3D SCULPTURE',
    domain: 'TOPOGRAPHY',
    subtag: '',
    status: 'ACTIVE',
    draft: false,
    href: '/labs/sculpt/',
    ctaLabel: 'Enter Sculpt',
    desc: "Life isn't truly flat. Inspired by the Japanese water patterns in traditional kimono textiles and the sleeves on my legs, this piece gives suspended contour lines real depth.",
    inquiry: 'Manipulate contours and glass-like textures to disrupt the equilibrium.',
    formula: 'contour(z) = Project3D(Shape_k(theta), depth)',
    fps: 'NO-COLLIDE 3D',
    specs: ['3D Contours', 'Multi-Shape'],
    tools: ['Home sculpture', 'Shape Depth 0..1.6', 'Multi-shape 1..6', 'Save + SVG'],
    art: 'glass',
  },
  {
    id: '02',
    name: 'Glitch',
    wordTop: 'Glitch',
    wordBot: 'Signal',
    cat: 'SIGNAL SLICE',
    domain: 'CHROMATIC',
    subtag: '',
    status: 'ACTIVE',
    draft: false,
    href: '/labs/glitch/',
    ctaLabel: 'Enter Glitch',
    desc: "A little hiccup where the machine forgets its lines for a second. There's no vomit on these, I promise.",
    inquiry: 'Manipulate timing, shear, and chromatic splits to disrupt the signal.',
    formula: 'slice(y_k) = HalftoneSkull(x + dx_k) + RGB(+-c)',
    fps: 'STEPPED HZ',
    specs: ['Halftone Matrix', 'Clip-Path SVG'],
    tools: ['Halftone skull', 'Image upload', 'Chromatic RGB', 'Save specimen'],
    art: 'skull',
  },
  {
    id: '03',
    name: 'Optics',
    wordTop: 'Optics',
    wordBot: 'Relief',
    cat: 'PORTRAIT RELIEF',
    domain: 'TOPOGRAPHY',
    subtag: '',
    status: 'ACTIVE',
    draft: false,
    href: '/labs/optics/',
    ctaLabel: 'Enter Optics',
    desc: 'Color dissolves through controlled distortion into 32-level topographic contours, blooming per-cell ASCII and halftone dots on hover.',
    inquiry: 'Tune contour density, smoothing, and multi-layer hover bloom on any portrait or uploaded image.',
    formula: 'iso(x,y) = MarchingSquares(Luma, 32) + Bloom(ASCII, Dots)',
    fps: 'PER-CELL BLOOM',
    specs: ['32 Iso-Levels', 'Per-Cell Bloom'],
    tools: ['32-level contour', 'Multi-select hover', 'Image upload', 'PNG export'],
    art: 'optics',
  },
];

(() => {
  const el = typeof document !== 'undefined' ? document.getElementById('labs-dossier-data') : null;
  if (!el) return;
  try {
    const items = JSON.parse(el.textContent || '[]');
    if (!Array.isArray(items)) return;
    for (const patch of items) {
      if (!patch || typeof patch !== 'object') continue;
      const target = STUDIES.find(
        (s) => s.id === patch.id || (patch.slug && s.href === `/labs/${patch.slug}/`)
      );
      if (!target) continue;
      for (const key of ['name', 'domain', 'status', 'desc', 'inquiry', 'fps', 'specs', 'tools']) {
        if (patch[key] !== undefined) target[key] = patch[key];
      }
    }
  } catch {
    /* keep static fallback STUDIES */
  }
})();

export function mount(opts = {}) {
  if (typeof window.__labsTeardown === 'function') {
    try { window.__labsTeardown(); } catch { /* ignore */ }
  }
  const ac = new AbortController();
  const { signal } = ac;

  const stageEl = document.querySelector('[data-dm-stage]');
  if (!stageEl) return;
const viewportEl = document.querySelector('[data-dm-viewport]');
const frameOverlayEl = document.querySelector('.dm-frame-overlay');
const railEl = document.querySelector('[data-dm-dossier]');
const topCardEl = document.querySelector('.dm-float-card--top');
const botCardEl = document.querySelector('.dm-float-card--bottom');
const viewSwitchEl = document.querySelector('.dm-view-switch');
const stackedMql = window.matchMedia('(max-width: 1024px)');
const isDesktopSplit = () => !stackedMql.matches;
const indexListEl = document.querySelector('[data-dm-index]');
let displayCanvas = document.querySelector('[data-dm-canvas]');
const enterHitEl = document.querySelector('[data-dm-enter]');
const gridHitsWrapEl = document.querySelector('[data-dm-grid-hits]');
const gridHitEls = [...document.querySelectorAll('[data-grid-hit]')];
const bigNumEl = document.querySelector('[data-dm-big-num]');
const panelH1El = document.querySelector('[data-dm-panel-h1]');
const coordsEl = document.querySelector('[data-dm-coords]');
const subtagEl = document.querySelector('[data-dm-subtag]');
const statusEl = document.querySelector('[data-dm-status]');
const dotEl = document.querySelector('[data-dm-dot]');
const domainEl = document.querySelector('[data-dm-domain]');
const descEl = document.querySelector('[data-dm-desc]');
const formulaEl = document.querySelector('[data-dm-formula]');
const fpsEl = document.querySelector('[data-dm-fps]');
const spec0El = document.querySelector('[data-dm-spec-0]');
const spec1El = document.querySelector('[data-dm-spec-1]');
const toolsEl = document.querySelector('[data-dm-tools]');
const ctaEl = document.querySelector('[data-dm-cta]');
const ctaLabelEl = document.querySelector('[data-dm-cta-label]');
const ctaCodeEl = document.querySelector('[data-dm-cta-code]');
const floatTagEl = document.querySelector('[data-dm-float-tag]');
const indexRows = [...document.querySelectorAll('[data-select-study]')];

// 3 separate 2D layers -> WebGL2:
const sceneCanvas = document.createElement('canvas');
const sCtx = sceneCanvas.getContext('2d');
const gridCanvas = document.createElement('canvas');
const gCtx = gridCanvas.getContext('2d');
const bgCanvas = document.createElement('canvas');
const bCtx = bgCanvas.getContext('2d');

const DIFF_SCALE = 0.75;
const diffCanvas = document.createElement('canvas');
const dCtx = diffCanvas.getContext('2d');
const staticBlurCanvas = document.createElement('canvas');
const sbCtx = staticBlurCanvas.getContext('2d');
const miniScratchCanvas = document.createElement('canvas');
const msCtx = miniScratchCanvas.getContext('2d');

const ART_BASE_W = 760;
const ART_BASE_H = 460;
let artPixelW = ART_BASE_W;
let artPixelH = ART_BASE_H;
const studyFaceCache = Array.from({ length: STUDIES.length * 2 }, () => {
  const c = document.createElement('canvas');
  c.width = ART_BASE_W;
  c.height = ART_BASE_H;
  return {
    canvas: c,
    ctx: c.getContext('2d'),
    ready: false,
    lastTime: -999,
    clockSec: -1,
    themeKey: -1,
  };
});

function invalidateArtCache() {
  for (let i = 0; i < studyFaceCache.length; i += 1) {
    studyFaceCache[i].ready = false;
    studyFaceCache[i].lastTime = -999;
    studyFaceCache[i].clockSec = -1;
  }
}

const frostTile = document.createElement('canvas');
frostTile.width = 128;
frostTile.height = 128;
(() => {
  const fCtx = frostTile.getContext('2d');
  const img = fCtx.createImageData(128, 128);
  let seed = 2463534242;
  for (let i = 0; i < img.data.length; i += 4) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const v = (seed >>> 0) % 255;
    img.data[i] = v > 128 ? 245 : 140;
    img.data[i + 1] = v > 128 ? 255 : 175;
    img.data[i + 2] = v > 128 ? 252 : 170;
    img.data[i + 3] = (v % 46);
  }
  fCtx.putImageData(img, 0, 0);
})();

let W = window.innerWidth;
let H = window.innerHeight;
let DPR = Math.min(window.devicePixelRatio || 1, 2);

let layoutDirty = true;
let gridDirty = true;
let bgDirty = true;
let sceneForceDirty = true;
let staticBlurDirty = true;
let gridTexDirty = true;
let bgTexDirty = true;
let sceneTexDirty = true;
let wasScramblingBg = false;
let isBooted = false;
let isViewportVisible = true;
let rafId = 0;
let peekTimerId = 0;
let lastLoopNow = 0;
let lastGlassActiveAt = performance.now();
let animTime = 0;
let introElapsed = reduced ? 2.0 : 0;
let scrambleClock = 0;
let pendingCoordX = -1;
let pendingCoordY = -1;
let shownCoordX = -1;
let shownCoordY = -1;
let lastHitStyleKey = '';
let lastTagText = '';
let lastTagVisible = false;

let layout = {
  desktopSplit: isDesktopSplit(),
  navH: 64,
  frameLeft: 32,
  frameRight: W - 32,
  railLeft: Math.round(W * 0.66),
  railInnerX: Math.round(W * 0.66) + 52,
  stageLeft: 32,
  stageRight: Math.round(W * 0.66),
  stageCenterX: Math.round(W * 0.35),
  topCardTop: 80,
  topCardBot: 300,
  botCardTop: 580,
  botCardBot: 750,
  viewSwitchTop: 650,
  viewSwitchBot: 684,
  viewSwitchRight: 212,
  rowYs: [],
};

let viewMode = 'optical'; // 'optical' | 'grid'
let gridMix = 0; // 0 = 1-point optical stack, 1 = 3-column specimen grid
let targetGridMix = 0;
let gridScrollY = 0;
let gridTargetScrollY = 0;
let gridMaxScrollY = 0;
let hoveredGridIdx = -1;
const gridCellTargetX = new Float32Array(STUDIES.length);
const gridCellTargetY = new Float32Array(STUDIES.length);
const gridCellSkewX = new Float32Array(STUDIES.length);
const gridCellSkewY = new Float32Array(STUDIES.length);
const gridCellHover = new Float32Array(STUDIES.length);
const studyFaceTime = new Float32Array(STUDIES.length).fill(0.4);
let gridCellRects = [];
const lastGridHitKeys = Array.from({ length: STUDIES.length }, () => '');

let activeIdx = 0;
let scrollPos = 0;
let targetPos = 0;
let scrollVel = 0;
let settleBloom = 1;
let isSettledState = true;
let centerHover = 0;
let isCenterHovered = false;
let enterZoom = 0;

let ptrX = W * 0.35;
let ptrY = H * 0.5;
let normX = 0;
let normY = 0;
let smoothNx = 0;
let smoothNy = 0;
let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let dragStartPos = 0;
let dragMoved = false;
let lastPointerY = 0;
let dragPointerType = 'mouse';

let projectedPlates = [];
let glassAreaRect = { left: 140, right: 860, top: 140, bottom: 780 };

let bgRestStart = -99;
let bgRestWord = 0;
let bgRestIndices = [];
let nextRestPeekAt = 1.8;

const STATIC_SCRAMBLE_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function cancelBgStaticScramble() {
  if (bgRestStart > 0) {
    bgRestStart = -99;
    bgRestIndices = [];
    bgDirty = true;
  }
  scheduleRestPeekTimer();
}

function triggerBgStaticScrambleNow() {
}

function scheduleRestPeekTimer() {
  if (peekTimerId) clearTimeout(peekTimerId);
  if (reduced || document.hidden || !isViewportVisible) return;
  const delayMs = Math.round(3200 + Math.random() * 1600);
  peekTimerId = setTimeout(() => {
    peekTimerId = 0;
    if (isSettledState && !document.hidden && isViewportVisible) {
      triggerBgStaticScrambleNow(scrambleClock);
    }
    scheduleRestPeekTimer();
  }, delayMs);
}

function parseColorToRGB01(str, fallback = [0.047, 0.051, 0.059]) {
  const ctx = parseColorToRGB01._ctx || (parseColorToRGB01._ctx = document.createElement('canvas').getContext('2d'));
  ctx.fillStyle = '#0c0d0f';
  ctx.fillStyle = str || '#0c0d0f';
  const c = ctx.fillStyle;
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    return [
      parseInt(hex.slice(0, 2), 16) / 255,
      parseInt(hex.slice(2, 4), 16) / 255,
      parseInt(hex.slice(4, 6), 16) / 255,
    ];
  }
  const m = c.match(/[\d.]+/g);
  if (m && m.length >= 3) return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
  return fallback;
}

let theme = {
  bg: '#0c0d0f',
  bgRgb: [0.047, 0.051, 0.059],
  surface: '#131518',
  ink: '#f2f3f5',
  muted: '#8c919b',
  plum: '#c96ae8',
  isPaper: false,
};

function syncTheme() {
  const s = getComputedStyle(document.documentElement);
  const bg = s.getPropertyValue('--bg').trim() || '#0c0d0f';
  const surface = s.getPropertyValue('--bg-elevated').trim() || '#131518';
  const ink = s.getPropertyValue('--ink').trim() || '#f2f3f5';
  const muted = s.getPropertyValue('--ink-muted').trim() || '#8c919b';
  const plum = s.getPropertyValue('--accent-plum').trim() || '#c96ae8';
  theme = {
    bg,
    bgRgb: parseColorToRGB01(bg),
    surface,
    ink,
    muted,
    plum,
    isPaper: document.documentElement.getAttribute('data-theme') === 'paper',
  };
  gridDirty = true;
  bgDirty = true;
  sceneForceDirty = true;
  staticBlurDirty = true;
  invalidateArtCache();
  drawAllBarcodes();
  requestWake(true);
}

// 3. WEBGL2 3-LAYER COMPOSITOR:
let gl = null;
let glProg = null;
let glTex = null;
let glGridTex = null;
let glBgTex = null;
let glLoc = null;

function buildGlResources() {
  if (!gl) return false;

  const vsSrc = `#version 300 es
    in vec2 aPos;
    out vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const fsSrc = `#version 300 es
    precision highp float;
    in vec2 vUv;
    out vec4 fragColor;

    uniform sampler2D uScene;
    uniform sampler2D uGrid;
    uniform sampler2D uBg;
    uniform vec2 uRes;
    uniform vec3 uPaper;
    uniform float uVel;
    uniform float uOpticalMix;
    uniform vec2 uFocusNdc;
    uniform vec2 uWordFocusNdc;
    uniform vec4 uWordBoundsUv;
    uniform float uTopEndNdc;
    uniform float uTopSlopeNdc;
    uniform float uTopPeakNdc;
    uniform float uBotStartNdc;
    uniform float uBotEndNdc;

    float softplus(float x, float w) {
      float z = x / w;
      if (z > 16.0) return x;
      if (z < -16.0) return 0.0;
      return w * log(1.0 + exp(z));
    }

    vec3 spectrum(float t) {
      // Achromatic optical core with subtle Personal Plum / cool-slate edge dispersion (no neon green)
      float edge = abs(t - 0.5) * 2.0;
      float plumBand = smoothstep(0.15, 0.95, t);
      float coolBand = 1.0 - smoothstep(0.05, 0.85, t);
      vec3 c = vec3(
        0.74 + 0.18 * plumBand,
        0.72 - 0.08 * edge,
        0.76 + 0.12 * coolBand + 0.08 * plumBand
      );
      return c;
    }

    vec4 sampleTex(sampler2D tex, vec2 uv, float lod) {
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
      return textureLod(tex, uv, lod);
    }

    // Light progressive blur on the right-aligned display words (premultiplied)
    vec3 sampleLightBlurredBg(vec2 uv, vec2 p, float hash) {
      // Focal point locked right onto the middle grid line where top baseline & bottom cap meet
      vec2 wordFocus = uWordFocusNdc;
      vec2 dVec = p - wordFocus;
      float aspect = uRes.x / max(uRes.y, 1.0);
      float r = length(vec2(dVec.x * aspect * 0.7, dVec.y));
      float bDeep = softplus(r - 0.14, 0.18);

      if (bDeep < 0.002) {
        vec4 c0 = sampleTex(uBg, uv, 0.0);
        return uPaper * (1.0 - c0.a) + c0.rgb;
      }

      const int BG_TAPS = 8;
      vec3 accPremul = vec3(0.0);
      float accA = 0.0;
      float pull = 0.015 * pow(bDeep, 1.15);
      float lodBase = clamp(pow(bDeep, 1.05) * 1.45, 0.0, 2.2);

      for (int i = 0; i < BG_TAPS; i++) {
        float t = (float(i) + fract(hash + float(i) * 0.618034)) / float(BG_TAPS);
        vec2 qb = wordFocus + dVec / (1.0 + pull * t);
        vec4 s = sampleTex(uBg, qb * 0.5 + 0.5, lodBase * (0.4 + 0.6 * t));
        accPremul += s.rgb;
        accA += s.a;
      }
      vec3 premul = accPremul / float(BG_TAPS);
      float a = clamp(accA / float(BG_TAPS), 0.0, 1.0);
      return uPaper * (1.0 - a) + premul;
    }

    vec3 compositeOpticalScene(
      vec3 baseCol,
      vec2 p,
      float hash,
      float flareAmt,
      float smearAmt,
      float dispAmt,
      float blurAmt,
      float vibranceAmt
    ) {
      const int SAMPLES = 12;
      vec3 accPremul = vec3(0.0);
      vec3 accAlpha = vec3(0.0);
      vec3 accWeight = vec3(0.0);

      for (int i = 0; i < SAMPLES; i++) {
        float t = (float(i) + fract(hash + float(i) * 0.618034)) / float(SAMPLES);
        float spread = (t - 0.5) * 2.0;
        vec2 q = p;

        q.y += (t - 0.38) * smearAmt;
        float axisX = uFocusNdc.x;
        float f = 1.0 + flareAmt * (1.0 + dispAmt * spread);
        q.x = axisX + (q.x - axisX) / f;

        vec2 suv = clamp(q * 0.5 + 0.5, vec2(0.001), vec2(0.999));
        float pixelSpan = abs(smearAmt) * max(uRes.x, uRes.y) * 0.5 / float(SAMPLES);
        float lod = clamp(log2(exp2(blurAmt) + pixelSpan), 0.0, 5.2);

        vec4 s = textureLod(uScene, suv, lod);
        vec3 w = spectrum(t);
        accPremul += s.rgb * w;
        accAlpha += vec3(s.a) * w;
        accWeight += w;
      }

      vec3 premul = accPremul / max(accWeight, vec3(1e-4));
      vec3 alphaCh = accAlpha / max(accWeight, vec3(1e-4));
      float alpha = clamp((alphaCh.r + alphaCh.g + alphaCh.b) / 3.0, 0.0, 1.0);

      float luma = dot(premul, vec3(0.299, 0.587, 0.114));
      float sat = length(premul - vec3(luma));
      premul = mix(vec3(luma), premul, 1.0 + vibranceAmt * smoothstep(0.005, 0.18, sat));

      return baseCol * (1.0 - alpha) + premul;
    }

    void main() {
      vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
      vec2 p = uv * 2.0 - 1.0;
      float hash = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);

      // 1. Base ground + right-aligned background typography in the middle-right 01/02 bay
      vec3 baseCol = (
        uv.x < uWordBoundsUv.x ||
        uv.x > uWordBoundsUv.z ||
        uv.y < uWordBoundsUv.y ||
        uv.y > uWordBoundsUv.w
      )
        ? uPaper
        : sampleLightBlurredBg(uv, p, hash);

      // 2. Razor-sharp unbent 1px Swiss architectural grid (NEVER bent by optical flare!)
      vec4 gridPx = textureLod(uGrid, uv, 0.0);
      baseCol = baseCol * (1.0 - gridPx.a) + gridPx.rgb;

      // 3. Foreground 3D Glass Stack / 3-Column Specimen Grid:
      //    - Bottom optical refraction & blur (p.y > uBotStartNdc) stays active in BOTH Optical & Grid Views!
      //    - Top rear-row softness (p.y < topHorizon) applies strictly to the 1-point Optical Stack (uOpticalMix).
      float topHorizon = uTopEndNdc + uTopSlopeNdc * (p.x - uFocusNdc.x);

      if (p.y <= uBotStartNdc && (uOpticalMix <= 0.001 || p.y >= topHorizon)) {
        vec4 sharp = textureLod(uScene, uv, 0.0);
        fragColor = vec4(baseCol * (1.0 - sharp.a) + sharp.rgb, 1.0);
        return;
      }

      if (p.y < topHorizon && uOpticalMix > 0.001) {
        float rawTop = clamp((topHorizon - p.y) / max(0.05, topHorizon - uTopPeakNdc), 0.0, 1.0);
        float topDeep = rawTop * rawTop * rawTop * (rawTop * (rawTop * 6.0 - 15.0) + 10.0) * uOpticalMix;
        float topVel = 1.0 + uVel * 0.25;
        vec3 rearRgb = compositeOpticalScene(
          baseCol,
          p,
          hash,
          0.036 * topDeep * topVel,
          -0.018 * topDeep * topVel,
          0.74,
          1.62 * topDeep,
          0.30 * topDeep
        );
        fragColor = vec4(rearRgb, 1.0);
        return;
      }

      float raw = clamp((p.y - uBotStartNdc) / max(0.05, uBotEndNdc - uBotStartNdc), 0.0, 1.0);
      float deep = raw * raw * raw * (raw * (raw * 6.0 - 15.0) + 10.0);
      float velBoost = 1.0 + uVel * 0.28;
      float flareScale = mix(0.12, 0.24, uOpticalMix);
      vec3 botRgb = compositeOpticalScene(
        baseCol,
        p,
        hash,
        flareScale * deep * velBoost,
        0.075 * deep * velBoost,
        0.38,
        2.10 * deep,
        0.10 * deep
      );
      // Dissolve exiting optical refraction cleanly into substrate before the footer vinyl zone
      float footerClear = smoothstep(0.18, 0.72, raw);
      botRgb = mix(botRgb, uPaper, footerClear);
      fragColor = vec4(botRgb, 1.0);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
    return sh;
  }

  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return false;

  glProg = gl.createProgram();
  gl.attachShader(glProg, vs);
  gl.attachShader(glProg, fs);
  gl.linkProgram(glProg);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(glProg, gl.LINK_STATUS)) return false;

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(glProg, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  function createMipTex(mip = true) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  glTex = createMipTex(true);
  glGridTex = createMipTex(false);
  glBgTex = createMipTex(true);

  glLoc = {
    uScene: gl.getUniformLocation(glProg, 'uScene'),
    uGrid: gl.getUniformLocation(glProg, 'uGrid'),
    uBg: gl.getUniformLocation(glProg, 'uBg'),
    uRes: gl.getUniformLocation(glProg, 'uRes'),
    uPaper: gl.getUniformLocation(glProg, 'uPaper'),
    uVel: gl.getUniformLocation(glProg, 'uVel'),
    uOpticalMix: gl.getUniformLocation(glProg, 'uOpticalMix'),
    uFocusNdc: gl.getUniformLocation(glProg, 'uFocusNdc'),
    uWordFocusNdc: gl.getUniformLocation(glProg, 'uWordFocusNdc'),
    uWordBoundsUv: gl.getUniformLocation(glProg, 'uWordBoundsUv'),
    uTopEndNdc: gl.getUniformLocation(glProg, 'uTopEndNdc'),
    uTopSlopeNdc: gl.getUniformLocation(glProg, 'uTopSlopeNdc'),
    uTopPeakNdc: gl.getUniformLocation(glProg, 'uTopPeakNdc'),
    uBotStartNdc: gl.getUniformLocation(glProg, 'uBotStartNdc'),
    uBotEndNdc: gl.getUniformLocation(glProg, 'uBotEndNdc'),
  };

  return true;
}

function initWebGL2() {
  if (!displayCanvas) return false;
  gl = displayCanvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return false;

  if (!buildGlResources()) {
    // A canvas bound to webgl2 cannot later acquire a 2d context; replace with a clean canvas for fallback
    const replacement = displayCanvas.cloneNode(false);
    displayCanvas.replaceWith(replacement);
    displayCanvas = replacement;
    gl = null;
    glProg = null;
    return false;
  }

  displayCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    glProg = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });
  displayCanvas.addEventListener('webglcontextrestored', () => {
    if (!buildGlResources()) return;
    allocateGlTextures();
    gridDirty = true;
    bgDirty = true;
    sceneForceDirty = true;
    requestWake(true);
  });

  return true;
}

function allocateGlTextures() {
  if (!hasWebGL || !gl) return;
  gl.bindTexture(gl.TEXTURE_2D, glTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sceneCanvas.width, sceneCanvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gl.bindTexture(gl.TEXTURE_2D, glGridTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gridCanvas.width, gridCanvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gl.bindTexture(gl.TEXTURE_2D, glBgTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bgCanvas.width, bgCanvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gridTexDirty = true;
  bgTexDirty = true;
  sceneTexDirty = true;
}

const hasWebGL = initWebGL2();

function drawBarcode(canvasEl, seedStr) {
  const ctx = canvasEl.getContext('2d');
  const w = canvasEl.width;
  const h = canvasEl.height;
  ctx.clearRect(0, 0, w, h);

  let seed = 0;
  for (let i = 0; i < seedStr.length; i += 1) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  ctx.fillStyle = theme.plum;
  let x = 2;
  while (x < w - 3) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const bw = 1 + (seed % 3);
    const gap = 2 + ((seed >> 4) % 3);
    ctx.fillRect(x, 1, bw, h - 2);
    x += bw + gap;
  }
}

function drawAllBarcodes() {
  indexRows.forEach((btn, idx) => {
    const c = btn.querySelector('.dm-barcode');
    if (c && STUDIES[idx]) drawBarcode(c, STUDIES[idx].name);
  });
}

const SCRAMBLE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ/·';
const scrambleSeq = new WeakMap();
function scrambleText(el, targetText) {
  if (!el) return;
  const runId = (scrambleSeq.get(el) || 0) + 1;
  scrambleSeq.set(el, runId);
  if (reduced) {
    el.textContent = targetText;
    return;
  }
  const start = performance.now();
  const dur = 210;
  const step = (now) => {
    if (scrambleSeq.get(el) !== runId) return;
    const p = Math.min(1, (now - start) / dur);
    let out = '';
    for (let i = 0; i < targetText.length; i += 1) {
      const ch = targetText[i];
      if (ch === ' ' || p > i / targetText.length) out += ch;
      else out += SCRAMBLE_CHARS[(Math.floor(now * 0.05) + i * 7) % SCRAMBLE_CHARS.length];
    }
    el.textContent = out;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function setMaskedWords(el, text) {
  if (!el) return;
  if (reduced) {
    el.textContent = text;
    return;
  }
  const frag = document.createDocumentFragment();
  const words = text.split(' ');
  for (let i = 0; i < words.length; i += 1) {
    if (i > 0) frag.appendChild(document.createTextNode(' '));
    const wrap = document.createElement('span');
    wrap.className = 'dm-word-wrap';
    const inner = document.createElement('span');
    inner.className = 'dm-word-inner';
    inner.style.setProperty('--wi', String(i));
    inner.textContent = words[i];
    wrap.appendChild(inner);
    frag.appendChild(wrap);
  }
  el.replaceChildren(frag);
}

let currentNowSec = 0;

function updateDossier(idx, immediate = false) {
  const study = STUDIES[idx];
  if (!study) return;

  indexRows.forEach((btn, i) => btn.classList.toggle('is-active', i === idx));
  const activeRowBtn = indexRows[idx];
  if (activeRowBtn && indexListEl) {
    const rowTop = activeRowBtn.offsetTop - indexListEl.offsetTop;
    const rowBot = rowTop + activeRowBtn.offsetHeight;
    const viewTop = indexListEl.scrollTop;
    const viewBot = viewTop + indexListEl.clientHeight;
    if (rowTop < viewTop) {
      indexListEl.scrollTop = Math.max(0, rowTop - 4);
    } else if (rowBot > viewBot) {
      indexListEl.scrollTop = rowBot - indexListEl.clientHeight + 4;
    }
  }
  const totalStr = String(STUDIES.length).padStart(2, '0');
  const setField = (el, val) => {
    if (!el) return;
    if (immediate) el.textContent = val;
    else scrambleText(el, val);
  };
  setField(bigNumEl, study.id);
  setField(panelH1El, study.name.toUpperCase());
  setField(statusEl, study.status);
  setField(domainEl, study.domain);
  if (subtagEl && study.subtag) setField(subtagEl, study.subtag);
  setField(fpsEl, study.fps);
  setField(spec0El, study.specs[0]);
  setField(spec1El, study.specs[1]);
  setField(ctaCodeEl, `F.${study.id}`);

  if (dotEl) dotEl.classList.toggle('is-draft', study.draft);
  if (immediate) {
    if (descEl) descEl.textContent = study.desc;
  } else {
    setMaskedWords(descEl, study.desc);
  }
  if (formulaEl) formulaEl.textContent = study.formula;

  if (toolsEl) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < study.tools.length; i += 1) {
      const li = document.createElement('li');
      li.textContent = study.tools[i];
      frag.appendChild(li);
    }
    toolsEl.replaceChildren(frag);
  }

  if (ctaEl) ctaEl.href = study.href;
  if (ctaLabelEl) ctaLabelEl.textContent = study.ctaLabel;
  if (enterHitEl) {
    enterHitEl.href = study.href;
    enterHitEl.setAttribute('aria-label', `Enter ${study.name} study`);
  }

  cancelBgStaticScramble();
  bgDirty = true;
  sceneForceDirty = true;
}

function drawGraphicOnGlassFace(ctx, study, w, h, t, isMono = false) {
  ctx.clearRect(0, 0, w, h);
  const isDark = !theme.isPaper;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const monoFocal = isDark ? 'rgba(226, 232, 238, 0.86)' : 'rgba(28, 34, 40, 0.74)';

  ctx.save();

  if (study.art === 'glass') {
    const minDim = Math.min(w, h);
    const slices = 29;
    const ptsCount = 76;
    const stackSpread = 0.70;
    const carveDepth = 1.70;
    const carveFlare = -0.60;
    const noise = 0.40;
    const phase = 0.4 + t * 0.48;
    const baseR = minDim * 0.255;
    const scaleX = 1.20;
    const scaleY = 1.30;
    const twistX = (-33 * Math.PI / 180) * 1.45;
    const twistY = (22 * Math.PI / 180) * 1.50;
    const twistZ = (34 * Math.PI / 180) * 1.85;
    const camRx = (8 * Math.PI) / 180;
    const camRy = (10 * Math.PI) / 180;
    const cCamX = Math.cos(camRx);
    const sCamX = Math.sin(camRx);
    const cCamY = Math.cos(camRy);
    const sCamY = Math.sin(camRy);
    const totalZ = minDim * 0.44 * stackSpread;
    const riseSpan = minDim * 0.36 * stackSpread;
    const fov = Math.max(minDim * 2.15, totalZ * 2.35);
    const carveAmp = carveDepth * (0.42 + noise * 0.78);
    const angD = (a, b) => {
      let dd = (a - b) % TAU;
      if (dd > Math.PI) dd -= TAU;
      if (dd < -Math.PI) dd += TAU;
      return dd;
    };
    const fGauss = (x) => Math.exp(-x * x);

    for (let s = 0; s < slices; s += 1) {
      const d = s / (slices - 1);
      const u = d - 0.5;
      const z0 = u * totalZ;
      const spX = Math.sin(d * Math.PI) * minDim * 0.036 * stackSpread * Math.cos(phase * 0.5);
      const spY = -u * riseSpan;
      const pRx = u * twistX;
      const pRy = u * twistY;
      const pRz = u * twistZ;
      const cxP = Math.cos(pRx);
      const sxP = Math.sin(pRx);
      const cyP = Math.cos(pRy);
      const syP = Math.sin(pRy);
      const czP = Math.cos(pRz);
      const szP = Math.sin(pRz);

      const chamberMod = Math.max(0.25, 1 + carveFlare * Math.sin(d * Math.PI) * 0.65);
      const localT = phase - d * (0.4 + stackSpread * 1.4);
      const cove1 = -0.68 + Math.sin(localT * 0.42 + 10.42) * 0.18;
      const cove2 = 1.05 + Math.cos(localT * 0.36 + 20.84) * 0.18;
      const cove3 = 2.25 + Math.sin(localT * 0.40 + 0.9) * 0.16;
      const rxS = baseR * scaleX * chamberMod;
      const ryS = baseR * 0.84 * scaleY * chamberMod;

      ctx.beginPath();
      for (let i = 0; i <= ptsCount; i += 1) {
        const theta = ((i % ptsCount) / ptsCount) * TAU;
        const d1 = angD(theta, cove1) * 2.2;
        const d2 = angD(theta, cove2) * 2.5;
        const d3 = angD(theta, cove3) * 2.4;
        const rMod = Math.max(0.22, Math.min(1.55,
          1.04
            - 0.28 * carveAmp * fGauss(d1)
            - 0.22 * carveAmp * fGauss(d2)
            - 0.18 * carveAmp * fGauss(d3)
            + 0.07 * noise * Math.sin(3 * theta + localT * 0.7)
            + 0.035 * noise * Math.cos(5 * theta - localT * 0.5)
        ));
        const x0 = Math.cos(theta) * rxS * rMod;
        const y0 = Math.sin(theta) * ryS * rMod;

        const x1 = x0 * czP - y0 * szP;
        const y1 = x0 * szP + y0 * czP;
        const x2 = x1 * cyP;
        const z2 = -x1 * syP;
        const y3 = y1 * cxP - z2 * sxP;
        const z3 = y1 * sxP + z2 * cxP;

        const wx = x2 + spX;
        const wy = y3 + spY;
        const wz = z3 + z0;

        const cx1 = wx * cCamY + wz * sCamY;
        const cz1 = -wx * sCamY + wz * cCamY;
        const cy2 = wy * cCamX - cz1 * sCamX;
        const cz2 = wy * sCamX + cz1 * cCamX;

        const persp = fov / Math.max(80, fov + cz2);
        const px = cx + cx1 * persp;
        const py = cy + cy2 * persp;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const depthBell = Math.sin(d * Math.PI * 0.92 + 0.12) * Math.pow(1 - d * 0.55, 0.85);
      const op = Math.max(0.14, Math.min(0.88, 0.16 + 0.72 * depthBell));
      if (isMono) {
        ctx.strokeStyle = isDark ? `rgba(215, 220, 228, ${op * 0.78})` : `rgba(34, 38, 44, ${op * 0.72})`;
      } else {
        ctx.strokeStyle = isDark
          ? `rgba(199, 86, 141, ${op * 0.90})`
          : `rgba(133, 33, 82, ${op * 0.84})`;
      }
      ctx.lineWidth = 1.15 - d * 0.28;
      ctx.stroke();
    }
  } else if (study.art === 'skull') {
    const unit = (Math.min(w, h) * 0.78) / 200;
    const fillMain = isMono ? monoFocal : (isDark ? 'rgba(242, 243, 245, 0.92)' : 'rgba(18, 20, 24, 0.88)');
    const fillPlum = isMono ? monoFocal : theme.plum;
    const fillCyan = isMono ? monoFocal : (isDark ? 'rgba(164, 172, 186, 0.72)' : 'rgba(84, 90, 102, 0.64)');

    const drawSkullPass = (dxShift, col, eyeCol, alpha) => {
      ctx.save();
      ctx.translate(cx + dxShift, cy);
      ctx.scale(unit, unit);
      ctx.translate(-120, -100);

      ctx.fillStyle = col;
      ctx.globalAlpha = alpha * 0.45;
      ctx.beginPath();
      for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
        const d = HALFTONE_SKULL_DOTS[i];
        if (d.kind !== 'bone') continue;
        ctx.moveTo(d.x + d.r, d.y);
        ctx.arc(d.x, d.y, d.r, 0, TAU);
      }
      ctx.fill();

      ctx.fillStyle = col;
      ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath();
      for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
        const d = HALFTONE_SKULL_DOTS[i];
        if (d.kind !== 'skull') continue;
        ctx.moveTo(d.x + d.r, d.y);
        ctx.arc(d.x, d.y, d.r, 0, TAU);
      }
      ctx.fill();

      ctx.fillStyle = eyeCol;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let i = 0; i < HALFTONE_SKULL_DOTS.length; i += 1) {
        const d = HALFTONE_SKULL_DOTS[i];
        if (d.kind !== 'eye') continue;
        ctx.moveTo(d.x + d.r, d.y);
        ctx.arc(d.x, d.y, d.r, 0, TAU);
      }
      ctx.fill();

      ctx.restore();
    };

    const bands = 14;
    const bandH = h / bands;
    const stepTick = Math.floor(t * 6);
    for (let b = 0; b < bands; b += 1) {
      const hash = Math.sin(b * 12.9898 + stepTick * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const isSliced = b === 4 || b === 7 || b === 10 || frac > 0.84;
      const shift = isSliced ? ((b % 2 === 0 ? 1 : -1) * w * (0.022 + (frac * 0.024))) : 0;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, b * bandH, w, bandH + 0.5);
      ctx.clip();
      if (isSliced && !isMono) {
        drawSkullPass(shift - 5.5, fillPlum, fillPlum, 0.72);
        drawSkullPass(shift + 5.5, fillCyan, fillCyan, 0.68);
      }
      drawSkullPass(shift, fillMain, fillPlum, 1);
      ctx.restore();
    }
  } else if (study.art === 'optics') {
    const strokeMain = isMono ? monoFocal : (isDark ? 'rgba(242, 241, 237, 1)' : 'rgba(18, 19, 22, 1)');
    if (OPTICS_PORTRAIT.ready && OPTICS_PORTRAIT.field) {
      const fw = OPTICS_PORTRAIT.w;
      const fh = OPTICS_PORTRAIT.h;
      const field = OPTICS_PORTRAIT.field;
      // Preserve exact field aspect ratio inside card (cover) so proportions NEVER skew!
      const cardAspect = w / Math.max(1, h);
      const fieldAspect = fw / fh;
      let drawW = w, drawH = h, offX = 0, offY = 0;
      if (cardAspect > fieldAspect) {
        drawW = w;
        drawH = w / fieldAspect;
        offY = (h - drawH) * 0.1;
      } else {
        drawH = h;
        drawW = h * fieldAspect;
        offX = (w - drawW) * 0.5;
      }

      const numLevels = 26;
      const step = 0.88 / (numLevels + 1);
      const phase = t * 0.28;
      const frac = ((phase % 1) + 1) % 1;
      const whole = Math.floor(phase);

      ctx.lineCap = 'round';
      for (let li = 0; li <= numLevels + 1; li += 1) {
        const thr = 0.045 + (li - 1 + frac) * step;
        if (thr <= 0.035 || thr >= 0.94) continue;
        const elev = Math.max(0, Math.min(1, (thr - 0.045) / 0.88));
        const edgeFade = Math.min(1, (thr - 0.035) / 0.06, (0.94 - thr) / 0.06);
        const wIdx = li - whole;
        const isMajor = ((wIdx % 6) + 6) % 6 === 0;

        ctx.beginPath();
        for (let y = 0; y < fh - 1; y += 1) {
          for (let x = 0; x < fw - 1; x += 1) {
            const v0 = field[y * fw + x];
            const v1 = field[y * fw + x + 1];
            const v2 = field[(y + 1) * fw + x + 1];
            const v3 = field[(y + 1) * fw + x];
            const code = (v0 >= thr ? 8 : 0) | (v1 >= thr ? 4 : 0) | (v2 >= thr ? 2 : 0) | (v3 >= thr ? 1 : 0);
            if (code === 0 || code === 15) continue;
            const ip = (a, b) => (Math.abs(b - a) < 1e-5 ? 0.5 : (thr - a) / (b - a));
            const top = [x + ip(v0, v1), y];
            const right = [x + 1, y + ip(v1, v2)];
            const bot = [x + ip(v3, v2), y + 1];
            const left = [x, y + ip(v0, v3)];
            const seg = (p, q) => {
              ctx.moveTo(offX + (p[0] / (fw - 1)) * drawW, offY + (p[1] / (fh - 1)) * drawH);
              ctx.lineTo(offX + (q[0] / (fw - 1)) * drawW, offY + (q[1] / (fh - 1)) * drawH);
            };
            switch (code) {
              case 1: case 14: seg(left, bot); break;
              case 2: case 13: seg(bot, right); break;
              case 3: case 12: seg(left, right); break;
              case 4: case 11: seg(top, right); break;
              case 5: seg(left, top); seg(bot, right); break;
              case 6: case 9: seg(top, bot); break;
              case 7: case 8: seg(left, top); break;
              case 10: seg(left, bot); seg(top, right); break;
              default: break;
            }
          }
        }
        ctx.strokeStyle = strokeMain;
        ctx.globalAlpha = (isMajor ? (0.36 + elev * 0.58) : (0.11 + elev * 0.46)) * edgeFade;
        ctx.lineWidth = (isMajor ? (0.85 + elev * 0.45) : (0.45 + elev * 0.35)) * 1.4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  ctx.restore();
}

function getStudyFaceCanvas(studyIdx, study, mono, time) {
  const slotIdx = studyIdx * 2 + (mono ? 1 : 0);
  const entry = studyFaceCache[slotIdx];
  const themeKey = theme.isPaper ? 1 : 0;

  if (mono) {
    if (!entry.ready || entry.themeKey !== themeKey) {
      drawGraphicOnGlassFace(entry.ctx, study, ART_BASE_W, ART_BASE_H, 0.4, true);
      entry.ready = true;
      entry.themeKey = themeKey;
    }
    return entry.canvas;
  }

  if (study.art === 'clock') {
    const sec = Math.floor(time);
    if (!entry.ready || entry.clockSec !== sec || entry.themeKey !== themeKey) {
      drawGraphicOnGlassFace(entry.ctx, study, ART_BASE_W, ART_BASE_H, sec, false);
      entry.ready = true;
      entry.clockSec = sec;
      entry.themeKey = themeKey;
    }
    return entry.canvas;
  }

  if (!entry.ready || entry.themeKey !== themeKey || Math.abs(time - entry.lastTime) > 0.0005) {
    drawGraphicOnGlassFace(entry.ctx, study, ART_BASE_W, ART_BASE_H, time, false);
    entry.ready = true;
    entry.lastTime = time;
    entry.themeKey = themeKey;
  }
  return entry.canvas;
}

function computeGlassZoneGeometry() {
  const stageSpan = Math.max(200, layout.stageRight - layout.stageLeft);
  const zoneTop = layout.desktopSplit
    ? Math.max(layout.navH + 10, layout.topCardTop)
    : Math.max(layout.navH + 44, layout.viewSwitchBot + 12);
  const zoneBot = layout.desktopSplit
    ? Math.max(zoneTop + 180, Math.min(layout.botCardBot, layout.viewSwitchTop - 14))
    : Math.max(zoneTop + 100, layout.botCardTop - 12);
  const zoneH = Math.max(100, zoneBot - zoneTop);

  const widthRatio = layout.desktopSplit ? 0.78 : 0.92;
  const maxByWidth = Math.min(680, (stageSpan * widthRatio) / 1.095);
  const maxByHeight = (zoneH * 0.88) / 0.935;
  const minBaseW = layout.desktopSplit ? 180 : 140;
  const baseW = Math.max(minBaseW, Math.min(maxByWidth, maxByHeight));
  const baseH = baseW * 0.60;
  const slabThickness = Math.max(18, Math.round(baseW * 0.048));

  const fov = 1800;
  const settledW = baseW * 1.06;
  const settledH = baseH * 1.06;
  const frontScale = fov / (fov - (40 + slabThickness * 0.5));
  const frontScreenW = settledW * frontScale;
  const frontScreenH = settledH * frontScale;

  const stepY = baseH * 0.195;
  const totalPeekAbove = stepY * 2.35;

  const totalStackH = frontScreenH + totalPeekAbove;
  const stackTop = zoneTop + (zoneH - totalStackH) * 0.5;
  const camCenterY = stackTop + totalPeekAbove + frontScreenH * 0.5;

  return {
    baseW,
    baseH,
    slabThickness,
    stepY,
    fov,
    camCenterX: layout.stageCenterX,
    camCenterY,
    frontLeft: layout.stageCenterX - frontScreenW * 0.5,
    frontRight: layout.stageCenterX + frontScreenW * 0.5,
    frontTop: camCenterY - frontScreenH * 0.5,
    frontBot: camCenterY + frontScreenH * 0.5,
    stackTop,
    zoneTop,
    zoneBot,
  };
}

function computeGridZoneGeometry(gz, scrollY = 0) {
  const split = layout.desktopSplit;
  const bayLeft = layout.frameLeft;
  const rawBayRight = split ? layout.railLeft : layout.frameRight;
  const railGap = split
    ? Math.min(32, Math.max(20, Math.round((rawBayRight - bayLeft) * 0.025)))
    : 0;
  const contentLeft = bayLeft;
  const contentRight = Math.max(bayLeft + 240, rawBayRight - railGap);
  const contentW = Math.max(240, contentRight - contentLeft);

  let cols = 3;
  if (W < 560) cols = 1;
  else if (contentW < 620) cols = 2;
  else cols = 3;

  const rows = Math.max(1, Math.ceil(STUDIES.length / cols));
  const toggleBotY = split ? (layout.topCardTop + 34) : Math.max(layout.navH + 48, layout.viewSwitchBot + 10);
  const optStartY = split
    ? Math.max(toggleBotY + 120, Math.min(layout.botCardBot + 2, layout.viewSwitchTop - 10))
    : Math.max(toggleBotY + 120, layout.botCardTop - 10);

  const gutterX = Math.min(28, Math.max(14, Math.round(contentW * 0.022)));
  const cellScreenW = Math.max(130, (contentW - gutterX * (cols - 1)) / cols);
  const cellScreenH = cellScreenW * 0.60;
  const cellThick = Math.max(14, Math.round(cellScreenW * 0.045));
  const rowGapY = Math.round(Math.max(52, Math.min(72, cellScreenH * 0.34)));

  const firstRowTopBase = split ? layout.topCardBot : (toggleBotY + 52);
  const totalW = cellScreenW * cols + gutterX * (cols - 1);
  const totalH = cellScreenH * rows + rowGapY * (rows - 1);
  const lastRowBotBase = firstRowTopBase + totalH;
  const maxScroll = Math.max(0, lastRowBotBase - (optStartY - 34));
  const clampedScroll = Math.max(0, Math.min(maxScroll, scrollY));

  const matrixLeft = contentLeft;
  const matrixRight = contentLeft + totalW;
  const matrixTop = firstRowTopBase - clampedScroll;
  const matrixBot = matrixTop + totalH;
  const matrixCenterX = (matrixLeft + matrixRight) * 0.5;
  const matrixCenterY = (matrixTop + matrixBot) * 0.5;

  const frontScale = gz.fov / (gz.fov - cellThick * 0.5);
  const worldW = cellScreenW / frontScale;
  const worldH = cellScreenH / frontScale;

  const colEdges = [];
  for (let c = 0; c < cols; c += 1) {
    const l = matrixLeft + c * (cellScreenW + gutterX);
    colEdges.push({ left: l, right: l + cellScreenW });
  }
  const rowEdges = [];
  for (let r = 0; r < rows; r += 1) {
    const t = matrixTop + r * (cellScreenH + rowGapY);
    rowEdges.push({ top: t, bottom: t + cellScreenH });
  }

  const cells = STUDIES.map((st, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const left = matrixLeft + col * (cellScreenW + gutterX);
    const baseTop = firstRowTopBase + row * (cellScreenH + rowGapY);
    const top = baseTop - clampedScroll;
    const cx = left + cellScreenW * 0.5;
    const cy = top + cellScreenH * 0.5;
    return {
      idx,
      col,
      row,
      left,
      right: left + cellScreenW,
      baseTop,
      baseBottom: baseTop + cellScreenH,
      top,
      bottom: top + cellScreenH,
      cx,
      cy,
      screenW: cellScreenW,
      screenH: cellScreenH,
      worldW,
      worldH,
      thick: cellThick,
    };
  });

  return {
    cols,
    rows,
    toggleBotY,
    optStartY,
    maxScroll,
    scrollY: clampedScroll,
    bayRight: rawBayRight,
    matrixLeft,
    matrixRight,
    matrixTop,
    matrixBot,
    matrixCenterX,
    matrixCenterY,
    gutterX,
    rowGapY,
    colEdges,
    rowEdges,
    cells,
  };
}

function measureTrackedWord(ctx, word, fontSize) {
  ctx.font = `400 ${fontSize}px "IBM Plex Sans", system-ui, sans-serif`;
  const chars = [...word];
  const raw = chars.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0);
  const tracked = raw - Math.max(0, chars.length - 1) * fontSize * 0.032;
  if (!chars.length) return 0;
  const lastM = ctx.measureText(chars[chars.length - 1]);
  const trailingBearing = typeof lastM.actualBoundingBoxRight === 'number'
    ? Math.max(0, lastM.width - lastM.actualBoundingBoxRight)
    : 0;
  return tracked - trailingBearing;
}

function drawStaticScrambleWord(ctx, word, startX, baseY, fontSize, isTargetWord, time) {
  const sansFont = `400 ${fontSize}px "IBM Plex Sans", system-ui, sans-serif`;
  const monoFont = `400 ${Math.round(fontSize * 0.88)}px "IBM Plex Mono", monospace`;
  const restColor = theme.isPaper ? 'rgba(12, 13, 15, 0.13)' : 'rgba(242, 243, 245, 0.13)';

  ctx.font = sansFont;
  const chars = [...word];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const capY = baseY - fontSize * 0.72;
  const elapsed = time - bgRestStart;

  let penX = startX;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const cw = widths[i];
    let scrambling = false;
    if (!reduced && isSettledState && isTargetWord && bgRestIndices.includes(i)) {
      const slot = bgRestIndices.indexOf(i);
      const delay = slot * 0.085;
      scrambling = elapsed >= delay && elapsed <= delay + 0.34;
    }

    if (scrambling) {
      const cellTop = capY - fontSize * 0.03;
      const cellH = (baseY - capY) + fontSize * 0.10;
      const splitY = cellTop + cellH * 0.56;
      const slot = bgRestIndices.indexOf(i);
      const localP = (elapsed - slot * 0.085) / 0.34;
      const drawChar = localP < 0.6
        ? STATIC_SCRAMBLE_POOL[(Math.floor(time * 22) + i * 7) % STATIC_SCRAMBLE_POOL.length]
        : ch;

      ctx.save();
      ctx.strokeStyle = theme.plum;
      ctx.globalAlpha = 0.30;
      ctx.lineWidth = 1;
      ctx.strokeRect(penX, cellTop, cw, cellH);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(penX - 6, cellTop - 12, cw + 12, (splitY - cellTop) + 12);
      ctx.clip();
      ctx.font = monoFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = theme.isPaper ? 'rgba(12, 13, 15, 0.28)' : 'rgba(242, 243, 245, 0.30)';
      ctx.fillText(drawChar, penX + cw * 0.5, baseY);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(penX - 6, splitY, cw + 12, (cellTop + cellH - splitY) + 18);
      ctx.clip();
      ctx.font = sansFont;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = theme.plum;
      ctx.globalAlpha = 0.36;
      ctx.fillText(ch, penX, baseY);
      ctx.restore();
    } else {
      ctx.font = sansFont;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = restColor;
      ctx.fillText(ch, penX, baseY);
    }

    penX += cw - fontSize * 0.032;
  }
}

function renderRightAlignedWords() {
  if (!bgDirty) return;
  bCtx.clearRect(0, 0, W, H);
  bgDirty = false;
  bgTexDirty = true;
  staticBlurDirty = true;
}

function renderSwissGrid(gz, gridGeo, easeGrid) {
  if (!gridDirty) return;

  gCtx.clearRect(0, 0, W, H);

  const gapTop = layout.topCardBot;
  const gapBot = layout.botCardTop;
  const gapH = Math.max(64, gapBot - gapTop);

  const isDark = !theme.isPaper;
  const linePrimary = isDark ? 'rgba(242, 243, 245, 0.105)' : 'rgba(12, 13, 15, 0.095)';
  const lineHorizontal = isDark ? 'rgba(242, 243, 245, 0.068)' : 'rgba(12, 13, 15, 0.062)';
  const crossColor = isDark ? 'rgba(242, 243, 245, 0.28)' : 'rgba(12, 13, 15, 0.26)';
  const metaColor = isDark ? 'rgba(242, 243, 245, 0.34)' : 'rgba(12, 13, 15, 0.36)';

  const snap = (v) => Math.round(v) + 0.5;
  const fL = snap(layout.frameLeft);
  const fR = snap(layout.frameRight);
  const rL = snap(layout.railLeft);
  const rIn = snap(layout.railInnerX);
  const sC = snap(gz.camCenterX);
  const gL = snap(gz.frontLeft);
  const gR = snap(gz.frontRight);

  const yNav = snap(layout.navH);
  const yTop0 = snap(layout.topCardTop);
  const yTop1 = snap(layout.topCardBot);
  const yBot0 = snap(layout.botCardTop);
  const yBot1 = snap(layout.botCardBot);

  const yStackTop = snap(gz.stackTop);
  const yGlassTop = snap(gz.frontTop);
  const yGlassMid = snap(gz.camCenterY);
  const yGlassBot = snap(gz.frontBot);

  const optAlpha = Math.max(0, 1 - easeGrid);
  const grdAlpha = Math.max(0, easeGrid);

  gCtx.save();
  gCtx.lineWidth = 1;

  gCtx.strokeStyle = lineHorizontal;
  gCtx.beginPath();
  const hRules = layout.hasBotCard ? [yTop1, yBot0] : [yTop1];
  hRules.forEach((y) => {
    gCtx.moveTo(0, y);
    gCtx.lineTo(W, y);
  });
  gCtx.stroke();

  gCtx.font = '500 9px "IBM Plex Mono", monospace';
  gCtx.fillStyle = metaColor;
  gCtx.textBaseline = 'top';
  gCtx.textAlign = 'left';

  if (optAlpha > 0.01) {
    gCtx.save();
    gCtx.globalAlpha = optAlpha;
    if (layout.desktopSplit) {
      gCtx.font = '400 9px "IBM Plex Mono", monospace';
      gCtx.fillStyle = metaColor;
      gCtx.textBaseline = 'alphabetic';
      gCtx.textAlign = 'right';
      const labelText = 'Z.01 · OPTICAL STACK BAY';
      const labelW = gCtx.measureText(labelText).width;
      const labelRightX = layout.railLeft - 12;
      const labelLeftX = labelRightX - labelW;
      let labelY = layout.specBaselineY || (layout.topCardBot - 10);
      if (labelLeftX < gz.frontRight + 16 && labelY > gz.stackTop - 8) {
        labelY = Math.round(layout.topCardTop + 14);
      }
      if (gz.stackTop >= labelY + 8 || labelLeftX >= gz.frontRight + 16) {
        gCtx.fillText(labelText, labelRightX, labelY);
      }
    }
    gCtx.restore();
  }

  if (grdAlpha > 0.01 && gridGeo) {
    const toggleBotY = snap(gridGeo.toggleBotY);
    const baySpanRight = layout.desktopSplit ? rL : W;
    const optFloorY = gridGeo.optStartY;
    gCtx.save();
    gCtx.globalAlpha = grdAlpha;

    if (!layout.desktopSplit) {
      gCtx.strokeStyle = lineHorizontal;
      gCtx.beginPath();
      gCtx.moveTo(0, toggleBotY);
      gCtx.lineTo(W, toggleBotY);
      gCtx.stroke();
    }

    gCtx.font = '400 9px "IBM Plex Mono", monospace';
    gCtx.fillStyle = metaColor;
    gCtx.textBaseline = 'alphabetic';
    gCtx.textAlign = 'right';
    if (W > 760) {
      const labelRightX = layout.desktopSplit ? Math.round(gridGeo.matrixRight) : layout.frameRight;
      const totalStr = String(STUDIES.length).padStart(2, '0');
      const scrollCue = gridGeo.maxScroll > 4 ? ' · SCROLL ↓' : '';
      const labelY = layout.desktopSplit
        ? Math.round(layout.topCardTop + 14)
        : Math.round(toggleBotY - 12);
      gCtx.fillText(
        `Z.02 · SPECIMEN GRID BAY · ${totalStr} STUDIES${scrollCue}`,
        labelRightX,
        labelY,
      );
    }

    const clipTopY = layout.desktopSplit ? Math.max(0, Math.round(layout.topCardTop + 26)) : (toggleBotY + 1);
    gCtx.save();
    gCtx.beginPath();
    gCtx.rect(0, clipTopY, W, H - clipTopY);
    gCtx.clip();

    gCtx.strokeStyle = lineHorizontal;
    gCtx.beginPath();
    for (let r = 0; r < gridGeo.rowEdges.length; r += 1) {
      const re = gridGeo.rowEdges[r];
      const yt = snap(re.top);
      const yb = snap(re.bottom);
      if (yt > toggleBotY && yt < H) {
        gCtx.moveTo(0, yt);
        gCtx.lineTo(W, yt);
      }
      if (yb > toggleBotY && yb < H) {
        gCtx.moveTo(0, yb);
        gCtx.lineTo(W, yb);
      }
    }
    gCtx.stroke();

    gCtx.strokeStyle = crossColor;
    gCtx.beginPath();
    for (let r = 0; r < gridGeo.rowEdges.length; r += 1) {
      const yt = snap(gridGeo.rowEdges[r].top);
      const yb = snap(gridGeo.rowEdges[r].bottom);
      for (let c = 0; c < gridGeo.colEdges.length; c += 1) {
        const xl = snap(gridGeo.colEdges[c].left);
        const xr = snap(gridGeo.colEdges[c].right);
        [[xl, yt], [xr, yt], [xl, yb], [xr, yb]].forEach(([cx, cy]) => {
          if (cy < toggleBotY + 2 || cy > H) return;
          gCtx.moveTo(cx - 4, cy);
          gCtx.lineTo(cx + 4, cy);
          gCtx.moveTo(cx, cy - 4);
          gCtx.lineTo(cx, cy + 4);
        });
      }
    }
    gCtx.stroke();

    const focusIdx = hoveredGridIdx >= 0 ? hoveredGridIdx : activeIdx;
    const activeCell = gridGeo.cells[focusIdx];
    if (activeCell && activeCell.bottom > toggleBotY + 4 && activeCell.top < H) {
      const aL = snap(activeCell.left);
      const aR = snap(activeCell.right);
      const aT = snap(activeCell.top);
      const aB = snap(activeCell.bottom);
      gCtx.strokeStyle = theme.plum;
      gCtx.beginPath();
      [[aL, aT], [aR, aT], [aL, aB], [aR, aB]].forEach(([cx, cy]) => {
        if (cy < toggleBotY + 2 || cy > optFloorY + 6) return;
        gCtx.moveTo(cx - 5.5, cy);
        gCtx.lineTo(cx + 5.5, cy);
        gCtx.moveTo(cx, cy - 5.5);
        gCtx.lineTo(cx, cy + 5.5);
      });
      gCtx.stroke();
    }

    const titleRest = isDark ? 'rgba(242, 243, 245, 0.78)' : 'rgba(12, 13, 15, 0.78)';
    const fadeTopLimit = layout.desktopSplit ? Math.round(layout.topCardTop) : (toggleBotY + 8);
    const captionFade = (yPos) => {
      const topFade = Math.max(0, Math.min(1, (yPos - fadeTopLimit) / 22));
      const botFade = Math.max(0, Math.min(1, (optFloorY - 4 - yPos) / 22));
      return topFade * botFade;
    };
    const headOffset = (layout.desktopSplit && layout.specBaselineY)
      ? Math.max(6, layout.topCardBot - layout.specBaselineY)
      : 10;

    for (let i = 0; i < gridGeo.cells.length; i += 1) {
      const cell = gridGeo.cells[i];
      if (cell.bottom < fadeTopLimit - 10 || cell.top > optFloorY + 24) continue;
      const st = STUDIES[i];
      const isSelected = i === focusIdx;
      const headY = cell.top - headOffset;
      const footY = Math.round(cell.bottom + 9);

      const hAlpha = captionFade(headY);
      if (hAlpha > 0.02) {
        gCtx.save();
        gCtx.globalAlpha = grdAlpha * hAlpha;
        gCtx.font = '400 9.5px "IBM Plex Mono", monospace';
        gCtx.textBaseline = 'alphabetic';
        if (isSelected) {
          gCtx.fillStyle = theme.plum;
          gCtx.fillRect(Math.round(cell.left), headY - 5.5, 4, 4);
        }
        gCtx.fillStyle = isSelected ? theme.ink : titleRest;
        gCtx.textAlign = 'left';
        gCtx.fillText(
          `${st.id} · ${st.name.toUpperCase()}`,
          Math.round(cell.left + (isSelected ? 8 : 0)),
          headY,
        );

        gCtx.fillStyle = isSelected ? theme.plum : metaColor;
        gCtx.textAlign = 'right';
        gCtx.fillText(st.cat, Math.round(cell.right), headY);
        gCtx.restore();
      }

      const fAlpha = captionFade(footY + 8);
      if (fAlpha > 0.02) {
        gCtx.save();
        gCtx.globalAlpha = grdAlpha * fAlpha;
        gCtx.font = '400 8.5px "IBM Plex Mono", monospace';
        gCtx.textBaseline = 'top';
        gCtx.fillStyle = metaColor;
        gCtx.textAlign = 'left';
        gCtx.fillText(`${st.specs[0]} · ${st.specs[1]}`, Math.round(cell.left), footY);

        gCtx.fillStyle = isSelected ? theme.plum : metaColor;
        gCtx.textAlign = 'right';
        gCtx.fillText('ENTER ↗', Math.round(cell.right), footY);
        gCtx.restore();
      }
    }
    gCtx.restore();
    gCtx.restore();
  }

  gCtx.restore();

  gridDirty = false;
  gridTexDirty = true;
  staticBlurDirty = true;
}

function ensureStaticBackdropBlur() {
  if (!staticBlurDirty) return;
  const dw = staticBlurCanvas.width;
  const dh = staticBlurCanvas.height;
  if (dw <= 0 || dh <= 0) return;

  msCtx.setTransform(1, 0, 0, 1, 0, 0);
  msCtx.imageSmoothingEnabled = true;
  msCtx.imageSmoothingQuality = 'high';
  msCtx.filter = 'none';
  msCtx.fillStyle = theme.bg;
  msCtx.fillRect(0, 0, dw, dh);
  msCtx.drawImage(bgCanvas, 0, 0, dw, dh);
  msCtx.drawImage(gridCanvas, 0, 0, dw, dh);

  sbCtx.setTransform(1, 0, 0, 1, 0, 0);
  sbCtx.imageSmoothingEnabled = true;
  sbCtx.imageSmoothingQuality = 'high';
  sbCtx.fillStyle = theme.bg;
  sbCtx.fillRect(0, 0, dw, dh);
  sbCtx.filter = 'blur(2.6px)';
  sbCtx.drawImage(miniScratchCanvas, 0, 0);
  sbCtx.filter = 'none';

  staticBlurDirty = false;
}

function rotate3D(vx, vy, vz, rx, ry, rz) {
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x1 = vx * cz - vy * sz;
  const y1 = vx * sz + vy * cz;
  const z1 = vz;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const x2 = x1;
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  return {
    x: x2 * cy + z2 * sy,
    y: y2,
    z: -x2 * sy + z2 * cy,
  };
}

function traceQuad(ctx, p0, p1, p2, p3) {
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
}

function fillQuad(ctx, p0, p1, p2, p3, fillStyle, strokeStyle, lineWidth = 1) {
  traceQuad(ctx, p0, p1, p2, p3);
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

let frostPatternCache = null;

function drawExtrudedGlassPanel(ctx, item, gz, time, panelOrderIdx = 0, blurBounds = null) {
  const {
    studyIdx,
    study,
    worldX,
    worldY,
    worldZ,
    w,
    h,
    thick,
    rx,
    ry,
    rz,
    skewX = 0,
    skewY = 0,
    zSkewX = 0,
    zSkewY = 0,
    alpha,
    isFront,
    mono,
    axisX,
    axisY,
    sheenNx = smoothNx,
    depthTier = 0,
  } = item;
  const { fov } = gz;
  const camCenterX = axisX !== undefined ? axisX : gz.camCenterX;
  const camCenterY = axisY !== undefined ? axisY : gz.camCenterY;

  const hw = w * 0.5;
  const hh = h * 0.5;
  const ht = thick * 0.5;

  const projectLocal = (lx, ly, lz) => {
    const sx = lx + ly * skewX + lz * zSkewX;
    const sy = ly + lx * skewY + lz * zSkewY;
    const r = rotate3D(sx, sy, lz, rx, ry, rz);
    const wx = worldX + r.x;
    const wy = worldY + r.y;
    const wz = worldZ + r.z;
    const scale = fov / Math.max(220, fov - wz);
    return {
      x: camCenterX + wx * scale,
      y: camCenterY + wy * scale,
      z: wz,
    };
  };

  const F = [
    projectLocal(-hw, -hh, ht),
    projectLocal(hw, -hh, ht),
    projectLocal(hw, hh, ht),
    projectLocal(-hw, hh, ht),
  ];
  const M = [
    projectLocal(-hw, -hh, 0),
    projectLocal(hw, -hh, 0),
    projectLocal(hw, hh, 0),
    projectLocal(-hw, hh, 0),
  ];
  const B = [
    projectLocal(-hw, -hh, -ht),
    projectLocal(hw, -hh, -ht),
    projectLocal(hw, hh, -ht),
    projectLocal(-hw, hh, -ht),
  ];

  const fCx = (F[0].x + F[2].x) * 0.5;
  const fCy = (F[0].y + F[2].y) * 0.5;
  const bCx = (B[0].x + B[2].x) * 0.5;
  const bCy = (B[0].y + B[2].y) * 0.5;
  const extDx = fCx - bCx;
  const extDy = fCy - bCy;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const isDark = !theme.isPaper;

  // Progressive wireframe deconstruction in depth:
  // depthTier < 0.55 => crisp optical glass slide
  // 0.55..1.55 => mid-depth translucent architectural frame
  // >= 1.55 => farthest rear pure 1px wireframe frame (zero fill, zero blur)
  const isWireframe = depthTier >= 1.55;
  const isMidGlass = !isWireframe && depthTier >= 0.55;

  if (isWireframe) {
    const wireCol = isDark ? 'rgba(242, 243, 245, 0.24)' : 'rgba(20, 22, 26, 0.22)';
    const backWireCol = isDark ? 'rgba(242, 243, 245, 0.11)' : 'rgba(20, 22, 26, 0.10)';
    traceQuad(ctx, B[0], B[1], B[2], B[3]);
    ctx.strokeStyle = backWireCol;
    ctx.lineWidth = 0.85;
    ctx.stroke();

    for (let c = 0; c < 4; c += 1) {
      ctx.beginPath();
      ctx.moveTo(F[c].x, F[c].y);
      ctx.lineTo(B[c].x, B[c].y);
      ctx.strokeStyle = backWireCol;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    traceQuad(ctx, F[0], F[1], F[2], F[3]);
    ctx.strokeStyle = wireCol;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Minimal + corner registration marks on rear blueprint wireframe
    const tick = 5;
    ctx.strokeStyle = isDark ? 'rgba(242, 243, 245, 0.30)' : 'rgba(20, 22, 26, 0.26)';
    ctx.lineWidth = 0.85;
    for (let c = 0; c < 4; c += 1) {
      ctx.beginPath();
      ctx.moveTo(F[c].x - tick, F[c].y);
      ctx.lineTo(F[c].x + tick, F[c].y);
      ctx.moveTo(F[c].x, F[c].y - tick);
      ctx.lineTo(F[c].x, F[c].y + tick);
      ctx.stroke();
    }

    ctx.restore();
    const xs = F.map((p) => p.x);
    const ys = F.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: minX,
      y: minY,
      w: Math.max(...xs) - minX,
      h: Math.max(...ys) - minY,
      topLeftX: F[0].x,
      topRightX: F[1].x,
      topLeftY: Math.min(F[0].y, B[0].y),
      topRightY: Math.min(F[1].y, B[1].y),
    };
  }

  const makeWallGrad = (fA, bA, lightFront, deepBack) => {
    const g = ctx.createLinearGradient(fA.x, fA.y, bA.x, bA.y);
    g.addColorStop(0, lightFront);
    g.addColorStop(0.55, deepBack);
    g.addColorStop(1, lightFront);
    return g;
  };

  const wallAlphaScale = isMidGlass ? 0.52 : 1.0;
  const wallDefs = [
    {
      idx: 0,
      f0: F[0], f1: F[1], b1: B[1], b0: B[0], m0: M[0], m1: M[1],
      fill: isDark
        ? makeWallGrad(F[0], B[0], `rgba(242, 243, 245, ${0.26 * wallAlphaScale})`, `rgba(26, 29, 34, ${0.44 * wallAlphaScale})`)
        : makeWallGrad(F[0], B[0], `rgba(255, 255, 255, ${0.72 * wallAlphaScale})`, `rgba(24, 26, 30, ${0.15 * wallAlphaScale})`),
    },
    {
      idx: 1,
      f0: F[1], f1: F[2], b1: B[2], b0: B[1], m0: M[1], m1: M[2],
      fill: isDark
        ? makeWallGrad(F[1], B[1], `rgba(210, 214, 222, ${0.18 * wallAlphaScale})`, `rgba(19, 21, 24, ${0.46 * wallAlphaScale})`)
        : makeWallGrad(F[1], B[1], `rgba(234, 232, 225, ${0.56 * wallAlphaScale})`, `rgba(24, 26, 30, ${0.13 * wallAlphaScale})`),
    },
    {
      idx: 2,
      f0: F[2], f1: F[3], b1: B[3], b0: B[2], m0: M[2], m1: M[3],
      fill: isDark
        ? makeWallGrad(F[2], B[2], `rgba(176, 182, 192, ${0.14 * wallAlphaScale})`, `rgba(12, 13, 15, ${0.54 * wallAlphaScale})`)
        : makeWallGrad(F[2], B[2], `rgba(220, 218, 210, ${0.46 * wallAlphaScale})`, `rgba(24, 26, 30, ${0.11 * wallAlphaScale})`),
    },
    {
      idx: 3,
      f0: F[3], f1: F[0], b1: B[0], b0: B[3], m0: M[3], m1: M[0],
      fill: isDark
        ? makeWallGrad(F[3], B[3], `rgba(210, 214, 222, ${0.18 * wallAlphaScale})`, `rgba(19, 21, 24, ${0.46 * wallAlphaScale})`)
        : makeWallGrad(F[3], B[3], `rgba(234, 232, 225, ${0.56 * wallAlphaScale})`, `rgba(24, 26, 30, ${0.13 * wallAlphaScale})`),
    },
  ].map((s) => {
    const ex = s.f1.x - s.f0.x;
    const ey = s.f1.y - s.f0.y;
    const dx = (s.b0.x + s.b1.x) * 0.5 - (s.f0.x + s.f1.x) * 0.5;
    const dy = (s.b0.y + s.b1.y) * 0.5 - (s.f0.y + s.f1.y) * 0.5;
    const outDot = ey * dx - ex * dy;
    return {
      ...s,
      outDot,
      isExterior: outDot > 0.5,
      avgZ: (s.f0.z + s.f1.z + s.b0.z + s.b1.z) * 0.25,
    };
  });

  const interiorWalls = wallDefs.filter((s) => !s.isExterior).sort((a, b) => a.avgZ - b.avgZ);
  const exteriorWalls = wallDefs.filter((s) => s.isExterior).sort((a, b) => a.avgZ - b.avgZ);

  const dw = diffCanvas.width;
  const dh = diffCanvas.height;
  if (!isMidGlass && dw > 0 && dh > 0) {
    let backdropSource = staticBlurCanvas;
    if (panelOrderIdx > 0 && blurBounds) {
      const colLeftCss = Math.max(0, Math.floor(blurBounds.left - 42));
      const colRightCss = Math.min(W, Math.ceil(blurBounds.right + 42));
      const colTopCss = Math.max(0, Math.floor(blurBounds.top - 28));
      const sx = Math.max(0, Math.floor(colLeftCss * DIFF_SCALE));
      const sy = Math.max(0, Math.floor(colTopCss * DIFF_SCALE));
      const sw = Math.max(1, Math.min(dw - sx, Math.ceil((colRightCss - colLeftCss) * DIFF_SCALE)));
      const sh = Math.max(1, dh - sy);

      const srcX = Math.round((sx / DIFF_SCALE) * DPR);
      const srcY = Math.round((sy / DIFF_SCALE) * DPR);
      const srcW = Math.min(sceneCanvas.width - srcX, Math.round((sw / DIFF_SCALE) * DPR));
      const srcH = Math.min(sceneCanvas.height - srcY, Math.round((sh / DIFF_SCALE) * DPR));

      msCtx.setTransform(1, 0, 0, 1, 0, 0);
      msCtx.filter = 'none';
      msCtx.clearRect(sx, sy, sw, sh);
      msCtx.drawImage(sceneCanvas, srcX, srcY, srcW, srcH, sx, sy, sw, sh);

      dCtx.save();
      dCtx.setTransform(1, 0, 0, 1, 0, 0);
      dCtx.beginPath();
      dCtx.rect(sx, sy, sw, sh);
      dCtx.clip();
      dCtx.filter = 'none';
      dCtx.drawImage(staticBlurCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
      dCtx.filter = isFront ? 'blur(2.6px)' : 'blur(1.6px)';
      dCtx.drawImage(miniScratchCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
      dCtx.filter = 'none';
      dCtx.restore();
      backdropSource = diffCanvas;
    }

    for (let wIdx = 0; wIdx < exteriorWalls.length; wIdx += 1) {
      const s = exteriorWalls[wIdx];
      ctx.save();
      traceQuad(ctx, s.f0, s.f1, s.b1, s.b0);
      ctx.clip();
      ctx.drawImage(backdropSource, 0, 0, dw, dh, -extDx * 0.5, 3 - extDy * 0.5, W, H);
      ctx.restore();
    }

    ctx.save();
    traceQuad(ctx, F[0], F[1], F[2], F[3]);
    ctx.clip();
    ctx.drawImage(backdropSource, 0, 0, dw, dh, extDx * 0.35, 4 + extDy * 0.35, W, H);
    ctx.restore();
  }

  const faceTime = item.faceTime !== undefined ? item.faceTime : time;
  const faceArt = getStudyFaceCanvas(studyIdx, study, mono, faceTime);

  ctx.save();
  traceQuad(ctx, F[0], F[1], F[2], F[3]);
  ctx.clip();

  fillQuad(
    ctx,
    B[0], B[1], B[2], B[3],
    isDark
      ? `rgba(16, 18, 21, ${isMidGlass ? 0.08 : 0.18})`
      : `rgba(226, 223, 215, ${isMidGlass ? 0.08 : 0.14})`,
    isDark
      ? `rgba(242, 243, 245, ${isMidGlass ? 0.08 : 0.12})`
      : `rgba(20, 22, 26, ${isMidGlass ? 0.07 : 0.10})`,
    0.85,
  );

  for (let wIdx = 0; wIdx < interiorWalls.length; wIdx += 1) {
    const s = interiorWalls[wIdx];
    fillQuad(
      ctx,
      s.f0, s.f1, s.b1, s.b0,
      s.fill,
      isDark ? 'rgba(242, 243, 245, 0.12)' : 'rgba(20, 22, 26, 0.10)',
      0.8,
    );
  }

  if (!isMidGlass) {
    ctx.save();
    ctx.globalAlpha = isDark ? 0.10 : 0.08;
    const bux = (B[1].x - B[0].x) / artPixelW;
    const buy = (B[1].y - B[0].y) / artPixelW;
    const bvx = (B[3].x - B[0].x) / artPixelH;
    const bvy = (B[3].y - B[0].y) / artPixelH;
    ctx.transform(bux, buy, bvx, bvy, B[0].x, B[0].y);
    ctx.drawImage(faceArt, 0, 0);
    ctx.restore();
  }

  ctx.fillStyle = isDark
    ? `rgba(16, 18, 21, ${isMidGlass ? 0.16 : 0.42})`
    : `rgba(246, 244, 239, ${isMidGlass ? 0.18 : 0.46})`;
  traceQuad(ctx, F[0], F[1], F[2], F[3]);
  ctx.fill();

  if (!isMidGlass) {
    if (!frostPatternCache) frostPatternCache = ctx.createPattern(frostTile, 'repeat');
    if (frostPatternCache) {
      ctx.save();
      ctx.globalAlpha = isDark ? 0.14 : 0.12;
      ctx.fillStyle = frostPatternCache;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  // Specimen artwork + etched Swiss drafting marks in front-face local coordinates
  ctx.save();
  const ux = (F[1].x - F[0].x) / artPixelW;
  const uy = (F[1].y - F[0].y) / artPixelW;
  const vx = (F[3].x - F[0].x) / artPixelH;
  const vy = (F[3].y - F[0].y) / artPixelH;
  ctx.transform(ux, uy, vx, vy, F[0].x, F[0].y);

  if (isMidGlass) ctx.globalAlpha *= 0.42;
  ctx.drawImage(faceArt, 0, 0);

  // Subtle fluted vertical refraction bands along the right edge of the active slide
  const uiScale = artPixelW / 560;
  if (isFront) {
    const fluteCount = 7;
    const fluteStep = 6 * uiScale;
    for (let f = 0; f < fluteCount; f += 1) {
      const fx = artPixelW - 10 * uiScale - f * fluteStep;
      const fAlpha = (1 - f / fluteCount) * (isDark ? 0.13 : 0.10);
      ctx.beginPath();
      ctx.moveTo(fx, 0);
      ctx.lineTo(fx, artPixelH);
      ctx.strokeStyle = isDark
        ? `rgba(242, 243, 245, ${fAlpha})`
        : `rgba(18, 20, 24, ${fAlpha})`;
      ctx.lineWidth = Math.max(1, uiScale);
      ctx.stroke();
    }
  }

  // Etched + corner registration crosshairs (scaled consistently with artPixelW/H)
  const pad = 16 * uiScale;
  const arm = 4.5 * uiScale;
  const regCorners = [
    [pad, pad],
    [artPixelW - pad, pad],
    [artPixelW - pad, artPixelH - pad],
    [pad, artPixelH - pad],
  ];
  for (let c = 0; c < regCorners.length; c += 1) {
    const [rxC, ryC] = regCorners[c];
    ctx.beginPath();
    ctx.moveTo(rxC - arm, ryC);
    ctx.lineTo(rxC + arm, ryC);
    ctx.moveTo(rxC, ryC - arm);
    ctx.lineTo(rxC, ryC + arm);
    ctx.strokeStyle = (c === 0 && isFront)
      ? theme.plum
      : (isDark ? 'rgba(242, 243, 245, 0.30)' : 'rgba(20, 22, 26, 0.26)');
    ctx.lineWidth = ((c === 0 && isFront) ? 1.25 : 0.9) * uiScale;
    ctx.stroke();
  }

  // Etched mono specimen telemetry on the front slide
  if (isFront) {
    const zVal = Math.round(worldZ);
    const zText = `Z:${zVal < 0 ? '-' : ''}${String(Math.abs(zVal)).padStart(3, '0')}`;
    const labelColor = isDark ? 'rgba(242, 243, 245, 0.62)' : 'rgba(20, 22, 26, 0.58)';
    const mutedColor = isDark ? 'rgba(140, 145, 155, 0.76)' : 'rgba(92, 96, 106, 0.74)';

    ctx.font = `500 ${(9.5 * uiScale).toFixed(1)}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'middle';

    // Top-left: Personal Plum registration pip + SPEC. 01 // SCULPT
    const pipSz = 4.5 * uiScale;
    ctx.fillStyle = theme.plum;
    ctx.fillRect(pad + 11 * uiScale, pad - pipSz * 0.5, pipSz, pipSz);

    ctx.textAlign = 'left';
    ctx.fillStyle = labelColor;
    ctx.fillText(`SPEC. ${study.id} // ${study.name.toUpperCase()}`, pad + 21 * uiScale, pad);

    // Top-right: depth coordinate telemetry
    ctx.textAlign = 'right';
    ctx.fillStyle = mutedColor;
    ctx.fillText(zText, artPixelW - pad - 11 * uiScale, pad);

    // Bottom-left & Bottom-right micro stamps
    ctx.textAlign = 'left';
    ctx.fillText(study.cat, pad + 11 * uiScale, artPixelH - pad);

    ctx.textAlign = 'right';
    ctx.fillText(study.domain, artPixelW - pad - 11 * uiScale, artPixelH - pad);
  }
  ctx.restore();

  const sheenShift = sheenNx * 28;
  const grad = ctx.createLinearGradient(F[0].x + sheenShift, F[0].y, F[2].x + sheenShift, F[2].y);
  if (isDark) {
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.11)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.015)');
    grad.addColorStop(0.50, 'rgba(242, 243, 245, 0.055)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.01)');
    grad.addColorStop(1.0, 'rgba(242, 243, 245, 0.035)');
  } else {
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.52)');
    grad.addColorStop(0.30, 'rgba(255, 255, 255, 0.06)');
    grad.addColorStop(0.52, 'rgba(255, 255, 255, 0.24)');
    grad.addColorStop(0.64, 'rgba(255, 255, 255, 0.03)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.18)');
  }
  ctx.fillStyle = grad;
  traceQuad(ctx, F[0], F[1], F[2], F[3]);
  ctx.fill();
  ctx.restore();

  exteriorWalls.forEach((s) => {
    fillQuad(
      ctx,
      s.f0, s.f1, s.b1, s.b0,
      s.fill,
      isDark ? 'rgba(242, 243, 245, 0.28)' : 'rgba(20, 22, 26, 0.24)',
      0.95,
    );
    ctx.beginPath();
    ctx.moveTo(s.m0.x, s.m0.y);
    ctx.lineTo(s.m1.x, s.m1.y);
    ctx.strokeStyle = isDark ? 'rgba(242, 243, 245, 0.14)' : 'rgba(20, 22, 26, 0.12)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  });

  const cornerExposed = [false, false, false, false];
  exteriorWalls.forEach((s) => {
    cornerExposed[s.idx] = true;
    cornerExposed[(s.idx + 1) % 4] = true;
  });
  for (let c = 0; c < 4; c += 1) {
    ctx.beginPath();
    ctx.moveTo(F[c].x, F[c].y);
    ctx.lineTo(B[c].x, B[c].y);
    ctx.strokeStyle = cornerExposed[c]
      ? (isDark ? 'rgba(242, 243, 245, 0.44)' : 'rgba(20, 22, 26, 0.34)')
      : (isDark ? 'rgba(242, 243, 245, 0.14)' : 'rgba(20, 22, 26, 0.12)');
    ctx.lineWidth = cornerExposed[c] ? 1.05 : 0.8;
    ctx.stroke();
  }

  traceQuad(ctx, F[0], F[1], F[2], F[3]);
  ctx.strokeStyle = isFront
    ? (isDark ? 'rgba(242, 243, 245, 0.48)' : 'rgba(20, 22, 26, 0.36)')
    : (isDark ? 'rgba(242, 243, 245, 0.24)' : 'rgba(20, 22, 26, 0.20)');
  ctx.lineWidth = isFront ? 1.25 : 0.95;
  ctx.stroke();

  // Crisp overhead specular rim (achromatic) + Personal Plum leading corner accent on active slide
  ctx.beginPath();
  ctx.moveTo(F[3].x, F[3].y);
  ctx.lineTo(F[0].x, F[0].y);
  ctx.lineTo(F[1].x, F[1].y);
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = isFront ? 1.35 : 0.95;
  ctx.stroke();

  if (isFront) {
    // Precision Personal Plum accent along the top-left leading edge (18% span)
    const plumTopX = F[0].x + (F[1].x - F[0].x) * 0.18;
    const plumTopY = F[0].y + (F[1].y - F[0].y) * 0.18;
    const plumLeftX = F[0].x + (F[3].x - F[0].x) * 0.14;
    const plumLeftY = F[0].y + (F[3].y - F[0].y) * 0.14;
    ctx.beginPath();
    ctx.moveTo(plumLeftX, plumLeftY);
    ctx.lineTo(F[0].x, F[0].y);
    ctx.lineTo(plumTopX, plumTopY);
    ctx.strokeStyle = theme.plum;
    ctx.lineWidth = 1.75;
    ctx.stroke();
  }

  ctx.restore();

  const xs = F.map((p) => p.x);
  const ys = F.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: minX,
    y: minY,
    w: Math.max(...xs) - minX,
    h: Math.max(...ys) - minY,
    topLeftX: F[0].x,
    topRightX: F[1].x,
    topLeftY: Math.min(F[0].y, B[0].y),
    topRightY: Math.min(F[1].y, B[1].y),
  };
}

let activeTopEndNdc = -0.35;
let activeTopSlopeNdc = 0.0;
let activeTopPeakNdc = -0.75;
let activeBotStartNdc = 0.72;
let activeBotEndNdc = 0.90;
let activeOpticalMix = 1.0;
let activeWordFocusNdc = [0.76, 0.08];
let activeWordBoundsUv = [0.58, 0.32, 1.0, 0.74];

function lerpVal(a, b, t) {
  return a + (b - a) * t;
}

function syncWordUniformBounds() {
  activeWordBoundsUv = [2.0, 2.0, -1.0, -1.0];
}

function renderScene2D(time, wordClock = time) {
  if (layoutDirty) {
    measureLayout();
    layoutDirty = false;
    gridDirty = true;
    bgDirty = true;
  }

  sCtx.clearRect(0, 0, W, H);
  projectedPlates.length = 0;

  const gz = computeGlassZoneGeometry();
  const gridGeo = computeGridZoneGeometry(gz, gridScrollY);
  gridMaxScrollY = gridGeo.maxScroll;
  if (gridTargetScrollY > gridMaxScrollY) gridTargetScrollY = gridMaxScrollY;
  if (gridScrollY > gridMaxScrollY) gridScrollY = gridMaxScrollY;
  const { baseW, baseH, slabThickness, stepY, camCenterY } = gz;
  const easeGrid = gridMix * gridMix * (3 - 2 * gridMix);
  activeOpticalMix = Math.max(0, Math.min(1, 1 - easeGrid));

  glassAreaRect = {
    left: gz.frontLeft,
    right: gz.frontRight,
    top: gz.stackTop,
    bottom: gz.frontBot,
  };
  gridCellRects = gridGeo.cells;

  renderSwissGrid(gz, gridGeo, easeGrid);
  renderRightAlignedWords(wordClock);
  ensureStaticBackdropBlur();
  syncWordUniformBounds();

  const topOpticPeakY = Math.max(layout.navH + 2, gz.stackTop - 12);

  const optStartY = layout.botCardBot + 2;
  activeBotStartNdc = Math.min(0.88, Math.max(0.45, (optStartY / Math.max(1, H)) * 2 - 1));
  activeBotEndNdc = 1.0;

  const parkedTopScreenY = optStartY - 16;
  const parkedScale = 1.028;
  const parkedY = (parkedTopScreenY - camCenterY) / parkedScale + baseH * 0.49;

  const N = STUDIES.length;
  const centerSlot = easeGrid > 0.0001 ? Math.round(scrollPos) : Math.floor(scrollPos);
  const clampedVel = Math.max(-0.45, Math.min(0.45, scrollVel * 2.0));
  const items = [];

  const kMin = easeGrid > 0.999 ? 0 : -2;
  const kMax = easeGrid > 0.999 ? (N - 1) : 4;

  for (let k = kMin; k <= kMax; k += 1) {
    const s = centerSlot + k;
    const delta = s - scrollPos;
    if ((easeGrid <= 0.0001 || k < 0 || k >= N) && (s < 0 || delta < -1.75 || delta > 3.35)) continue;

    const studyIdx = ((s % N) + N) % N;
    const absDelta = Math.abs(delta);
    const tBell = Math.max(0, 1 - absDelta / 0.75);
    const centerProximity = tBell * tBell * (3 - 2 * tBell);

    const optZoom = viewMode === 'optical' ? enterZoom * 0.18 : 0;
    const bloomBoost = centerProximity * (settleBloom * 0.06 + centerHover * 0.015 + optZoom);
    const scaleMult = 1 + bloomBoost;

    let worldX = 0;
    let worldY = 0;
    let worldZ = 0;
    let rx = 0;
    let ry = 0;
    let rz = 0;
    let skewX = 0;
    let skewY = 0;
    let zSkewX = 0;
    let zSkewY = 0;
    let alpha = 1;

    if (delta >= 0) {
      const rowT = Math.min(3.35, delta);
      const rowWeight = Math.max(0.34, 1.0 - rowT * 0.20);

      worldX = smoothNx * (1.0 - rowT * 0.36) * 3.8;
      worldY = -rowT * stepY + smoothNy * rowWeight * 2.2;
      worldZ = -rowT * 140 + bloomBoost * 40;

      skewX = smoothNx * 0.014 * rowWeight;
      skewY = smoothNy * 0.009 * rowWeight;
      zSkewX = smoothNx * 0.28 * rowWeight;
      zSkewY = smoothNy * 0.24 * rowWeight;
      rx = -clampedVel * 0.10 - smoothNy * 0.014 * rowWeight;
      ry = smoothNx * 0.018 * rowWeight;
      rz = 0;

      const rearFade = delta > 3.35 ? 0 : Math.max(0, 1 - Math.max(0, rowT - 2.3) / 1.05);
      alpha = (rowT < 0.35 ? 1.0 : Math.max(0.44, 0.88 - rowT * 0.14)) * rearFade;
    } else if (delta >= -1.0) {
      const slideT = -delta;
      const easePark = slideT * slideT * (3 - 2 * slideT);
      const frontRemain = 1 - easePark;
      worldX = smoothNx * 3.8 * frontRemain;
      worldY = easePark * parkedY + smoothNy * 2.2 * frontRemain;
      worldZ = easePark * 48;

      skewX = smoothNx * 0.014 * frontRemain;
      skewY = smoothNy * 0.009 * frontRemain;
      zSkewX = smoothNx * 0.28 * frontRemain;
      zSkewY = smoothNy * 0.24 * frontRemain;
      rx = easePark * 0.15 - clampedVel * 0.14 - smoothNy * 0.014 * frontRemain;
      ry = smoothNx * 0.018 * frontRemain;
      rz = 0;
      alpha = 0.96;
    } else {
      const exitT = Math.min(1, (-delta - 1.0) / 0.75);
      worldX = 0;
      worldY = parkedY + exitT * (H * 0.20);
      worldZ = 48 + exitT * 18;
      rx = 0.15 + exitT * 0.08;
      ry = 0;
      rz = 0;
      alpha = 0.96 * (1 - exitT);
    }

    if (!reduced && introElapsed < 1.70 && viewMode === 'optical') {
      if (delta > 0.08) {
        const tier = Math.max(0, Math.min(3.0, delta - 1));
        const stagger = 0.04 + tier * 0.08;
        const rawT = Math.max(0, Math.min(1, (introElapsed - stagger) / 1.10));
        const ease = 1 - Math.pow(1 - rawT, 4);
        worldY *= ease;
        worldZ = -14 + (worldZ + 14) * ease;
        alpha *= Math.min(1, ease * 1.45);
      }
    }

    let itemW = baseW * scaleMult;
    let itemH = baseH * scaleMult;
    let itemThick = slabThickness * scaleMult;
    let axisX = gz.camCenterX;
    let axisY = gz.camCenterY;
    let sheenNx = smoothNx;
    let isFront = absDelta < 0.38;
    let mono = false;
    let faceTime = studyFaceTime[studyIdx];
    const isPrimaryCell = k >= 0 && k <= (N - 1);

    if (easeGrid > 0.0001) {
      if (k < 0) {
        const optFade = Math.max(0, 1 - easeGrid * 1.35);
        if (optFade <= 0.004) continue;
        worldY += easeGrid * H * 0.14;
        alpha *= optFade;
      } else if (k >= N) {
        const stackFade = Math.max(0, 1 - easeGrid * 1.35);
        if (stackFade <= 0.004) continue;
        const retract = 1 - easeGrid;
        worldY *= retract;
        worldZ = -14 + (worldZ + 14) * retract;
        alpha *= stackFade;
      } else {
        const cell = gridGeo.cells[studyIdx];
        if (easeGrid > 0.999 && (cell.bottom < gridGeo.toggleBotY - 24 || cell.top > H + 72)) {
          continue;
        }
        const csx = gridCellSkewX[studyIdx];
        const csy = gridCellSkewY[studyIdx];
        const chov = gridCellHover[studyIdx];
        const isSel = studyIdx === activeIdx;
        const gridZoom = (viewMode === 'grid' && isSel) ? enterZoom * 0.14 : 0;
        const gMult = 1 + chov * 0.022 + gridZoom;

        const topScrollFade = Math.max(0, Math.min(1, (cell.bottom - (gridGeo.toggleBotY + 12)) / 42));
        const targetGridAlpha = topScrollFade;

        axisX = lerpVal(gz.camCenterX, cell.cx, easeGrid);
        axisY = lerpVal(gz.camCenterY, cell.cy, easeGrid);
        worldX = lerpVal(worldX, csx * 3.4, easeGrid);
        worldY = lerpVal(worldY, csy * 2.2, easeGrid);
        worldZ = lerpVal(worldZ, chov * 24, easeGrid);
        itemW = lerpVal(itemW, cell.worldW * gMult, easeGrid);
        itemH = lerpVal(itemH, cell.worldH * gMult, easeGrid);
        itemThick = lerpVal(itemThick, cell.thick * gMult, easeGrid);
        skewX = lerpVal(skewX, csx * 0.014, easeGrid);
        skewY = lerpVal(skewY, csy * 0.009, easeGrid);
        zSkewX = lerpVal(zSkewX, csx * 0.28, easeGrid);
        zSkewY = lerpVal(zSkewY, csy * 0.24, easeGrid);
        rx = lerpVal(rx, -csy * 0.014, easeGrid);
        ry = lerpVal(ry, csx * 0.018, easeGrid);
        sheenNx = lerpVal(smoothNx, csx, easeGrid);
        alpha = lerpVal(alpha, targetGridAlpha, easeGrid);
        if (alpha <= 0.004) continue;

        if (easeGrid >= 0.18) {
          mono = false;
          isFront = true;
        }
        faceTime = studyFaceTime[studyIdx];
      }
    }

    items.push({
      s,
      studyIdx,
      study: STUDIES[studyIdx],
      centerProximity,
      isPrimaryCell,
      axisX,
      axisY,
      sheenNx,
      worldX,
      worldY,
      worldZ,
      w: itemW,
      h: itemH,
      thick: itemThick,
      rx,
      ry,
      rz,
      skewX,
      skewY,
      zSkewX,
      zSkewY,
      alpha,
      isFront,
      mono,
      faceTime,
      depthTier: easeGrid > 0.35 ? 0 : Math.max(0, delta),
    });
  }

  items.sort((a, b) => a.worldZ - b.worldZ);

  const overlapBlurBounds = easeGrid > 0.99
    ? null
    : (easeGrid > 0.001
      ? {
          left: Math.min(gz.frontLeft, gridGeo.matrixLeft),
          right: Math.max(gz.frontRight, gridGeo.matrixRight),
          top: Math.min(gz.stackTop, gridGeo.toggleBotY),
        }
      : {
          left: gz.frontLeft,
          right: gz.frontRight,
          top: gz.stackTop,
        });

  let frontBox = null;
  let bestFocusItem = null;
  let bestFocusBox = null;
  const gridBoxes = Array(N).fill(null);

  const gridFloorY = layout.desktopSplit
    ? Math.max(gridGeo.toggleBotY + 48, Math.min(H - 4, layout.viewSwitchTop - 6))
    : Math.max(gridGeo.toggleBotY + 48, layout.botCardTop - 6);
  const clipTopGrid = easeGrid > 0.55;
  if (clipTopGrid) {
    sCtx.save();
    sCtx.beginPath();
    sCtx.rect(0, gridGeo.toggleBotY + 1, W, Math.max(0, gridFloorY - (gridGeo.toggleBotY + 1)));
    sCtx.clip();
  }

  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    const orderForBlur = overlapBlurBounds ? i : 0;
    const box = drawExtrudedGlassPanel(sCtx, it, gz, time, orderForBlur, overlapBlurBounds);
    if (it.isFront && easeGrid < 0.5) frontBox = box;
    if (it.isPrimaryCell) gridBoxes[it.studyIdx] = box;
    if (!bestFocusItem || it.centerProximity > bestFocusItem.centerProximity) {
      bestFocusItem = it;
      bestFocusBox = box;
    }
    projectedPlates.push({
      studyIdx: it.studyIdx,
      slot: it.s,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      isFront: it.isFront,
    });
  }

  if (clipTopGrid) {
    sCtx.restore();
  }

  let horizonMidY = gz.frontTop - 4;
  let horizonSlopeNdc = 0.0;
  if (bestFocusItem && bestFocusBox && bestFocusItem.centerProximity > 0.001) {
    const cp = bestFocusItem.centerProximity;
    const baseLine = gz.frontTop - 4;
    const targetL = Math.min(baseLine, bestFocusBox.topLeftY - 4);
    const targetR = Math.min(baseLine, bestFocusBox.topRightY - 4);
    const effL = baseLine + cp * (targetL - baseLine);
    const effR = baseLine + cp * (targetR - baseLine);
    horizonMidY = (effL + effR) * 0.5;
    const dxNdc = Math.max(0.12, ((bestFocusBox.topRightX - bestFocusBox.topLeftX) / Math.max(1, W)) * 2);
    const dyNdc = ((effR - effL) / Math.max(1, H)) * 2;
    horizonSlopeNdc = dyNdc / dxNdc;
  }
  activeTopEndNdc = (horizonMidY / Math.max(1, H)) * 2 - 1;
  activeTopSlopeNdc = horizonSlopeNdc;
  activeTopPeakNdc = Math.min(activeTopEndNdc - 0.06, (topOpticPeakY / Math.max(1, H)) * 2 - 1);

  if (frontBox && enterHitEl && viewMode === 'optical') {
    const cxStr = (frontBox.x + frontBox.w * 0.5).toFixed(1);
    const cyStr = (frontBox.y + frontBox.h * 0.5).toFixed(1);
    const wStr = frontBox.w.toFixed(1);
    const hStr = frontBox.h.toFixed(1);
    const styleKey = `${cxStr}|${cyStr}|${wStr}|${hStr}`;
    if (styleKey !== lastHitStyleKey) {
      lastHitStyleKey = styleKey;
      enterHitEl.style.left = `${cxStr}px`;
      enterHitEl.style.top = `${cyStr}px`;
      enterHitEl.style.width = `${wStr}px`;
      enterHitEl.style.height = `${hStr}px`;
    }
  }

  if (viewMode === 'grid') {
    for (let i = 0; i < gridHitEls.length; i += 1) {
      const el = gridHitEls[i];
      const cell = gridGeo.cells[i];
      const box = gridBoxes[i] || cell;
      if (!el || !box || !cell) continue;
      const inBounds = cell.bottom > (gridGeo.toggleBotY + 24) && cell.top < (gridFloorY - 8);
      if (!inBounds) {
        if (lastGridHitKeys[i] !== 'hidden') {
          lastGridHitKeys[i] = 'hidden';
          el.style.display = 'none';
        }
        continue;
      }
      const bx = box.x !== undefined ? box.x + box.w * 0.5 : box.cx;
      const rawTop = Math.max(gridGeo.toggleBotY + 4, (box.y !== undefined ? box.y : box.top) - 18);
      const rawBot = Math.min(gridFloorY, (box.y !== undefined ? box.y + box.h : box.bottom) + 18);
      if (rawBot <= rawTop + 8) {
        if (lastGridHitKeys[i] !== 'hidden') {
          lastGridHitKeys[i] = 'hidden';
          el.style.display = 'none';
        }
        continue;
      }
      const bh = rawBot - rawTop;
      const by = (rawTop + rawBot) * 0.5;
      const bw = box.w !== undefined ? box.w : box.screenW;
      const key = `${bx.toFixed(1)}|${by.toFixed(1)}|${bw.toFixed(1)}|${bh.toFixed(1)}`;
      if (key !== lastGridHitKeys[i]) {
        lastGridHitKeys[i] = key;
        el.style.display = 'block';
        el.style.left = `${bx.toFixed(1)}px`;
        el.style.top = `${by.toFixed(1)}px`;
        el.style.width = `${bw.toFixed(1)}px`;
        el.style.height = `${bh.toFixed(1)}px`;
      }
    }
  }
  sceneTexDirty = true;
  sceneForceDirty = false;
}

function presentFrame() {
  if (hasWebGL && gl && glProg) {
    gl.viewport(0, 0, displayCanvas.width, displayCanvas.height);
    gl.useProgram(glProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glTex);
    if (sceneTexDirty) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sceneCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      sceneTexDirty = false;
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glGridTex);
    if (gridTexDirty) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, gridCanvas);
      gridTexDirty = false;
    }

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, glBgTex);
    if (bgTexDirty) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bgCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      bgTexDirty = false;
    }

    const focusNdcX = (layout.stageCenterX / Math.max(1, W)) * 2 - 1;

    gl.uniform1i(glLoc.uScene, 0);
    gl.uniform1i(glLoc.uGrid, 1);
    gl.uniform1i(glLoc.uBg, 2);
    gl.uniform2f(glLoc.uRes, displayCanvas.width, displayCanvas.height);
    gl.uniform3f(glLoc.uPaper, theme.bgRgb[0], theme.bgRgb[1], theme.bgRgb[2]);
    gl.uniform1f(glLoc.uVel, Math.min(1, Math.abs(scrollVel) * 3.5));
    gl.uniform1f(glLoc.uOpticalMix, activeOpticalMix);
    gl.uniform2f(glLoc.uFocusNdc, focusNdcX, 0.0);
    gl.uniform2f(glLoc.uWordFocusNdc, activeWordFocusNdc[0], activeWordFocusNdc[1]);
    gl.uniform4f(
      glLoc.uWordBoundsUv,
      activeWordBoundsUv[0],
      activeWordBoundsUv[1],
      activeWordBoundsUv[2],
      activeWordBoundsUv[3],
    );
    gl.uniform1f(glLoc.uTopEndNdc, activeTopEndNdc);
    gl.uniform1f(glLoc.uTopSlopeNdc, activeTopSlopeNdc);
    gl.uniform1f(glLoc.uTopPeakNdc, activeTopPeakNdc);
    gl.uniform1f(glLoc.uBotStartNdc, activeBotStartNdc);
    gl.uniform1f(glLoc.uBotEndNdc, activeBotEndNdc);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  } else if (displayCanvas) {
    const ctx2d = displayCanvas.getContext('2d');
    if (!ctx2d) return;
    const dw = displayCanvas.width;
    const dh = displayCanvas.height;
    ctx2d.fillStyle = theme.bg;
    ctx2d.fillRect(0, 0, dw, dh);
    ctx2d.drawImage(bgCanvas, 0, 0, dw, dh);
    ctx2d.drawImage(gridCanvas, 0, 0, dw, dh);
    ctx2d.drawImage(sceneCanvas, 0, 0, dw, dh);
  }
}

function measureLayout() {
  const navH = 64;
  const desktopSplit = isDesktopSplit();
  let frameLeft = 32;
  let frameRight = W - 32;
  if (frameOverlayEl) {
    const fr = frameOverlayEl.getBoundingClientRect();
    const cs = getComputedStyle(frameOverlayEl);
    const padL = parseFloat(cs.paddingLeft) || 32;
    const padR = parseFloat(cs.paddingRight) || 32;
    frameLeft = fr.left + padL;
    frameRight = fr.right - padR;
  }

  const vswRect = viewSwitchEl ? viewSwitchEl.getBoundingClientRect() : null;
  const hasVsw = Boolean(vswRect && vswRect.height > 0);
  const viewSwitchTop = hasVsw ? vswRect.top : (desktopSplit ? (H - 120) : (navH + 12));
  const viewSwitchBot = hasVsw ? vswRect.bottom : (desktopSplit ? (H - 86) : (navH + 46));
  const viewSwitchRight = hasVsw ? vswRect.right : (frameLeft + 180);

  let railLeft = Math.round(W * 0.66);
  let railInnerX = railLeft + 52;
  if (railEl && desktopSplit) {
    const isGridShifted = stageEl.classList.contains('is-grid-view');
    const railW = railEl.offsetWidth || railEl.getBoundingClientRect().width;
    railLeft = (!isGridShifted && topCardEl)
      ? Math.round(topCardEl.getBoundingClientRect().left)
      : (frameRight - railW);
    const firstRailCell = railEl.querySelector('.dm-cell--rail');
    const railColW = firstRailCell ? (firstRailCell.offsetWidth || 52) : 52;
    railInnerX = railLeft + railColW;
  } else {
    railLeft = frameRight;
    railInnerX = frameRight;
  }

  const rawBotRect = botCardEl ? botCardEl.getBoundingClientRect() : null;
  const hasBotCard = Boolean(rawBotRect && rawBotRect.height > 0);
  const botRect = hasBotCard
    ? rawBotRect
    : { top: H - 20, bottom: H - 12 };
  let topCardTop = viewSwitchBot + 14;
  let topCardBot = viewSwitchBot + 14;
  if (desktopSplit) {
    const topRect = topCardEl ? topCardEl.getBoundingClientRect() : { top: 80, bottom: 300 };
    topCardTop = topRect.top;
    topCardBot = topRect.bottom;
  }

  const rowYs = [];
  if (railEl && desktopSplit) {
    railEl.querySelectorAll('.dm-grid-row').forEach((row) => {
      const r = row.getBoundingClientRect();
      if (r.bottom > topCardTop + 4 && Math.abs(r.bottom - topCardBot) > 2 && Math.abs(r.bottom - botRect.bottom) > 2) {
        rowYs.push(r.bottom);
      }
    });
  }

  const stageLeft = frameLeft;
  const stageRight = desktopSplit ? Math.max(frameLeft + 200, railLeft - 16) : frameRight;
  const stageCenterX = (stageLeft + stageRight) * 0.5;

  const specRect = desktopSplit && spec0El ? spec0El.getBoundingClientRect() : null;
  const specBaselineY = (specRect && specRect.height > 0)
    ? (specRect.bottom - 2)
    : (topCardBot - 10);

  layout = {
    desktopSplit,
    hasBotCard,
    navH,
    frameLeft,
    frameRight,
    railLeft,
    railInnerX,
    stageLeft,
    stageRight,
    stageCenterX,
    topCardTop,
    topCardBot,
    specBaselineY,
    botCardTop: botRect.top,
    botCardBot: botRect.bottom,
    viewSwitchTop,
    viewSwitchBot,
    viewSwitchRight,
    rowYs,
  };
}

function resize() {
  const vpRect = (displayCanvas && displayCanvas.getBoundingClientRect().width > 0)
    ? displayCanvas.getBoundingClientRect()
    : { width: document.documentElement.clientWidth || window.innerWidth, height: window.innerHeight };
  W = Math.max(320, Math.round(vpRect.width));
  H = Math.max(320, Math.round(vpRect.height));
  DPR = Math.min(window.devicePixelRatio || 1, 2);

  measureLayout();
  layoutDirty = false;
  gridDirty = true;
  bgDirty = true;
  sceneForceDirty = true;
  staticBlurDirty = true;
  frostPatternCache = null;

  sceneCanvas.width = Math.round(W * DPR);
  sceneCanvas.height = Math.round(H * DPR);
  sCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';

  gridCanvas.width = Math.round(W * DPR);
  gridCanvas.height = Math.round(H * DPR);
  gCtx.setTransform(DPR, 0, 0, DPR, 0, 0);

  bgCanvas.width = Math.round(W * DPR);
  bgCanvas.height = Math.round(H * DPR);
  bCtx.setTransform(DPR, 0, 0, DPR, 0, 0);

  artPixelW = Math.round(ART_BASE_W * DPR);
  artPixelH = Math.round(ART_BASE_H * DPR);
  for (let i = 0; i < studyFaceCache.length; i += 1) {
    const entry = studyFaceCache[i];
    if (entry.canvas.width !== artPixelW || entry.canvas.height !== artPixelH) {
      entry.canvas.width = artPixelW;
      entry.canvas.height = artPixelH;
    }
    entry.ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    entry.ready = false;
  }

  const dw = Math.max(240, Math.round(W * DIFF_SCALE));
  const dh = Math.max(240, Math.round(H * DIFF_SCALE));
  diffCanvas.width = dw;
  diffCanvas.height = dh;
  staticBlurCanvas.width = dw;
  staticBlurCanvas.height = dh;
  miniScratchCanvas.width = dw;
  miniScratchCanvas.height = dh;
  dCtx.imageSmoothingEnabled = true;
  dCtx.imageSmoothingQuality = 'high';

  if (displayCanvas) {
    displayCanvas.width = Math.round(W * DPR);
    displayCanvas.height = Math.round(H * DPR);
  }

  allocateGlTextures();
  requestWake(true);
}

function syncSlotToStudy(idx, snapImmediately = false) {
  const N = STUDIES.length;
  const curMod = ((Math.round(targetPos) % N) + N) % N;
  let diff = idx - curMod;
  if (diff > N / 2) diff -= N;
  if (diff < -N / 2) diff += N;
  targetPos = Math.max(0, Math.round(targetPos) + diff);
  if (snapImmediately) {
    scrollPos = targetPos;
    scrollVel = 0;
  }
}

function ensureGridCellVisible(idx, snapImmediately = false) {
  const gz = computeGlassZoneGeometry();
  const gridGeo = computeGridZoneGeometry(gz, gridTargetScrollY);
  const cell = gridGeo.cells[idx];
  if (!cell) return;
  const minVisibleTop = gridGeo.toggleBotY + 34;
  const maxVisibleBot = gridGeo.optStartY - 26;
  let nextTarget = gridTargetScrollY;
  if (cell.top < minVisibleTop) {
    nextTarget -= (minVisibleTop - cell.top);
  } else if (cell.bottom > maxVisibleBot) {
    nextTarget += (cell.bottom - maxVisibleBot);
  }
  gridTargetScrollY = Math.max(0, Math.min(gridGeo.maxScroll, nextTarget));
  if (snapImmediately) {
    gridScrollY = gridTargetScrollY;
  }
}

function selectStudy(idx, autoScrollGrid = true) {
  const N = STUDIES.length;
  const cleanIdx = ((idx % N) + N) % N;
  if (viewMode === 'grid') {
    syncSlotToStudy(cleanIdx, true);
    if (cleanIdx !== activeIdx) {
      activeIdx = cleanIdx;
      updateDossier(activeIdx);
    }
    if (autoScrollGrid) ensureGridCellVisible(cleanIdx, false);
    gridDirty = true;
    sceneForceDirty = true;
    markGlassActivity();
    return;
  }
  syncSlotToStudy(cleanIdx, false);
  markGlassActivity();
}

function setViewMode(nextMode) {
  if (nextMode !== 'optical' && nextMode !== 'grid') return;
  if (nextMode === viewMode) return;

  finishDrag(null, true);
  cancelBgStaticScramble();
  viewMode = nextMode;
  targetGridMix = viewMode === 'grid' ? 1 : 0;

  const isGrid = viewMode === 'grid';
  stageEl?.classList.toggle('is-grid-mode', isGrid);
  viewportEl?.classList.toggle('is-grid-view', isGrid);
  if (enterHitEl) enterHitEl.hidden = isGrid;
  if (gridHitsWrapEl) gridHitsWrapEl.hidden = !isGrid;

  normX = 0;
  normY = 0;
  hoveredGridIdx = -1;
  for (let i = 0; i < STUDIES.length; i += 1) {
    gridCellTargetX[i] = 0;
    gridCellTargetY[i] = 0;
  }
  setCursorTag(false);

  if (viewMode === 'grid') {
    syncSlotToStudy(activeIdx, true);
    ensureGridCellVisible(activeIdx, true);
  } else {
    syncSlotToStudy(activeIdx, true);
  }

  gridDirty = true;
  sceneForceDirty = true;
  markGlassActivity();
}

// Button state (data-state, aria-pressed, roving tabindex, arrow keys) comes from opal's
// toggle-group; this module only reacts to the change.
if (viewSwitchEl) {
  viewSwitchEl.addEventListener('opal:change', (event) => setViewMode(event.detail.value));
  import('/scripts/opal/toggle-group.js')
    .then((m) => m.initToggleGroup(viewSwitchEl))
    .catch((err) => console.warn('opal toggle-group failed to load', err));
}

function launchStudy(dest) {
  if (typeof window.__labsNavigate === 'function') {
    window.__labsNavigate(dest);
  } else {
    window.location.href = dest;
  }
}

indexRows.forEach((btn) => {
  const idx = Number(btn.getAttribute('data-select-study'));
  btn.addEventListener('click', () => {
    if (idx === activeIdx && STUDIES[idx]) {
      launchStudy(STUDIES[idx].href);
      return;
    }
    selectStudy(idx, true);
  });
  btn.addEventListener('pointerenter', () => {
    if (viewMode === 'grid' && idx !== activeIdx) selectStudy(idx, false);
  });
});

gridHitEls.forEach((el) => {
  const idx = Number(el.getAttribute('data-grid-hit'));
  el.addEventListener('focus', () => {
    if (viewMode !== 'grid') return;
    if (idx !== activeIdx) {
      activeIdx = idx;
      syncSlotToStudy(idx, true);
      updateDossier(activeIdx);
      ensureGridCellVisible(idx, false);
      gridDirty = true;
      sceneForceDirty = true;
      markGlassActivity();
    }
  });
  el.addEventListener('click', (e) => {
    if (dragMoved) {
      e.preventDefault();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    activeIdx = idx;
    launchStudy(el.href);
  });
});

let snapTimer = null;
viewportEl?.addEventListener('wheel', (e) => {
  if (e.target.closest('.dm-index-rows') || e.target.closest('.dm-float-card--top')) return;
  e.preventDefault();
  cancelBgStaticScramble();
  const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (viewMode === 'grid') {
    gridTargetScrollY = Math.max(0, Math.min(gridMaxScrollY, gridTargetScrollY + delta * 0.85));
    scrollVel += delta * 0.0005;
    markGlassActivity();
    return;
  }
  targetPos += delta * 0.0028;
  scrollVel += delta * 0.0008;
  markGlassActivity();
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    targetPos = Math.round(targetPos);
    requestWake();
  }, 150);
}, { passive: false });

viewportEl?.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .dm-float-card, .dm-view-switch')) return;
  if (viewMode !== 'grid' && e.target.closest('a') && !e.target.closest('.dm-center-hit')) return;
  isDragging = true;
  dragMoved = false;
  dragPointerType = e.pointerType || 'mouse';
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragStartPos = targetPos;
  lastPointerY = e.clientY;
  viewportEl.classList.add('is-dragging');
  cancelBgStaticScramble();
  markGlassActivity();
});

function setCursorTag(visible, text = '', x = 0, y = 0) {
  if (!floatTagEl) return;
  if (!visible) {
    if (lastTagVisible) {
      floatTagEl.classList.remove('is-visible');
      lastTagVisible = false;
    }
    return;
  }
  if (text !== lastTagText) {
    floatTagEl.textContent = text;
    lastTagText = text;
  }
  floatTagEl.style.transform = `translate3d(${Math.round(x + 14)}px, ${Math.round(y - 12)}px, 0)`;
  if (!lastTagVisible) {
    floatTagEl.classList.add('is-visible');
    lastTagVisible = true;
  }
}

window.addEventListener('pointermove', (e) => {
  const cx = Math.max(0, Math.round(e.clientX));
  const cy = Math.max(0, Math.round(e.clientY));
  if (cx === pendingCoordX && cy === pendingCoordY && !isDragging) return;
  ptrX = e.clientX;
  ptrY = e.clientY;
  pendingCoordX = cx;
  pendingCoordY = cy;

  const overChrome = Boolean(
    e.target.closest('.dm-float-card') ||
    e.target.closest('.dm-view-switch'),
  );

  if (viewMode === 'grid') {
    normX = 0;
    normY = 0;
    if (isDragging) {
      const dy = e.clientY - lastPointerY;
      lastPointerY = e.clientY;
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6) dragMoved = true;
      gridTargetScrollY = Math.max(0, Math.min(gridMaxScrollY, gridTargetScrollY - dy * 1.15));
      scrollVel = -dy * 0.0016;
      setCursorTag(false);
      markGlassActivity();
      return;
    }

    const minHoverY = (layout.topCardTop + 36);
    let foundCell = -1;
    if (!overChrome && ptrY >= minHoverY) {
      for (let i = 0; i < gridCellRects.length; i += 1) {
        const c = gridCellRects[i];
        if (ptrX >= c.left && ptrX <= c.right && ptrY >= (c.top - 20) && ptrY <= (c.bottom + 20)) {
          foundCell = i;
          break;
        }
      }
    }

    let skewChanged = foundCell !== hoveredGridIdx;
    hoveredGridIdx = foundCell;

    for (let i = 0; i < STUDIES.length; i += 1) {
      let tx = 0;
      let ty = 0;
      if (!reduced && i === foundCell && gridCellRects[i]) {
        const c = gridCellRects[i];
        const hw = Math.max(60, (c.right - c.left) * 0.5);
        const hh = Math.max(50, (c.bottom - c.top) * 0.5);
        tx = Math.max(-1, Math.min(1, (ptrX - c.cx) / hw));
        ty = Math.max(-1, Math.min(1, (ptrY - c.cy) / hh));
      }
      if (tx !== gridCellTargetX[i] || ty !== gridCellTargetY[i]) skewChanged = true;
      gridCellTargetX[i] = tx;
      gridCellTargetY[i] = ty;
    }

    if (foundCell >= 0) {
      setCursorTag(true, `ENTER ${STUDIES[foundCell].id} ↗`, e.clientX, e.clientY);
      if (foundCell !== activeIdx) {
        activeIdx = foundCell;
        syncSlotToStudy(foundCell, true);
        updateDossier(activeIdx);
        gridDirty = true;
        sceneForceDirty = true;
        skewChanged = true;
      }
    } else {
      setCursorTag(false);
    }

    if (skewChanged || foundCell >= 0) {
      markGlassActivity();
    } else if (coordsEl && (pendingCoordX !== shownCoordX || pendingCoordY !== shownCoordY)) {
      shownCoordX = pendingCoordX;
      shownCoordY = pendingCoordY;
      coordsEl.textContent = `X ${String(shownCoordX).padStart(3, '0')} · Y ${String(shownCoordY).padStart(3, '0')}`;
    }
    return;
  }

  const inGlassArea = !reduced
    && !overChrome
    && ptrX >= glassAreaRect.left
    && ptrX <= glassAreaRect.right
    && ptrY >= glassAreaRect.top
    && ptrY <= glassAreaRect.bottom;

  const prevNormX = normX;
  const prevNormY = normY;
  if (inGlassArea) {
    const areaCenterX = (glassAreaRect.left + glassAreaRect.right) * 0.5;
    const areaCenterY = (glassAreaRect.top + glassAreaRect.bottom) * 0.5;
    const areaHalfW = Math.max(120, (glassAreaRect.right - glassAreaRect.left) * 0.5);
    const areaHalfH = Math.max(120, (glassAreaRect.bottom - glassAreaRect.top) * 0.5);
    normX = Math.max(-1, Math.min(1, (ptrX - areaCenterX) / areaHalfW));
    normY = Math.max(-1, Math.min(1, (ptrY - areaCenterY) / areaHalfH));
  } else {
    normX = 0;
    normY = 0;
  }

  if (isDragging) {
    const dy = e.clientY - lastPointerY;
    lastPointerY = e.clientY;
    if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6) dragMoved = true;
    const dir = dragPointerType === 'touch' ? -1 : 1;
    const gain = dragPointerType === 'touch' ? 0.0075 : 0.0052;
    targetPos = Math.max(0, targetPos + dy * dir * gain);
    scrollVel = dy * dir * 0.0028;
  }

  if (!isDragging) {
    if (overChrome) {
      setCursorTag(false);
    } else if (e.target.closest('.dm-center-hit')) {
      setCursorTag(true, 'ENTER STUDY ↗', e.clientX, e.clientY);
    } else {
      let hit = null;
      for (let i = projectedPlates.length - 1; i >= 0; i -= 1) {
        const p = projectedPlates[i];
        if (!p.isFront && ptrX >= p.x && ptrX <= p.x + p.w && ptrY >= p.y && ptrY <= p.y + p.h) {
          hit = p;
          break;
        }
      }
      if (hit) setCursorTag(true, 'SLIDE TO FRONT', e.clientX, e.clientY);
      else setCursorTag(false);
    }
  }

  if (isDragging || inGlassArea || normX !== prevNormX || normY !== prevNormY) {
    markGlassActivity();
  } else if (coordsEl && (pendingCoordX !== shownCoordX || pendingCoordY !== shownCoordY)) {
    shownCoordX = pendingCoordX;
    shownCoordY = pendingCoordY;
    coordsEl.textContent = `X ${String(shownCoordX).padStart(3, '0')} · Y ${String(shownCoordY).padStart(3, '0')}`;
  }
}, { passive: true, signal });

function finishDrag(e = null, cancelled = false) {
  if (!isDragging) return;
  isDragging = false;
  viewportEl?.classList.remove('is-dragging');

  if (viewMode === 'grid') {
    setTimeout(() => { dragMoved = false; }, 0);
    markGlassActivity();
    return;
  }

  if (!cancelled && e && !dragMoved && !e.target?.closest?.('a, button')) {
    const lx = e.clientX;
    const ly = e.clientY;
    let hit = null;
    for (let i = projectedPlates.length - 1; i >= 0; i -= 1) {
      const p = projectedPlates[i];
      if (!p.isFront && lx >= p.x && lx <= p.x + p.w && ly >= p.y && ly <= p.y + p.h) {
        hit = p;
        break;
      }
    }
    if (hit) targetPos = hit.slot;
    else targetPos = Math.round(targetPos);
  } else if (!cancelled && dragMoved && dragPointerType === 'touch') {
    const deltaSlots = targetPos - dragStartPos;
    const baseSlot = Math.round(dragStartPos);
    if (deltaSlots > 0.16 || scrollVel > 0.024) targetPos = baseSlot + 1;
    else if (deltaSlots < -0.16 || scrollVel < -0.024) targetPos = Math.max(0, baseSlot - 1);
    else targetPos = Math.max(0, Math.round(targetPos));
  } else {
    targetPos = Math.max(0, Math.round(targetPos));
  }
  setTimeout(() => { dragMoved = false; }, 0);
  markGlassActivity();
}

document.addEventListener('pointerleave', () => {
  let changed = normX !== 0 || normY !== 0 || hoveredGridIdx !== -1;
  normX = 0;
  normY = 0;
  hoveredGridIdx = -1;
  for (let i = 0; i < STUDIES.length; i += 1) {
    if (gridCellTargetX[i] !== 0 || gridCellTargetY[i] !== 0) changed = true;
    gridCellTargetX[i] = 0;
    gridCellTargetY[i] = 0;
  }
  if (changed) requestWake();
  setCursorTag(false);
}, { signal });
window.addEventListener('blur', () => {
  finishDrag(null, true);
  let changed = normX !== 0 || normY !== 0 || hoveredGridIdx !== -1;
  normX = 0;
  normY = 0;
  hoveredGridIdx = -1;
  for (let i = 0; i < STUDIES.length; i += 1) {
    if (gridCellTargetX[i] !== 0 || gridCellTargetY[i] !== 0) changed = true;
    gridCellTargetX[i] = 0;
    gridCellTargetY[i] = 0;
  }
  if (changed) requestWake();
  setCursorTag(false);
}, { signal });
window.addEventListener('pointercancel', () => {
  finishDrag(null, true);
}, { signal });
window.addEventListener('pointerup', (e) => {
  finishDrag(e, false);
}, { signal });

enterHitEl?.addEventListener('pointerenter', () => {
  isCenterHovered = true;
  markGlassActivity();
});
enterHitEl?.addEventListener('pointerleave', () => {
  isCenterHovered = false;
  markGlassActivity();
});
enterHitEl?.addEventListener('click', (e) => {
  if (dragMoved) {
    e.preventDefault();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  launchStudy(enterHitEl.href);
});

window.addEventListener('keydown', (e) => {
  if (viewMode === 'grid') {
    const split = layout.desktopSplit;
    const rawBayRight = split ? layout.railLeft : layout.frameRight;
    const railGap = split ? Math.min(32, Math.max(20, Math.round((rawBayRight - layout.frameLeft) * 0.025))) : 0;
    const bayW = Math.max(240, rawBayRight - railGap - layout.frameLeft);
    const cols = W < 560 ? 1 : (bayW < 620 ? 2 : 3);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectStudy(activeIdx + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectStudy(activeIdx - 1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectStudy(activeIdx + cols);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectStudy(activeIdx - cols);
    }
    return;
  }

  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
    e.preventDefault();
    cancelBgStaticScramble();
    targetPos = Math.round(targetPos) + 1;
    markGlassActivity();
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
    e.preventDefault();
    cancelBgStaticScramble();
    targetPos = Math.round(targetPos) - 1;
    markGlassActivity();
  }
}, { signal });

function markGlassActivity() {
  lastGlassActiveAt = performance.now();
  requestWake();
}

function requestWake(forceStatic = false) {
  if (!isBooted || document.hidden || !isViewportVisible) return;
  if (reduced) {
    if (targetPos < 0) targetPos = 0;
    const snappedPos = Math.round(targetPos);
    const posChanged = scrollPos !== snappedPos || gridScrollY !== gridTargetScrollY;
    const mixChanged = gridMix !== targetGridMix;
    gridMix = targetGridMix;
    gridScrollY = gridTargetScrollY;
    scrollPos = snappedPos;
    scrollVel = 0;
    smoothNx = 0;
    smoothNy = 0;
    for (let i = 0; i < STUDIES.length; i += 1) {
      gridCellSkewX[i] = 0;
      gridCellSkewY[i] = 0;
      gridCellHover[i] = 0;
    }
    settleBloom = 1;
    centerHover = 0;
    isSettledState = true;

    if (viewMode === 'optical') {
      const N = STUDIES.length;
      const nearest = ((snappedPos % N) + N) % N;
      if (nearest !== activeIdx) {
        activeIdx = nearest;
        updateDossier(activeIdx);
      }
    }

    if (forceStatic || posChanged || mixChanged || sceneForceDirty || layoutDirty || gridDirty || bgDirty) {
      if (mixChanged) gridDirty = true;
      sceneForceDirty = true;
      renderScene2D(0, 0);
      presentFrame();
    }
    return;
  }
  if (!rafId) {
    lastLoopNow = 0;
    rafId = requestAnimationFrame(loop);
  }
}

let ro = null;
if (typeof ResizeObserver !== 'undefined') {
  ro = new ResizeObserver(() => {
    const rect = displayCanvas && displayCanvas.getBoundingClientRect();
    if (rect && rect.width > 0) {
      const nextW = Math.max(320, Math.round(rect.width));
      const nextH = Math.max(320, Math.round(rect.height));
      if (Math.abs(nextW - W) >= 1 || Math.abs(nextH - H) >= 1) {
        resize();
        return;
      }
    }
    layoutDirty = true;
    sceneForceDirty = true;
    requestWake(true);
  });
  if (viewportEl) ro.observe(viewportEl);
  if (displayCanvas && displayCanvas !== viewportEl) ro.observe(displayCanvas);
  if (frameOverlayEl) ro.observe(frameOverlayEl);
  if (topCardEl) ro.observe(topCardEl);
  if (botCardEl) ro.observe(botCardEl);
  if (viewSwitchEl) ro.observe(viewSwitchEl);
}

let io = null;
if (typeof IntersectionObserver !== 'undefined' && viewportEl) {
  io = new IntersectionObserver((entries) => {
    isViewportVisible = entries[0]?.isIntersecting ?? true;
    if (!isViewportVisible) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (peekTimerId) {
        clearTimeout(peekTimerId);
        peekTimerId = 0;
      }
    } else {
      scheduleRestPeekTimer();
      markGlassActivity();
    }
  }, { threshold: 0.02 });
  io.observe(viewportEl);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (peekTimerId) {
      clearTimeout(peekTimerId);
      peekTimerId = 0;
    }
  } else {
    scheduleRestPeekTimer();
    markGlassActivity();
  }
}, { signal });

const mo = new MutationObserver(syncTheme);
mo.observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
window.addEventListener('resize', resize, { signal });
if (stackedMql.addEventListener) {
  stackedMql.addEventListener('change', resize, { signal });
} else if (stackedMql.addListener) {
  stackedMql.addListener(resize);
}

function computeAmbientSpeed(now) {
  if (reduced) return 0;
  const idleSec = (now - lastGlassActiveAt) / 1000;
  if (idleSec <= 1.2) return 1.0;
  if (idleSec >= 2.8) return 0.0;
  const u = (idleSec - 1.2) / 1.6;
  return 0.5 * (1 + Math.cos(Math.PI * u));
}

function loop(now) {
  rafId = 0;
  if (document.hidden || !isViewportVisible) {
    lastLoopNow = 0;
    return;
  }

  if (lastLoopNow > 0 && (now - lastLoopNow) < 15.2) {
    rafId = requestAnimationFrame(loop);
    return;
  }

  const dt = lastLoopNow > 0 ? Math.min(0.05, (now - lastLoopNow) / 1000) : (1 / 60);
  lastLoopNow = now;

  const ambientSpeed = computeAmbientSpeed(now);
  animTime += dt * ambientSpeed;
  scrambleClock += dt;
  currentNowSec = animTime;

  const k60 = dt * 60;
  const damp = (rate) => 1 - Math.pow(1 - rate, k60);

  if (coordsEl && pendingCoordX >= 0 && (pendingCoordX !== shownCoordX || pendingCoordY !== shownCoordY)) {
    shownCoordX = pendingCoordX;
    shownCoordY = pendingCoordY;
    coordsEl.textContent = `X ${String(shownCoordX).padStart(3, '0')} · Y ${String(shownCoordY).padStart(3, '0')}`;
  }

  const prevGridMix = gridMix;
  gridMix += (targetGridMix - gridMix) * damp(0.15);
  if (Math.abs(targetGridMix - gridMix) < 0.002) gridMix = targetGridMix;
  if (Math.abs(gridMix - prevGridMix) > 1e-5) {
    gridDirty = true;
    staticBlurDirty = true;
  }

  const prevSmoothNx = smoothNx;
  const prevSmoothNy = smoothNy;
  const kSkew = damp(0.095);
  smoothNx += (normX - smoothNx) * kSkew;
  smoothNy += (normY - smoothNy) * kSkew;
  if (normX === 0 && Math.abs(smoothNx) < 0.0004) smoothNx = 0;
  if (normY === 0 && Math.abs(smoothNy) < 0.0004) smoothNy = 0;

  const prevGridScrollY = gridScrollY;
  gridScrollY += (gridTargetScrollY - gridScrollY) * damp(0.16);
  if (Math.abs(gridTargetScrollY - gridScrollY) < 0.15) gridScrollY = gridTargetScrollY;
  if (Math.abs(gridScrollY - prevGridScrollY) > 0.05) {
    gridDirty = true;
  }

  let gridSkewDelta = 0;
  const kHover = damp(0.14);
  for (let i = 0; i < STUDIES.length; i += 1) {
    const pSx = gridCellSkewX[i];
    const pSy = gridCellSkewY[i];
    const pHv = gridCellHover[i];
    gridCellSkewX[i] += (gridCellTargetX[i] - gridCellSkewX[i]) * kSkew;
    gridCellSkewY[i] += (gridCellTargetY[i] - gridCellSkewY[i]) * kSkew;
    if (gridCellTargetX[i] === 0 && Math.abs(gridCellSkewX[i]) < 0.0004) gridCellSkewX[i] = 0;
    if (gridCellTargetY[i] === 0 && Math.abs(gridCellSkewY[i]) < 0.0004) gridCellSkewY[i] = 0;

    const hTarget = (viewMode === 'grid' && hoveredGridIdx === i) ? 1 : 0;
    gridCellHover[i] += (hTarget - gridCellHover[i]) * kHover;
    if (Math.abs(hTarget - gridCellHover[i]) < 0.0005) gridCellHover[i] = hTarget;
    if (!reduced && (
      (viewMode === 'grid' && (hoveredGridIdx === i || gridCellHover[i] > 0.01))
      || (viewMode === 'optical' && i === activeIdx && ambientSpeed > 0.001)
    )) {
      const rate = viewMode === 'grid' ? Math.max(0.15, gridCellHover[i]) : ambientSpeed;
      studyFaceTime[i] += dt * rate;
    }

    gridSkewDelta += Math.abs(gridCellSkewX[i] - pSx)
      + Math.abs(gridCellSkewY[i] - pSy)
      + Math.abs(gridCellHover[i] - pHv);
  }

  if (targetPos < 0) targetPos = 0;
  const prevPos = scrollPos;
  scrollPos += (targetPos - scrollPos) * damp(0.12);
  if (scrollPos < 0) scrollPos = 0;
  if (!isDragging && Math.abs(targetPos - scrollPos) < 0.0003) {
    scrollPos = targetPos;
  }
  const frameSpeed = Math.abs(scrollPos - prevPos) / Math.max(0.25, k60);
  scrollVel = scrollVel * Math.pow(0.85, k60) + (scrollPos - prevPos) * 0.8;
  if (Math.abs(scrollVel) < 0.0003) scrollVel = 0;

  const postDetent = Math.abs(scrollPos - Math.round(scrollPos));
  isSettledState = postDetent < 0.06 && frameSpeed < 0.004 && !isDragging;
  if (!isSettledState && bgRestStart > 0) {
    bgRestStart = -99;
    bgDirty = true;
  }

  const prevBloom = settleBloom;
  const prevHover = centerHover;
  const bloomTarget = (postDetent < 0.14 && frameSpeed < 0.016 && !isDragging) ? 1.0 : 0.0;
  if (reduced) {
    settleBloom = 1;
    centerHover = 0;
  } else {
    settleBloom += (bloomTarget - settleBloom) * damp(bloomTarget > 0.5 ? 0.11 : 0.18);
    if (Math.abs(bloomTarget - settleBloom) < 0.0005) settleBloom = bloomTarget;
    const hoverTarget = (isCenterHovered && isSettledState) ? 1 : 0;
    centerHover += (hoverTarget - centerHover) * damp(0.14);
    if (Math.abs(hoverTarget - centerHover) < 0.0005) centerHover = hoverTarget;
  }

  if (viewMode === 'optical' && gridMix < 0.5) {
    const N = STUDIES.length;
    const nearest = ((Math.round(scrollPos) % N) + N) % N;
    if (nearest !== activeIdx) {
      activeIdx = nearest;
      updateDossier(activeIdx);
    }
  }

  const prevIntro = introElapsed;
  if (!reduced && introElapsed < 1.70) {
    introElapsed = Math.min(1.70, introElapsed + dt);
  }
  const introActive = !reduced && (introElapsed < 1.70 || introElapsed !== prevIntro);

  const sceneMoved = isDragging
    || introActive
    || sceneForceDirty
    || layoutDirty
    || gridDirty
    || ambientSpeed > 0.001
    || Math.abs(gridMix - prevGridMix) > 1e-5
    || Math.abs(gridScrollY - prevGridScrollY) > 0.05
    || gridSkewDelta > 1e-5
    || Math.abs(scrollPos - prevPos) > 1e-5
    || Math.abs(scrollVel) > 1e-4
    || Math.abs(smoothNx - prevSmoothNx) > 1e-5
    || Math.abs(smoothNy - prevSmoothNy) > 1e-5
    || Math.abs(settleBloom - prevBloom) > 1e-4
    || Math.abs(centerHover - prevHover) > 1e-4
    || enterZoom > 0;

  if (sceneMoved) {
    renderScene2D(reduced ? 0 : animTime, scrambleClock);
    presentFrame();
  } else {
    renderRightAlignedWords(scrambleClock);
    if (bgTexDirty || gridTexDirty) {
      syncWordUniformBounds();
      presentFrame();
    }
  }

  let anyGridCellEasing = false;
  for (let i = 0; i < STUDIES.length; i += 1) {
    const hT = (viewMode === 'grid' && hoveredGridIdx === i) ? 1 : 0;
    if (
      Math.abs(gridCellTargetX[i] - gridCellSkewX[i]) > 0.0004 ||
      Math.abs(gridCellTargetY[i] - gridCellSkewY[i]) > 0.0004 ||
      Math.abs(hT - gridCellHover[i]) > 0.0005
    ) {
      anyGridCellEasing = true;
      break;
    }
  }

  const stillTransitioning = isDragging
    || introActive
    || ambientSpeed > 0.001
    || Math.abs(targetGridMix - gridMix) > 0.0005
    || Math.abs(gridTargetScrollY - gridScrollY) > 0.15
    || anyGridCellEasing
    || Math.abs(targetPos - scrollPos) > 0.0003
    || Math.abs(scrollVel) > 0.0003
    || Math.abs(normX - smoothNx) > 0.0004
    || Math.abs(normY - smoothNy) > 0.0004
    || Math.abs(bloomTarget - settleBloom) > 0.0005
    || (!reduced && bgRestStart > 0 && (scrambleClock - bgRestStart) <= 0.64)
    || wasScramblingBg
    || enterZoom > 0;

  if (!reduced && stillTransitioning) {
    rafId = requestAnimationFrame(loop);
  } else {
    lastLoopNow = 0;
  }
}

if (opts.viaAjax) {
  introElapsed = 2.0;
  if (opts.focusSlug) {
    const matchIdx = STUDIES.findIndex((s) => s.href === `/labs/${opts.focusSlug}/`);
    if (matchIdx >= 0) {
      activeIdx = matchIdx;
      scrollPos = matchIdx;
      targetPos = matchIdx;
    }
  }
}

window.__labsGetPanelSnapshot = (destPathname) => {
  const idx = STUDIES.findIndex((s) => s.href === destPathname);
  const studyIdx = idx >= 0 ? idx : activeIdx;
  let rect = null;
  if (viewMode === 'grid' && gridHitEls[studyIdx]) {
    rect = gridHitEls[studyIdx].getBoundingClientRect();
  } else if (enterHitEl) {
    rect = enterHitEl.getBoundingClientRect();
  }
  if (!rect || rect.width < 20 || rect.height < 20) return null;

  const cropW = Math.max(1, Math.round(rect.width * DPR));
  const cropH = Math.max(1, Math.round(rect.height * DPR));
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cCtx = cropCanvas.getContext('2d');
  if (cCtx && sceneCanvas.width > 0 && sceneCanvas.height > 0) {
    const sx = Math.max(0, Math.round(rect.left * DPR));
    const sy = Math.max(0, Math.round(rect.top * DPR));
    const sw = Math.min(sceneCanvas.width - sx, cropW);
    const sh = Math.min(sceneCanvas.height - sy, cropH);
    if (sw > 0 && sh > 0) {
      cCtx.drawImage(sceneCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    }
  }
  return { rect, canvas: cropCanvas, bgColor: 'transparent', isGlass: true };
};

window.__labsGetPanelRect = (slug) => {
  const idx = slug ? STUDIES.findIndex((s) => s.href === `/labs/${slug}/`) : activeIdx;
  const studyIdx = idx >= 0 ? idx : activeIdx;
  if (viewMode === 'grid' && gridHitEls[studyIdx]) {
    return gridHitEls[studyIdx].getBoundingClientRect();
  }
  return enterHitEl ? enterHitEl.getBoundingClientRect() : null;
};

window.__labsTeardown = () => {
  ac.abort();
  if (ro) ro.disconnect();
  if (io) io.disconnect();
  mo.disconnect();
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (peekTimerId) {
    clearTimeout(peekTimerId);
    peekTimerId = 0;
  }
  if (snapTimer) {
    clearTimeout(snapTimer);
    snapTimer = null;
  }
  window.__labsGetPanelSnapshot = null;
  window.__labsGetPanelRect = null;
};

syncTheme();
resize();
updateDossier(activeIdx, true);
isBooted = true;
renderScene2D(0, 0);
presentFrame();
scheduleRestPeekTimer();
markGlassActivity();
}

mount();
