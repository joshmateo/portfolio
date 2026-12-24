const TAU = Math.PI * 2;
const LAB_SLUG = 'sculpt';
const SPECIMENS_URL = `/labs/${LAB_SLUG}/specimens.json`;

const PALETTES = {
  'float-light': {
    label: 'Paper Glass',
    isLight: true,
    bg: '#eae8e1',
    fg: '#852152',
    muted: '#7a7870',
    accent: '#852152',
    grid: 'rgba(20, 22, 26, 0.08)',
    glassHi: [255, 255, 255, 0.44],
    glassMid: [228, 225, 218, 0.16],
    glassLo: [24, 26, 30, 0.12],
    edgeSide: [24, 26, 30, 0.34],
    edgeTop: [255, 255, 255, 0.80],
    rimLight: 'rgba(255, 255, 255, 0.90)',
    rimDark: 'rgba(20, 22, 26, 0.54)',
  },
  'float-dark': {
    label: 'Obsidian Glass',
    isLight: false,
    bg: '#0c0d0f',
    fg: '#c7568d',
    muted: '#6f7480',
    accent: '#c7568d',
    grid: 'rgba(242, 243, 245, 0.075)',
    glassHi: [255, 255, 255, 0.12],
    glassMid: [210, 214, 222, 0.06],
    glassLo: [12, 13, 15, 0.34],
    edgeSide: [188, 194, 204, 0.34],
    edgeTop: [242, 243, 245, 0.48],
    rimLight: 'rgba(242, 243, 245, 0.84)',
    rimDark: 'rgba(160, 166, 178, 0.48)',
  },
  ink: {
    label: 'Ink',
    isLight: false,
    bg: '#0c0d0f',
    fg: '#f2f3f5',
    muted: '#555b66',
    accent: '#f2f3f5',
    grid: 'rgba(242, 243, 245, 0.08)',
    glassHi: [255, 255, 255, 0.12],
    glassMid: [210, 218, 230, 0.07],
    glassLo: [18, 22, 28, 0.24],
    edgeSide: [170, 180, 196, 0.36],
    edgeTop: [242, 243, 245, 0.48],
    rimLight: 'rgba(255, 255, 255, 0.84)',
    rimDark: 'rgba(195, 202, 214, 0.52)',
  },
  paper: {
    label: 'Paper',
    isLight: true,
    bg: '#f5f4f0',
    fg: '#0e1013',
    muted: '#8b8a84',
    accent: '#0e1013',
    grid: 'rgba(14, 16, 19, 0.08)',
    glassHi: [255, 255, 255, 0.44],
    glassMid: [14, 16, 19, 0.06],
    glassLo: [14, 16, 19, 0.15],
    edgeSide: [24, 28, 34, 0.32],
    edgeTop: [255, 255, 255, 0.78],
    rimLight: 'rgba(14, 16, 19, 0.84)',
    rimDark: 'rgba(14, 16, 19, 0.52)',
  },
  'ink-plum': {
    label: 'Ink + Plum',
    isLight: false,
    bg: '#0c0d0f',
    fg: '#f2f3f5',
    muted: '#6e527a',
    accent: '#c7568d',
    grid: 'rgba(199, 86, 141, 0.11)',
    glassHi: [242, 212, 228, 0.15],
    glassMid: [199, 86, 141, 0.11],
    glassLo: [84, 24, 54, 0.24],
    edgeSide: [199, 86, 141, 0.46],
    edgeTop: [242, 206, 224, 0.54],
    rimLight: 'rgba(246, 224, 236, 0.88)',
    rimDark: 'rgba(199, 86, 141, 0.62)',
  },
  'paper-plum': {
    label: 'Paper + Plum',
    isLight: true,
    bg: '#eae8e1',
    fg: '#1a1220',
    muted: '#8f6d9c',
    accent: '#852152',
    grid: 'rgba(133, 33, 82, 0.10)',
    glassHi: [255, 255, 255, 0.48],
    glassMid: [133, 33, 82, 0.09],
    glassLo: [94, 20, 56, 0.16],
    edgeSide: [133, 33, 82, 0.40],
    edgeTop: [244, 224, 234, 0.76],
    rimLight: 'rgba(98, 18, 60, 0.82)',
    rimDark: 'rgba(133, 33, 82, 0.56)',
  },
};

const LINE_SWATCHES = {
  plum: { dark: '#c7568d', light: '#852152' },
  mono: { dark: '#f2f3f5', light: '#141517' },
  signal: { dark: '#e50914', light: '#c80812' },
  cobalt: { dark: '#3b82f6', light: '#0064f0' },
  emerald: { dark: '#1db954', light: '#15803d' },
  ochre: { dark: '#f37321', light: '#c2410c' },
};

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return [199, 86, 141];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [199, 86, 141];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function resolvePalette(cfg) {
  const base = PALETTES[cfg.palette] || PALETTES['float-dark'];
  const key = cfg.lineColor || 'plum';
  const isLight = Boolean(base.isLight);
  let lineHex;
  if (key === 'custom') {
    lineHex = cfg.customColor || '#c7568d';
  } else {
    const sw = LINE_SWATCHES[key] || LINE_SWATCHES.plum;
    lineHex = isLight ? sw.light : sw.dark;
  }
  const [r, g, b] = hexToRgb(lineHex);
  const isMono = key === 'mono';
  return {
    ...base,
    fg: lineHex,
    accent: lineHex,
    rimLight: isMono
      ? base.rimLight
      : `rgba(${Math.min(255, r + 42)}, ${Math.min(255, g + 42)}, ${Math.min(255, b + 42)}, ${isLight ? 0.92 : 0.90})`,
    rimDark: isMono ? base.rimDark : `rgba(${r}, ${g}, ${b}, 0.68)`,
    edgeSide: isMono ? base.edgeSide : [r, g, b, isLight ? 0.34 : 0.38],
  };
}

const SHAPE_LABELS = {
  organic: 'Organic',
  circle: 'Circle',
  square: 'Square',
  triangle: 'Triangle',
  hexagon: 'Hexagon',
  diamond: 'Diamond',
  ring: 'Bi-Lobe',
  star: 'Star',
};

