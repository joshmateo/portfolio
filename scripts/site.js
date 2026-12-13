(function () {
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isPaperTheme = false;

  function angDiff(a, b) {
    var d = (a - b + Math.PI) % (Math.PI * 2);
    if (d < 0) d += Math.PI * 2;
    return d - Math.PI;
  }

  // Reusable scratch buffers to avoid per-frame Float32Array GC allocations
  var sculptBufX = new Float32Array(120);
  var sculptBufY = new Float32Array(120);
  var ftBufX = new Float32Array(104);
  var ftBufY = new Float32Array(104);
  var caseBufX = new Float32Array(120);
  var caseBufY = new Float32Array(120);

  // 1. Mechanical INK / PAPER theme toggle (persisted across all pages, tabs & reloads)
  var btn = document.getElementById('theme-toggle');
  var repaintAllCanvases = function () {
    if (typeof drawSculpture === 'function') drawSculpture(phase);
    if (typeof drawFooterSculpture === 'function') drawFooterSculpture(phase);
    if (typeof drawCaseHero === 'function') drawCaseHero(phase);
    if (typeof drawAboutHeroExtrude === 'function') drawAboutHeroExtrude(phase);
    if (typeof drawHoverPlate === 'function') drawHoverPlate(phase);
  };
  var applyTheme = function (theme) {
    isPaperTheme = theme === 'paper';
    if (isPaperTheme) {
      document.documentElement.setAttribute('data-theme', 'paper');
      if (btn) btn.setAttribute('aria-pressed', 'true');
    } else {
      document.documentElement.removeAttribute('data-theme');
      if (btn) btn.setAttribute('aria-pressed', 'false');
    }
  };
  var savedTheme = null;
  try { savedTheme = localStorage.getItem('jm-theme'); } catch (e) {}
  applyTheme(savedTheme);
  if (btn) {
    btn.addEventListener('click', function () {
      var next = isPaperTheme ? 'obsidian' : 'paper';
      try { localStorage.setItem('jm-theme', next); } catch (e) {}
      applyTheme(next);
      repaintAllCanvases();
    });
  }
  window.addEventListener('storage', function (e) {
    if (e.key === 'jm-theme') {
      applyTheme(e.newValue);
      repaintAllCanvases();
    }
  });

  // 1d. Dynamic tenure calculation (auto-updates over time from career start year)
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

  // 1b. Activate contained nav blur + bottom divider only after scrolling
  var navBlurStack = document.querySelector('.nav-blur-stack');
  var mastheadEl = document.querySelector('.masthead');
  if (navBlurStack || mastheadEl) {
    var syncNavBlur = function () {
      var scrolled = window.scrollY > 12;
      if (navBlurStack) navBlurStack.classList.toggle('is-scrolled', scrolled);
      if (mastheadEl) mastheadEl.classList.toggle('is-scrolled', scrolled);
    };
    syncNavBlur();
    window.addEventListener('scroll', syncNavBlur, { passive: true });
  }

  // 1c. Click-to-scroll lock for tall media specimens so page scrolling is never hijacked
  var scrollPlates = document.querySelectorAll('.ed-scroll-plate');
  if (scrollPlates.length) {
    var deactivatePlate = function (plate) {
      if (!plate.classList.contains('is-interactive')) return;
      plate.classList.remove('is-interactive');
      var cue = plate.querySelector('.ed-scroll-cue');
      if (cue) cue.textContent = 'Click to scroll ↓';
    };
    var activatePlate = function (plate) {
      scrollPlates.forEach(function (other) {
        if (other !== plate) deactivatePlate(other);
      });
      plate.classList.add('is-interactive');
      var cue = plate.querySelector('.ed-scroll-cue');
      if (cue) cue.textContent = 'Scroll active ↓';
    };
    scrollPlates.forEach(function (plate) {
      var vp = plate.querySelector('.ed-scroll-viewport');
      plate.addEventListener('click', function () {
        if (!plate.classList.contains('is-interactive')) {
          activatePlate(plate);
        }
      });
      plate.addEventListener('pointerleave', function () {
        deactivatePlate(plate);
      });
      if (vp) {
        vp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (plate.classList.contains('is-interactive')) deactivatePlate(plate);
            else activatePlate(plate);
          } else if (e.key === 'Escape') {
            deactivatePlate(plate);
          }
        });
        vp.addEventListener('blur', function () {
          deactivatePlate(plate);
        });
      }
    });
    document.addEventListener('click', function (e) {
      scrollPlates.forEach(function (plate) {
        if (!plate.contains(e.target)) deactivatePlate(plate);
      });
    });
  }

  // 2. Hero: 3D Receding Extruded Topographic Sculpture centered behind #hero-h1
  var heroStage = document.getElementById('hero-stage');
  var heroH1 = document.getElementById('hero-h1');
  var sculptCanvas = document.getElementById('hero-sculpture');
  var sculptCtx = sculptCanvas ? sculptCanvas.getContext('2d') : null;
  var scW = 0, scH = 0, scDpr = 1;
  var h1CenterX = 0.44, h1CenterY = 0.46;
  var targetPtrX = 0, targetPtrY = 0, smoothPtrX = 0, smoothPtrY = 0;
  var ptrActive = 0, ptrTargetActive = 0;

  function resizeSculpture() {
    if (!sculptCanvas || !heroStage) return;
    var rect = heroStage.getBoundingClientRect();
    scDpr = Math.min(window.devicePixelRatio || 1, 2);
    scW = Math.max(320, rect.width);
    scH = Math.max(480, rect.height);
    sculptCanvas.width = Math.round(scW * scDpr);
    sculptCanvas.height = Math.round(scH * scDpr);
    if (heroH1 && rect.width && rect.height) {
      var hr = heroH1.getBoundingClientRect();
      h1CenterX = ((hr.left - rect.left) + hr.width * 0.5) / rect.width;
      h1CenterY = ((hr.top - rect.top) + hr.height * 0.5) / rect.height;
    }
  }
  if (sculptCanvas) {
    resizeSculpture();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        resizeSculpture();
        drawSculpture(phase);
      });
    }
  }

  function drawSculpture(p) {
    if (!sculptCtx || !scW || !scH) return;
    var ctx = sculptCtx;
    var isPaper = isPaperTheme;

    ctx.save();
    ctx.setTransform(scDpr, 0, 0, scDpr, 0, 0);
    ctx.clearRect(0, 0, scW, scH);

    var slices = 68;
    var ptsCount = 120;
    var baseRadius = Math.max(scW * 0.48, scH * 0.68);
    var magR = Math.min(scW, scH) * 0.3;
    var magR2 = magR * magR;

    var frontX = scW * h1CenterX;
    var frontY = scH * h1CenterY;
    var rearX = scW * (h1CenterX + 0.06);
    var rearY = scH * (h1CenterY - 0.03);

    var ptsX = sculptBufX;
    var ptsY = sculptBufY;

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1);
      var scale = 1.32 / (1 + d * 2.85);
      var perspPos = 1 - (1 / (1 + d * 1.9));
      var cx = frontX + (rearX - frontX) * perspPos;
      var cy = frontY + (rearY - frontY) * perspPos;

      var localT = p - d * 1.85;
      var tilt = -0.32 + d * 0.6 + Math.sin(p * 0.28) * 0.04;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      var cove1 = -0.68 + Math.sin(localT * 0.42) * 0.1;
      var cove2 = 0.85 + Math.cos(localT * 0.38) * 0.12;
      var cove3 = 2.05 + Math.sin(localT * 0.46 + 0.9) * 0.1;
      var cove4 = -2.2 + Math.cos(localT * 0.36 + 0.5) * 0.1;
      var ridge = 0.12 + Math.cos(localT * 0.34) * 0.09;

      for (var i = 0; i < ptsCount; i++) {
        var theta = (i / ptsCount) * Math.PI * 2;
        var d1 = angDiff(theta, cove1) / 0.44;
        var d2 = angDiff(theta, cove2) / 0.38;
        var d3 = angDiff(theta, cove3) / 0.4;
        var d4 = angDiff(theta, cove4) / 0.42;
        var dr = angDiff(theta, ridge) / 0.48;

        var rMod =
          1.0
          - 0.34 * Math.exp(-d1 * d1)
          - 0.24 * Math.exp(-d2 * d2)
          - 0.2 * Math.exp(-d3 * d3)
          - 0.22 * Math.exp(-d4 * d4)
          + 0.15 * Math.exp(-dr * dr)
          + 0.042 * Math.sin(theta * 3 + localT * 0.65)
          + 0.022 * Math.cos(theta * 5 - localT * 0.5);

        var rx = baseRadius * scale * 1.18 * rMod;
        var ry = baseRadius * scale * 0.84 * rMod;
        var lx = Math.cos(theta) * rx;
        var ly = Math.sin(theta) * ry;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (ptrActive > 0.003) {
          var dx = px - smoothPtrX;
          var dy = py - smoothPtrY;
          var dist2 = dx * dx + dy * dy;
          var w = Math.exp(-dist2 / magR2);
          var depthWeight = 1 - d * 0.45;
          var swell = w * 56 * ptrActive * depthWeight;
          px += (dx / magR) * swell;
          py += (dy / magR) * swell;
        }

        ptsX[i] = px;
        ptsY[i] = py;
      }

      ctx.beginPath();
      ctx.moveTo((ptsX[ptsCount - 1] + ptsX[0]) * 0.5, (ptsY[ptsCount - 1] + ptsY[0]) * 0.5);
      for (var j = 0; j < ptsCount; j++) {
        var next = (j + 1) % ptsCount;
        ctx.quadraticCurveTo(ptsX[j], ptsY[j], (ptsX[j] + ptsX[next]) * 0.5, (ptsY[j] + ptsY[next]) * 0.5);
      }
      ctx.closePath();

      var depthBell = Math.sin(d * Math.PI * 0.92 + 0.1) * Math.pow(1 - d * 0.72, 0.9);
      if (isPaper) {
        ctx.fillStyle = 'rgba(234, 232, 225, 0.08)';
        var pAlpha = 0.035 + 0.23 * depthBell;
        ctx.strokeStyle = 'rgba(46, 40, 30, ' + pAlpha.toFixed(3) + ')';
      } else {
        ctx.fillStyle = 'rgba(12, 13, 15, 0.09)';
        var dAlpha = 0.03 + 0.27 * depthBell;
        var rCol = Math.round(186 + 18 * d);
        var gCol = Math.round(156 + 16 * d);
        var bCol = Math.round(118 + 6 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }

      ctx.lineWidth = 0.84 - d * 0.26;
      ctx.fill();
      ctx.stroke();
    }

    var coreGlow = ctx.createRadialGradient(rearX, rearY, baseRadius * 0.04, rearX, rearY, baseRadius * 0.52);
    if (isPaper) {
      coreGlow.addColorStop(0, 'rgba(234, 232, 225, 0.82)');
      coreGlow.addColorStop(0.55, 'rgba(234, 232, 225, 0.26)');
      coreGlow.addColorStop(1, 'rgba(234, 232, 225, 0)');
    } else {
      coreGlow.addColorStop(0, 'rgba(12, 13, 15, 0.86)');
      coreGlow.addColorStop(0.55, 'rgba(12, 13, 15, 0.3)');
      coreGlow.addColorStop(1, 'rgba(12, 13, 15, 0)');
    }
    ctx.fillStyle = coreGlow;
    ctx.fillRect(0, 0, scW, scH);
    ctx.restore();
  }
  drawSculpture(0);

  // 3. Footer Full-Width Extruded Contour Texture concentrated dead-center inside the vinyl colophon
  var ftCanvas = document.getElementById('footer-sculpture');
  var ftCtx = ftCanvas ? ftCanvas.getContext('2d') : null;
  var vinylEl = document.querySelector('.vinyl-bleed');
  var ftW = 1440, ftH = 220, ftDpr = 1;
  var ftCenterX = 720, ftCenterY = 200;
  function resizeFooterSculpture() {
    if (!ftCanvas) return;
    var r = ftCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    ftDpr = Math.min(window.devicePixelRatio || 1, 2);
    ftW = r.width;
    ftH = r.height;
    ftCanvas.width = Math.round(ftW * ftDpr);
    ftCanvas.height = Math.round(ftH * ftDpr);
    ftCenterX = ftW * 0.5;
    ftCenterY = ftH * 0.92;
    if (vinylEl) {
      var vr = vinylEl.getBoundingClientRect();
      if (vr.width > 0 && vr.height > 0) {
        ftCenterX = (vr.left - r.left) + vr.width * 0.5;
        ftCenterY = (vr.top - r.top) + vr.height * 0.5;
      }
    }
  }
  if (ftCanvas) {
    resizeFooterSculpture();
  }

  function drawFooterSculpture(p) {
    if (!ftCtx || !ftW || !ftH) return;
    var ctx = ftCtx;
    var isPaper = isPaperTheme;
    ctx.save();
    ctx.setTransform(ftDpr, 0, 0, ftDpr, 0, 0);
    ctx.clearRect(0, 0, ftW, ftH);

    var slices = 46;
    var ptsCount = 104;
    var baseR = Math.max(ftW * 0.46, 540);
    var frontX = ftCenterX;
    var frontY = ftCenterY;
    var ptsX = ftBufX;
    var ptsY = ftBufY;

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1); // 0 = widest outer footer ripple, 1 = concentrated dead-center inside vinyl
      var scale = 1.24 / (1 + d * 10.5);
      var localT = p * 0.22 - d * 1.55;
      var tilt = -0.1 + d * 0.34 + Math.sin(p * 0.14) * 0.025;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      // Smoothly transition from wide footer ripples (outer) to concentrated organic center inside the vinyl (inner)
      var ax = 1.38 * (1 - d * 0.22);
      var ay = 0.82 + d * 0.22;

      for (var i = 0; i < ptsCount; i++) {
        var theta = (i / ptsCount) * Math.PI * 2;
        var rMod = 1.0
          - 0.20 * Math.exp(-Math.pow(angDiff(theta, -1.1 + Math.sin(localT * 0.4) * 0.08) / 0.58, 2))
          - 0.15 * Math.exp(-Math.pow(angDiff(theta, 1.45 + Math.cos(localT * 0.36) * 0.08) / 0.54, 2))
          + 0.08 * Math.cos(theta * 2 + localT * 0.35)
          + 0.035 * Math.sin(theta * 3 - localT * 0.28);
        var lx = Math.cos(theta) * baseR * scale * ax * rMod;
        var ly = Math.sin(theta) * baseR * scale * ay * rMod;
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

      // Silky Hero-matched falloff: dissolves smoothly to 0.000 toward the center of the vinyl
      var outerFade = Math.sin(Math.min(1, d * 2.2) * Math.PI * 0.5);
      var innerFade = Math.pow(1 - d, 1.65);
      var depthBell = outerFade * innerFade;
      var alpha = isPaper ? (0.36 * depthBell) : (0.46 * depthBell);
      var sr = isPaper ? Math.round(96 + 44 * d) : Math.round(172 + 35 * d);
      var sg = isPaper ? Math.round(78 + 31 * d) : Math.round(146 + 31 * d);
      var sb = isPaper ? Math.round(48 + 8 * d) : Math.round(106 + 11 * d);
      ctx.strokeStyle = 'rgba(' + sr + ', ' + sg + ', ' + sb + ', ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 1.08 - d * 0.36;
      ctx.stroke();
    }
    ctx.restore();
  }
  drawFooterSculpture(0);

  // 6b. Dynamic Case Study Hero Line Illustration (#case-hero-canvas)
  var caseStage = document.getElementById('case-stage');
  var caseCanvas = document.getElementById('case-hero-canvas');
  var caseCtx = caseCanvas ? caseCanvas.getContext('2d') : null;
  var caseSlug = caseCanvas ? (caseCanvas.getAttribute('data-case') || 'spotify-web') : '';
  var chW = 1440, chH = 440, chDpr = 1;
  var chPtrX = 0, chPtrY = 0, chSmoothX = 0, chSmoothY = 0, chPtrActive = 0, chPtrTarget = 0;

  var casePalettes = {
    'netflix-hawkins': { dark: [229, 9, 20], light: [192, 16, 26] },
    'spotify-web': { dark: [29, 185, 84], light: [18, 138, 61] },
    'square-online-store': { dark: [0, 106, 255], light: [0, 82, 204] },
    'amplify-market': { dark: [243, 115, 33], light: [198, 86, 16] }
  };

  function resizeCaseHero() {
    if (!caseCanvas) return;
    var r = caseCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    chDpr = Math.min(window.devicePixelRatio || 1, 2);
    chW = r.width;
    chH = r.height;
    caseCanvas.width = Math.round(chW * chDpr);
    caseCanvas.height = Math.round(chH * chDpr);
  }
  if (caseCanvas) {
    resizeCaseHero();
    if (caseStage) {
      caseStage.addEventListener('pointermove', function (e) {
        var r = caseCanvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        chPtrX = e.clientX - r.left;
        chPtrY = e.clientY - r.top;
        if (chPtrActive < 0.01) {
          chSmoothX = chPtrX;
          chSmoothY = chPtrY;
        }
        chPtrTarget = 1;
      }, { passive: true });
      caseStage.addEventListener('pointerleave', function () {
        chPtrTarget = 0;
      }, { passive: true });
    }
  }

  var caseSeeds = {
    'netflix-hawkins': { rot0: 0.62, twist: -2.08, fA: 0.41, fB: 0.35, s1: 0.9, s2: 2.3, s3: 4.1 },
    'spotify-web': { rot0: 1.18, twist: 2.15, fA: 0.42, fB: 0.37, s1: 0.4, s2: 1.7, s3: 3.1 },
    'square-online-store': { rot0: 2.72, twist: -1.95, fA: 0.36, fB: 0.44, s1: 1.3, s2: 2.9, s3: 4.4 },
    'amplify-market': { rot0: 4.05, twist: 2.38, fA: 0.46, fB: 0.34, s1: 2.1, s2: 0.8, s3: 5.1 }
  };

  function renderExtrudedContour(ctx, w, h, dpr, slug, p, activePtr, smoothX, smoothY, slices, ptsCount, alphaBoost, radiusScale) {
    if (!ctx || !w || !h) return;
    var isPaper = isPaperTheme;
    var pal = casePalettes[slug] || casePalettes['spotify-web'];
    var seed = caseSeeds[slug] || caseSeeds['spotify-web'];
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

      for (var i = 0; i < ptsCount; i++) {
        var theta = (i / ptsCount) * Math.PI * 2;
        var d1 = angDiff(theta, cove1) / 0.46;
        var d2 = angDiff(theta, cove2) / 0.36;
        var d3 = angDiff(theta, cove3) / 0.42;
        var d4 = angDiff(theta, cove4) / 0.39;
        var dr = angDiff(theta, ridge) / 0.5;

        var rMod =
          1.0
          - 0.32 * Math.exp(-d1 * d1)
          - 0.26 * Math.exp(-d2 * d2)
          - 0.21 * Math.exp(-d3 * d3)
          - 0.19 * Math.exp(-d4 * d4)
          + 0.16 * Math.exp(-dr * dr)
          + 0.052 * Math.sin(theta * 3 + localT * 0.55 + seed.s1)
          + 0.028 * Math.cos(theta * 5 - localT * 0.42 + seed.s2);

        var rx = baseRadius * scale * 1.1 * rMod;
        var ry = baseRadius * scale * 0.94 * rMod;
        var lx = Math.cos(theta) * rx;
        var ly = Math.sin(theta) * ry;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (activePtr > 0.004) {
          var dx = px - smoothX;
          var dy = py - smoothY;
          var wgt = Math.exp(-(dx * dx + dy * dy) / magR2);
          var swell = wgt * 44 * activePtr * (1 - d * 0.55);
          px += (dx / magR) * swell;
          py += (dy / magR) * swell;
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
      var alpha = Math.min(0.85, (isPaper ? 0.38 : 0.46) * aBoost * outerRamp * abyssFade);

      ctx.strokeStyle = 'rgba(' + sr + ',' + sg + ',' + sb + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.88 - d * 0.38;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCaseHero(p) {
    renderExtrudedContour(caseCtx, chW, chH, chDpr, caseSlug, p, chPtrActive, chSmoothX, chSmoothY, 74, 120);
  }
  drawCaseHero(0);

  // 7. Floating Extruded-Contour + Visual-Identifier Preview Plate for Selected Work
  var posterList = document.getElementById('poster-list');
  var hoverPlate = document.getElementById('hover-plate');
  var plateCanvas = document.getElementById('hover-plate-canvas');
  var plateCtx = plateCanvas ? plateCanvas.getContext('2d') : null;
  var plateGlyphs = hoverPlate ? hoverPlate.querySelectorAll('.hover-plate-glyph') : [];
  var hoverLabel = document.getElementById('hover-plate-label');
  var hoverAction = document.getElementById('hover-plate-action');
  var plateVisible = false;
  var activePlateCase = 'spotify-web';
  var plW = 420, plH = 289, plDpr = 1;
  var px = -999, py = -999, tx = -999, ty = -999;

  function resizeHoverPlate() {
    if (!plateCanvas) return;
    var r = plateCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    plDpr = Math.min(window.devicePixelRatio || 1, 2);
    plW = r.width;
    plH = r.height;
    plateCanvas.width = Math.round(plW * plDpr);
    plateCanvas.height = Math.round(plH * plDpr);
  }

  function drawHoverPlate(p) {
    if (!plateCtx || !plateVisible) return;
    if (!plateCanvas.width || !plateCanvas.height) resizeHoverPlate();
    renderExtrudedContour(plateCtx, plW, plH, plDpr, activePlateCase, p, 0, 0, 0, 50, 96, 1.48, 0.86);
  }

  if (posterList && hoverPlate && hoverLabel) {
    resizeHoverPlate();
    var posterItems = posterList.querySelectorAll('.poster-item');
    posterItems.forEach(function (item) {
      var row = item.querySelector('.poster-row');
      var logoEl = item.querySelector('.poster-logo');
      if (!row) return;
      var computePlatePos = function (e) {
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var plateW = Math.min(440, Math.max(320, vw * 0.25));
        var plateH = plateW * (11 / 16);
        var rect = row.getBoundingClientRect();
        var logoRight = logoEl ? logoEl.getBoundingClientRect().right : vw * 0.44;
        var minX = Math.max(vw * 0.50, logoRight + 56);
        var maxX = Math.max(minX, vw - plateW - 48);
        var nx = e && typeof e.clientX === 'number' ? Math.max(0, Math.min(1, e.clientX / vw)) : 0.35;
        tx = minX + nx * (maxX - minX);
        var rawY = e && typeof e.clientY === 'number' ? e.clientY - plateH * 0.5 : rect.top + rect.height * 0.5 - plateH * 0.5;
        ty = Math.max(76, Math.min(vh - plateH - 28, rawY));
        if (reduced && plateVisible) {
          px = tx;
          py = ty;
          hoverPlate.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
        }
      };
      var enter = function (e) {
        posterList.classList.add('has-hover');
        posterItems.forEach(function (el) { el.classList.remove('is-hovered'); });
        item.classList.add('is-hovered');
        var brand = row.getAttribute('data-brand') || 'spotify';
        activePlateCase = row.getAttribute('data-plate-case') || 'spotify-web';
        hoverPlate.setAttribute('data-brand', brand);
        for (var g = 0; g < plateGlyphs.length; g++) {
          var hideGlyph = plateGlyphs[g].getAttribute('data-brand') !== brand;
          if (hideGlyph) plateGlyphs[g].setAttribute('hidden', '');
          else plateGlyphs[g].removeAttribute('hidden');
        }
        hoverLabel.textContent = row.getAttribute('data-plate-label');
        if (hoverAction) {
          hoverAction.textContent = row.getAttribute('data-plate-action') || 'Inspect ↗';
        }
        computePlatePos(e);
        if (!plateVisible) {
          px = tx;
          py = ty;
        }
        plateVisible = true;
        hoverPlate.classList.add('is-visible');
        hoverPlate.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
        resizeHoverPlate();
        drawHoverPlate(phase);
      };
      row.addEventListener('pointerenter', enter);
      row.addEventListener('focus', function () { enter(null); });
      row.addEventListener('pointermove', function (e) { computePlatePos(e); }, { passive: true });
    });

    var hidePlate = function () {
      posterList.classList.remove('has-hover');
      posterItems.forEach(function (el) { el.classList.remove('is-hovered'); });
      plateVisible = false;
      hoverPlate.classList.remove('is-visible');
    };
    posterList.addEventListener('pointerleave', hidePlate);
    posterList.addEventListener('focusout', function (e) {
      if (!posterList.contains(e.relatedTarget)) hidePlate();
    });
    posterList.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hidePlate();
    });
  }

  // 8. Unified Animation Loop (zero scroll hijacking, pauses when offscreen or tab hidden)
  var phase = 0;
  // About Hero — Extruded 3D Swiss Geometric-to-Circle Sculpture (abyss fade + playful hover bloom)
  var abCanvas = document.getElementById('about-hero-extrude');
  var abStage = document.getElementById('about-hero-stage');
  var abCtx = abCanvas ? abCanvas.getContext('2d') : null;
  var abW = 0, abH = 0, abDpr = 1;
  var abHover = 0, abHoverTarget = 0;
  var abNx = 0, abNy = 0, abSmoothNx = 0, abSmoothNy = 0;

  function resizeAboutHero() {
    if (!abCanvas) return;
    var r = abCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    abDpr = Math.min(window.devicePixelRatio || 1, 2);
    abW = r.width;
    abH = r.height;
    abCanvas.width = Math.round(abW * abDpr);
    abCanvas.height = Math.round(abH * abDpr);
  }
  if (abCanvas) {
    resizeAboutHero();
    if (abStage) {
      abStage.addEventListener('pointermove', function (e) {
        var r = abCanvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        abNx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        abNy = ((e.clientY - r.top) / r.height - 0.5) * 2;
        abHoverTarget = 1;
      }, { passive: true });
      abStage.addEventListener('pointerleave', function () {
        abHoverTarget = 0;
        abNx = 0;
        abNy = 0;
      }, { passive: true });
    }
  }

  function drawAboutHeroExtrude(p) {
    if (!abCtx || !abW || !abH) return;
    var ctx = abCtx;
    var isPaper = isPaperTheme;
    var neu = isPaper ? [38, 35, 30] : [215, 210, 200];
    var brass = isPaper ? [154, 114, 52] : [199, 155, 89];
    var crim = isPaper ? [184, 42, 54] : [230, 57, 70];

    ctx.save();
    ctx.setTransform(abDpr, 0, 0, abDpr, 0, 0);
    ctx.clearRect(0, 0, abW, abH);

    var slices = 54;
    var ptsCount = 84;
    var baseR = Math.min(abW, abH) * 0.56;
    var cx0 = abW * 0.5;
    var cy0 = abH * 0.5;

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1);
      // Scale recedes smoothly into z-space
      var scale = 1.24 - d * 1.06;
      // Subtle vanishing-point parallax shift toward cursor on hover
      var cx = cx0 + abSmoothNx * (28 * d) * abHover;
      var cy = cy0 + abSmoothNy * (22 * d) * abHover;
      // Swiss superellipse exponent: sharp brutalist square (n=7) on outer slices -> pure circle (n=2) around the face
      var n = 2.0 + Math.pow(1 - d, 1.55) * 5.2;
      // Gentle living twist that opens playfully on hover
      var rot = 0.22 + d * (0.78 + abHover * 0.55) + Math.sin(p * 0.45 + d * 1.4) * 0.08;
      var cosR = Math.cos(rot), sinR = Math.sin(rot);

      ctx.beginPath();
      for (var i = 0; i <= ptsCount; i++) {
        var theta = (i / ptsCount) * Math.PI * 2;
        var ct = Math.cos(theta), st = Math.sin(theta);
        var sx = (ct < 0 ? -1 : 1) * Math.pow(Math.abs(ct), 2 / n);
        var sy = (st < 0 ? -1 : 1) * Math.pow(Math.abs(st), 2 / n);
        var lx = sx * baseR * scale;
        var ly = sy * baseR * scale;
        var px = cx + lx * cosR - ly * sinR;
        var py = cy + lx * sinR + ly * cosR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      // Natural mathematical fade: outer ramp + deep exponential abyss fade to 0.000 right around his head
      var outerRamp = Math.sin(Math.min(1, d * 3.0) * Math.PI * 0.5);
      var abyssFade = Math.pow(1 - d, 2.15);

      var restR = neu[0] * 0.68 + brass[0] * 0.32;
      var restG = neu[1] * 0.68 + brass[1] * 0.32;
      var restB = neu[2] * 0.68 + brass[2] * 0.32;

      var hovR = brass[0];
      var hovG = brass[1];
      var hovB = brass[2];

      var sr = Math.round(restR * (1 - abHover) + hovR * abHover);
      var sg = Math.round(restG * (1 - abHover) + hovG * abHover);
      var sb = Math.round(restB * (1 - abHover) + hovB * abHover);
      var alpha = (isPaper ? 0.40 : 0.46) * (1 + abHover * 0.22) * outerRamp * abyssFade;

      ctx.strokeStyle = 'rgba(' + sr + ',' + sg + ',' + sb + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.88;
      ctx.stroke();
    }
    ctx.restore();
  }
  if (abCtx) drawAboutHeroExtrude(0);

  // Single rAF-coalesced resize handler for all active canvases
  var resizeQueued = false;
  window.addEventListener('resize', function () {
    if (resizeQueued) return;
    resizeQueued = true;
    window.requestAnimationFrame(function () {
      resizeQueued = false;
      resizeSculpture();
      resizeFooterSculpture();
      resizeCaseHero();
      resizeAboutHero();
      resizeHoverPlate();
      repaintAllCanvases();
    });
  }, { passive: true });

  // Delayed homepage scroll toast (shows after 900ms if still at top; interruptible smooth scroll on click)
  var scrollToast = document.getElementById('scroll-toast');
  if (scrollToast) {
    var toastDismissed = false;
    var toastTimer = window.setTimeout(function () {
      if (!toastDismissed && window.scrollY < 48) {
        scrollToast.classList.add('is-visible');
      }
    }, 900);
    var onToastScroll = function () {
      if (window.scrollY >= 48) dismissToast();
    };
    var dismissToast = function () {
      if (toastDismissed) return;
      toastDismissed = true;
      window.clearTimeout(toastTimer);
      window.removeEventListener('scroll', onToastScroll);
      scrollToast.classList.remove('is-visible');
    };
    window.addEventListener('scroll', onToastScroll, { passive: true });
    scrollToast.addEventListener('click', function (e) {
      var target = document.getElementById('approach');
      if (!target) return;
      e.preventDefault();
      dismissToast();
      var startY = window.scrollY;
      var targetY = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 64);
      if (reduced) {
        window.scrollTo(0, targetY);
        return;
      }
      var cancelled = false;
      var cancelScroll = function () { cancelled = true; };
      window.addEventListener('wheel', cancelScroll, { passive: true, once: true });
      window.addEventListener('touchstart', cancelScroll, { passive: true, once: true });
      var duration = 760;
      var startTime = performance.now();
      var step = function (now) {
        if (cancelled) return;
        var elapsed = Math.min(1, (now - startTime) / duration);
        var eased = 1 - Math.pow(1 - elapsed, 3);
        window.scrollTo(0, startY + (targetY - startY) * eased);
        if (elapsed < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    });
  }

  // Track viewport visibility per canvas so offscreen canvases & hidden tabs use 0% CPU
  var vis = { sculpt: !!sculptCanvas, footer: !!ftCanvas, caseHero: !!caseCanvas, about: !!abCanvas };
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var el = entries[i].target;
        var on = entries[i].isIntersecting;
        if (el === sculptCanvas) vis.sculpt = on;
        else if (el === ftCanvas) vis.footer = on;
        else if (el === caseCanvas) vis.caseHero = on;
        else if (el === abCanvas) vis.about = on;
      }
    }, { rootMargin: '150px 0px' });
    if (sculptCanvas) io.observe(sculptCanvas);
    if (ftCanvas) io.observe(ftCanvas);
    if (caseCanvas) io.observe(caseCanvas);
    if (abCanvas) io.observe(abCanvas);
  }

  if (!reduced) {
    if (heroStage) {
      heroStage.addEventListener('pointermove', function (e) {
        var rect = heroStage.getBoundingClientRect();
        targetPtrX = e.clientX - rect.left;
        targetPtrY = e.clientY - rect.top;
        if (ptrActive < 0.01) {
          smoothPtrX = targetPtrX;
          smoothPtrY = targetPtrY;
        }
        ptrTargetActive = 1;
      }, { passive: true });
      heroStage.addEventListener('pointerleave', function () {
        ptrTargetActive = 0;
      }, { passive: true });
    }

    var rafId = 0;
    var tick = function () {
      rafId = 0;
      if (document.hidden) return;

      phase += 0.0055;
      ptrActive += (ptrTargetActive - ptrActive) * 0.05;
      chPtrActive += (chPtrTarget - chPtrActive) * 0.06;
      smoothPtrX += (targetPtrX - smoothPtrX) * 0.08;
      smoothPtrY += (targetPtrY - smoothPtrY) * 0.08;
      chSmoothX += (chPtrX - chSmoothX) * 0.08;
      chSmoothY += (chPtrY - chSmoothY) * 0.08;
      abHover += (abHoverTarget - abHover) * 0.06;
      abSmoothNx += (abNx - abSmoothNx) * 0.08;
      abSmoothNy += (abNy - abSmoothNy) * 0.08;

      if (sculptCtx && vis.sculpt) drawSculpture(phase);
      if (ftCtx && vis.footer) drawFooterSculpture(phase);
      if (caseCtx && vis.caseHero) drawCaseHero(phase);
      if (abCtx && vis.about) drawAboutHeroExtrude(phase);

      if (plateVisible && hoverPlate) {
        px += (tx - px) * 0.14;
        py += (ty - py) * 0.14;
        hoverPlate.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
        drawHoverPlate(phase);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden && !rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    });

    rafId = window.requestAnimationFrame(tick);
  }
})();
