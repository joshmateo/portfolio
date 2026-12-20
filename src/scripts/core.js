(function () {
  var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reducedMotionQuery.matches;
  var isPaperTheme = false;
  var phase = 0;

  function angDiff(a, b) {
    var d = (a - b + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  }

  function lerpFactor(rate, dtFrames) {
    return 1 - Math.pow(1 - rate, dtFrames);
  }

  // Branch-pruned rational Padé Gaussian approximation of Math.exp(-d*d) (zero transcendental FPU calls)
  function fastGauss(d) {
    var x2 = d * d;
    if (x2 >= 9) return 0;
    var x4 = x2 * x2;
    return 1 / (1 + x2 + 0.5 * x4 + 0.1667 * x2 * x4 + 0.0417 * x4 * x4);
  }

  // Smooth 0..1 width ramp between 480px and 1024px (eliminates hard 768px ring-count / DPR pops on resize)
  function widthRamp(w) {
    return Math.max(0, Math.min(1, (w - 480) / 544));
  }

  // Right-size DPR & backing-store pixels smoothly across viewport widths; skip reallocation when unchanged
  function fitCanvas(canvas, w, h, maxPixels) {
    var t = widthRamp(window.innerWidth);
    var limit = maxPixels || Math.round(850000 + 1150000 * t);
    var maxDpr = 1.25 + 0.25 * t;
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    if (w * h * dpr * dpr > limit) {
      dpr = Math.max(1, Math.sqrt(limit / (w * h)));
    }
    var targetW = Math.round(w * dpr);
    var targetH = Math.round(h * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    return dpr;
  }

  // Cached multi-harmonic trig tables per point count so inner vertex loops do zero sin/cos calls
  var trigCache = {};
  function getTrigTable(n) {
    if (trigCache[n]) return trigCache[n];
    var theta = new Float32Array(n);
    var cos = new Float32Array(n);
    var sin = new Float32Array(n);
    var cos2 = new Float32Array(n);
    var sin2 = new Float32Array(n);
    var cos3 = new Float32Array(n);
    var sin3 = new Float32Array(n);
    var cos4 = new Float32Array(n);
    var sin4 = new Float32Array(n);
    var cos5 = new Float32Array(n);
    var sin5 = new Float32Array(n);
    var step = (Math.PI * 2) / n;
    for (var i = 0; i < n; i++) {
      var a = i * step;
      theta[i] = a;
      cos[i] = Math.cos(a);
      sin[i] = Math.sin(a);
      cos2[i] = Math.cos(a * 2);
      sin2[i] = Math.sin(a * 2);
      cos3[i] = Math.cos(a * 3);
      sin3[i] = Math.sin(a * 3);
      cos4[i] = Math.cos(a * 4);
      sin4[i] = Math.sin(a * 4);
      cos5[i] = Math.cos(a * 5);
      sin5[i] = Math.sin(a * 5);
    }
    trigCache[n] = {
      theta: theta, cos: cos, sin: sin,
      cos2: cos2, sin2: sin2, cos3: cos3, sin3: sin3,
      cos4: cos4, sin4: sin4, cos5: cos5, sin5: sin5
    };
    return trigCache[n];
  }

  function fadeCanvasBottom(ctx, w, h, dpr) {
    var y0 = h * 0.78;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    var grad = ctx.createLinearGradient(0, y0, 0, h);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.64, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, w, h - y0);
    ctx.restore();
  }

  // Shared extruded contour renderer (used by Case Study hero & Home Selected Work hover plate)
  var caseBufX = new Float32Array(120);
  var caseBufY = new Float32Array(120);
  var casePalettes = {
    'netflix-hawkins': { dark: [229, 9, 20], light: [192, 16, 26] },
    'spotify': { dark: [29, 185, 84], light: [18, 138, 61] },
    'square': { dark: [0, 106, 255], light: [0, 82, 204] },
    'amplify': { dark: [243, 115, 33], light: [198, 86, 16] }
  };
  var caseSeeds = {
    'netflix-hawkins': { rot0: 0.62, twist: -2.08, fA: 0.41, fB: 0.35, s1: 0.9, s2: 2.3, s3: 4.1 },
    'spotify': { rot0: 1.18, twist: 2.15, fA: 0.42, fB: 0.37, s1: 0.4, s2: 1.7, s3: 3.1 },
    'square': { rot0: 2.72, twist: -1.95, fA: 0.36, fB: 0.44, s1: 1.3, s2: 2.9, s3: 4.4 },
    'amplify': { rot0: 4.05, twist: 2.38, fA: 0.46, fB: 0.34, s1: 2.1, s2: 0.8, s3: 5.1 }
  };

  function renderExtrudedContour(ctx, w, h, dpr, slug, p, activePtr, smoothX, smoothY, slices, ptsCount, alphaBoost, radiusScale) {
    if (!ctx || !w || !h) return;
    var isPaper = isPaperTheme;
    var pal = casePalettes[slug] || casePalettes['spotify'];
    var seed = caseSeeds[slug] || caseSeeds['spotify'];
    var acc = isPaper ? pal.light : pal.dark;
    var neu = isPaper ? [46, 40, 30] : [186, 156, 118];
    var aBoost = alphaBoost || 1;
    var rScale = radiusScale || 1;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var baseRadius = Math.max(w * 0.64, h * 0.6) * rScale;
    var magR = Math.min(w, h) * 0.36;
    var magR2 = magR * magR;

    var frontX = w * 0.49;
    var frontY = h * 0.5;
    var rearX = w * 0.53;
    var rearY = h * 0.47;

    var ptsX = caseBufX;
    var ptsY = caseBufY;
    var cTrig = getTrigTable(ptsCount);
    var invMagR = 1 / magR;
    var invMagR2 = 1 / magR2;
    var ptrCull = magR * 2.8;
    var hasPtr = activePtr > 0.004;

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1);
      var scale = 1.34 / (1 + d * 4.1);
      var perspPos = 1 - (1 / (1 + d * 2.1));
      var cx = frontX + (rearX - frontX) * perspPos;
      var cy = frontY + (rearY - frontY) * perspPos;

      var localT = p * 0.65 - d * 1.65;
      var stepDir = seed.twist >= 0 ? 1 : -1;
      var smoothStep = (s / 8) - Math.sin((s / 8) * Math.PI * 2) * 0.12;
      var tilt = seed.rot0 + smoothStep * 0.048 * stepDir + Math.sin(p * 0.2 + seed.s1) * 0.03;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      var cove1 = -0.92 + seed.s1 + Math.sin(localT * seed.fA) * 0.14;
      var cove2 = 0.64 + seed.s2 + Math.cos(localT * seed.fB) * 0.16;
      var cove3 = 2.18 + seed.s3 + Math.sin(localT * 0.44 + 1.1) * 0.13;
      var cove4 = -2.35 + seed.s1 * 0.7 + Math.cos(localT * 0.33 + 0.6) * 0.14;
      var ridge = 0.28 + seed.s2 * 0.5 + Math.cos(localT * 0.31) * 0.12;

      var cPhi3 = localT * 0.55 + seed.s1;
      var cosC3 = Math.cos(cPhi3);
      var sinC3 = Math.sin(cPhi3);
      var cPhi5 = -localT * 0.42 + seed.s2;
      var cosC5 = Math.cos(cPhi5);
      var sinC5 = Math.sin(cPhi5);
      var baseRx = baseRadius * scale * 1.1;
      var baseRy = baseRadius * scale * 0.94;
      var depthPtr = 44 * activePtr * (1 - d * 0.55);

      for (var i = 0; i < ptsCount; i++) {
        var theta = cTrig.theta[i];
        var d1 = angDiff(theta, cove1) * 2.1739;
        var d2 = angDiff(theta, cove2) * 2.7778;
        var d3 = angDiff(theta, cove3) * 2.381;
        var d4 = angDiff(theta, cove4) * 2.5641;
        var dr = angDiff(theta, ridge) * 2.0;

        var rMod =
          1.0
          - 0.32 * fastGauss(d1)
          - 0.26 * fastGauss(d2)
          - 0.21 * fastGauss(d3)
          - 0.19 * fastGauss(d4)
          + 0.16 * fastGauss(dr)
          + 0.052 * (cTrig.sin3[i] * cosC3 + cTrig.cos3[i] * sinC3)
          + 0.028 * (cTrig.cos5[i] * cosC5 - cTrig.sin5[i] * sinC5);

        var lx = cTrig.cos[i] * baseRx * rMod;
        var ly = cTrig.sin[i] * baseRy * rMod;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (hasPtr) {
          var dx = px - smoothX;
          var dy = py - smoothY;
          if (dx > -ptrCull && dx < ptrCull && dy > -ptrCull && dy < ptrCull) {
            var wgt = fastGauss(Math.sqrt((dx * dx + dy * dy) * invMagR2));
            var swell = wgt * depthPtr;
            px += dx * invMagR * swell;
            py += dy * invMagR * swell;
          }
        }

        ptsX[i] = px;
        ptsY[i] = py;
      }

      ctx.beginPath();
      ctx.moveTo((ptsX[ptsCount - 1] + ptsX[0]) * 0.5, (ptsY[ptsCount - 1] + ptsY[0]) * 0.5);
      for (var j = 0; j < ptsCount; j++) {
        var nx = (j + 1) % ptsCount;
        ctx.quadraticCurveTo(ptsX[j], ptsY[j], (ptsX[j] + ptsX[nx]) * 0.5, (ptsY[j] + ptsY[nx]) * 0.5);
      }
      ctx.closePath();

      var outerRamp = Math.sin(Math.min(1, d * 3.0) * Math.PI * 0.5);
      var abyssFade = Math.pow(1 - d, 2.55);
      var chromaMix = 0.52 + 0.48 * d;
      var sr = Math.round(neu[0] * (1 - chromaMix) + acc[0] * chromaMix);
      var sg = Math.round(neu[1] * (1 - chromaMix) + acc[1] * chromaMix);
      var sb = Math.round(neu[2] * (1 - chromaMix) + acc[2] * chromaMix);
      var alpha = Math.min(0.88, (isPaper ? 0.46 : 0.56) * aBoost * outerRamp * abyssFade);

      ctx.strokeStyle = 'rgba(' + sr + ',' + sg + ',' + sb + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.98 - d * 0.38;
      ctx.stroke();
    }

    ctx.restore();
  }

  // Unified Canvas Registry & Animation Loop (zero-idle-CPU offscreen/hidden/modal pause)
  var canvases = [];
  var themeListeners = [];
  var reducedListeners = [];
  var rafId = 0;
  var lastFrameTime = 0;
  var windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
  var modalPaused = false;
  var io = null;

  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var target = entries[i].target;
        var on = entries[i].isIntersecting;
        for (var j = 0; j < canvases.length; j++) {
          if (canvases[j].el === target) {
            canvases[j].visible = on;
          }
        }
      }
      ensureLoop();
    }, { rootMargin: '120px 0px' });
  }

  function hasActiveCanvas() {
    if (modalPaused || !windowFocused) return false;
    for (var i = 0; i < canvases.length; i++) {
      var entry = canvases[i];
      if (entry.isActive ? entry.isActive() : entry.visible) return true;
    }
    return false;
  }

  function repaintAllCanvases() {
    for (var i = 0; i < canvases.length; i++) {
      if (typeof canvases[i].draw === 'function') canvases[i].draw(phase);
    }
  }

  function tick(now) {
    rafId = 0;
    if (reduced || document.hidden || !hasActiveCanvas()) {
      lastFrameTime = 0;
      return;
    }

    // Smooth 60fps cap across displays (halves 120Hz ProMotion power draw while keeping wave motion completely fluid)
    if (lastFrameTime && (now - lastFrameTime) < 15.5) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    var dt = lastFrameTime ? Math.min(66, Math.max(0, now - lastFrameTime)) : 16.667;
    lastFrameTime = now;
    var dtFrames = dt / 16.667;
    phase += 0.0055 * dtFrames;

    for (var i = 0; i < canvases.length; i++) {
      var entry = canvases[i];
      var active = entry.isActive ? entry.isActive() : entry.visible;
      if (active) {
        if (typeof entry.tick === 'function') entry.tick(phase, dt, dtFrames);
        else if (typeof entry.draw === 'function') entry.draw(phase);
      }
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (reduced || document.hidden || rafId || !hasActiveCanvas()) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrameTime = 0;
    }
  }

  function wakeCanvasLoop() {
    if (!windowFocused) windowFocused = true;
    if (!rafId) ensureLoop();
  }

  function registerCanvas(spec) {
    var entry = {
      el: spec.el || null,
      visible: spec.el ? true : false,
      draw: spec.draw || null,
      resize: spec.resize || null,
      tick: spec.tick || null,
      isActive: spec.isActive || null
    };
    canvases.push(entry);
    if (io && entry.el) io.observe(entry.el);
    ensureLoop();
    return entry;
  }

  ['pointermove', 'pointerdown', 'wheel', 'scroll', 'touchstart', 'keydown'].forEach(function (evName) {
    window.addEventListener(evName, wakeCanvasLoop, { passive: true });
  });

  window.addEventListener('blur', function () {
    windowFocused = false;
    stopLoop();
  });

  window.addEventListener('focus', function () {
    windowFocused = true;
    wakeCanvasLoop();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopLoop();
    else ensureLoop();
  });

  if (reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', function (e) {
      reduced = e.matches;
      for (var i = 0; i < reducedListeners.length; i++) reducedListeners[i](reduced);
      if (reduced) {
        stopLoop();
        repaintAllCanvases();
      } else {
        ensureLoop();
      }
    });
  }

  // rAF-coalesced live resize handler so canvases track browser width smoothly every frame without stretching or delayed snapping
  var resizeRaf = 0;
  window.addEventListener('resize', function () {
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(function () {
      resizeRaf = 0;
      for (var i = 0; i < canvases.length; i++) {
        if (typeof canvases[i].resize === 'function') canvases[i].resize();
      }
      repaintAllCanvases();
    });
  }, { passive: true });

  // 1. Theme toggle (persisted across all pages, tabs & reloads)
  var btn = document.getElementById('theme-toggle');
  var themeColorMeta = document.querySelector('meta[name="theme-color"]');
  var themeTransitionTimer = null;
  var applyTheme = function (theme, animate) {
    var root = document.documentElement;
    if (animate !== false) {
      root.classList.add('theme-transitioning');
      if (themeTransitionTimer) clearTimeout(themeTransitionTimer);
      themeTransitionTimer = setTimeout(function () {
        root.classList.remove('theme-transitioning');
        themeTransitionTimer = null;
      }, 320);
    }
    isPaperTheme = theme === 'paper';
    if (isPaperTheme) {
      root.setAttribute('data-theme', 'paper');
      if (btn) btn.setAttribute('aria-pressed', 'true');
      if (themeColorMeta) themeColorMeta.setAttribute('content', '#eae8e1');
    } else {
      root.removeAttribute('data-theme');
      if (btn) btn.setAttribute('aria-pressed', 'false');
      if (themeColorMeta) themeColorMeta.setAttribute('content', '#0c0d0f');
    }
    var pol = isPaperTheme ? 'paper' : 'ink';
    for (var i = 0; i < themeListeners.length; i++) themeListeners[i](pol);
  };
  var lightQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  var isValidSavedTheme = function (val) {
    return val === 'paper' || val === 'ink' || val === 'obsidian';
  };
  var resolveTheme = function (saved) {
    if (isValidSavedTheme(saved)) return saved;
    return (lightQuery && lightQuery.matches) ? 'paper' : 'ink';
  };
  var savedTheme = null;
  try { savedTheme = localStorage.getItem('jm-theme'); } catch (e) {}
  applyTheme(resolveTheme(savedTheme), false);
  if (btn) {
    btn.addEventListener('click', function () {
      var next = isPaperTheme ? 'ink' : 'paper';
      try { localStorage.setItem('jm-theme', next); } catch (e) {}
      applyTheme(next);
      repaintAllCanvases();
    });
  }
  if (lightQuery && lightQuery.addEventListener) {
    lightQuery.addEventListener('change', function () {
      var current = null;
      try { current = localStorage.getItem('jm-theme'); } catch (e) {}
      if (!isValidSavedTheme(current)) {
        applyTheme(resolveTheme(null));
        repaintAllCanvases();
      }
    });
  }
  window.addEventListener('storage', function (e) {
    if (e.key === 'jm-theme') {
      applyTheme(resolveTheme(e.newValue));
      repaintAllCanvases();
    }
  });

  // Expose minimal runtime bridge for route-scoped bundles (home.js, about.js, case.js)
  window.__JM = {
    angDiff: angDiff,
    lerpFactor: lerpFactor,
    fastGauss: fastGauss,
    widthRamp: widthRamp,
    fitCanvas: fitCanvas,
    getTrigTable: getTrigTable,
    fadeCanvasBottom: fadeCanvasBottom,
    renderExtrudedContour: renderExtrudedContour,
    isPaper: function () { return isPaperTheme; },
    isReduced: function () { return reduced; },
    getPhase: function () { return phase; },
    applyTheme: applyTheme,
    repaintAll: repaintAllCanvases,
    registerCanvas: registerCanvas,
    ensureLoop: ensureLoop,
    wake: wakeCanvasLoop,
    setModalPaused: function (paused) {
      modalPaused = !!paused;
      if (modalPaused) stopLoop();
      else ensureLoop();
    },
    onThemeChange: function (fn) {
      if (typeof fn === 'function') themeListeners.push(fn);
    },
    onReducedChange: function (fn) {
      if (typeof fn === 'function') reducedListeners.push(fn);
    }
  };

  // 2. Dynamic tenure calculation (auto-updates from career start year)
  var tenureEls = document.querySelectorAll('[data-tenure-start]');
  if (tenureEls.length) {
    var nowYear = new Date().getFullYear();
    tenureEls.forEach(function (el) {
      var start = parseInt(el.getAttribute('data-tenure-start'), 10);
      if (start && nowYear >= start) {
        el.textContent = (nowYear - start) + '+ Years';
      }
    });
  }

  // 3. Activate contained nav blur + bottom divider after scrolling
  var navBlurStack = document.querySelector('.nav-blur-stack');
  var mastheadEl = document.querySelector('.masthead');
  if (navBlurStack || mastheadEl) {
    var lastScrolled = null;
    var syncNavBlur = function () {
      var scrolled = window.scrollY > 12;
      if (scrolled === lastScrolled) return;
      lastScrolled = scrolled;
      if (navBlurStack) navBlurStack.classList.toggle('is-scrolled', scrolled);
      if (mastheadEl) mastheadEl.classList.toggle('is-scrolled', scrolled);
    };
    syncNavBlur();
    window.addEventListener('scroll', syncNavBlur, { passive: true });
  }

  // 4. Footer full-width extruded contour texture centered inside the vinyl colophon
  var ftCanvas = document.getElementById('footer-sculpture');
  var ftCtx = ftCanvas ? ftCanvas.getContext('2d') : null;
  var ftBufX = new Float32Array(104);
  var ftBufY = new Float32Array(104);
  var vinylBufX = new Float32Array(48);
  var vinylBufY = new Float32Array(48);
  var vinylEl = document.querySelector('.vinyl-bleed');
  var vinylDisc = document.querySelector('.vinyl-disc');
  var vinylOuterPath = document.getElementById('vinyl-outer-track');
  var vinylMidPath = document.getElementById('vinyl-mid-track');
  var vinylOuterTextPath = vinylDisc ? vinylDisc.querySelector('.vinyl-text-outer textPath') : null;
  var vinylMidTextPath = vinylDisc ? vinylDisc.querySelector('.vinyl-text-mid textPath') : null;
  var vinylHovered = false;
  var vinylSpin = 0;
  var vinylLastPhase = 0;
  var vinylSize = 0;
  if (vinylDisc) {
    vinylDisc.addEventListener('pointerenter', function () { vinylHovered = true; });
    vinylDisc.addEventListener('pointerleave', function () { vinylHovered = false; });
  }
  var ftW = 0, ftH = 0, ftDpr = 1;
  var ftCenterX = 0, ftCenterY = 0, ftBaseR = 0;
  var ftSmoothX = 0, ftSmoothY = 0, ftSmoothR = 0;
  var ftInitialized = false;
  function resizeFooterSculpture() {
    if (!ftCanvas) return;
    var r = ftCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    ftW = r.width;
    ftH = r.height;
    ftDpr = fitCanvas(ftCanvas, ftW, ftH);
    ftCenterX = ftW * 0.5;
    ftCenterY = ftH * 0.92;
    ftBaseR = Math.max(ftW * 0.46, 540);
    vinylSize = 0;
    if (vinylEl) {
      var vr = vinylEl.getBoundingClientRect();
      if (vr.width > 0 && vr.height > 0) {
        vinylSize = vr.width;
        ftCenterX = (vr.left - r.left) + vr.width * 0.5;
        ftCenterY = (vr.top - r.top) + vr.height * 0.5;
      }
    }
    if (!ftInitialized || reduced) {
      ftSmoothX = ftCenterX;
      ftSmoothY = ftCenterY;
      ftSmoothR = ftBaseR;
      ftInitialized = true;
    }
  }

  var vinylLastDomPhase = -999;
  function updateVinylContourTrack(pathEl, textPathEl, p, baseR, targetSvgR, spinOffset) {
    if (!pathEl || !vinylSize || !baseR) return;
    var svgPerPx = 240 / vinylSize;
    var targetPx = targetSvgR / svgPerPx;
    var scale = targetPx / baseR;
    var d = (1.24 / scale - 1) / 10.5;
    if (d < 0.12) d = 0.12;
    if (d > 0.96) d = 0.96;

    var localT = p * 0.22 - d * 1.55;
    var tilt = -0.1 + d * 0.34 + Math.sin(p * 0.14) * 0.025;
    var cosT = Math.cos(tilt);
    var sinT = Math.sin(tilt);
    var ax = 1.38 * (1 - d * 0.22);
    var ay = 0.82 + d * 0.22;
    var a1 = -1.1 + Math.sin(localT * 0.4) * 0.08;
    var a2 = 1.45 + Math.cos(localT * 0.36) * 0.08;

    var segs = 48;
    var xs = vinylBufX;
    var ys = vinylBufY;
    var perim = 0;
    var scaleSvgX = baseR * scale * ax * svgPerPx;
    var scaleSvgY = baseR * scale * ay * svgPerPx;
    for (var i = 0; i < segs; i++) {
      var theta = spinOffset + (i / segs) * Math.PI * 2;
      var rMod = 1.0
        - 0.20 * fastGauss(angDiff(theta, a1) / 0.58)
        - 0.15 * fastGauss(angDiff(theta, a2) / 0.54)
        + 0.08 * Math.cos(theta * 2 + localT * 0.35)
        + 0.035 * Math.sin(theta * 3 - localT * 0.28);
      var lx = Math.cos(theta) * scaleSvgX * rMod;
      var ly = Math.sin(theta) * scaleSvgY * rMod;
      xs[i] = 120 + lx * cosT - ly * sinT;
      ys[i] = 120 + lx * sinT + ly * cosT;
      if (i > 0) {
        var dxp = xs[i] - xs[i - 1];
        var dyp = ys[i] - ys[i - 1];
        perim += Math.sqrt(dxp * dxp + dyp * dyp);
      }
    }
    var dx0 = xs[0] - xs[segs - 1];
    var dy0 = ys[0] - ys[segs - 1];
    perim += Math.sqrt(dx0 * dx0 + dy0 * dy0);

    var sx = ((xs[segs - 1] + xs[0]) * 0.5).toFixed(2);
    var sy = ((ys[segs - 1] + ys[0]) * 0.5).toFixed(2);
    var dStr = 'M ' + sx + ' ' + sy;
    for (var j = 0; j < segs; j++) {
      var nj = (j + 1) % segs;
      var mx = ((xs[j] + xs[nj]) * 0.5).toFixed(2);
      var my = ((ys[j] + ys[nj]) * 0.5).toFixed(2);
      dStr += ' Q ' + xs[j].toFixed(2) + ' ' + ys[j].toFixed(2) + ' ' + mx + ' ' + my;
    }
    dStr += ' Z';
    pathEl.setAttribute('d', dStr);
    if (textPathEl && perim > 0) {
      textPathEl.setAttribute('textLength', (perim * 0.96).toFixed(1));
    }
  }

  function drawFooterSculpture(p) {
    if (!ftCtx || !ftW || !ftH) return;
    var ctx = ftCtx;
    var isPaper = isPaperTheme;
    ctx.save();
    ctx.setTransform(ftDpr, 0, 0, ftDpr, 0, 0);
    ctx.clearRect(0, 0, ftW, ftH);

    var wt = widthRamp(ftW);
    var slices = Math.round(28 + 10 * wt);
    var ptsCount = Math.round(64 + 16 * wt);
    var ftTrig = getTrigTable(ptsCount);
    var baseR = ftSmoothR || ftBaseR || Math.max(ftW * 0.46, 540);
    var frontX = ftSmoothX || ftCenterX;
    var frontY = ftSmoothY || ftCenterY;
    var ptsX = ftBufX;
    var ptsY = ftBufY;

    // Only update SVG <textPath> geometry when desktop vinyl is visible and throttled (~15fps)
    var dp = p - vinylLastPhase;
    vinylLastPhase = p;
    if (window.innerWidth > 1120 && vinylSize > 0) {
      if (!reduced && !vinylHovered && dp > 0 && dp < 1) {
        vinylSpin = (vinylSpin + dp * 0.085) % (Math.PI * 2);
      }
      if (Math.abs(p - vinylLastDomPhase) >= 0.018 || p === 0) {
        vinylLastDomPhase = p;
        updateVinylContourTrack(vinylOuterPath, vinylOuterTextPath, p, baseR, 98, vinylSpin);
        updateVinylContourTrack(vinylMidPath, vinylMidTextPath, p, baseR, 74, vinylSpin);
      }
    }

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1);
      var scale = 1.24 / (1 + d * 10.5);
      var localT = p * 0.22 - d * 1.55;
      var tilt = -0.1 + d * 0.34 + Math.sin(p * 0.14) * 0.025;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      var ax = 1.38 * (1 - d * 0.22);
      var ay = 0.82 + d * 0.22;

      var a1 = -1.1 + Math.sin(localT * 0.4) * 0.08;
      var a2 = 1.45 + Math.cos(localT * 0.36) * 0.08;
      var cosF2 = Math.cos(localT * 0.35);
      var sinF2 = Math.sin(localT * 0.35);
      var cosF3 = Math.cos(localT * 0.28);
      var sinF3 = Math.sin(localT * 0.28);
      var scaleX = baseR * scale * ax;
      var scaleY = baseR * scale * ay;
      for (var i = 0; i < ptsCount; i++) {
        var theta = ftTrig.theta[i];
        var ad1 = angDiff(theta, a1) * 1.7241;
        var ad2 = angDiff(theta, a2) * 1.8519;
        var rMod = 1.0
          - 0.20 * fastGauss(ad1)
          - 0.15 * fastGauss(ad2)
          + 0.08 * (ftTrig.cos2[i] * cosF2 - ftTrig.sin2[i] * sinF2)
          + 0.035 * (ftTrig.sin3[i] * cosF3 - ftTrig.cos3[i] * sinF3);
        var lx = ftTrig.cos[i] * scaleX * rMod;
        var ly = ftTrig.sin[i] * scaleY * rMod;
        ptsX[i] = frontX + lx * cosT - ly * sinT;
        ptsY[i] = frontY + lx * sinT + ly * cosT;
      }

      ctx.beginPath();
      ctx.moveTo((ptsX[ptsCount - 1] + ptsX[0]) * 0.5, (ptsY[ptsCount - 1] + ptsY[0]) * 0.5);
      for (var j = 0; j < ptsCount; j++) {
        var nx = (j + 1) % ptsCount;
        ctx.quadraticCurveTo(ptsX[j], ptsY[j], (ptsX[j] + ptsX[nx]) * 0.5, (ptsY[j] + ptsY[nx]) * 0.5);
      }
      ctx.closePath();

      var outerFade = Math.sin(Math.min(1, d * 2.2) * Math.PI * 0.5);
      var innerFade = Math.pow(1 - d, 1.65);
      var depthBell = outerFade * innerFade;
      var alpha = isPaper ? (0.44 * depthBell) : (0.55 * depthBell);
      var sr = isPaper ? Math.round(78 + 55 * d) : Math.round(182 + 14 * d);
      var sg = isPaper ? Math.round(48 - 15 * d) : Math.round(126 - 49 * d);
      var sb = isPaper ? Math.round(62 + 20 * d) : Math.round(152 - 17 * d);
      ctx.strokeStyle = 'rgba(' + sr + ', ' + sg + ', ' + sb + ', ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 1.14 - d * 0.36;
      ctx.stroke();
    }
    ctx.restore();
  }
  if (ftCanvas) {
    resizeFooterSculpture();
    drawFooterSculpture(0);
    registerCanvas({
      el: ftCanvas,
      draw: drawFooterSculpture,
      resize: resizeFooterSculpture,
      tick: function (p, dt, dtFrames) {
        var k = lerpFactor(0.16, dtFrames);
        ftSmoothX += (ftCenterX - ftSmoothX) * k;
        ftSmoothY += (ftCenterY - ftSmoothY) * k;
        ftSmoothR += (ftBaseR - ftSmoothR) * k;
        drawFooterSculpture(p);
      }
    });
  }

  // 5. Accessible Prev/Next chevron controls driven by the design system's [data-carousel="rail"] contract
  (function initMobileCarousels() {
    var rails = document.querySelectorAll('[data-carousel="rail"]');
    if (!rails.length) return;

    var chevLeft = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="10 3.5 5.5 8 10 12.5"/></svg>';
    var chevRight = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 3.5 10.5 8 6 12.5"/></svg>';

    function pad2(n) { return n < 10 ? '0' + n : String(n); }

    rails.forEach(function (rail) {
      var children = Array.prototype.filter.call(rail.children, function (el) {
        return el.nodeType === 1 && !el.hidden;
      });
      if (children.length < 2) return;

      var nav = document.createElement('div');
      nav.className = 'carousel-nav';
      nav.hidden = true;

      var prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'carousel-btn carousel-btn--prev';
      prevBtn.setAttribute('aria-label', 'Previous item');
      prevBtn.innerHTML = chevLeft;

      var nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'carousel-btn carousel-btn--next';
      nextBtn.setAttribute('aria-label', 'Next item');
      nextBtn.innerHTML = chevRight;

      nav.appendChild(prevBtn);
      nav.appendChild(nextBtn);

      var counterEl = null;
      var standaloneRow = null;

      var dockSel = rail.getAttribute('data-carousel-dock');
      var dockTarget = dockSel && rail.parentElement ? rail.parentElement.querySelector(dockSel) : null;
      if (dockTarget) {
        dockTarget.classList.add('has-carousel-nav');
        dockTarget.appendChild(nav);
      } else {
        standaloneRow = document.createElement('div');
        standaloneRow.className = 'carousel-eyebrow-row';
        standaloneRow.hidden = true;
        counterEl = document.createElement('span');
        counterEl.className = 'carousel-counter';
        counterEl.textContent = '01 / ' + pad2(children.length);
        standaloneRow.appendChild(counterEl);
        standaloneRow.appendChild(nav);
        rail.parentNode.insertBefore(standaloneRow, rail);
      }

      if (!nav.parentNode) return;

      function getVisibleItems() {
        return Array.prototype.filter.call(rail.children, function (el) {
          return el.nodeType === 1 && el.offsetWidth > 0;
        });
      }

      function getStride(items) {
        if (items.length >= 2) {
          var delta = items[1].offsetLeft - items[0].offsetLeft;
          if (delta > 20) return delta;
        }
        return Math.max(200, Math.round(rail.clientWidth * 0.84));
      }

      function syncState() {
        var isScrollable = rail.scrollWidth > rail.clientWidth + 6;
        nav.hidden = !isScrollable;
        if (standaloneRow) standaloneRow.hidden = !isScrollable;
        if (!isScrollable) return;

        var maxScroll = rail.scrollWidth - rail.clientWidth;
        prevBtn.disabled = rail.scrollLeft <= 2;
        nextBtn.disabled = rail.scrollLeft >= maxScroll - 2;

        if (counterEl) {
          var items = getVisibleItems();
          var stride = getStride(items);
          var idx = Math.min(items.length, Math.max(1, Math.round(rail.scrollLeft / stride) + 1));
          counterEl.textContent = pad2(idx) + ' / ' + pad2(items.length);
        }
      }

      function step(dir) {
        var items = getVisibleItems();
        var stride = getStride(items);
        rail.scrollBy({ left: dir * stride, behavior: reduced ? 'auto' : 'smooth' });
      }

      prevBtn.addEventListener('click', function () { step(-1); });
      nextBtn.addEventListener('click', function () { step(1); });

      var rafPending = false;
      rail.addEventListener('scroll', function () {
        if (rafPending) return;
        rafPending = true;
        window.requestAnimationFrame(function () {
          rafPending = false;
          syncState();
        });
      }, { passive: true });

      if (window.ResizeObserver) {
        new ResizeObserver(syncState).observe(rail);
      } else {
        window.addEventListener('resize', syncState, { passive: true });
      }
      syncState();
    });
  })();
})();