const PRESETS = [
  {
    id: 'home-sculpture',
    label: 'Home Sculpture',
    config: {
      palette: 'float-dark',
      glassMode: 'layered',
      shapeCount: 29,
      shapeDepth: 0.0,
      panelDepth: 0.0,
      stackSpread: 0.70,
      carveDepth: 1.70,
      carveFlare: -0.60,
      scale: 1.00,
      scaleX: 1.20,
      scaleY: 1.30,
      rotX: -33,
      rotY: 22,
      rotZ: 34,
      noise: 0.40,
      flowSpeed: 1.60,
      shapes: [{ type: 'organic', x: 0, y: 0, size: 1.0, spin: 0 }],
    },
  },
  {
    id: 'carved-monolith',
    label: 'Carved Monolith',
    config: {
      palette: 'float-dark',
      glassMode: 'carved',
      shapeCount: 34,
      shapeDepth: 0.90,
      panelDepth: 0.85,
      stackSpread: 0.82,
      carveDepth: 0.86,
      carveFlare: 0.28,
      scale: 0.92,
      scaleX: 1.0,
      scaleY: 1.0,
      rotX: 10,
      rotY: 26,
      rotZ: 24,
      noise: 0.34,
      flowSpeed: 0.70,
      shapes: [{ type: 'organic', x: 0, y: 0, size: 1.0, spin: 0 }],
    },
  },
  {
    id: 'layered-helix',
    label: 'Layered Glass',
    config: {
      palette: 'float-dark',
      glassMode: 'layered',
      shapeCount: 38,
      shapeDepth: 0.88,
      panelDepth: 0.72,
      stackSpread: 0.94,
      carveDepth: 0.76,
      carveFlare: 0.22,
      scale: 0.86,
      scaleX: 1.0,
      scaleY: 1.0,
      rotX: 22,
      rotY: 74,
      rotZ: 92,
      noise: 0.28,
      flowSpeed: 0.75,
      shapes: [{ type: 'triangle', x: 0, y: 0, size: 1.0, spin: 0 }],
    },
  },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rgbaStr(arr, mult = 1) {
  return `rgba(${arr[0]}, ${arr[1]}, ${arr[2]}, ${clamp(arr[3] * mult, 0, 1).toFixed(3)})`;
}

function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

function fastGauss(x) {
  return Math.exp(-x * x);
}

function superformula(theta, m, n1, n2, n3) {
  const t = (m * theta) * 0.25;
  const a = Math.pow(Math.abs(Math.cos(t)), n2);
  const b = Math.pow(Math.abs(Math.sin(t)), n3);
  const sum = a + b;
  if (sum < 1e-8) return 1.0;
  return Math.pow(sum, -1 / n1);
}

function cloneShapes(shapes) {
  return (shapes || [{ type: 'organic', x: 0, y: 0, size: 1.0, spin: 0 }]).map((s) => ({
    type: SHAPE_LABELS[s.type] ? s.type : 'organic',
    x: Number(s.x || 0),
    y: Number(s.y || 0),
    size: Number(s.size ?? 1.0),
    spin: Number(s.spin || 0),
  }));
}

class VectorPlate {
  constructor(width, height, bg) {
    this.width = width;
    this.height = height;
    this.bg = bg;
    this.ops = [];
    this.elementCount = 0;
    this.inkArea = 0;
  }

  polyline(points, stroke, lineWidth = 1.2, opacity = 1, closed = false, smooth = false) {
    if (!points || points.length < 2) return;
    this.ops.push({ t: 'poly', pts: points, stroke, lw: lineWidth, op: opacity, closed, smooth });
    this.elementCount += 1;
    let len = 0;
    for (let i = 1; i < points.length; i += 1) {
      len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    this.inkArea += len * lineWidth * opacity;
  }

  contourSheet(frontPts, backPts, { glass, edgeSide, edgeTop, stroke, lw = 1.2, op = 1, smooth = true } = {}) {
    if (!frontPts || frontPts.length < 3) return;
    this.ops.push({
      t: 'sheet',
      front: frontPts,
      back: backPts,
      glass,
      edgeSide,
      edgeTop,
      stroke,
      lw,
      op,
      smooth,
    });
    this.elementCount += 1;
    let len = 0;
    for (let i = 1; i < frontPts.length; i += 1) {
      len += Math.hypot(frontPts[i][0] - frontPts[i - 1][0], frontPts[i][1] - frontPts[i - 1][1]);
    }
    this.inkArea += len * lw * op * 1.4;
  }

  glassSlab(outerPts, holes, { glass, outerStroke, innerStroke, lw = 1.1, op = 1, backOuter = null, backHoles = null, edgeFill = null, edgeTopFill = null } = {}) {
    if (!outerPts || outerPts.length < 3) return;
    this.ops.push({
      t: 'slab',
      outer: outerPts,
      holes: holes || [],
      backOuter,
      backHoles: backHoles || [],
      edgeFill,
      edgeTopFill,
      glass,
      outerStroke,
      innerStroke,
      lw,
      op,
    });
    this.elementCount += 1;
    let len = 0;
    for (let i = 1; i < outerPts.length; i += 1) {
      len += Math.hypot(outerPts[i][0] - outerPts[i - 1][0], outerPts[i][1] - outerPts[i - 1][1]);
    }
    this.inkArea += len * lw * op * 1.6;
  }

  inkCoveragePercent() {
    const total = Math.max(1, this.width * this.height);
    return clamp((this.inkArea / total) * 100, 0, 100);
  }

  drawToCanvas(ctx, transparentBg = false) {
    const traceLoop = (pts, smooth) => {
      const n = pts.length;
      if (n < 3) return;
      if (smooth) {
        ctx.moveTo((pts[n - 1][0] + pts[0][0]) * 0.5, (pts[n - 1][1] + pts[0][1]) * 0.5);
        for (let i = 0; i < n; i += 1) {
          const next = pts[(i + 1) % n];
          ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + next[0]) * 0.5, (pts[i][1] + next[1]) * 0.5);
        }
        ctx.closePath();
      } else {
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < n; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
      }
    };

    ctx.save();
    if (transparentBg) {
      ctx.clearRect(0, 0, this.width, this.height);
    } else {
      ctx.fillStyle = this.bg;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const op of this.ops) {
      ctx.globalAlpha = op.op ?? 1;

      if (op.t === 'poly') {
        const pts = op.pts;
        const n = pts.length;
        ctx.beginPath();
        if (op.smooth && n >= 3) {
          if (op.closed) {
            traceLoop(pts, true);
          } else {
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < n - 1; i += 1) {
              ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5);
            }
            ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
          }
        } else {
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < n; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
          if (op.closed) ctx.closePath();
        }
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = op.lw;
        ctx.stroke();
      } else if (op.t === 'sheet') {
        if (op.back && op.back.length === op.front.length && op.edgeSide) {
          const n = op.front.length;
          ctx.beginPath();
          traceLoop(op.back, op.smooth);
          ctx.globalAlpha = (op.op ?? 1) * 0.36;
          ctx.strokeStyle = op.edgeSide;
          ctx.lineWidth = Math.max(0.7, op.lw * 0.8);
          ctx.stroke();

          const step = n > 72 ? 2 : 1;
          for (let i = 0; i < n; i += step) {
            const j = (i + step) % n;
            const f0 = op.front[i];
            const f1 = op.front[j];
            const b1 = op.back[j];
            const b0 = op.back[i];
            if (Math.hypot(b0[0] - f0[0], b0[1] - f0[1]) < 0.45) continue;
            const isUpper = f0[1] < this.height * 0.48 && f1[0] >= f0[0];
            ctx.beginPath();
            ctx.moveTo(f0[0], f0[1]);
            ctx.lineTo(f1[0], f1[1]);
            ctx.lineTo(b1[0], b1[1]);
            ctx.lineTo(b0[0], b0[1]);
            ctx.closePath();
            ctx.globalAlpha = (op.op ?? 1) * (isUpper ? 0.56 : 0.42);
            ctx.fillStyle = isUpper && op.edgeTop ? op.edgeTop : op.edgeSide;
            ctx.fill();
          }
        }

        if (op.glass) {
          const g = op.glass;
          ctx.beginPath();
          traceLoop(op.front, op.smooth);
          const grad = ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
          grad.addColorStop(0, g.hi);
          grad.addColorStop(0.45, g.mid);
          grad.addColorStop(1, g.lo);
          ctx.globalAlpha = 1;
          ctx.fillStyle = grad;
          ctx.fill();
        }

        if (op.stroke) {
          ctx.beginPath();
          traceLoop(op.front, op.smooth);
          ctx.globalAlpha = op.op ?? 1;
          ctx.strokeStyle = op.stroke;
          ctx.lineWidth = op.lw;
          ctx.stroke();
        }
      } else if (op.t === 'slab') {
        if (op.backHoles && op.backHoles.length && op.edgeFill) {
          for (let hIdx = 0; hIdx < op.backHoles.length; hIdx += 1) {
            const fHole = op.holes[hIdx];
            const bHole = op.backHoles[hIdx];
            if (!fHole || !bHole || fHole.length !== bHole.length) continue;
            const n = fHole.length;
            const step = n > 56 ? 2 : 1;
            for (let i = 0; i < n; i += step) {
              const j = (i + step) % n;
              const f0 = fHole[i];
              const f1 = fHole[j];
              const b1 = bHole[j];
              const b0 = bHole[i];
              if (Math.hypot(b0[0] - f0[0], b0[1] - f0[1]) < 0.4) continue;
              ctx.beginPath();
              ctx.moveTo(f0[0], f0[1]);
              ctx.lineTo(f1[0], f1[1]);
              ctx.lineTo(b1[0], b1[1]);
              ctx.lineTo(b0[0], b0[1]);
              ctx.closePath();
              ctx.globalAlpha = (op.op ?? 1) * 0.42;
              ctx.fillStyle = op.edgeFill;
              ctx.fill();
            }
            ctx.beginPath();
            traceLoop(bHole, true);
            ctx.globalAlpha = (op.op ?? 1) * 0.58;
            ctx.strokeStyle = op.edgeFill;
            ctx.lineWidth = Math.max(1.1, op.lw * 1.45);
            ctx.stroke();
          }
        }

        if (op.backOuter && op.backOuter.length === op.outer.length) {
          const n = op.outer.length;
          ctx.beginPath();
          traceLoop(op.backOuter, false);
          ctx.globalAlpha = (op.op ?? 1) * 0.34;
          ctx.strokeStyle = op.outerStroke || op.edgeFill;
          ctx.lineWidth = Math.max(0.65, op.lw * 0.7);
          ctx.stroke();

          for (let i = 0; i < n; i += 1) {
            const j = (i + 1) % n;
            const p0 = op.outer[i];
            const p1 = op.outer[j];
            const b1 = op.backOuter[j];
            const b0 = op.backOuter[i];
            if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1.5 || Math.hypot(b0[0] - p0[0], b0[1] - p0[1]) < 0.35) continue;
            const isTopEdge = i === 0;
            ctx.beginPath();
            ctx.moveTo(p0[0], p0[1]);
            ctx.lineTo(p1[0], p1[1]);
            ctx.lineTo(b1[0], b1[1]);
            ctx.lineTo(b0[0], b0[1]);
            ctx.closePath();
            ctx.globalAlpha = (op.op ?? 1) * (isTopEdge ? 0.74 : 0.62);
            ctx.fillStyle = isTopEdge && op.edgeTopFill ? op.edgeTopFill : (op.edgeFill || op.outerStroke);
            ctx.fill();
            if (op.outerStroke) {
              ctx.globalAlpha = (op.op ?? 1) * 0.44;
              ctx.strokeStyle = op.outerStroke;
              ctx.lineWidth = Math.max(0.55, op.lw * 0.65);
              ctx.stroke();
            }
          }
        }

        ctx.beginPath();
        traceLoop(op.outer, false);
        for (const hole of op.holes) traceLoop(hole, true);

        if (op.glass) {
          const g = op.glass;
          const grad = ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
          grad.addColorStop(0, g.hi);
          grad.addColorStop(0.45, g.mid);
          grad.addColorStop(1, g.lo);
          ctx.globalAlpha = 1;
          ctx.fillStyle = grad;
          ctx.fill('evenodd');
        }

        if (op.outerStroke) {
          ctx.beginPath();
          traceLoop(op.outer, false);
          ctx.globalAlpha = op.op ?? 1;
          ctx.strokeStyle = op.outerStroke;
          ctx.lineWidth = op.lw;
          ctx.stroke();
        }

        if (op.innerStroke && op.holes.length) {
          for (const hole of op.holes) {
            ctx.beginPath();
            traceLoop(hole, true);
            ctx.globalAlpha = Math.min(1, (op.op ?? 1) * 1.15);
            ctx.strokeStyle = op.innerStroke;
            ctx.lineWidth = op.lw * 1.08;
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  toSVG() {
    const f = (n) => Number(n.toFixed(2));
    const smoothPath = (pts, closed = true) => {
      const n = pts.length;
      if (n < 2) return '';
      if (!closed) {
        let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
        for (let i = 1; i < n - 1; i += 1) {
          d += ` Q ${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) * 0.5)} ${f((pts[i][1] + pts[i + 1][1]) * 0.5)}`;
        }
        return `${d} L ${f(pts[n - 1][0])} ${f(pts[n - 1][1])}`;
      }
      const sx = (pts[n - 1][0] + pts[0][0]) * 0.5;
      const sy = (pts[n - 1][1] + pts[0][1]) * 0.5;
      let d = `M ${f(sx)} ${f(sy)}`;
      for (let i = 0; i < n; i += 1) {
        const next = pts[(i + 1) % n];
        d += ` Q ${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + next[0]) * 0.5)} ${f((pts[i][1] + next[1]) * 0.5)}`;
      }
      return `${d} Z`;
    };

    const lines = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.width} ${this.height}" width="${this.width}" height="${this.height}">`,
      `  <rect width="100%" height="100%" fill="${this.bg}" />`,
    ];

    for (const op of this.ops) {
      const opAttr = op.op != null && op.op < 0.995 ? ` opacity="${f(op.op)}"` : '';
      if (op.t === 'poly') {
        if (op.smooth && op.pts.length >= 3) {
          lines.push(`  <path d="${smoothPath(op.pts, op.closed)}" fill="none" stroke="${op.stroke}" stroke-width="${f(op.lw)}"${opAttr} />`);
        } else {
          const ptsStr = op.pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
          const tag = op.closed ? 'polygon' : 'polyline';
          lines.push(`  <${tag} points="${ptsStr}" fill="none" stroke="${op.stroke}" stroke-width="${f(op.lw)}"${opAttr} />`);
        }
      } else if (op.t === 'sheet') {
        const d = smoothPath(op.front, true);
        const fillCol = op.glass ? op.glass.mid : 'none';
        lines.push(`  <path d="${d}" fill="${fillCol}" stroke="${op.stroke || 'none'}" stroke-width="${f(op.lw)}"${opAttr} />`);
      } else if (op.t === 'slab') {
        const outerStr = `M ${op.outer.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L ')} Z`;
        const holeStr = op.holes.map((h) => smoothPath(h, true)).join(' ');
        const fillCol = op.glass ? op.glass.mid : 'none';
        lines.push(`  <path d="${outerStr} ${holeStr}" fill="${fillCol}" fill-rule="evenodd" stroke="${op.outerStroke || 'none'}" stroke-width="${f(op.lw)}"${opAttr} />`);
      }
    }

    lines.push('</svg>');
    return lines.join('\n');
  }
}

function evalShapeRadius(type, theta, carveDepth, noise, localT, seedOff) {
  const carveAmp = clamp(carveDepth, 0, 2.0) * (0.42 + noise * 0.78);
  const cove1 = -0.68 + Math.sin(localT * 0.42 + seedOff * 0.01) * 0.18;
  const cove2 = 1.05 + Math.cos(localT * 0.36 + seedOff * 0.02) * 0.18;
  const cove3 = 2.25 + Math.sin(localT * 0.40 + 0.9) * 0.16;

  if (type === 'circle') {
    const wave = noise * 0.09 * Math.sin(3 * theta + localT);
    return 1.0 + wave;
  }
  if (type === 'square') {
    const base = superformula(theta, 4, 4.4, 4.4, 4.4);
    return base * (1 - 0.10 * carveAmp * fastGauss(angDiff(theta, cove1) * 2.2) + 0.03 * noise * Math.sin(4 * theta + localT));
  }
  if (type === 'triangle') {
    const base = superformula(theta + Math.PI / 6, 3, 4.6, 6.0, 6.0) * 0.96;
    return base * (1 - 0.10 * carveAmp * fastGauss(angDiff(theta, cove1) * 2.1) + 0.03 * noise * Math.sin(3 * theta + localT));
  }
  if (type === 'hexagon') {
    const base = superformula(theta, 6, 6.5, 8.2, 8.2) * 0.98;
    return base * (1 - 0.09 * carveAmp * fastGauss(angDiff(theta, cove2) * 2.2) + 0.028 * noise * Math.cos(6 * theta - localT));
  }
  if (type === 'diamond') {
    const base = superformula(theta + Math.PI * 0.25, 4, 2.3, 1.7, 1.7);
    return base * (1 + 0.04 * noise * Math.sin(4 * theta + localT));
  }
  if (type === 'ring') {
    const base = superformula(theta, 2, 1.85, 2.6, 2.6) * 1.05;
    return base * (1 - 0.11 * carveAmp * fastGauss(angDiff(theta, cove3) * 2.2) + 0.04 * noise * Math.cos(4 * theta - localT));
  }
  if (type === 'star') {
    const base = superformula(theta, 5, 1.45, 2.8, 2.8) * 1.02;
    return base * (1 + 0.04 * noise * Math.sin(5 * theta + localT * 0.8));
  }
  const d1 = angDiff(theta, cove1) * 2.2;
  const d2 = angDiff(theta, cove2) * 2.5;
  const d3 = angDiff(theta, cove3) * 2.4;
  return clamp(
    1.04
      - 0.28 * carveAmp * fastGauss(d1)
      - 0.22 * carveAmp * fastGauss(d2)
      - 0.18 * carveAmp * fastGauss(d3)
      + 0.07 * noise * Math.sin(3 * theta + localT * 0.7)
      + 0.035 * noise * Math.cos(5 * theta - localT * 0.5),
    0.22,
    1.55,
  );
}

function renderGlassScene(plate, state, pal) {
  const { width: W, height: H } = plate;
  const minDim = Math.min(W, H);
  const slices = clamp(Math.round(state.shapeCount || 24), 1, 64);
  const shapeDepth = clamp(Number(state.shapeDepth ?? 0.85), 0, 1.6);
  const panelDepth = clamp(Number(state.panelDepth ?? 0.8), 0, 2.5);
  const stackSpread = clamp(Number(state.stackSpread ?? 0.8), 0.04, 2.0);
  const carveDepth = clamp(Number(state.carveDepth ?? 0.8), 0, 2.0);
  const carveFlare = clamp(Number(state.carveFlare ?? 0.28), -0.8, 1.2);
  const scale = clamp(Number(state.scale ?? 0.92), 0.25, 2.2);
  const scaleX = clamp(Number(state.scaleX ?? 1.0), 0.35, 2.2);
  const scaleY = clamp(Number(state.scaleY ?? 1.0), 0.35, 2.2);
  const noise = clamp(Number(state.noise ?? 0.3), 0, 1.2);
  const phase = Number(state.phase ?? 0);
  const rotX = Number(state.rotX ?? 0);
  const rotY = Number(state.rotY ?? 0);
  const rotZ = Number(state.rotZ ?? 0);
  const shapes = state.shapes && state.shapes.length ? state.shapes : [{ type: 'organic', x: 0, y: 0, size: 1, spin: 0 }];

  const isLineworkOnly = shapeDepth < 0.015;
  const glassAlpha = clamp(shapeDepth, 0, 1.35);

  const twistX = ((rotX * Math.PI) / 180) * 1.45;
  const twistY = ((rotY * Math.PI) / 180) * 1.50;
  const twistZ = ((rotZ * Math.PI) / 180) * 1.85;

  const isCarved = state.glassMode !== 'layered' && !isLineworkOnly;
  const camRx = isCarved ? (15 * Math.PI) / 180 : (8 * Math.PI) / 180;
  const camRy = isCarved ? (29 * Math.PI) / 180 : (10 * Math.PI) / 180;
  const cCamX = Math.cos(camRx);
  const sCamX = Math.sin(camRx);
  const cCamY = Math.cos(camRy);
  const sCamY = Math.sin(camRy);

  const slabW = minDim * 0.62 * scale * scaleX;
  const slabH = minDim * 0.52 * scale * scaleY;
  const halfW = slabW * 0.5;
  const halfH = slabH * 0.5;

  const halfThick = isLineworkOnly
    ? 0
    : (panelDepth * 7.6 * clamp(0.45 + shapeDepth * 0.65, 0.25, 1.4) * clamp(scale, 0.5, 1.45));

  const baseSpacing = (minDim * 0.58 * stackSpread * scale) / Math.max(1.5, slices);
  const airGap = Math.max(1.6, baseSpacing * 0.30);

  const dRx = Math.abs(twistX) / Math.max(1, slices - 1);
  const dRy = Math.abs(twistY) / Math.max(1, slices - 1);
  const wedgeClearance = halfW * Math.sin(Math.min(Math.PI * 0.45, dRy)) + halfH * Math.sin(Math.min(Math.PI * 0.45, dRx));
  const zPositions = new Float32Array(slices);
  zPositions[0] = 0;
  for (let s = 1; s < slices; s += 1) {
    const uPrev = (s - 1) / (slices - 1) - 0.5;
    const uCur = s / (slices - 1) - 0.5;
    const maxTilt = Math.min(
      Math.PI * 0.42,
      Math.max(Math.abs(uPrev * twistX), Math.abs(uCur * twistX), Math.abs(uPrev * twistY), Math.abs(uCur * twistY)),
    );
    const projectedThick = (halfThick * 2) / Math.max(0.45, Math.cos(maxTilt));
    const stepZ = Math.max(baseSpacing, projectedThick + airGap + (isCarved ? wedgeClearance * 1.06 : wedgeClearance * 0.55));
    zPositions[s] = zPositions[s - 1] + stepZ;
  }
  const totalZ = slices > 1 ? zPositions[slices - 1] - zPositions[0] : 0;
  const midZ = totalZ * 0.5;
  for (let s = 0; s < slices; s += 1) zPositions[s] -= midZ;

  const fov = Math.max(minDim * 2.15, totalZ * 2.35);
  const riseSpan = !isCarved ? minDim * 0.42 * stackSpread * scale : 0;

  const makeProjector = (u, z0, spineX, spineY) => {
    const pRx = u * twistX;
    const pRy = u * twistY;
    const pRz = u * twistZ;
    const cxP = Math.cos(pRx);
    const sxP = Math.sin(pRx);
    const cyP = Math.cos(pRy);
    const syP = Math.sin(pRy);
    const czP = Math.cos(pRz);
    const szP = Math.sin(pRz);

    return (x0, y0, zLocal = 0) => {
      const x1 = x0 * czP - y0 * szP;
      const y1 = x0 * szP + y0 * czP;
      const x2 = x1 * cyP + zLocal * syP;
      const z2 = -x1 * syP + zLocal * cyP;
      const y3 = y1 * cxP - z2 * sxP;
      const z3 = y1 * sxP + z2 * cxP + z0;

      const wx = x2 + spineX;
      const wy = y3 + spineY;

      const xc = wx * cCamY + z3 * sCamY;
      const zc1 = -wx * sCamY + z3 * cCamY;
      const yc = wy * cCamX - zc1 * sCamX;
      const zc = wy * sCamX + zc1 * cCamX;
      const p = fov / Math.max(fov * 0.24, fov + zc);
      return { x: W * 0.5 + xc * p, y: H * 0.5 + yc * p, z: zc };
    };
  };

  const spinePts = [];
  const ptsCount = shapes.length > 2 ? 64 : 80;

  if (isCarved) {
    const slabs = [];
    const holeBaseScale = clamp(0.08 + carveDepth * 0.44, 0.04, 0.96);

    for (let s = 0; s < slices; s += 1) {
      const d = slices === 1 ? 0.5 : s / (slices - 1);
      const u = d - 0.5;
      const z0 = zPositions[s];
      const projectPt = makeProjector(u, z0, 0, 0);
      const cPt = projectPt(0, 0, 0);
      spinePts.push([cPt.x, cPt.y]);

      const cornersFront = [
        projectPt(-halfW, -halfH, -halfThick),
        projectPt(halfW, -halfH, -halfThick),
        projectPt(halfW, halfH, -halfThick),
        projectPt(-halfW, halfH, -halfThick),
      ];
      const cornersBack = halfThick > 0.3
        ? [
            projectPt(-halfW, -halfH, halfThick),
            projectPt(halfW, -halfH, halfThick),
            projectPt(halfW, halfH, halfThick),
            projectPt(-halfW, halfH, halfThick),
          ]
        : null;

      const avgZ = (cornersFront[0].z + cornersFront[1].z + cornersFront[2].z + cornersFront[3].z) * 0.25;
      const holes = [];
      const backHoles = [];
      const chamberMod = Math.max(0.22, 1 + carveFlare * Math.sin(d * Math.PI));

      if (carveDepth > 0.015) {
        for (let shIdx = 0; shIdx < shapes.length; shIdx += 1) {
          const sh = shapes[shIdx];
          const localT = phase + d * 2.2 + shIdx * 1.3;
          const spinRad = ((sh.spin || 0) * Math.PI) / 180 + (d - 0.5) * 0.65;
          const cosSp = Math.cos(spinRad);
          const sinSp = Math.sin(spinRad);

          const driftX = Math.sin(d * Math.PI * 1.15 + phase * 0.5 + shIdx * 2.1) * halfW * 0.12 * noise;
          const driftY = Math.cos(d * Math.PI + phase * 0.4 + shIdx * 1.7) * halfH * 0.11 * noise;
          const centerX = sh.x * halfW * 0.88 + driftX;
          const centerY = sh.y * halfH * 0.88 + driftY;

          const rxBase = halfW * holeBaseScale * sh.size * chamberMod;
          const ryBase = halfH * holeBaseScale * sh.size * chamberMod;

          const fHole = [];
          const bHole = [];
          for (let i = 0; i < ptsCount; i += 1) {
            const theta = (i / ptsCount) * TAU;
            const rMod = evalShapeRadius(sh.type, theta, carveDepth, noise, localT, state.seed + shIdx * 37);
            const lx = Math.cos(theta) * rxBase * rMod;
            const ly = Math.sin(theta) * ryBase * rMod;
            const hx = clamp(centerX + lx * cosSp - ly * sinSp, -halfW * 0.95, halfW * 0.95);
            const hy = clamp(centerY + lx * sinSp + ly * cosSp, -halfH * 0.95, halfH * 0.95);
            const fp = projectPt(hx, hy, -halfThick);
            fHole.push([fp.x, fp.y]);
            if (cornersBack) {
              const bp = projectPt(hx, hy, halfThick);
              bHole.push([bp.x, bp.y]);
            }
          }
          holes.push(fHole);
          if (cornersBack) backHoles.push(bHole);
        }
      }

      slabs.push({
        outer: cornersFront.map((p) => [p.x, p.y]),
        backOuter: cornersBack ? cornersBack.map((p) => [p.x, p.y]) : null,
        holes,
        backHoles,
        avgZ,
        x1: cornersFront[0].x,
        y1: cornersFront[0].y,
        x2: cornersFront[2].x,
        y2: cornersFront[2].y,
      });
    }

    if (state.guides && spinePts.length >= 2) {
      plate.polyline(spinePts, pal.accent, 1.1, 0.65, false, true);
    }

    slabs.sort((a, b) => b.avgZ - a.avgZ);
    const total = slabs.length;
    const edgeFill = rgbaStr(pal.edgeSide, glassAlpha);
    const edgeTopFill = rgbaStr(pal.edgeTop, glassAlpha);

    for (let i = 0; i < total; i += 1) {
      const sl = slabs[i];
      const front = total <= 1 ? 1 : i / (total - 1);
      const isFront = i >= total - 2;
      plate.glassSlab(sl.outer, sl.holes, {
        backOuter: sl.backOuter,
        backHoles: sl.backHoles,
        edgeFill,
        edgeTopFill,
        glass: {
          x1: sl.x1,
          y1: sl.y1,
          x2: sl.x2,
          y2: sl.y2,
          hi: rgbaStr(pal.glassHi, glassAlpha),
          mid: rgbaStr(pal.glassMid, glassAlpha),
          lo: rgbaStr(pal.glassLo, glassAlpha),
        },
        outerStroke: isFront ? pal.rimLight : pal.rimDark,
        innerStroke: pal.rimLight,
        lw: isFront ? 1.45 : 0.95,
        op: clamp((0.36 + front * 0.58) * clamp(0.35 + glassAlpha * 0.75, 0.35, 1.0), 0.25, 0.98),
      });
    }
    return;
  }

  const items = [];
  const ribTracks = Array.from({ length: shapes.length }, () => []);
  const baseR = minDim * 0.30 * scale;

  for (let s = 0; s < slices; s += 1) {
    const d = slices === 1 ? 0.5 : s / (slices - 1);
    const u = d - 0.5;
    const z0 = zPositions[s];
    const spineArc = Math.sin(d * Math.PI) * minDim * 0.04 * stackSpread;
    const spX = spineArc * Math.cos(phase * 0.5);
    const spY = -u * riseSpan;
    const projectPt = makeProjector(u, z0, spX, spY);
    const cPt = projectPt(0, 0, 0);
    spinePts.push([cPt.x, cPt.y]);

    const chamberMod = Math.max(0.25, 1 + carveFlare * Math.sin(d * Math.PI) * 0.65);

    for (let shIdx = 0; shIdx < shapes.length; shIdx += 1) {
      const sh = shapes[shIdx];
      const localT = phase - d * (0.4 + stackSpread * 1.4) + shIdx * 1.25;
      const spinRad = ((sh.spin || 0) * Math.PI) / 180;
      const cosSp = Math.cos(spinRad);
      const sinSp = Math.sin(spinRad);

      const centerX = sh.x * baseR * 1.25 * scaleX;
      const centerY = sh.y * baseR * 1.25 * scaleY;
      const rxS = baseR * sh.size * scaleX * chamberMod;
      const ryS = baseR * 0.84 * sh.size * scaleY * chamberMod;

      const frontPts = [];
      const backPts = halfThick > 0.35 ? [] : null;
      let sumZ = 0;
      let minX = 1e9;
      let minY = 1e9;
      let maxX = -1e9;
      let maxY = -1e9;

      for (let i = 0; i < ptsCount; i += 1) {
        const theta = (i / ptsCount) * TAU;
        const rMod = evalShapeRadius(sh.type, theta, carveDepth, noise, localT, state.seed + shIdx * 43);
        const lx = Math.cos(theta) * rxS * rMod;
        const ly = Math.sin(theta) * ryS * rMod;
        const pxLocal = centerX + lx * cosSp - ly * sinSp;
        const pyLocal = centerY + lx * sinSp + ly * cosSp;

        const fp = projectPt(pxLocal, pyLocal, -halfThick * 0.55);
        frontPts.push([fp.x, fp.y]);
        sumZ += fp.z;
        if (fp.x < minX) minX = fp.x;
        if (fp.x > maxX) maxX = fp.x;
        if (fp.y < minY) minY = fp.y;
        if (fp.y > maxY) maxY = fp.y;

        if (backPts) {
          const bp = projectPt(pxLocal, pyLocal, halfThick * 0.55);
          backPts.push([bp.x, bp.y]);
        }
      }

      ribTracks[shIdx].push(frontPts);

      const isCap = !isLineworkOnly && (s === 0 || s === slices - 1);
      const depthBell = slices <= 2 ? 1 : Math.sin(d * Math.PI * 0.92 + 0.12) * Math.pow(1 - d * 0.55, 0.85);
      const op = isCap ? 0.88 : clamp(0.16 + 0.74 * depthBell, 0.14, 0.88);
      const useAccent = pal.accent !== pal.fg && shIdx % 2 === 1;
      const stroke = isLineworkOnly
        ? (useAccent ? pal.accent : pal.fg)
        : (isCap ? pal.rimLight : (useAccent ? pal.accent : pal.fg));
      const lw = isCap ? 1.45 : (1.15 - d * 0.28);

      items.push({
        frontPts,
        backPts,
        avgZ: sumZ / ptsCount,
        minX,
        minY,
        maxX,
        maxY,
        stroke,
        lw,
        op,
      });
    }
  }

  if (state.guides && spinePts.length >= 2) {
    plate.polyline(spinePts, pal.accent, 1.1, 0.65, false, true);
  }

  if (stackSpread > 0.18 && slices >= 3) {
    const ribCount = 10;
    const ribOp = isLineworkOnly ? 0.22 : clamp(0.10 + glassAlpha * 0.16, 0.08, 0.26);
    for (let shIdx = 0; shIdx < ribTracks.length; shIdx += 1) {
      const track = ribTracks[shIdx];
      if (track.length < 3) continue;
      for (let r = 0; r < ribCount; r += 1) {
        const vIdx = Math.floor((r / ribCount) * ptsCount);
        const ribPts = track.map((pts) => pts[vIdx]);
        plate.polyline(ribPts, pal.muted, 0.75, ribOp, false, true);
      }
    }
  }

  items.sort((a, b) => b.avgZ - a.avgZ);

  if (isLineworkOnly) {
    for (const it of items) {
      plate.polyline(it.frontPts, it.stroke, it.lw, it.op, true, true);
    }
    return;
  }

  const edgeSide = rgbaStr(pal.edgeSide, glassAlpha);
  const edgeTop = rgbaStr(pal.edgeTop, glassAlpha);
  const totalIt = items.length;
  for (let idx = 0; idx < totalIt; idx += 1) {
    const it = items[idx];
    const frontFactor = totalIt <= 1 ? 1 : idx / (totalIt - 1);
    const fillMult = glassAlpha * (0.65 + frontFactor * 0.55);
    plate.contourSheet(it.frontPts, it.backPts, {
      edgeSide,
      edgeTop,
      glass: {
        x1: it.minX,
        y1: it.minY,
        x2: it.maxX,
        y2: it.maxY,
        hi: rgbaStr(pal.glassHi, fillMult),
        mid: rgbaStr(pal.glassMid, fillMult),
        lo: rgbaStr(pal.glassLo, fillMult),
      },
      stroke: it.stroke,
      lw: it.lw,
      op: it.op,
      smooth: true,
    });
  }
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

function initGlassLab() {
  const canvas = document.querySelector('[data-gs-canvas]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const wrap = document.querySelector('[data-canvas-wrap]');
  const mainGridEl = document.querySelector('[data-main-grid]');
  const hintEl = document.querySelector('[data-canvas-hint]');
  const titleEl = document.querySelector('[data-plate-title]');
  const formulaEl = document.querySelector('[data-plate-formula]');
  const presetBadgeEl = document.querySelector('[data-preset-badge]');
  const presetMount = document.querySelector('[data-preset-mount]');
  const shapeTabsMount = document.querySelector('[data-shape-tabs]');
  const shapeCountBadge = document.querySelector('[data-shape-count-badge]');
  const removeShapeBtn = document.querySelector('[data-remove-shape-btn]');
  const flowStatusEl = document.querySelector('[data-flow-status]');
  const saveNameInput = document.querySelector('[data-save-name]');
  const saveFeedbackEl = document.querySelector('[data-save-feedback]');

  const statShapes = document.querySelector('[data-stat-shapes]');
  const statElements = document.querySelector('[data-stat-elements]');
  const statInk = document.querySelector('[data-stat-ink]');
  const statSeed = document.querySelector('[data-stat-seed]');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const paramsUrl = new URLSearchParams(window.location.search);
  const urlPreset = paramsUrl.get('preset');
  const urlStudy = paramsUrl.get('study');
  let bootPreset = PRESETS[0];
  if (urlPreset) {
    bootPreset = PRESETS.find((p) => p.id === urlPreset) || bootPreset;
  } else if (urlStudy === 'layered-glass') {
    bootPreset = PRESETS.find((p) => p.id === 'layered-helix') || bootPreset;
  } else if (urlStudy === 'figure-ground') {
    bootPreset = PRESETS.find((p) => p.id === 'pure-linework') || bootPreset;
  }

  const state = {
    presetId: bootPreset.id,
    isPlaying: !reducedMotion,
    stageSize: '4-3',
    grid: false,
    guides: false,
    lineColor: 'plum',
    customColor: '#c7568d',
    seed: 1042,
    phase: 0.4,
    activeShapeIdx: 0,
    ...bootPreset.config,
    shapes: cloneShapes(bootPreset.config.shapes),
  };

  let savedSpecimens = [];
  let isAuthorMode = false;
  let lastPlate = null;
  let rafId = 0;
  let isVisible = true;
  let lastTs = 0;
  let lastHudSync = 0;
  let cachedW = 960;
  let cachedH = 720;
  let cachedDpr = Math.min(window.devicePixelRatio || 1, 2);

  function snapshotParams() {
    return {
      palette: state.palette,
      lineColor: state.lineColor,
      customColor: state.customColor,
      glassMode: state.glassMode,
      shapeCount: state.shapeCount,
      shapeDepth: state.shapeDepth,
      panelDepth: state.panelDepth,
      stackSpread: state.stackSpread,
      carveDepth: state.carveDepth,
      carveFlare: state.carveFlare,
      scale: state.scale,
      scaleX: state.scaleX,
      scaleY: state.scaleY,
      rotX: state.rotX,
      rotY: state.rotY,
      rotZ: state.rotZ,
      noise: state.noise,
      flowSpeed: state.flowSpeed,
      seed: state.seed,
      phase: Number(state.phase.toFixed(3)),
      shapes: cloneShapes(state.shapes),
    };
  }

  function applyConfig(cfg, presetId = '') {
    state.presetId = presetId;
    if (presetId) {
      state.palette = document.documentElement.getAttribute('data-theme') === 'paper'
        ? 'float-light'
        : 'float-dark';
    } else if (cfg.palette) {
      state.palette = cfg.palette;
    }
    if (cfg.glassMode) state.glassMode = cfg.glassMode;
    state.lineColor = cfg.lineColor || 'plum';
    state.customColor = cfg.customColor || '#c7568d';
    const numericKeys = [
      'shapeCount', 'shapeDepth', 'panelDepth', 'stackSpread',
      'carveDepth', 'carveFlare', 'scale', 'scaleX', 'scaleY',
      'rotX', 'rotY', 'rotZ', 'noise', 'flowSpeed', 'seed', 'phase',
    ];
    numericKeys.forEach((k) => {
      if (cfg[k] !== undefined) state[k] = Number(cfg[k]);
    });
    if (Array.isArray(cfg.shapes) && cfg.shapes.length > 0) {
      state.shapes = cloneShapes(cfg.shapes);
    }
    state.activeShapeIdx = clamp(state.activeShapeIdx, 0, state.shapes.length - 1);
  }

  function measureCanvas() {
    const rect = canvas.getBoundingClientRect();
    cachedW = Math.max(320, Math.round(rect.width || 960));
    cachedH = Math.max(240, Math.round(rect.height || 720));
    cachedDpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cachedW * cachedDpr);
    const ph = Math.round(cachedH * cachedDpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
  }

  function drawGridOverlay(targetCtx, cssW, cssH, pal) {
    targetCtx.save();
    const unit = 12;
    targetCtx.strokeStyle = pal.grid;
    for (let x = unit; x < cssW; x += unit) {
      targetCtx.lineWidth = x % 48 === 0 ? 1.0 : 0.6;
      targetCtx.beginPath();
      targetCtx.moveTo(x, 0);
      targetCtx.lineTo(x, cssH);
      targetCtx.stroke();
    }
    for (let y = unit; y < cssH; y += unit) {
      targetCtx.lineWidth = y % 48 === 0 ? 1.0 : 0.6;
      targetCtx.beginPath();
      targetCtx.moveTo(0, y);
      targetCtx.lineTo(cssW, y);
      targetCtx.stroke();
    }
    targetCtx.restore();
  }

  function render(isFlowFrame = false) {
    const pal = resolvePalette(state);
    const isGlassPlate = state.palette === 'float-dark' || state.palette === 'float-light';
    if (wrap) {
      wrap.dataset.glassPlate = state.palette === 'float-light'
        ? 'light'
        : state.palette === 'float-dark'
          ? 'dark'
          : 'solid';
    }
    const plate = new VectorPlate(cachedW, cachedH, pal.bg);
    renderGlassScene(plate, state, pal);

    ctx.save();
    ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0);
    plate.drawToCanvas(ctx, isGlassPlate);
    if (state.grid) drawGridOverlay(ctx, cachedW, cachedH, pal);
    ctx.restore();

    lastPlate = plate;
    const now = performance.now();
    if (!isFlowFrame || now - lastHudSync > 120) {
      lastHudSync = now;
      if (statShapes) statShapes.textContent = `${state.shapes.length} × ${Math.round(state.shapeCount)}`;
      if (statElements) statElements.textContent = String(plate.elementCount);
      if (statInk) statInk.textContent = `${plate.inkCoveragePercent().toFixed(1)}%`;
      if (statSeed) statSeed.textContent = String(state.seed);
    }
  }

  function renderPresets() {
    if (!presetMount) return;
    presetMount.innerHTML = '';
    PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gs-btn${state.presetId === p.id ? ' is-active' : ''}`;
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        applyConfig(p.config, p.id);
        syncUI();
      });
      presetMount.appendChild(btn);
    });
  }

  function renderShapeTabs() {
    if (!shapeTabsMount) return;
    shapeTabsMount.innerHTML = '';
    state.shapes.forEach((sh, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gs-btn${idx === state.activeShapeIdx ? ' is-active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', idx === state.activeShapeIdx ? 'true' : 'false');
      btn.textContent = `S${idx + 1} · ${SHAPE_LABELS[sh.type] || 'Shape'}`;
      btn.addEventListener('click', () => {
        state.activeShapeIdx = idx;
        syncUI();
      });
      shapeTabsMount.appendChild(btn);
    });
    if (shapeCountBadge) shapeCountBadge.textContent = `${state.shapes.length}/6`;
    if (removeShapeBtn) removeShapeBtn.disabled = state.shapes.length <= 1;
  }

  function syncUI() {
    const isLinework = state.shapeDepth < 0.015;
    const modeLabel = isLinework
      ? 'PURE 3D LINEWORK'
      : (state.glassMode === 'layered' ? 'LAYERED SHEET' : 'CARVED MONOLITH');

    if (titleEl) {
      titleEl.textContent = `${modeLabel} · ${state.shapes.length} ${state.shapes.length === 1 ? 'SHAPE' : 'SHAPES'} · DEPTH ${state.shapeDepth.toFixed(1)}`;
    }
    if (presetBadgeEl) {
      const match = PRESETS.find((p) => p.id === state.presetId);
      presetBadgeEl.textContent = match ? match.label.toUpperCase() : modeLabel;
    }
    if (formulaEl) {
      formulaEl.textContent = isLinework
        ? 'wire(z) = Sum_k Project3D(Contour_k(theta, z), Twirl(X,Y,Z))'
        : (state.glassMode === 'layered'
            ? 'sheet(z) = Extrude_k(Gielis_k(theta, d_c), d_s) * SpineTwirl(z)'
            : 'slab(z) = Extrude(Panel, d_p) \\ Union_k Void_k(theta, z, d_c)');
    }
    if (hintEl) {
      hintEl.textContent = isLinework
        ? 'Pure 3D linework active (increase Shape Depth to encase in glass)'
        : 'Set Shape Depth = 0.0 for pure uncontained 3D linework';
    }

    const isAngle = (k) => k === 'rotX' || k === 'rotY' || k === 'rotZ';
    document.querySelectorAll('[data-param]').forEach((input) => {
      const key = input.dataset.param;
      const val = Number(state[key] ?? 0);
      input.value = String(val);
      const ro = document.querySelector(`[data-readout="${key}"]`);
      if (ro) ro.textContent = isAngle(key) ? `${val.toFixed(1)}°` : val.toFixed(1);
    });

    const curShape = state.shapes[state.activeShapeIdx] || state.shapes[0];
    if (curShape) {
      document.querySelectorAll('[data-shape-type]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.shapeType === curShape.type);
      });
      document.querySelectorAll('[data-shape-param]').forEach((input) => {
        const key = input.dataset.shapeParam;
        const val = Number(curShape[key] ?? 0);
        input.value = String(val);
        const ro = document.querySelector(`[data-shape-readout="${key}"]`);
        if (ro) ro.textContent = key === 'spin' ? `${val.toFixed(1)}°` : val.toFixed(1);
      });
    }

    document.querySelectorAll('[data-glass-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.glassMode === state.glassMode);
    });
    document.querySelectorAll('[data-palette]').forEach((b) => {
      const isMatch = b.dataset.palette === 'float'
        ? (state.palette === 'float-light' || state.palette === 'float-dark')
        : (b.dataset.palette === state.palette);
      b.classList.toggle('is-active', isMatch);
    });
    document.querySelectorAll('[data-line-color]').forEach((b) => {
      const active = b.dataset.lineColor === state.lineColor;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const customInput = document.querySelector('[data-custom-color]');
    if (customInput) {
      customInput.value = state.customColor || '#c7568d';
      const customWrap = customInput.closest('.gs-swatch--custom');
      if (customWrap) {
        customWrap.classList.toggle('is-active', state.lineColor === 'custom');
        customWrap.style.setProperty('--swatch', state.customColor || '#c7568d');
      }
    }
    document.querySelectorAll('[data-stage-size]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.stageSize === state.stageSize);
    });
    document.querySelectorAll('[data-flow-toggle]').forEach((b) => {
      const active = (b.dataset.flowToggle === 'play') === state.isPlaying;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (flowStatusEl) flowStatusEl.textContent = state.isPlaying ? 'ACTIVE' : 'PAUSED';

    renderPresets();
    renderShapeTabs();
    render();
  }

  function stopFlow() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  }

  function startFlow() {
    stopFlow();
    if (!state.isPlaying || !isVisible || document.hidden) return;
    const step = (ts) => {
      if (!state.isPlaying || !isVisible || document.hidden) {
        rafId = 0;
        return;
      }
      const dt = lastTs > 0 ? Math.min(0.05, (ts - lastTs) / 1000) : (1 / 60);
      lastTs = ts;
      state.phase += dt * Number(state.flowSpeed || 0.7);
      render(true);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  document.querySelectorAll('[data-flow-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.isPlaying = btn.dataset.flowToggle === 'play';
      syncUI();
      if (state.isPlaying) startFlow();
      else stopFlow();
    });
  });

  document.querySelectorAll('[data-glass-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.glassMode = btn.dataset.glassMode;
      state.presetId = '';
      syncUI();
    });
  });

  document.querySelectorAll('[data-palette]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.palette === 'float') {
        state.palette = document.documentElement.getAttribute('data-theme') === 'paper'
          ? 'float-light'
          : 'float-dark';
      } else {
        state.palette = btn.dataset.palette;
      }
      syncUI();
    });
  });

  document.querySelectorAll('[data-line-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lineColor = btn.dataset.lineColor;
      syncUI();
    });
  });

  const customColorInput = document.querySelector('[data-custom-color]');
  if (customColorInput) {
    const activateCustomColor = () => {
      state.customColor = customColorInput.value;
      state.lineColor = 'custom';
      syncUI();
    };
    customColorInput.addEventListener('click', activateCustomColor);
    customColorInput.addEventListener('input', activateCustomColor);
  }

  document.querySelectorAll('[data-param]').forEach((input) => {
    input.addEventListener('input', () => {
      const key = input.dataset.param;
      const val = Number(input.value);
      state[key] = val;
      state.presetId = '';
      const ro = document.querySelector(`[data-readout="${key}"]`);
      const deg = key === 'rotX' || key === 'rotY' || key === 'rotZ';
      if (ro) ro.textContent = deg ? `${val.toFixed(1)}°` : val.toFixed(1);
      if (key === 'shapeDepth') syncUI();
      else render();
    });
  });

  document.querySelectorAll('[data-step-param]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.stepParam;
      const delta = Number(btn.dataset.stepDelta || 0);
      const input = document.querySelector(`[data-param="${key}"]`);
      const min = input ? Number(input.min) : 1;
      const max = input ? Number(input.max) : 64;
      state[key] = clamp(Math.round((Number(state[key]) || min) + delta), min, max);
      state.presetId = '';
      syncUI();
    });
  });

  document.querySelectorAll('[data-shape-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = state.shapes[state.activeShapeIdx];
      if (!cur) return;
      cur.type = btn.dataset.shapeType;
      state.presetId = '';
      syncUI();
    });
  });

  document.querySelectorAll('[data-shape-param]').forEach((input) => {
    input.addEventListener('input', () => {
      const cur = state.shapes[state.activeShapeIdx];
      if (!cur) return;
      const key = input.dataset.shapeParam;
      const val = Number(input.value);
      cur[key] = val;
      state.presetId = '';
      const ro = document.querySelector(`[data-shape-readout="${key}"]`);
      if (ro) ro.textContent = key === 'spin' ? `${val.toFixed(1)}°` : val.toFixed(1);
      render();
    });
  });

  function arrangeShapes(mode) {
    const n = state.shapes.length;
    if (n <= 1) {
      state.shapes[0].x = 0;
      state.shapes[0].y = 0;
      return;
    }
    state.shapes.forEach((sh, i) => {
      if (mode === 'row') {
        const u = (i / (n - 1)) * 2 - 1;
        sh.x = Number((u * 0.50).toFixed(2));
        sh.y = 0;
        sh.size = Number(clamp(0.95 / Math.sqrt(n), 0.34, 0.78).toFixed(2));
      } else if (mode === 'concentric') {
        sh.x = 0;
        sh.y = 0;
        sh.size = Number(lerp(1.12, 0.36, i / (n - 1)).toFixed(2));
      } else {
        const ang = (i / n) * TAU - Math.PI / 2;
        const rad = n === 2 ? 0.34 : 0.38;
        sh.x = Number((Math.cos(ang) * rad).toFixed(2));
        sh.y = Number((Math.sin(ang) * rad).toFixed(2));
        sh.size = Number(clamp(0.92 / Math.sqrt(n), 0.36, 0.72).toFixed(2));
      }
    });
  }

  document.querySelector('[data-action="add-shape"]')?.addEventListener('click', () => {
    if (state.shapes.length >= 6) return;
    const cycle = ['hexagon', 'circle', 'triangle', 'diamond', 'star', 'square'];
    const nextType = cycle[state.shapes.length % cycle.length];
    state.shapes.push({ type: nextType, x: 0, y: 0, size: 0.62, spin: state.shapes.length * 24 });
    arrangeShapes(state.glassMode === 'carved' && state.shapes.length <= 3 ? 'row' : 'orbit');
    state.activeShapeIdx = state.shapes.length - 1;
    state.presetId = '';
    syncUI();
  });

  document.querySelector('[data-action="remove-shape"]')?.addEventListener('click', () => {
    if (state.shapes.length <= 1) return;
    state.shapes.splice(state.activeShapeIdx, 1);
    state.activeShapeIdx = clamp(state.activeShapeIdx, 0, state.shapes.length - 1);
    if (state.shapes.length === 1) {
      state.shapes[0].x = 0;
      state.shapes[0].y = 0;
      state.shapes[0].size = 1.0;
    }
    state.presetId = '';
    syncUI();
  });

  document.querySelectorAll('[data-arrange]').forEach((btn) => {
    btn.addEventListener('click', () => {
      arrangeShapes(btn.dataset.arrange);
      state.presetId = '';
      syncUI();
    });
  });

  document.querySelectorAll('[data-stage-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.stageSize = btn.dataset.stageSize;
      if (wrap) {
        wrap.classList.remove('is-16-9', 'is-tall', 'is-wide');
        if (state.stageSize === '16-9') wrap.classList.add('is-16-9');
        else if (state.stageSize === 'tall') wrap.classList.add('is-tall');
        else if (state.stageSize === 'wide') wrap.classList.add('is-wide');
      }
      if (mainGridEl) mainGridEl.classList.toggle('is-expanded', state.stageSize === 'wide');
      measureCanvas();
      syncUI();
    });
  });

  document.querySelectorAll('[data-toggle]').forEach((cb) => {
    cb.addEventListener('change', () => {
      state[cb.dataset.toggle] = cb.checked;
      render();
    });
  });

  document.querySelector('[data-action="randomize"]')?.addEventListener('click', () => {
    const types = Object.keys(SHAPE_LABELS);
    const numShapes = 1 + Math.floor(Math.random() * 3);
    state.seed = Math.floor(1000 + Math.random() * 8999);
    state.glassMode = Math.random() > 0.45 ? 'carved' : 'layered';
    state.shapeCount = Math.round(14 + Math.random() * 32);
    state.shapeDepth = Math.random() < 0.16 ? 0.0 : Number((0.45 + Math.random() * 0.85).toFixed(2));
    state.panelDepth = Number((0.35 + Math.random() * 1.65).toFixed(2));
    state.stackSpread = Number((0.45 + Math.random() * 0.95).toFixed(2));
    state.carveDepth = Number((0.45 + Math.random() * 1.15).toFixed(2));
    state.carveFlare = Number(((Math.random() - 0.3) * 0.9).toFixed(2));
    state.rotX = Math.round((Math.random() - 0.35) * 80);
    state.rotY = Math.round((Math.random() - 0.3) * 140);
    state.rotZ = Math.round((Math.random() - 0.5) * 160);
    state.noise = Number((0.12 + Math.random() * 0.5).toFixed(2));
    state.shapes = Array.from({ length: numShapes }, (_, i) => ({
      type: types[Math.floor(Math.random() * types.length)],
      x: 0,
      y: 0,
      size: 1.0,
      spin: Math.round((Math.random() - 0.5) * 90),
    }));
    if (numShapes > 1) arrangeShapes(Math.random() > 0.5 ? 'orbit' : 'row');
    state.activeShapeIdx = 0;
    state.presetId = '';
    syncUI();
  });

  document.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
    applyConfig(PRESETS[0].config, PRESETS[0].id);
    state.seed = 1042;
    state.phase = 0.4;
    state.activeShapeIdx = 0;
    syncUI();
  });

  document.querySelector('[data-action="export-svg"]')?.addEventListener('click', () => {
    if (!lastPlate) return;
    const svg = lastPlate.toSVG();
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sculpt-${state.glassMode}-${state.seed}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.querySelector('[data-action="export-png"]')?.addEventListener('click', () => {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `sculpt-${state.glassMode}-${state.seed}.png`;
    a.click();
  });

  function renderSpecimenThumb(targetCanvas, specParams) {
    const cssW = 480;
    const cssH = 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    targetCanvas.width = Math.round(cssW * dpr);
    targetCanvas.height = Math.round(cssH * dpr);
    const tCtx = targetCanvas.getContext('2d');
    const pal = resolvePalette(specParams);
    const plate = new VectorPlate(cssW, cssH, pal.bg);
    renderGlassScene(plate, { ...specParams, guides: false }, pal);
    tCtx.save();
    tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    plate.drawToCanvas(tCtx);
    tCtx.restore();
    return plate;
  }

  function buildGallery() {
    const band = document.querySelector('[data-gallery-band]');
    const mount = document.querySelector('[data-gallery-mount]');
    if (!mount) return;
    mount.innerHTML = '';

    if (savedSpecimens.length === 0) {
      if (band) band.hidden = true;
      return;
    }
    if (band) band.hidden = false;

    savedSpecimens.forEach((spec, idx) => {
      const card = document.createElement('article');
      card.className = 'gs-specimen-card';

      const canvasBtn = document.createElement('button');
      canvasBtn.type = 'button';
      canvasBtn.className = 'gs-specimen-canvas-btn';
      canvasBtn.setAttribute('aria-label', `Load ${spec.name} into Sculpt`);

      const sc = document.createElement('canvas');
      sc.className = 'gs-specimen-canvas';
      canvasBtn.appendChild(sc);

      const plate = renderSpecimenThumb(sc, spec.params);

      const loadSpec = () => {
        applyConfig(spec.params, '');
        syncUI();
        wrap?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      };
      canvasBtn.addEventListener('click', loadSpec);

      const body = document.createElement('div');
      body.className = 'gs-specimen-body';

      const topRow = document.createElement('div');
      topRow.className = 'gs-specimen-top';
      const numSpan = document.createElement('span');
      numSpan.className = 'gs-specimen-num';
      numSpan.textContent = `FIG. ${String(idx + 1).padStart(2, '0')}`;
      const metaSpan = document.createElement('span');
      metaSpan.className = 'gs-specimen-meta';
      metaSpan.textContent = spec.meta || 'Glass Study';
      topRow.appendChild(numSpan);
      topRow.appendChild(metaSpan);

      const h3 = document.createElement('h3');
      h3.className = 'gs-specimen-name';
      h3.textContent = spec.name;

      const p = document.createElement('p');
      p.className = 'gs-specimen-desc';
      p.textContent = spec.desc;

      const actions = document.createElement('div');
      actions.className = 'gs-specimen-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'gs-btn';
      loadBtn.textContent = 'Load in Editor';
      loadBtn.addEventListener('click', loadSpec);
      actions.appendChild(loadBtn);

      const svgBtn = document.createElement('button');
      svgBtn.type = 'button';
      svgBtn.className = 'gs-btn gs-btn-accent';
      svgBtn.textContent = 'SVG';
      svgBtn.addEventListener('click', () => {
        const svg = plate.toSVG();
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sculpt-${spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
        a.click();
        URL.revokeObjectURL(url);
      });
      actions.appendChild(svgBtn);

      if (isAuthorMode) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'gs-btn';
        delBtn.style.flex = '0 0 auto';
        delBtn.setAttribute('aria-label', `Delete saved specimen ${spec.name}`);
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => {
          enqueueMutation(async () => {
            const next = savedSpecimens.filter((item) => item.id !== spec.id);
            const ok = await persistAuthorSpecimens(next);
            if (tornDown) return;
            if (ok) {
              savedSpecimens = next;
              buildGallery();
            } else if (saveFeedbackEl) {
              saveFeedbackEl.textContent = 'Delete failed (local dev server required)';
            }
          });
        });
        actions.appendChild(delBtn);
      }

      body.appendChild(topRow);
      body.appendChild(h3);
      body.appendChild(p);
      body.appendChild(actions);

      card.appendChild(canvasBtn);
      card.appendChild(body);
      mount.appendChild(card);
    });
  }

  let specimensLoaded = false;
  let mutationChain = Promise.resolve();
  function enqueueMutation(task) {
    mutationChain = mutationChain.then(task, task);
    return mutationChain;
  }

  document.querySelector('[data-action="save-specimen"]')?.addEventListener('click', () => {
    if (!isAuthorMode || !specimensLoaded) return;
    const rawName = (saveNameInput?.value || '').trim();
    const palLabel = PALETTES[state.palette]?.label || 'Glass';
    const modeDesc = state.shapeDepth < 0.015
      ? 'Pure 3D Linework'
      : (state.glassMode === 'layered' ? 'Layered Sheet' : 'Carved Monolith');
    const capturedShapes = state.shapes.length;
    const capturedCount = Math.round(state.shapeCount);
    const capturedDesc = `${capturedShapes} ${capturedShapes === 1 ? 'shape' : 'shapes'} across ${capturedCount} layers (Shape Depth ${state.shapeDepth.toFixed(1)}, Panel Depth ${state.panelDepth.toFixed(1)}, Carve ${state.carveDepth.toFixed(1)}).`;
    const capturedParams = snapshotParams();

    enqueueMutation(async () => {
      if (tornDown) return;
      const nextNum = savedSpecimens.length + 1;
      const name = rawName || `Sculpture ${String(nextNum).padStart(2, '0')}`;
      const entry = {
        id: `glass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        meta: `${modeDesc} · ${palLabel}`,
        desc: capturedDesc,
        params: capturedParams,
      };
      const next = [entry, ...savedSpecimens];
      const ok = await persistAuthorSpecimens(next);
      if (tornDown) return;
      if (!ok) {
        if (saveFeedbackEl) saveFeedbackEl.textContent = 'Save failed (local dev server required)';
        return;
      }
      savedSpecimens = next;
      if (saveNameInput) saveNameInput.value = '';
      if (saveFeedbackEl) {
        saveFeedbackEl.textContent = `Saved "${name}" to repo ↓`;
        setTimeout(() => {
          if (!tornDown && saveFeedbackEl.textContent.includes(name)) saveFeedbackEl.textContent = '';
        }, 2600);
      }
      buildGallery();
    });
  });

  Promise.all([fetchSavedSpecimens(), detectAuthorMode()]).then(([result, author]) => {
    if (tornDown) return;
    specimensLoaded = result.ok;
    savedSpecimens = result.list;
    isAuthorMode = author;
    const saveBar = document.querySelector('[data-author-save]');
    if (saveBar) saveBar.hidden = !(isAuthorMode && specimensLoaded);
    buildGallery();
  });

  const ac = new AbortController();
  const { signal } = ac;
  let tornDown = false;

  const io = new IntersectionObserver((entries) => {
    if (tornDown) return;
    isVisible = entries[0]?.isIntersecting ?? true;
    if (isVisible) startFlow();
    else stopFlow();
  }, { threshold: 0.05 });
  io.observe(canvas);

  document.addEventListener('visibilitychange', () => {
    if (tornDown) return;
    if (document.hidden) stopFlow();
    else startFlow();
  }, { signal });

  window.addEventListener('resize', () => {
    if (tornDown) return;
    measureCanvas();
    render();
  }, { signal });

  const syncGlassTheme = () => {
    if (state.palette !== 'float-dark' && state.palette !== 'float-light') return;
    const targetPal = document.documentElement.getAttribute('data-theme') === 'paper'
      ? 'float-light'
      : 'float-dark';
    if (state.palette !== targetPal) {
      state.palette = targetPal;
      syncUI();
    }
  };
  const themeMo = new MutationObserver(syncGlassTheme);
  themeMo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  if (document.documentElement.getAttribute('data-theme') === 'paper' && state.palette === 'float-dark') {
    state.palette = 'float-light';
  }

  window.__labsTeardown = () => {
    tornDown = true;
    ac.abort();
    io.disconnect();
    themeMo.disconnect();
    stopFlow();
  };

  measureCanvas();
  buildGallery();
  syncUI();
  startFlow();
}

export function mount() {
  initGlassLab();
}

mount();
