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

  // Right-size DPR & backing-store pixels (1.5x / 2.0MP desktop, 1.25x / 0.85MP mobile); skip reallocation when unchanged
  function fitCanvas(canvas, w, h, maxPixels) {
    var isCompact = window.innerWidth < 768;
    var limit = maxPixels || (isCompact ? 850000 : 2000000);
    var maxDpr = isCompact ? 1.25 : 1.5;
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

  // Reusable scratch buffers to avoid per-frame GC allocations
  var sculptBufX = new Float32Array(120);
  var sculptBufY = new Float32Array(120);
  var ftBufX = new Float32Array(104);
  var ftBufY = new Float32Array(104);
  var caseBufX = new Float32Array(120);
  var caseBufY = new Float32Array(120);
  var vinylBufX = new Float32Array(48);
  var vinylBufY = new Float32Array(48);

  // 1. Theme toggle (persisted across all pages, tabs & reloads)
  var btn = document.getElementById('theme-toggle');
  var repaintAllCanvases = function () {
    if (typeof drawSculpture === 'function') drawSculpture(phase);
    if (typeof drawFooterSculpture === 'function') drawFooterSculpture(phase);
    if (typeof drawCaseHero === 'function') drawCaseHero(phase);
    if (typeof drawAboutHeroExtrude === 'function') drawAboutHeroExtrude(phase);
    if (typeof drawHoverPlate === 'function') drawHoverPlate(phase);
  };
  var themeColorMeta = document.querySelector('meta[name="theme-color"]');
  var onArchThemeSync = null;
  var applyTheme = function (theme) {
    isPaperTheme = theme === 'paper';
    if (isPaperTheme) {
      document.documentElement.setAttribute('data-theme', 'paper');
      if (btn) btn.setAttribute('aria-pressed', 'true');
      if (themeColorMeta) themeColorMeta.setAttribute('content', '#eae8e1');
    } else {
      document.documentElement.removeAttribute('data-theme');
      if (btn) btn.setAttribute('aria-pressed', 'false');
      if (themeColorMeta) themeColorMeta.setAttribute('content', '#0c0d0f');
    }
    if (typeof onArchThemeSync === 'function') {
      onArchThemeSync(isPaperTheme ? 'paper' : 'ink');
    }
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
  applyTheme(resolveTheme(savedTheme));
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

  // 3b. Homepage section scroll-spy: underline Work / Writing only when scrolled into each section
  var workSectionEl = document.getElementById('work');
  var writingSectionEl = document.getElementById('writing');
  var navWorkLink = document.querySelector('.mast-nav a[href="#work"]');
  var navWritingLink = document.querySelector('.mast-nav a[href="#writing"]');
  if (workSectionEl && writingSectionEl && navWorkLink && navWritingLink) {
    var activeHomeSection = null;
    var navSpyRaf = 0;
    var syncHomeNavSpy = function () {
      navSpyRaf = 0;
      var triggerY = window.innerHeight * 0.35;
      var workTop = workSectionEl.getBoundingClientRect().top;
      var writingTop = writingSectionEl.getBoundingClientRect().top;
      var atBottom = (window.scrollY + window.innerHeight) >= (document.documentElement.scrollHeight - 24);
      var next = null;
      if (atBottom || writingTop <= triggerY) {
        next = 'writing';
      } else if (workTop <= triggerY) {
        next = 'work';
      }
      if (next === activeHomeSection) return;
      activeHomeSection = next;
      if (next === 'work') {
        navWorkLink.setAttribute('aria-current', 'location');
        navWritingLink.removeAttribute('aria-current');
      } else if (next === 'writing') {
        navWritingLink.setAttribute('aria-current', 'location');
        navWorkLink.removeAttribute('aria-current');
      } else {
        navWorkLink.removeAttribute('aria-current');
        navWritingLink.removeAttribute('aria-current');
      }
    };
    var scheduleHomeNavSpy = function () {
      if (!navSpyRaf) navSpyRaf = requestAnimationFrame(syncHomeNavSpy);
    };
    syncHomeNavSpy();
    window.addEventListener('scroll', scheduleHomeNavSpy, { passive: true });
    window.addEventListener('resize', scheduleHomeNavSpy, { passive: true });
  }

  // 4. Click-to-scroll lock for tall media specimens so page scrolling is never hijacked
  var scrollPlates = document.querySelectorAll('.editorial-scroll-plate');
  if (scrollPlates.length) {
    var deactivatePlate = function (plate) {
      if (!plate.classList.contains('is-interactive')) return;
      plate.classList.remove('is-interactive');
      var cue = plate.querySelector('.editorial-scroll-cue');
      if (cue) cue.textContent = 'Click to scroll ↓';
    };
    var activatePlate = function (plate) {
      scrollPlates.forEach(function (other) {
        if (other !== plate) deactivatePlate(other);
      });
      plate.classList.add('is-interactive');
      var cue = plate.querySelector('.editorial-scroll-cue');
      if (cue) cue.textContent = 'Scroll active ↓';
    };
    scrollPlates.forEach(function (plate) {
      var vp = plate.querySelector('.editorial-scroll-viewport');
      plate.addEventListener('click', function () {
        if (!plate.classList.contains('is-interactive')) {
          activatePlate(plate);
        }
      });
      plate.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'mouse') deactivatePlate(plate);
      });
      if (vp) {
        vp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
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

  // 5. Hero: 3D receding extruded topographic sculpture behind #hero-h1
  var heroStage = document.getElementById('hero-stage');
  var heroH1 = document.getElementById('hero-h1');
  var sculptCanvas = document.getElementById('hero-sculpture');
  var sculptCtx = sculptCanvas ? sculptCanvas.getContext('2d') : null;
  var scW = 0, scH = 0, scDpr = 1;
  var h1CenterX = 0.44, h1CenterY = 0.46;
  var targetPtrX = 0, targetPtrY = 0, smoothPtrX = 0, smoothPtrY = 0;
  var ptrActive = 0, ptrTargetActive = 0;

  function resizeSculpture() {
    if (!sculptCanvas) return;
    var rect = sculptCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    scW = rect.width;
    scH = rect.height;
    scDpr = fitCanvas(sculptCanvas, scW, scH);
    if (heroH1) {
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

    var isCompact = scW < 768;
    var slices = isCompact ? 36 : 52;
    var ptsCount = isCompact ? 68 : 88;
    var trig = getTrigTable(ptsCount);
    var baseRadius = Math.max(scW * 0.48, scH * 0.68);
    var magR = Math.min(scW, scH) * 0.3;
    var invMagR = 1 / magR;
    var invMagR2 = 1 / (magR * magR);
    var ptrCull = magR * 2.8;
    var hasPtr = ptrActive > 0.003;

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

      var phi3 = localT * 0.65;
      var cosP3 = Math.cos(phi3);
      var sinP3 = Math.sin(phi3);
      var phi5 = localT * 0.5;
      var cosP5 = Math.cos(phi5);
      var sinP5 = Math.sin(phi5);
      var baseRx = baseRadius * scale * 1.18;
      var baseRy = baseRadius * scale * 0.84;
      var depthPtr = 56 * ptrActive * (1 - d * 0.45);

      for (var i = 0; i < ptsCount; i++) {
        var theta = trig.theta[i];
        var d1 = angDiff(theta, cove1) * 2.2727;
        var d2 = angDiff(theta, cove2) * 2.6316;
        var d3 = angDiff(theta, cove3) * 2.5;
        var d4 = angDiff(theta, cove4) * 2.381;
        var dr = angDiff(theta, ridge) * 2.0833;

        var rMod =
          1.0
          - 0.34 * fastGauss(d1)
          - 0.24 * fastGauss(d2)
          - 0.2 * fastGauss(d3)
          - 0.22 * fastGauss(d4)
          + 0.15 * fastGauss(dr)
          + 0.042 * (trig.sin3[i] * cosP3 + trig.cos3[i] * sinP3)
          + 0.022 * (trig.cos5[i] * cosP5 + trig.sin5[i] * sinP5);

        var lx = trig.cos[i] * baseRx * rMod;
        var ly = trig.sin[i] * baseRy * rMod;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (hasPtr) {
          var dx = px - smoothPtrX;
          var dy = py - smoothPtrY;
          if (dx > -ptrCull && dx < ptrCull && dy > -ptrCull && dy < ptrCull) {
            var w = fastGauss(Math.sqrt((dx * dx + dy * dy) * invMagR2));
            var swell = w * depthPtr;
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
        var next = (j + 1) % ptsCount;
        ctx.quadraticCurveTo(ptsX[j], ptsY[j], (ptsX[j] + ptsX[next]) * 0.5, (ptsY[j] + ptsY[next]) * 0.5);
      }
      ctx.closePath();

      var doFill = (s % 3 === 0) || (s === slices - 1);
      var depthBell = Math.sin(d * Math.PI * 0.92 + 0.1) * Math.pow(1 - d * 0.72, 0.9);
      if (isPaper) {
        if (doFill) ctx.fillStyle = 'rgba(234, 232, 225, 0.21)';
        var pAlpha = 0.05 + 0.31 * depthBell;
        var pr = Math.round(58 + 75 * d);
        var pg = Math.round(42 - 9 * d);
        var pb = Math.round(50 + 32 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        if (doFill) ctx.fillStyle = 'rgba(12, 13, 15, 0.23)';
        var dAlpha = 0.045 + 0.36 * depthBell;
        var rCol = Math.round(202 - 6 * d);
        var gCol = Math.round(142 - 65 * d);
        var bCol = Math.round(168 - 33 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }

      ctx.lineWidth = 0.94 - d * 0.26;
      if (doFill) ctx.fill();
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

  // 6. Footer full-width extruded contour texture centered inside the vinyl colophon
  var ftCanvas = document.getElementById('footer-sculpture');
  var ftCtx = ftCanvas ? ftCanvas.getContext('2d') : null;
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
  var ftCenterX = 0, ftCenterY = 0;
  function resizeFooterSculpture() {
    if (!ftCanvas) return;
    var r = ftCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    ftW = r.width;
    ftH = r.height;
    ftDpr = fitCanvas(ftCanvas, ftW, ftH);
    ftCenterX = ftW * 0.5;
    ftCenterY = ftH * 0.92;
    vinylSize = 0;
    if (vinylEl) {
      var vr = vinylEl.getBoundingClientRect();
      if (vr.width > 0 && vr.height > 0) {
        vinylSize = vr.width;
        ftCenterX = (vr.left - r.left) + vr.width * 0.5;
        ftCenterY = (vr.top - r.top) + vr.height * 0.5;
      }
    }
  }
  if (ftCanvas) {
    resizeFooterSculpture();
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

    var isCompact = ftW < 768;
    var slices = isCompact ? 28 : 38;
    var ptsCount = isCompact ? 64 : 80;
    var ftTrig = getTrigTable(ptsCount);
    var baseR = Math.max(ftW * 0.46, 540);
    var frontX = ftCenterX;
    var frontY = ftCenterY;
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

      // Silky Hero-matched falloff: dissolves smoothly to 0.000 toward the center of the vinyl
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
  drawFooterSculpture(0);

  // 7. Dynamic case study hero line illustration (#case-hero-canvas)
  var caseStage = document.getElementById('case-stage');
  var caseCanvas = document.getElementById('case-hero-canvas');
  var caseCtx = caseCanvas ? caseCanvas.getContext('2d') : null;
  var caseSlug = caseCanvas ? (caseCanvas.getAttribute('data-case') || 'spotify') : '';
  var chW = 0, chH = 0, chDpr = 1;
  var chPtrX = 0, chPtrY = 0, chSmoothX = 0, chSmoothY = 0, chPtrActive = 0, chPtrTarget = 0;

  var casePalettes = {
    'netflix-hawkins': { dark: [229, 9, 20], light: [192, 16, 26] },
    'spotify': { dark: [29, 185, 84], light: [18, 138, 61] },
    'square': { dark: [0, 106, 255], light: [0, 82, 204] },
    'amplify': { dark: [243, 115, 33], light: [198, 86, 16] }
  };

  function resizeCaseHero() {
    if (!caseCanvas) return;
    var r = caseCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    chW = r.width;
    chH = r.height;
    chDpr = fitCanvas(caseCanvas, chW, chH);
  }
  if (caseCanvas) {
    resizeCaseHero();
    if (caseStage) {
      caseStage.addEventListener('pointermove', function (e) {
        if (reduced) return;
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

  function drawCaseHero(p) {
    var isCompact = chW < 768;
    renderExtrudedContour(caseCtx, chW, chH, chDpr, caseSlug, p, chPtrActive, chSmoothX, chSmoothY, isCompact ? 38 : 54, isCompact ? 68 : 88);
  }
  drawCaseHero(0);

  // 8. Floating preview plate for Selected Work
  var posterList = document.getElementById('poster-list');
  var hoverPlate = document.getElementById('hover-plate');
  var plateCanvas = document.getElementById('hover-plate-canvas');
  var plateCtx = plateCanvas ? plateCanvas.getContext('2d') : null;
  var plateGlyphs = hoverPlate ? hoverPlate.querySelectorAll('.hover-plate-glyph') : [];
  var hoverLabel = document.getElementById('hover-plate-label');
  var hoverAction = document.getElementById('hover-plate-action');
  var plateVisible = false;
  var activePlateCase = 'spotify';
  var plW = 420, plH = 289, plDpr = 1;
  var plateX = -999, plateY = -999, plateTX = -999, plateTY = -999;

  function resizeHoverPlate() {
    if (!plateCanvas) return;
    var r = plateCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    plW = r.width;
    plH = r.height;
    plDpr = fitCanvas(plateCanvas, plW, plH);
  }

  function drawHoverPlate(p) {
    if (!plateCtx || !plateVisible) return;
    if (!plateCanvas.width || !plateCanvas.height) resizeHoverPlate();
    renderExtrudedContour(plateCtx, plW, plH, plDpr, activePlateCase, p, 0, 0, 0, 36, 72, 1.48, 0.86);
  }

  if (posterList && hoverPlate && hoverLabel) {
    resizeHoverPlate();
    var posterItems = posterList.querySelectorAll('.poster-item');
    posterItems.forEach(function (item) {
      var row = item.querySelector('.poster-row');
      var logoEl = item.querySelector('.poster-logo');
      if (!row) return;
      var cachedLogoRight = 0;
      var computePlatePos = function (e) {
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var plateW = Math.min(440, Math.max(320, vw * 0.25));
        var plateH = plateW * (11 / 16);
        var logoRight = cachedLogoRight || (logoEl ? logoEl.getBoundingClientRect().right : vw * 0.44);
        var minX = Math.max(vw * 0.50, logoRight + 56);
        var maxX = Math.max(minX, vw - plateW - 48);
        var nx = e && typeof e.clientX === 'number' ? Math.max(0, Math.min(1, e.clientX / vw)) : 0.35;
        plateTX = minX + nx * (maxX - minX);
        var rawY = e && typeof e.clientY === 'number'
          ? e.clientY - plateH * 0.5
          : (function () { var rect = row.getBoundingClientRect(); return rect.top + rect.height * 0.5 - plateH * 0.5; })();
        plateTY = Math.max(76, Math.min(vh - plateH - 28, rawY));
        if (reduced && plateVisible) {
          plateX = plateTX;
          plateY = plateTY;
          hoverPlate.style.transform = 'translate3d(' + plateX.toFixed(1) + 'px,' + plateY.toFixed(1) + 'px,0)';
        }
      };
      var enter = function (e) {
        if (e && e.pointerType && e.pointerType !== 'mouse') return;
        cachedLogoRight = logoEl ? logoEl.getBoundingClientRect().right : 0;
        posterList.classList.add('has-hover');
        posterItems.forEach(function (el) { el.classList.remove('is-hovered'); });
        item.classList.add('is-hovered');
        var brand = row.getAttribute('data-brand') || 'spotify';
        activePlateCase = row.getAttribute('data-plate-case') || 'spotify';
        hoverPlate.setAttribute('data-brand', brand);
        for (var g = 0; g < plateGlyphs.length; g++) {
          var hideGlyph = plateGlyphs[g].getAttribute('data-brand') !== brand;
          if (hideGlyph) plateGlyphs[g].setAttribute('hidden', '');
          else plateGlyphs[g].removeAttribute('hidden');
        }
        hoverLabel.textContent = row.getAttribute('data-plate-label');
        if (hoverAction) {
          hoverAction.textContent = row.getAttribute('data-plate-action') || 'Inspect →';
        }
        computePlatePos(e);
        if (!plateVisible) {
          plateX = plateTX;
          plateY = plateTY;
        }
        plateVisible = true;
        hoverPlate.classList.add('is-visible');
        hoverPlate.style.transform = 'translate3d(' + plateX.toFixed(1) + 'px,' + plateY.toFixed(1) + 'px,0)';
        drawHoverPlate(phase);
        if (typeof ensureLoop === 'function') ensureLoop();
      };
      row.addEventListener('pointerenter', enter);
      row.addEventListener('focus', function () {
        if (row.matches && row.matches(':focus-visible')) enter(null);
      });
      row.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        computePlatePos(e);
      }, { passive: true });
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

  // 9. Unified animation loop (pauses when offscreen or tab hidden)
  // About Hero — Extruded 3D Swiss Geometric-to-Circle Sculpture (abyss fade + playful hover bloom)
  var abCanvas = document.getElementById('about-hero-extrude');
  var abStage = document.getElementById('about-hero-stage');
  var abCtx = abCanvas ? abCanvas.getContext('2d') : null;
  var abW = 0, abH = 0, abDpr = 1;
  var abHover = 0, abHoverTarget = 0;
  var abPtrX = 0, abPtrY = 0, abSmoothX = 0, abSmoothY = 0;

  function resizeAboutHero() {
    if (!abCanvas) return;
    var r = abCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    abW = r.width;
    abH = r.height;
    abDpr = fitCanvas(abCanvas, abW, abH);
  }
  if (abCanvas) {
    resizeAboutHero();
    if (abStage) {
      abStage.addEventListener('pointermove', function (e) {
        if (reduced) return;
        var r = abCanvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        abPtrX = e.clientX - r.left;
        abPtrY = e.clientY - r.top;
        if (abHover < 0.01) {
          abSmoothX = abPtrX;
          abSmoothY = abPtrY;
        }
        abHoverTarget = 1;
      }, { passive: true });
      abStage.addEventListener('pointerleave', function () {
        abHoverTarget = 0;
      }, { passive: true });
    }
  }

  var abBufX = new Float64Array(120);
  var abBufY = new Float64Array(120);

  function drawAboutHeroExtrude(p) {
    if (!abCtx || !abW || !abH) return;
    var ctx = abCtx;
    var isPaper = isPaperTheme;

    ctx.save();
    ctx.setTransform(abDpr, 0, 0, abDpr, 0, 0);
    ctx.clearRect(0, 0, abW, abH);

    var isCompact = abW < 768;
    var slices = isCompact ? 36 : 52;
    var ptsCount = isCompact ? 68 : 88;
    var baseRadius = Math.max(abW * 0.50, abH * 0.72);
    var magR = Math.min(abW, abH) * 0.3;
    var invMagR = 1 / magR;
    var invMagR2 = 1 / (magR * magR);
    var ptrCull = magR * 2.8;
    var hasPtr = abHover > 0.003;

    var frontX = abW * 0.34;
    var frontY = abH * 0.52;
    var rearX = abW * 0.40;
    var rearY = abH * 0.48;

    var ptsX = abBufX;
    var ptsY = abBufY;
    var trig = getTrigTable(ptsCount);

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1);
      var scale = 1.36 / (1 + d * 2.75);
      var perspPos = 1 - (1 / (1 + d * 1.9));
      var cx = frontX + (rearX - frontX) * perspPos;
      var cy = frontY + (rearY - frontY) * perspPos;

      var localT = p - d * 1.85;
      var tilt = 0.52 - d * 1.02 + Math.sin(p * 0.28) * 0.045;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      var cove1 = -1.45 + Math.sin(localT * 0.40) * 0.11;
      var cove2 = 0.35 + Math.cos(localT * 0.36) * 0.11;
      var cove3 = 2.42 + Math.sin(localT * 0.44 + 0.7) * 0.10;
      var crest1 = -0.52 + Math.cos(localT * 0.34) * 0.09;
      var crest2 = 1.48 + Math.sin(localT * 0.32 + 0.4) * 0.09;

      var aPhi2 = localT * 0.55;
      var cosA2 = Math.cos(aPhi2);
      var sinA2 = Math.sin(aPhi2);
      var aPhi4 = localT * 0.48;
      var cosA4 = Math.cos(aPhi4);
      var sinA4 = Math.sin(aPhi4);
      var baseRx = baseRadius * scale * 0.94;
      var baseRy = baseRadius * scale * 1.22;
      var depthPtr = 56 * abHover * (1 - d * 0.45);

      for (var i = 0; i < ptsCount; i++) {
        var theta = trig.theta[i];
        var d1 = angDiff(theta, cove1) * 2.1739;
        var d2 = angDiff(theta, cove2) * 2.381;
        var d3 = angDiff(theta, cove3) * 2.0833;
        var r1 = angDiff(theta, crest1) * 2.2727;
        var r2 = angDiff(theta, crest2) * 2.1739;

        var rMod =
          1.0
          - 0.34 * fastGauss(d1)
          - 0.28 * fastGauss(d2)
          - 0.24 * fastGauss(d3)
          + 0.20 * fastGauss(r1)
          + 0.16 * fastGauss(r2)
          + 0.038 * (trig.sin2[i] * cosA2 - trig.cos2[i] * sinA2)
          + 0.024 * (trig.cos4[i] * cosA4 - trig.sin4[i] * sinA4);

        var lx = trig.cos[i] * baseRx * rMod;
        var ly = trig.sin[i] * baseRy * rMod;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (hasPtr) {
          var dx = px - abSmoothX;
          var dy = py - abSmoothY;
          if (dx > -ptrCull && dx < ptrCull && dy > -ptrCull && dy < ptrCull) {
            var w = fastGauss(Math.sqrt((dx * dx + dy * dy) * invMagR2));
            var swell = w * depthPtr;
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
        var nj = (j + 1) % ptsCount;
        ctx.quadraticCurveTo(ptsX[j], ptsY[j], (ptsX[j] + ptsX[nj]) * 0.5, (ptsY[j] + ptsY[nj]) * 0.5);
      }
      ctx.closePath();

      var doFill = (s % 3 === 0) || (s === slices - 1);
      var depthBell = Math.sin(d * Math.PI * 0.92 + 0.1) * Math.pow(1 - d * 0.72, 0.9);
      if (isPaper) {
        if (doFill) ctx.fillStyle = 'rgba(234, 232, 225, 0.21)';
        var pAlpha = 0.05 + 0.31 * depthBell;
        var pr = Math.round(58 + 75 * d);
        var pg = Math.round(42 - 9 * d);
        var pb = Math.round(50 + 32 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        if (doFill) ctx.fillStyle = 'rgba(12, 13, 15, 0.23)';
        var dAlpha = 0.045 + 0.36 * depthBell;
        var rCol = Math.round(202 - 6 * d);
        var gCol = Math.round(142 - 65 * d);
        var bCol = Math.round(168 - 33 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }

      ctx.lineWidth = 0.94 - d * 0.26;
      if (doFill) ctx.fill();
      ctx.stroke();
    }

    // Matching core atmospheric glow at the vanishing focal center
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
    ctx.fillRect(0, 0, abW, abH);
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
      var navOffset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      var startY = window.scrollY;
      var targetY = Math.max(0, target.getBoundingClientRect().top + window.scrollY - navOffset);
      // Move focus to the destination so keyboard and screen reader users land where the page scrolled
      var settle = function () {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        if (history.replaceState) history.replaceState(null, '', '#approach');
      };
      if (reduced) {
        window.scrollTo(0, targetY);
        settle();
        return;
      }
      var cancelled = false;
      var cancelEvents = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
      var cancelScroll = function () { cancelled = true; cleanup(); };
      var cleanup = function () {
        cancelEvents.forEach(function (type) { window.removeEventListener(type, cancelScroll); });
      };
      cancelEvents.forEach(function (type) { window.addEventListener(type, cancelScroll, { passive: true }); });
      var duration = 760;
      var startTime = performance.now();
      var step = function (now) {
        if (cancelled) return;
        var elapsed = Math.min(1, (now - startTime) / duration);
        var eased = 1 - Math.pow(1 - elapsed, 3);
        window.scrollTo(0, startY + (targetY - startY) * eased);
        if (elapsed < 1) {
          window.requestAnimationFrame(step);
        } else {
          cleanup();
          settle();
        }
      };
      window.requestAnimationFrame(step);
    });
  }

  // Track viewport visibility, window focus & modal pause while keeping ambient contour flow continuous
  var vis = { sculpt: !!sculptCanvas, footer: !!ftCanvas, caseHero: !!caseCanvas, about: !!abCanvas };
  var rafId = 0;
  var lastFrameTime = 0;
  var windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
  var archModalOpen = false;

  function hasActiveCanvas() {
    if (archModalOpen || !windowFocused) return false;
    return !!((sculptCtx && vis.sculpt) || (ftCtx && vis.footer) || (caseCtx && vis.caseHero) || (abCtx && vis.about) || (plateVisible && hoverPlate));
  }

  function ensureLoop() {
    if (reduced || document.hidden || rafId || !hasActiveCanvas()) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function wakeCanvasLoop() {
    if (!windowFocused) windowFocused = true;
    if (!rafId) ensureLoop();
  }

  ['pointermove', 'pointerdown', 'wheel', 'scroll', 'touchstart', 'keydown'].forEach(function (evName) {
    window.addEventListener(evName, wakeCanvasLoop, { passive: true });
  });

  window.addEventListener('blur', function () {
    windowFocused = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrameTime = 0;
    }
  });

  window.addEventListener('focus', function () {
    windowFocused = true;
    wakeCanvasLoop();
  });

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
      ensureLoop();
    }, { rootMargin: '120px 0px' });
    if (sculptCanvas) io.observe(sculptCanvas);
    if (ftCanvas) io.observe(ftCanvas);
    if (caseCanvas) io.observe(caseCanvas);
    if (abCanvas) io.observe(abCanvas);
  }

  if (heroStage && sculptCanvas) {
    heroStage.addEventListener('pointermove', function (e) {
      if (reduced) return;
      var rect = sculptCanvas.getBoundingClientRect();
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

  var tick = function (now) {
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
    ptrActive += (ptrTargetActive - ptrActive) * lerpFactor(0.05, dtFrames);
    chPtrActive += (chPtrTarget - chPtrActive) * lerpFactor(0.06, dtFrames);
    var k8 = lerpFactor(0.08, dtFrames);
    smoothPtrX += (targetPtrX - smoothPtrX) * k8;
    smoothPtrY += (targetPtrY - smoothPtrY) * k8;
    chSmoothX += (chPtrX - chSmoothX) * k8;
    chSmoothY += (chPtrY - chSmoothY) * k8;
    abHover += (abHoverTarget - abHover) * lerpFactor(0.05, dtFrames);
    abSmoothX += (abPtrX - abSmoothX) * k8;
    abSmoothY += (abPtrY - abSmoothY) * k8;

    if (sculptCtx && vis.sculpt) drawSculpture(phase);
    if (ftCtx && vis.footer) drawFooterSculpture(phase);
    if (caseCtx && vis.caseHero) drawCaseHero(phase);
    if (abCtx && vis.about) drawAboutHeroExtrude(phase);

    if (plateVisible && hoverPlate) {
      var k14 = lerpFactor(0.14, dtFrames);
      if (Math.abs(plateTX - plateX) >= 0.1 || Math.abs(plateTY - plateY) >= 0.1) {
        plateX += (plateTX - plateX) * k14;
        plateY += (plateTY - plateY) * k14;
        hoverPlate.style.transform = 'translate3d(' + plateX.toFixed(1) + 'px,' + plateY.toFixed(1) + 'px,0)';
      }
      drawHoverPlate(phase);
    }
    rafId = window.requestAnimationFrame(tick);
  };

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      lastFrameTime = 0;
    } else if (!document.hidden) {
      ensureLoop();
    }
  });

  if (reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', function (e) {
      reduced = e.matches;
      if (reduced && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        lastFrameTime = 0;
        repaintAllCanvases();
      } else if (!reduced) {
        ensureLoop();
      }
    });
  }

  // 5. About hero skull easter egg (flashy chromatic sparkle barf on click)
  var skullBtn = document.getElementById('hero-skull-btn');
  var skullBurst = document.getElementById('hero-skull-burst');
  if (skullBtn && skullBurst) {
    var barfColors = [
      'var(--accent-rose)',
      'var(--accent-plum)',
      'var(--accent-brass)',
      'var(--accent-slate)',
      'var(--brand-spotify)'
    ];
    var barfShapes = [
      '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1 Q13 11 23 12 Q13 13 12 23 Q11 13 1 12 Q11 11 12 1 Z"/></svg>',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12,2 22,12 12,22 2,12"/></svg>',
      '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="5"/></svg>',
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 5 L19 19 M19 5 L5 19"/></svg>'
    ];
    var barfTimer = 0;
    skullBtn.addEventListener('click', function () {
      skullBtn.classList.remove('is-barfing');
      void skullBtn.offsetWidth;
      skullBtn.classList.add('is-barfing');
      window.clearTimeout(barfTimer);
      barfTimer = window.setTimeout(function () {
        skullBtn.classList.remove('is-barfing');
      }, 1150);

      if (reduced) return;
      for (var i = 0; i < 20; i++) {
        var bit = document.createElement('span');
        bit.className = 'skull-barf-bit';
        var spread = (Math.random() - 0.5) * 190;
        var drop = 115 + Math.random() * 145;
        var size = 9 + Math.random() * 14;
        var dur = 0.78 + Math.random() * 0.52;
        var delay = Math.random() * 0.22;
        bit.style.setProperty('--bit-size', size.toFixed(1) + 'px');
        bit.style.setProperty('--bit-color', barfColors[i % barfColors.length]);
        bit.style.setProperty('--bit-dur', dur.toFixed(2) + 's');
        bit.style.setProperty('--bit-delay', delay.toFixed(2) + 's');
        bit.style.setProperty('--bx1', (spread * 0.35).toFixed(1) + 'px');
        bit.style.setProperty('--by1', (16 + Math.random() * 24).toFixed(1) + 'px');
        bit.style.setProperty('--bx2', spread.toFixed(1) + 'px');
        bit.style.setProperty('--by2', drop.toFixed(1) + 'px');
        bit.style.setProperty('--brot1', ((Math.random() - 0.5) * 140).toFixed(0) + 'deg');
        bit.style.setProperty('--brot2', ((Math.random() - 0.5) * 420).toFixed(0) + 'deg');
        bit.innerHTML = barfShapes[i % barfShapes.length];
        skullBurst.appendChild(bit);
        (function (el, ttl) {
          window.setTimeout(function () {
            if (el.parentNode) el.parentNode.removeChild(el);
          }, ttl);
        })(bit, Math.round((dur + delay + 0.1) * 1000));
      }
    });
  }

  // 6. Interactive Square WYSIWYG / In-Page Editor Concept Switcher
  var sqEditors = document.querySelectorAll('[data-sq-editor]');
  sqEditors.forEach(function (root) {
    var tabs = root.querySelectorAll('[data-ed-tab]');
    var panels = root.querySelectorAll('[data-ed-panel]');

    function selectTab(id) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-ed-tab') === id;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      panels.forEach(function (p) {
        var on = p.getAttribute('data-ed-panel') === id;
        p.classList.toggle('is-active', on);
        if (on) p.removeAttribute('hidden');
        else p.setAttribute('hidden', '');
      });
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        selectTab(tab.getAttribute('data-ed-tab'));
      });
    });

    root.querySelectorAll('[data-ed-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var panel = btn.closest('[data-ed-panel]');
        if (!panel) return;
        var open = panel.classList.toggle('is-open');
        var id = panel.getAttribute('data-ed-panel');
        if (id === '2' || id === '3') {
          btn.textContent = open ? '×' : '+';
        }
      });
    });

    root.querySelectorAll('[data-ed-panel]').forEach(function (panel) {
      var cards = Array.prototype.slice.call(panel.querySelectorAll('[data-ed-card]'));
      var progress = panel.querySelector('.sq-ed-tray-progress');
      function highlightCard(idx) {
        if (!cards.length) return;
        var safe = ((idx % cards.length) + cards.length) % cards.length;
        cards.forEach(function (c, i) { c.classList.toggle('is-selected', i === safe); });
        if (progress) {
          progress.style.transform = 'translateX(' + (safe * 100) + '%)';
        }
      }
      cards.forEach(function (c, i) {
        c.addEventListener('click', function () { highlightCard(i); });
      });
      panel.querySelectorAll('[data-ed-carousel]').forEach(function (dirBtn) {
        dirBtn.addEventListener('click', function () {
          var cur = cards.findIndex(function (c) { return c.classList.contains('is-selected'); });
          var delta = dirBtn.getAttribute('data-ed-carousel') === 'next' ? 1 : -1;
          highlightCard((cur < 0 ? 0 : cur) + delta);
        });
      });

      var thumbs = Array.prototype.slice.call(panel.querySelectorAll('[data-ed-thumb]'));
      var ghost = panel.querySelector('.sq-ed-drag-ghost');
      thumbs.forEach(function (th, i) {
        th.addEventListener('click', function () {
          thumbs.forEach(function (t, j) { t.classList.toggle('is-selected', j === i); });
          if (ghost) {
            ghost.style.transform = 'translateY(' + ((i - 1) * 52) + 'px)';
          }
        });
      });
    });
  });

  // 7. Homepage Easter Egg: Lazy-Mounted Architectural Inspection Chamber (0 DOM/CPU cost until opened)
  var csRoot = document.getElementById('architecture');
  if (csRoot) {
    var archDoor = document.getElementById('hero-arch-door');
    var archApi = null;

    function ensureArchChamber() {
      if (archApi) return archApi;
      if (csRoot.parentNode !== document.body) {
        document.body.appendChild(csRoot);
      }
      var tpl = document.getElementById('cs-modal-tpl');
      if (tpl && tpl.content) {
        csRoot.appendChild(tpl.content.cloneNode(true));
        tpl.parentNode.removeChild(tpl);
      }

      var SVG_NS = 'http://www.w3.org/2000/svg';
      var modalCard = csRoot.querySelector('.cs-modal-card');
      var chaptersScroll = document.getElementById('cs-chapters-scroll');
      var modalBody = csRoot.querySelector('.cs-modal-body');
      var csSvg = document.getElementById('cs-exploded-svg');
      var csLayers = csSvg ? Array.prototype.slice.call(csSvg.querySelectorAll('.cs-layer')) : [];
      var csConduits = csSvg ? Array.prototype.slice.call(csSvg.querySelectorAll('.cs-conduit')) : [];
      var explodeBtn = document.getElementById('cs-btn-explode');

    var csState = {
      isOpen: false,
      railCols: 3,
      vpMode: 'desktop',
      brand: 'plum',
      wavesOn: true,
      blurPx: 2.5,
      trippedGates: {}
    };

    // 3 spacious pass-through gate lanes on Layer 05, each governing 2 build checks
    var GATE_LANES = [
      { u: 0.30, gates: [1, 2] },
      { u: 0.50, gates: [3, 4] },
      { u: 0.70, gates: [5, 6] }
    ];

    var TARGET_FEATURED_GATES = {
      desktop: [1, 2],
      mobile: [4],
      essay: [3],
      llms: [6]
    };

    var gateSpecs = {
      1: 'Gate 01 closed: raw color literal detected in CSS · deploy blocked.',
      2: 'Gate 02 closed: WCAG 2.2 AA contrast pair below 4.5:1 · deploy blocked.',
      3: 'Gate 03 closed: SHA-256 mismatch on essay prose · deploy blocked.',
      4: 'Gate 04 closed: mobile condensation check failed · deploy blocked.',
      5: 'Gate 05 closed: route or punctuation check failed · deploy blocked.',
      6: 'Gate 06 closed: llms.txt index out of sync · deploy blocked.'
    };

    var csBrandData = {
      plum: {
        proj: 'Monograph',
        wordmark: 'Josh Mateo',
        arrow: '→',
        descHtml: 'Crafting the <em class="serif-em">architecture</em> behind the craft across Home, About, and Writing.'
      },
      netflix: {
        proj: 'Hawkins',
        wordmark: 'NETFLIX',
        arrow: 'NDA',
        descHtml: 'Architected the <em class="serif-em">Consumer Design System</em> across TV, Web, Android, iOS, and Email surfaces.'
      },
      spotify: {
        proj: 'Encore',
        wordmark: 'Spotify',
        arrow: '→',
        descHtml: 'Building a case for infrastructure that creates scalable cohesion between <em class="serif-em">brand</em> and <em class="serif-em">product</em>.'
      },
      square: {
        proj: 'Online Store',
        wordmark: 'Square',
        arrow: '→',
        descHtml: 'Extending a Square merchant\'s capabilities beyond <em class="serif-em">brick &amp; mortar</em>.'
      },
      amplify: {
        proj: 'Amplify Market',
        wordmark: 'Amplify.',
        arrow: '→',
        descHtml: 'Empowering a shared <em class="serif-em">learning platform</em> and content delivery system for teachers.'
      }
    };

    function getTrippedIds() {
      var list = [];
      for (var i = 1; i <= 6; i++) {
        if (csState.trippedGates[i]) list.push(i);
      }
      return list;
    }

    var CS_CY = { 1: 680, 2: 562, 3: 440, 4: 310, 5: 192, 6: 72 };

    function csIsoPt(u, v, cy, lift) {
      var l = lift || 0;
      return [164 + u * 172 + v * 172, cy - u * 50 + v * 50 - l];
    }

    function csEl(tag, attrs) {
      var el = document.createElementNS(SVG_NS, tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          el.setAttribute(k, String(attrs[k]));
        });
      }
      return el;
    }

    function csIsoPoly(u0, v0, u1, v1, cy, cls, lift) {
      var pts = [
        csIsoPt(u0, v0, cy, lift),
        csIsoPt(u1, v0, cy, lift),
        csIsoPt(u1, v1, cy, lift),
        csIsoPt(u0, v1, cy, lift)
      ].map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
      return csEl('polygon', { class: cls, points: pts });
    }

    function csIsoBlock(parent, u0, v0, u1, v1, cy, lift, depth, faceCls, bevLCls, bevRCls) {
      var pBL = csIsoPt(u0, v0, cy, lift);
      var pBT = csIsoPt(u1, v0, cy, lift);
      var pFR = csIsoPt(u1, v1, cy, lift);
      var pFB = csIsoPt(u0, v1, cy, lift);
      function fp(arr) { return arr.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
      if (depth > 0) {
        parent.appendChild(csEl('polygon', {
          class: bevLCls,
          points: fp([pBL, pFB, [pFB[0], pFB[1] + depth], [pBL[0], pBL[1] + depth]])
        }));
        parent.appendChild(csEl('polygon', {
          class: bevRCls,
          points: fp([pFB, pFR, [pFR[0], pFR[1] + depth], [pFB[0], pFB[1] + depth]])
        }));
      }
      parent.appendChild(csEl('polygon', {
        class: faceCls,
        points: fp([pBL, pBT, pFR, pFB])
      }));
    }

    function csIsoLine(u0, v0, u1, v1, cy, attrs) {
      var p0 = csIsoPt(u0, v0, cy, 0);
      var p1 = csIsoPt(u1, v1, cy, 0);
      var merged = {
        x1: p0[0].toFixed(1),
        y1: p0[1].toFixed(1),
        x2: p1[0].toFixed(1),
        y2: p1[1].toFixed(1)
      };
      if (attrs) {
        Object.keys(attrs).forEach(function (k) { merged[k] = attrs[k]; });
      }
      return csEl('line', merged);
    }

    function csIsoCurve(u0, v0, um, vm, u1, v1, cy, cls, lift) {
      var p0 = csIsoPt(u0, v0, cy, lift || 0);
      var pm = csIsoPt(um, vm, cy, lift || 0);
      var p1 = csIsoPt(u1, v1, cy, lift || 0);
      return csEl('path', {
        class: cls,
        d: 'M ' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) +
           ' Q ' + pm[0].toFixed(1) + ' ' + pm[1].toFixed(1) + ' ' +
           p1[0].toFixed(1) + ' ' + p1[1].toFixed(1)
      });
    }

    // Build persistent 3-lane x 5-stage conduit DOM nodes once so CSS animations never reset on state updates
    var CONDUIT_IDS = ['cs-conduit-1-2', 'cs-conduit-2-3', 'cs-conduit-3-4', 'cs-conduit-4-5', 'cs-conduit-5-6'];
    var conduitPool = [];
    (function buildConduitsOnce() {
      CONDUIT_IDS.forEach(function (cid, stageIdx) {
        var parent = document.getElementById(cid);
        var stageSlots = [];
        if (parent) {
          parent.innerHTML = '';
          for (var laneIdx = 0; laneIdx < 3; laneIdx++) {
            var delayStyle = 'animation-delay:' + (-2.1 + stageIdx * 0.36 + laneIdx * 0.14).toFixed(2) + 's';
            var wrap = csEl('g', {});
            var wire = csEl('path', { class: 'cs-conduit-wire' });
            var halo = csEl('path', { class: 'cs-conduit-halo', pathLength: '100', style: delayStyle });
            var beam = csEl('path', { class: 'cs-conduit-beam', pathLength: '100', style: delayStyle });
            wrap.appendChild(wire);
            wrap.appendChild(halo);
            wrap.appendChild(beam);
            parent.appendChild(wrap);
            stageSlots.push({ wrap: wrap, wire: wire, halo: halo, beam: beam });
          }
        }
        conduitPool.push(stageSlots);
      });
    })();

    function updateConduitSlot(stageIdx, laneIdx, x0, y0, x1, y1, extraCls) {
      var slot = conduitPool[stageIdx] && conduitPool[stageIdx][laneIdx];
      if (!slot) return;
      var midY = ((y0 + y1) * 0.5).toFixed(1);
      var d = 'M ' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
              ' C ' + x0.toFixed(1) + ' ' + midY + ', ' +
              x1.toFixed(1) + ' ' + midY + ', ' +
              x1.toFixed(1) + ' ' + y1.toFixed(1);
      slot.wire.setAttribute('d', d);
      slot.halo.setAttribute('d', d);
      slot.beam.setAttribute('d', d);
      slot.wrap.setAttribute('class', extraCls || '');
    }

    // Build 3 clickable pass-through gate slit groups on Layer 05 once (geometry reshaped dynamically per view)
    (function buildGateSlotsOnce() {
      var gatesG = document.getElementById('cs-l5-gates');
      if (!gatesG) return;
      GATE_LANES.forEach(function (lane, idx) {
        var slot = csEl('g', { class: 'cs-gate-slot', 'data-cs-gate-lane': idx });
        slot.appendChild(csEl('path', { class: 'cs-gate-jaws' }));
        slot.appendChild(csEl('polygon', { class: 'cs-gate-collar' }));
        slot.appendChild(csEl('polygon', { class: 'cs-gate-blade' }));
        slot.appendChild(csEl('polygon', { class: 'cs-gate-blade-hatch' }));
        slot.addEventListener('click', function (e) {
          e.stopPropagation();
          var gA = lane.gates[0];
          var gB = lane.gates[1];
          if (csState.trippedGates[gA] || csState.trippedGates[gB]) {
            csState.trippedGates[gA] = false;
            csState.trippedGates[gB] = false;
            syncGateStateUI(0);
          } else {
            toggleGateChannel(gA);
          }
          setCsActiveLayer(5);
        });
        gatesG.appendChild(slot);
      });
    })();

    // Render 5-node extruded micro-prism token lattice on Layer 02's thin 2px membrane
    function renderTokenLattice(mapU, mapV, vp) {
      var g = document.getElementById('cs-l2-constellation');
      if (!g) return;
      g.innerHTML = '';
      var cy = CS_CY[2];
      var nodes = [
        { u: mapU(0.22), v: mapV(0.22), role: 'surface' },
        { u: mapU(0.78), v: mapV(0.22), role: 'line' },
        { u: mapU(0.50), v: mapV(0.50), role: 'type' },
        { u: mapU(0.22), v: mapV(0.78), role: 'brand' },
        { u: mapU(0.78), v: mapV(0.78), role: 'glass' }
      ];
      var halfU = (mapU(1) - mapU(0)) * 0.052;
      var halfV = (mapV(1) - mapV(0)) * 0.048;
      var nodeLift = vp === 'llms' ? 0 : 3.5;

      var linksDim = vp === 'llms';
      var linksG = csEl('g', { class: 'cs-tok-cluster' + (linksDim ? ' is-dimmed' : ''), 'data-tok-role': 'links' });
      [[0, 1], [1, 4], [4, 3], [3, 0], [0, 2], [1, 2], [3, 2], [4, 2]].forEach(function (pair) {
        var p0 = csIsoPt(nodes[pair[0]].u, nodes[pair[0]].v, cy, 0);
        var p1 = csIsoPt(nodes[pair[1]].u, nodes[pair[1]].v, cy, 0);
        linksG.appendChild(csEl('line', {
          x1: p0[0].toFixed(1), y1: p0[1].toFixed(1),
          x2: p1[0].toFixed(1), y2: p1[1].toFixed(1),
          stroke: 'var(--cs-accent)',
          'stroke-opacity': '0.34',
          'stroke-width': '0.8'
        }));
      });
      g.appendChild(linksG);

      // Paint 5 extruded micro-blocks in back-to-front painter's order: [1] back-top -> [0,2,4] mid -> [3] front-bottom
      [1, 0, 2, 4, 3].forEach(function (nIdx) {
        var n = nodes[nIdx];
        var dim = vp === 'llms' ||
                  (vp === 'essay' && (n.role === 'brand' || n.role === 'glass')) ||
                  (vp === 'mobile' && n.role === 'glass');
        var cg = csEl('g', { class: 'cs-tok-cluster' + (dim ? ' is-dimmed' : ''), 'data-tok-role': n.role });
        csIsoBlock(cg, n.u - halfU, n.v - halfV, n.u + halfU, n.v + halfV, cy, nodeLift, nodeLift, 'cs-ui-rail', 'cs-micro-bevel-l', 'cs-micro-bevel-r');
        var p = csIsoPt(n.u, n.v, cy, nodeLift);
        cg.appendChild(csEl('rect', {
          x: (p[0] - 2.0).toFixed(1), y: (p[1] - 2.0).toFixed(1),
          width: '4', height: '4', fill: 'var(--cs-accent)'
        }));
        g.appendChild(cg);
      });

      var t0 = csIsoPt(mapU(0.50), mapV(0.12), cy, 0);
      var t1 = csIsoPt(mapU(0.50), mapV(0.88), cy, 0);
      g.appendChild(csEl('line', {
        id: 'cs-tok-trunk',
        class: 'cs-tok-trunk',
        x1: t0[0].toFixed(1), y1: t0[1].toFixed(1),
        x2: t1[0].toFixed(1), y2: t1[1].toFixed(1),
        opacity: vp === 'llms' ? '1' : '0'
      }));
    }

    // Render clean collision-free miniature joshmateo.com specimen in Chapter 06
    function renderLiveSiteWindow() {
      var preview = document.getElementById('cs-out-preview');
      if (!preview) return;

      var isBlocked = getTrippedIds().length > 0;
      var pol = document.documentElement.getAttribute('data-theme') === 'paper' ? 'PAPER' : 'INK';
      var lockHtml = isBlocked
        ? '<div class="cs-win-lock-banner"><span>Release Gate Closed</span><span>Showing Last Permitted Build</span></div>'
        : '';

      if (csState.vpMode === 'mobile') {
        preview.innerHTML = lockHtml +
          '<div class="cs-win-mobile-split">' +
            '<div class="cs-phone-frame" aria-label="Miniature 375px mobile site preview">' +
              '<div class="cs-phone-top"><span>Josh Mateo</span><span class="cs-mono">' + pol + '</span></div>' +
              '<p class="cs-phone-h1">Crafting the <em>architecture</em> behind the craft, encoding <em>taste</em>.</p>' +
              '<div class="cs-phone-card"><strong>Hawkins · NETFLIX</strong>Architected the Consumer Design System across TV, Web, Android, iOS, and Email.</div>' +
              '<div class="cs-phone-card"><strong>Encore · Spotify</strong>Scalable cohesion between brand and product.</div>' +
            '</div>' +
            '<div class="cs-mobile-note">' +
              '<strong>375px · Condensed Narrative</strong>' +
              'The 12-column rail and spine fold into one focused reading column while long-form case study spreads distill by 41% at build time.' +
            '</div>' +
          '</div>';
        return;
      }

      if (csState.vpMode === 'essay') {
        preview.innerHTML = lockHtml +
          '<div class="cs-win-mast">' +
            '<span class="cs-win-brand">Josh Mateo</span>' +
            '<div class="cs-win-nav"><span>WORK</span><span>WRITING</span><span>ABOUT</span><span class="cs-win-crumb">/ ESSAY</span></div>' +
            '<span class="cs-win-toggle">' + pol + '</span>' +
          '</div>' +
          '<div class="cs-win-essay-body">' +
            '<div><span class="cs-eyebrow">03.2 / Essay</span><h4 class="cs-win-essay-h1">Blending Brand and Product</h4></div>' +
            '<div class="cs-win-essay-spread">' +
              '<div class="cs-win-essay-art" aria-hidden="true">' +
                '<svg viewBox="0 0 200 60" fill="none">' +
                  '<line x1="12" y1="30" x2="188" y2="30" stroke="var(--line-strong)" stroke-width="0.9"/>' +
                  '<path d="M 28 14 Q 72 30 100 30 T 172 46" stroke="var(--ink-muted)" stroke-width="0.9"/>' +
                  '<path d="M 28 46 Q 72 30 100 30 T 172 14" stroke="var(--cs-accent)" stroke-width="1"/>' +
                  '<circle cx="100" cy="30" r="16" stroke="var(--ink)" stroke-width="1.1" fill="color-mix(in srgb, var(--cs-accent) 15%, transparent)"/>' +
                  '<circle cx="100" cy="30" r="3" fill="var(--cs-accent)"/>' +
                '</svg>' +
              '</div>' +
              '<div class="cs-win-ledger">' +
                '<div><small>Author</small><span>Josh Mateo</span></div>' +
                '<div><small>Published</small><span>Apr 26, 2021</span></div>' +
                '<div><small>Reading</small><span>5 min read</span></div>' +
                '<div><small>Lock</small><span>SHA-256 ✓</span></div>' +
              '</div>' +
            '</div>' +
            '<p class="cs-win-essay-prose">By giving elements within a brand a purpose, co-authoring a shared perspective, and connecting that to code, teams scale craft over time.</p>' +
          '</div>';
        return;
      }

      if (csState.vpMode === 'llms') {
        preview.innerHTML = lockHtml +
          '<pre># Josh Mateo\n&gt; Senior Manager, Product Design at Netflix.\n\n## Selected Work\n- [Spotify Encore](/work/spotify.html): Cohesion between brand and product\n- [Square Online Store](/work/square.html): Multi-vertical commerce platform\n- [Amplify Market](/work/amplify.html): Shared learning platform for teachers\n\n## Writing\n- [Blending Brand and Product](/writing/blending-brand-and-product.html)</pre>';
        return;
      }

      var rCols = csState.railCols;
      var bandGridStyle = rCols === 0
        ? 'grid-template-columns: 1fr;'
        : (rCols === 4 ? 'grid-template-columns: 33% minmax(0, 1fr);' : 'grid-template-columns: 25% minmax(0, 1fr);');

      preview.innerHTML = lockHtml +
        '<div class="cs-win-mast">' +
          '<span class="cs-win-brand">Josh Mateo</span>' +
          '<div class="cs-win-nav"><span>WORK</span><span>WRITING</span><span>ABOUT</span></div>' +
          '<span class="cs-win-toggle">RESUME ↓ · ' + pol + '</span>' +
        '</div>' +
        '<div class="cs-win-hero">' +
          '<p class="cs-win-h1">Crafting the <em>architecture</em> behind the craft, encoding <em>taste</em> into how teams scale their best work.</p>' +
        '</div>' +
        '<div class="cs-win-band" style="' + bandGridStyle + '">' +
          (rCols > 0 ? '<span class="cs-win-rail-label">01 / Approach</span>' : '') +
          '<div class="cs-win-tenets">' +
            '<div class="cs-win-tenet"><small>01.1</small>Skip the <em>rulebooks</em>.</div>' +
            '<div class="cs-win-tenet"><small>01.2</small>Work through the <em>mud</em>.</div>' +
            '<div class="cs-win-tenet"><small>01.3</small>Build for how it <em>feels</em>.</div>' +
          '</div>' +
        '</div>' +
        '<div class="cs-win-band" style="' + bandGridStyle + '">' +
          (rCols > 0 ? '<span class="cs-win-rail-label">02 / Work</span>' : '') +
          '<div>' +
            '<div class="cs-win-work-row"><span class="cs-mono">Hawkins</span><strong>NETFLIX</strong><span>Consumer Design System</span><span class="cs-mono">NDA</span></div>' +
            '<div class="cs-win-work-row"><span class="cs-mono">Encore</span><strong>Spotify</strong><span>Cohesion between brand &amp; product</span><span class="cs-mono">→</span></div>' +
            '<div class="cs-win-work-row"><span class="cs-mono">Online Store</span><strong>Square</strong><span>Capabilities beyond brick &amp; mortar</span><span class="cs-mono">→</span></div>' +
          '</div>' +
        '</div>';
    }

    // Physically reshape the isometric slab (01 Grid, 04 Craft, 06 Live Site) + its horizontal leader pointer
    function reshapeLayerSlab(layerNum, cy, u0, u1, v0, v1, bevelH) {
      if (!csSvg) return;
      var layerEl = csSvg.querySelector('.cs-layer[data-cs-layer="' + layerNum + '"]');
      if (!layerEl) return;

      var pBL = csIsoPt(u0, v0, cy, 0);
      var pBT = csIsoPt(u1, v0, cy, 0);
      var pFR = csIsoPt(u1, v1, cy, 0);
      var pFB = csIsoPt(u0, v1, cy, 0);
      var facePts = [pBL, pBT, pFR, pFB].map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');

      var face = layerEl.querySelector('.cs-face');
      var ripple = layerEl.querySelector('.cs-ripple');
      var rim = layerEl.querySelector('.cs-rim');
      var bevelL = layerEl.querySelector('.cs-bevel-l');
      var bevelR = layerEl.querySelector('.cs-bevel-r');

      if (face) face.setAttribute('points', facePts);
      if (ripple) ripple.setAttribute('points', facePts);
      if (rim) {
        rim.setAttribute('points',
          (pBL[0] + 1.5).toFixed(1) + ',' + pBL[1].toFixed(1) + ' ' +
          pBT[0].toFixed(1) + ',' + (pBT[1] + 1).toFixed(1) + ' ' +
          (pFR[0] - 1.5).toFixed(1) + ',' + pFR[1].toFixed(1)
        );
      }
      if (bevelL && bevelR) {
        if (bevelH <= 0) {
          bevelL.setAttribute('opacity', '0');
          bevelR.setAttribute('opacity', '0');
        } else {
          bevelL.setAttribute('opacity', '1');
          bevelR.setAttribute('opacity', '1');
          bevelL.setAttribute('points',
            pBL[0].toFixed(1) + ',' + pBL[1].toFixed(1) + ' ' +
            pFB[0].toFixed(1) + ',' + pFB[1].toFixed(1) + ' ' +
            pFB[0].toFixed(1) + ',' + (pFB[1] + bevelH).toFixed(1) + ' ' +
            pBL[0].toFixed(1) + ',' + (pBL[1] + bevelH).toFixed(1)
          );
          bevelR.setAttribute('points',
            pFB[0].toFixed(1) + ',' + pFB[1].toFixed(1) + ' ' +
            pFR[0].toFixed(1) + ',' + pFR[1].toFixed(1) + ' ' +
            pFR[0].toFixed(1) + ',' + (pFR[1] + bevelH).toFixed(1) + ' ' +
            pFB[0].toFixed(1) + ',' + (pFB[1] + bevelH).toFixed(1)
          );
        }
      }

      // Keep horizontal leader aligned at y = cy right up to the front-left edge (where v === u0)
      var edgeX = 164 + 2 * u0 * 172;
      var stopX = Math.max(116, edgeX - 16);
      var leaderPath = layerEl.querySelector('.cs-leader path');
      var leaderRect = layerEl.querySelector('.cs-leader rect');
      var leaderText = layerEl.querySelector('.cs-leader text');
      if (leaderPath) leaderPath.setAttribute('d', 'M 18 ' + cy + ' L ' + stopX.toFixed(1) + ' ' + cy);
      if (leaderRect) {
        leaderRect.setAttribute('x', (stopX - 3).toFixed(1));
        leaderRect.setAttribute('y', (cy - 3).toFixed(1));
      }
      if (leaderText) leaderText.setAttribute('y', (cy - 9).toFixed(1));
    }

    // Morph right-pane Chapter 04 Material & Craft specimen across Desktop, Mobile, Essay, and llms.txt
    function renderCraftPanel(vp) {
      var spec = document.getElementById('cs-craft-specimen');
      var demoWaves = document.getElementById('cs-glass-waves-demo');
      if (!spec) return;
      if (demoWaves) demoWaves.classList.toggle('is-off', !csState.wavesOn || vp === 'llms');

      if (vp === 'mobile') {
        spec.innerHTML =
          '<div class="cs-craft-mobile">' +
            '<div class="cs-craft-mobile-card">' +
              '<small>375px · Mobile Poster Card</small>' +
              '<strong>Encore · Spotify</strong>' +
              '<span>Direct touch card replaces desktop hover-only plates over calibrated frost.</span>' +
            '</div>' +
            '<span class="cs-craft-mobile-pill">Top ↑ · Mobile Colophon</span>' +
          '</div>';
        return;
      }

      if (vp === 'essay') {
        spec.innerHTML =
          '<div class="cs-craft-essay">' +
            '<div class="cs-craft-essay-fig" aria-hidden="true">' +
              '<svg viewBox="0 0 180 50" fill="none">' +
                '<line x1="10" y1="25" x2="170" y2="25" stroke="var(--line-strong)" stroke-width="0.9"/>' +
                '<path d="M 22 10 Q 64 25 90 25 T 158 40" stroke="var(--ink-muted)" stroke-width="0.9"/>' +
                '<path d="M 22 40 Q 64 25 90 25 T 158 10" stroke="var(--cs-accent)" stroke-width="1"/>' +
                '<circle cx="90" cy="25" r="13" stroke="var(--ink)" stroke-width="1" fill="color-mix(in srgb, var(--cs-accent) 16%, transparent)"/>' +
              '</svg>' +
            '</div>' +
            '<div class="cs-craft-essay-ledger">' +
              '<small>03.2 · Right-Rail Ledger</small>' +
              '<strong>Apr 26, 2021 · 5 min</strong>' +
            '</div>' +
          '</div>';
        return;
      }

      if (vp === 'llms') {
        spec.innerHTML =
          '<div class="cs-craft-llms">' +
            '<strong>0px Frost · Contours Bypassed</strong>' +
            '- [Blending Brand and Product](/writing/blending-brand-and-product.html)' +
          '</div>';
        return;
      }

      spec.innerHTML =
        '<div class="cs-mini-pub-card">' +
          '<div class="cs-mini-pub-meta">' +
            '<span><i class="cs-mini-pub-dot" aria-hidden="true"></i>03.2</span>' +
            '<span>ESSAY · 2021</span>' +
          '</div>' +
          '<div class="cs-mini-pub-body">' +
            '<strong>Blending Brand and Product</strong>' +
            '<span class="cs-mini-pub-cta">READ THE ARTICLE →</span>' +
          '</div>' +
        '</div>';
    }

    // Morph all 6 isometric strata + 3-channel conduits + right-pane panels cleanly across Desktop, Mobile, Essay, and llms.txt
    function renderFullCausalStack() {
      var vp = csState.vpMode;
      var railFrac = csState.railCols / 12;
      var spineStart = railFrac > 0 ? railFrac + 0.03 : 0.04;
      var spineW = 0.96 - spineStart;
      var isBlocked = getTrippedIds().length > 0;
      var featuredGates = TARGET_FEATURED_GATES[vp] || [1, 2];

      // Unified slab footprint applied to ALL 6 strata + differentiated physical extrusion weights:
      // 01 Grid Plinth (15px) -> 02 Token Membrane (2px) -> 03 Brand Blocks (7.5px) -> 04 Optical Glass (10px) -> 05 Release Gate (1.5px razor barrier) -> 06 Live Site (4.5px)
      var isFlat = vp === 'llms';
      var slab = vp === 'mobile'
        ? { u0: 0.28, u1: 0.72, v0: 0.02, v1: 0.98 }
        : vp === 'essay'
          ? { u0: 0.09, u1: 0.91, v0: 0.02, v1: 0.98 }
          : isFlat
            ? { u0: 0.16, u1: 0.84, v0: 0.05, v1: 0.95 }
            : { u0: 0.00, u1: 1.00, v0: 0.00, v1: 1.00 };

      var bev1 = isFlat ? 2.5 : 15;
      var bev2 = isFlat ? 0 : 2;
      var bev3 = isFlat ? 0 : 7.5;
      var bev4 = isFlat ? 1.5 : 10;
      var bev5 = 1.5;
      var bev6 = isFlat ? 1.5 : 4.5;

      var uSpan = slab.u1 - slab.u0;
      var vSpan = slab.v1 - slab.v0;
      function mapU(tu) { return slab.u0 + tu * uSpan; }
      function mapV(tv) { return slab.v0 + tv * vSpan; }
      function fmtPts(arr) { return arr.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }

      reshapeLayerSlab(1, CS_CY[1], slab.u0, slab.u1, slab.v0, slab.v1, bev1);
      reshapeLayerSlab(2, CS_CY[2], slab.u0, slab.u1, slab.v0, slab.v1, bev2);
      reshapeLayerSlab(4, CS_CY[4], slab.u0, slab.u1, slab.v0, slab.v1, bev4);
      reshapeLayerSlab(6, CS_CY[6], slab.u0, slab.u1, slab.v0, slab.v1, bev6);

      // Grounded shadow + machined column/rail ticks wrapped down Layer 01's heavy 15px foundation plinth
      var l1Shadow = document.getElementById('cs-l1-shadow');
      if (l1Shadow) {
        var shDrop = bev1 + 3;
        l1Shadow.setAttribute('points', fmtPts([
          csIsoPt(slab.u0, slab.v0, CS_CY[1] + shDrop, 0),
          csIsoPt(slab.u1, slab.v0, CS_CY[1] + shDrop, 0),
          csIsoPt(slab.u1, slab.v1, CS_CY[1] + shDrop, 0),
          csIsoPt(slab.u0, slab.v1, CS_CY[1] + shDrop, 0)
        ]));
        l1Shadow.style.display = isFlat ? 'none' : '';
      }

      // Optical bottom-plane refraction corner inside Layer 04's thick 10px frosted glass block
      var l4Refract = document.getElementById('cs-l4-refract');
      if (l4Refract) {
        if (isFlat) {
          l4Refract.setAttribute('opacity', '0');
        } else {
          l4Refract.setAttribute('opacity', '1');
          var rBL = csIsoPt(slab.u0, slab.v0, CS_CY[4], 0);
          var rBT = csIsoPt(slab.u1, slab.v0, CS_CY[4], 0);
          var rFR = csIsoPt(slab.u1, slab.v1, CS_CY[4], 0);
          l4Refract.setAttribute('points', fmtPts([
            [rBL[0] + 2, rBL[1]],
            [rBT[0], rBT[1] + bev4],
            [rFR[0] - 2, rFR[1]]
          ]));
        }
      }

      // Reshape Layer 03 (5 Tactile 7.5px Modular Brand Blocks in Back-to-Front Isometric Cross)
      if (csSvg) {
        var l3El = csSvg.querySelector('.cs-layer[data-cs-layer="3"]');
        var cy3 = CS_CY[3];
        var tileSpecs = {
          amplify: [0.76, 0.01, 0.99, 0.24],
          netflix: [0.01, 0.01, 0.24, 0.24],
          plum:    [0.40, 0.40, 0.60, 0.60],
          spotify: [0.76, 0.76, 0.99, 0.99],
          square:  [0.01, 0.76, 0.24, 0.99]
        };
        var tBev = bev3;
        Object.keys(tileSpecs).forEach(function (bKey) {
          var tileG = csSvg.querySelector('[data-cs-brand-tile="' + bKey + '"]');
          if (!tileG) return;
          var ts = tileSpecs[bKey];
          var pBL = csIsoPt(mapU(ts[0]), mapV(ts[1]), cy3, 0);
          var pBT = csIsoPt(mapU(ts[2]), mapV(ts[1]), cy3, 0);
          var pFR = csIsoPt(mapU(ts[2]), mapV(ts[3]), cy3, 0);
          var pFB = csIsoPt(mapU(ts[0]), mapV(ts[3]), cy3, 0);
          var sub = tileG.querySelector('.cs-subtile');
          var bevL = tileG.querySelector('.cs-subtile-bevel-l');
          var bevR = tileG.querySelector('.cs-subtile-bevel-r');
          if (sub) sub.setAttribute('points', fmtPts([pBL, pBT, pFR, pFB]));
          if (bevL && bevR) {
            if (tBev <= 0) {
              bevL.setAttribute('opacity', '0');
              bevR.setAttribute('opacity', '0');
            } else {
              bevL.setAttribute('opacity', '1');
              bevR.setAttribute('opacity', '1');
              bevL.setAttribute('points', fmtPts([
                pBL, pFB,
                [pFB[0], pFB[1] + tBev],
                [pBL[0], pBL[1] + tBev]
              ]));
              bevR.setAttribute('points', fmtPts([
                pFB, pFR,
                [pFR[0], pFR[1] + tBev],
                [pFB[0], pFB[1] + tBev]
              ]));
            }
          }
          tileG.classList.toggle('is-selected', bKey === csState.brand && vp !== 'llms');
          var dimTile = (vp === 'essay' && (bKey === 'square' || bKey === 'amplify')) ||
                        (vp === 'llms' && bKey !== csState.brand);
          tileG.classList.toggle('is-dimmed', dimTile);
        });
        if (l3El) {
          var l3EdgeX = 164 + 2 * mapU(0.01) * 172;
          var l3StopX = Math.max(116, l3EdgeX - 16);
          var l3Path = l3El.querySelector('.cs-leader path');
          var l3Rect = l3El.querySelector('.cs-leader rect');
          var l3Text = l3El.querySelector('.cs-leader text');
          if (l3Path) l3Path.setAttribute('d', 'M 18 ' + cy3 + ' L ' + l3StopX.toFixed(1) + ' ' + cy3);
          if (l3Rect) {
            l3Rect.setAttribute('x', (l3StopX - 3).toFixed(1));
            l3Rect.setAttribute('y', (cy3 - 3).toFixed(1));
          }
          if (l3Text) l3Text.setAttribute('y', (cy3 - 9).toFixed(1));
        }
      }

      // Reshape Layer 05: Razor-Thin (1.5px) Solid Blocking Release Gate Barrier with 3 Narrow Pass-Through Slits
      if (csSvg) {
        var l5El = csSvg.querySelector('.cs-layer[data-cs-layer="5"]');
        if (l5El) {
          var cy5 = CS_CY[5];
          var gBev = bev5;
          var oBL = csIsoPt(slab.u0, slab.v0, cy5, 0);
          var oBT = csIsoPt(slab.u1, slab.v0, cy5, 0);
          var oFR = csIsoPt(slab.u1, slab.v1, cy5, 0);
          var oFB = csIsoPt(slab.u0, slab.v1, cy5, 0);
          var slitHw = uSpan * 0.052;
          var slitV0 = mapV(0.41);
          var slitV1 = mapV(0.59);

          var gBevL = l5El.querySelector('.cs-gate-bevel-l');
          var gBevR = l5El.querySelector('.cs-gate-bevel-r');
          var gantry = l5El.querySelector('.cs-gate-gantry');
          var rulings = l5El.querySelector('#cs-gate-rulings');
          var shHatch = l5El.querySelector('.cs-shutter-hatch');
          var gBus = l5El.querySelector('.cs-gate-bus');
          var gRip = l5El.querySelector('.cs-ripple');

          if (gBevL) gBevL.setAttribute('points', fmtPts([oBL, oFB, [oFB[0], oFB[1] + gBev], [oBL[0], oBL[1] + gBev]]));
          if (gBevR) gBevR.setAttribute('points', fmtPts([oFB, oFR, [oFR[0], oFR[1] + gBev], [oFB[0], oFB[1] + gBev]]));

          // Solid blocking plane with 3 tight evenodd pass-through slit ports
          var gantryD = 'M ' + oBL[0].toFixed(1) + ',' + oBL[1].toFixed(1) +
                        ' L ' + oBT[0].toFixed(1) + ',' + oBT[1].toFixed(1) +
                        ' L ' + oFR[0].toFixed(1) + ',' + oFR[1].toFixed(1) +
                        ' L ' + oFB[0].toFixed(1) + ',' + oFB[1].toFixed(1) + ' Z';
          GATE_LANES.forEach(function (lane) {
            var lu = mapU(lane.u);
            var sBL = csIsoPt(lu - slitHw, slitV0, cy5, 0);
            var sBT = csIsoPt(lu + slitHw, slitV0, cy5, 0);
            var sFR = csIsoPt(lu + slitHw, slitV1, cy5, 0);
            var sFB = csIsoPt(lu - slitHw, slitV1, cy5, 0);
            gantryD += ' M ' + sBL[0].toFixed(1) + ',' + sBL[1].toFixed(1) +
                       ' L ' + sBT[0].toFixed(1) + ',' + sBT[1].toFixed(1) +
                       ' L ' + sFR[0].toFixed(1) + ',' + sFR[1].toFixed(1) +
                       ' L ' + sFB[0].toFixed(1) + ',' + sFB[1].toFixed(1) + ' Z';
          });
          if (gantry) gantry.setAttribute('d', gantryD);

          // Etched tolerance barrier rulings across the solid wings + central mechanical shutter track
          if (rulings) {
            var ruleSegs = [];
            function addRule(uA, vA, uB, vB) {
              var pA = csIsoPt(uA, vA, cy5, 0);
              var pB = csIsoPt(uB, vB, cy5, 0);
              ruleSegs.push('M ' + pA[0].toFixed(1) + ',' + pA[1].toFixed(1) + ' L ' + pB[0].toFixed(1) + ',' + pB[1].toFixed(1));
            }
            [0.16, 0.27, 0.73, 0.84].forEach(function (rv) {
              addRule(mapU(0.08), mapV(rv), mapU(0.92), mapV(rv));
            });
            var lu0 = mapU(GATE_LANES[0].u);
            var lu1 = mapU(GATE_LANES[1].u);
            var lu2 = mapU(GATE_LANES[2].u);
            var vm = mapV(0.50);
            addRule(mapU(0.06), vm, lu0 - slitHw * 1.25, vm);
            addRule(lu0 + slitHw * 1.25, vm, lu1 - slitHw * 1.25, vm);
            addRule(lu1 + slitHw * 1.25, vm, lu2 - slitHw * 1.25, vm);
            addRule(lu2 + slitHw * 1.25, vm, mapU(0.94), vm);
            rulings.setAttribute('d', ruleSegs.join(' '));
          }

          var outerPts = fmtPts([oBL, oBT, oFR, oFB]);
          if (shHatch) shHatch.setAttribute('points', outerPts);
          if (gRip) gRip.setAttribute('points', outerPts);
          if (gBus) {
            var b0 = csIsoPt(mapU(0.03), mapV(0.04), cy5, 0);
            var b1 = csIsoPt(mapU(0.03), mapV(0.96), cy5, 0);
            var b2 = csIsoPt(mapU(0.97), mapV(0.96), cy5, 0);
            gBus.setAttribute('points', fmtPts([b0, b1, b2]));
          }

          var l5EdgeX = 164 + 2 * slab.u0 * 172;
          var l5StopX = Math.max(116, l5EdgeX - 16);
          var l5Path = l5El.querySelector('.cs-leader path');
          var l5Rect = l5El.querySelector('.cs-leader rect');
          var l5Text = l5El.querySelector('.cs-leader text');
          if (l5Path) l5Path.setAttribute('d', 'M 18 ' + cy5 + ' L ' + l5StopX.toFixed(1) + ' ' + cy5);
          if (l5Rect) {
            l5Rect.setAttribute('x', (l5StopX - 3).toFixed(1));
            l5Rect.setAttribute('y', (cy5 - 3).toFixed(1));
          }
          if (l5Text) l5Text.setAttribute('y', (cy5 - 9).toFixed(1));

          csSvg.querySelectorAll('[data-cs-gate-lane]').forEach(function (slot) {
            var lIdx = Number(slot.getAttribute('data-cs-gate-lane'));
            var lane = GATE_LANES[lIdx];
            if (!lane) return;
            var lu = mapU(lane.u);
            var jaws = slot.querySelector('.cs-gate-jaws');
            var collar = slot.querySelector('.cs-gate-collar');
            var blade = slot.querySelector('.cs-gate-blade');
            var bladeHatch = slot.querySelector('.cs-gate-blade-hatch');

            var sPts = fmtPts([
              csIsoPt(lu - slitHw, slitV0, cy5, 0),
              csIsoPt(lu + slitHw, slitV0, cy5, 0),
              csIsoPt(lu + slitHw, slitV1, cy5, 0),
              csIsoPt(lu - slitHw, slitV1, cy5, 0)
            ]);
            if (collar) collar.setAttribute('points', sPts);
            if (blade) blade.setAttribute('points', sPts);
            if (bladeHatch) bladeHatch.setAttribute('points', sPts);

            if (jaws) {
              var jw = slitHw * 1.18;
              var jb0 = csIsoPt(lu - jw, mapV(0.36), cy5, 0);
              var jb1 = csIsoPt(lu + jw, mapV(0.36), cy5, 0);
              var jf0 = csIsoPt(lu - jw, mapV(0.64), cy5, 0);
              var jf1 = csIsoPt(lu + jw, mapV(0.64), cy5, 0);
              jaws.setAttribute('d',
                'M ' + jb0[0].toFixed(1) + ',' + jb0[1].toFixed(1) + ' L ' + jb1[0].toFixed(1) + ',' + jb1[1].toFixed(1) +
                ' M ' + jf0[0].toFixed(1) + ',' + jf0[1].toFixed(1) + ' L ' + jf1[0].toFixed(1) + ',' + jf1[1].toFixed(1)
              );
            }

            var feat = featuredGates.indexOf(lane.gates[0]) !== -1 || featuredGates.indexOf(lane.gates[1]) !== -1;
            var trip = !!(csState.trippedGates[lane.gates[0]] || csState.trippedGates[lane.gates[1]]);
            slot.classList.toggle('is-featured', feat);
            slot.classList.toggle('is-tripped', trip);
          });
        }
      }

      // A. Update persistent 3-channel conduits in place anchored directly to node & brand tile centers!
      var c56 = document.getElementById('cs-conduit-5-6');
      var vMid = mapV(0.50);
      var tokAnchors = [
        [mapU(0.22), mapV(0.22)],
        [mapU(0.50), mapV(0.50)],
        [mapU(0.78), mapV(0.78)]
      ];
      var brandKeys = ['netflix', 'plum', 'spotify'];
      var brandAnchors = [
        [mapU(0.125), mapV(0.125)],
        [mapU(0.50), mapV(0.50)],
        [mapU(0.875), mapV(0.875)]
      ];
      var gateAnchors = [
        [mapU(GATE_LANES[0].u), vMid],
        [mapU(GATE_LANES[1].u), vMid],
        [mapU(GATE_LANES[2].u), vMid]
      ];
      var tokLift = isFlat ? 0 : 3.5;

      for (var li = 0; li < 3; li++) {
        var p1 = csIsoPt(tokAnchors[li][0], tokAnchors[li][1], CS_CY[1], 0);
        var p2Bot = csIsoPt(tokAnchors[li][0], tokAnchors[li][1], CS_CY[2], 0);
        var p2Top = csIsoPt(tokAnchors[li][0], tokAnchors[li][1], CS_CY[2], tokLift);
        var bLift = (csState.brand === brandKeys[li] && !isFlat) ? 2.8 : 0;
        var p3Bot = csIsoPt(brandAnchors[li][0], brandAnchors[li][1], CS_CY[3], 0);
        var p3Top = csIsoPt(brandAnchors[li][0], brandAnchors[li][1], CS_CY[3], bLift);
        var p4 = csIsoPt(gateAnchors[li][0], gateAnchors[li][1], CS_CY[4], 0);

        updateConduitSlot(0, li, p1[0], p1[1] - 2, p2Bot[0], p2Bot[1] + 2, '');
        updateConduitSlot(1, li, p2Top[0], p2Top[1] - 1, p3Bot[0], p3Bot[1] + bev3 * 0.65, '');
        updateConduitSlot(2, li, p3Top[0], p3Top[1] - 1, p4[0], p4[1] + 4, '');
      }

      GATE_LANES.forEach(function (lane, idx) {
        var lu = mapU(lane.u);
        var p4 = csIsoPt(lu, vMid, CS_CY[4], 0);
        var p5 = csIsoPt(lu, vMid, CS_CY[5], 0);
        var p6 = csIsoPt(lu, vMid, CS_CY[6], 0);
        var laneTripped = !!(csState.trippedGates[lane.gates[0]] || csState.trippedGates[lane.gates[1]]);
        var laneDim = vp === 'llms' && idx !== 2;

        updateConduitSlot(3, idx, p4[0], p4[1] - 1, p5[0], p5[1] + 1, laneDim ? 'cs-chan-dim' : '');
        updateConduitSlot(
          4, idx,
          p5[0], p5[1] - 1,
          p6[0], p6[1] + 3,
          (isBlocked || laneTripped) ? 'cs-chan-blocked' : (laneDim ? 'cs-chan-dim' : '')
        );
      });
      if (c56) c56.classList.toggle('is-blocked', isBlocked);

      // B. Layer 01: Spatial Grid (Heavy 15px Monolithic Plinth + Bevel Cheek Engravings + Right Panel)
      var g1 = document.getElementById('cs-l1-grid');
      var g1Ticks = document.getElementById('cs-l1-bevel-ticks');
      var gridVis = document.getElementById('cs-grid-vis');
      csRoot.querySelectorAll('#cs-rail-tabs [data-cs-rail]').forEach(function (b) {
        b.classList.toggle('is-active', vp === 'desktop' && Number(b.getAttribute('data-cs-rail')) === csState.railCols);
      });

      if (g1Ticks) {
        g1Ticks.innerHTML = '';
        if (!isFlat) {
          function addCheekTick(uPos, vPos, isAcc) {
            var topPt = csIsoPt(uPos, vPos, CS_CY[1], 0);
            g1Ticks.appendChild(csEl('line', {
              class: isAcc ? 'cs-plinth-tick cs-plinth-tick--accent' : 'cs-plinth-tick',
              x1: topPt[0].toFixed(1),
              y1: topPt[1].toFixed(1),
              x2: topPt[0].toFixed(1),
              y2: (topPt[1] + bev1).toFixed(1)
            }));
          }
          if (vp === 'mobile') {
            addCheekTick(0.31, slab.v1, true);
            addCheekTick(0.69, slab.v1, true);
            [0.24, 0.44, 0.64, 0.82].forEach(function (rv) { addCheekTick(slab.u1, rv, false); });
          } else if (vp === 'essay') {
            addCheekTick(0.665, slab.v1, true);
            [0.33, 0.66].forEach(function (rv) { addCheekTick(slab.u1, rv, false); });
          } else {
            [3, 6, 9].forEach(function (c) {
              var cu = c / 12;
              addCheekTick(cu, 1, Math.abs(cu - railFrac) < 0.01 && railFrac > 0);
            });
            if (csState.railCols === 4) {
              addCheekTick(4 / 12, 1, true);
            }
            [0.33, 0.66].forEach(function (rv) { addCheekTick(1, rv, false); });
          }
        }
      }

      if (g1) {
        var cy1 = CS_CY[1];
        g1.innerHTML = '';
        if (vp === 'mobile') {
          g1.appendChild(csIsoPoly(0.31, 0.06, 0.69, 0.94, cy1, 'cs-ui-rail'));
          [0.24, 0.44, 0.64, 0.82].forEach(function (v) {
            g1.appendChild(csIsoLine(0.31, v, 0.69, v, cy1, { stroke: 'var(--cs-accent)', 'stroke-opacity': '0.55', 'stroke-width': '0.7' }));
          });
        } else if (vp === 'essay') {
          g1.appendChild(csIsoPoly(0.12, 0.06, 0.65, 0.94, cy1, 'cs-chunk'));
          g1.appendChild(csIsoPoly(0.68, 0.06, 0.88, 0.94, cy1, 'cs-ui-rail'));
        } else if (vp === 'llms') {
          g1.appendChild(csIsoLine(0.22, 0.10, 0.22, 0.90, cy1, { stroke: 'var(--cs-accent)', 'stroke-width': '1' }));
          [0.25, 0.42, 0.59, 0.76].forEach(function (v) {
            g1.appendChild(csIsoLine(0.27, v, 0.79, v, cy1, { stroke: 'var(--line-strong)', 'stroke-dasharray': '3 3', 'stroke-width': '0.65' }));
          });
        } else {
          if (railFrac > 0) {
            g1.appendChild(csIsoPoly(0, 0, railFrac, 1, cy1, 'cs-ui-rail'));
          }
          [3, 6, 9].forEach(function (c) {
            var cu = c / 12;
            var isEdge = Math.abs(cu - railFrac) < 0.01 && railFrac > 0;
            g1.appendChild(csIsoLine(cu, 0, cu, 1, cy1, {
              stroke: isEdge ? 'var(--cs-accent)' : 'var(--line-strong)',
              'stroke-opacity': isEdge ? '0.9' : '0.35',
              'stroke-width': isEdge ? '1.1' : '0.6'
            }));
          });
          if (csState.railCols === 4) {
            g1.appendChild(csIsoLine(4 / 12, 0, 4 / 12, 1, cy1, { stroke: 'var(--cs-accent)', 'stroke-opacity': '0.9', 'stroke-width': '1.1' }));
          }
          [0.33, 0.66].forEach(function (v) {
            g1.appendChild(csIsoLine(0, v, 1, v, cy1, { stroke: 'var(--line-strong)', 'stroke-opacity': '0.3', 'stroke-width': '0.6' }));
          });
        }
      }

      if (gridVis) {
        gridVis.className = 'cs-grid-vis' +
          (vp === 'mobile' ? ' cs-grid-vis--mobile' : vp === 'essay' ? ' cs-grid-vis--essay' : '');
        if (vp === 'mobile') {
          gridVis.innerHTML =
            '<div class="cs-col is-ghost">Cols 1-3 Collapsed</div>' +
            '<div class="cs-col is-rail">375px · 1-Col Mobile Track</div>' +
            '<div class="cs-col is-ghost">Cols 10-12 Collapsed</div>';
        } else if (vp === 'essay') {
          gridVis.innerHTML =
            '<div class="cs-col">Cols 1-8 · 62ch Reading Measure</div>' +
            '<div class="cs-col is-rail">Cols 9-12 · Metadata Ledger</div>';
        } else if (vp === 'llms') {
          gridVis.innerHTML = '<div class="cs-col is-stream"># UTF-8 MARKDOWN STREAM · ZERO CSS COLUMNS</div>';
        } else {
          var colsHtml = '';
          for (var gi = 0; gi < 12; gi++) {
            var cls = 'cs-col' + (gi < csState.railCols ? ' is-rail' : '');
            colsHtml += '<div class="' + cls + '">' + (gi + 1) + '</div>';
          }
          gridVis.innerHTML = colsHtml;
        }
      }

      // C. Layer 02: Token Lattice scaled inside the active slab
      renderTokenLattice(mapU, mapV, vp);
      csRoot.querySelectorAll('.cs-tok-chip').forEach(function (chip) {
        chip.classList.toggle('is-dimmed', vp === 'llms');
      });

      // E. Layer 04: Material & Craft (Left Reshaped Glass Slab + Contours + Right Specimen Panel)
      var g4 = document.getElementById('cs-l4-skeleton');
      var l4Waves = document.getElementById('cs-l4-waves');
      var cy4 = CS_CY[4];
      if (l4Waves) {
        l4Waves.classList.toggle('is-off', !csState.wavesOn || vp === 'llms');
        var wavePaths = l4Waves.querySelectorAll('.cs-contour');
        var wA = vp === 'mobile'
          ? [0.32, 0.24, 0.50, 0.14, 0.68, 0.28]
          : vp === 'essay'
            ? [0.16, 0.24, 0.48, 0.12, 0.82, 0.26]
            : [0.14, 0.22, 0.50, 0.08, 0.86, 0.24];
        var wB = vp === 'mobile'
          ? [0.32, 0.76, 0.52, 0.64, 0.68, 0.80]
          : vp === 'essay'
            ? [0.18, 0.78, 0.52, 0.66, 0.84, 0.80]
            : [0.16, 0.78, 0.54, 0.62, 0.88, 0.78];
        if (wavePaths[0]) {
          var a0 = csIsoPt(wA[0], wA[1], cy4, 0), am = csIsoPt(wA[2], wA[3], cy4, 0), a1 = csIsoPt(wA[4], wA[5], cy4, 0);
          wavePaths[0].setAttribute('d', 'M ' + a0[0].toFixed(1) + ' ' + a0[1].toFixed(1) + ' Q ' + am[0].toFixed(1) + ' ' + am[1].toFixed(1) + ' ' + a1[0].toFixed(1) + ' ' + a1[1].toFixed(1));
        }
        if (wavePaths[1]) {
          var b0 = csIsoPt(wB[0], wB[1], cy4, 0), bm = csIsoPt(wB[2], wB[3], cy4, 0), b1 = csIsoPt(wB[4], wB[5], cy4, 0);
          wavePaths[1].setAttribute('d', 'M ' + b0[0].toFixed(1) + ' ' + b0[1].toFixed(1) + ' Q ' + bm[0].toFixed(1) + ' ' + bm[1].toFixed(1) + ' ' + b1[0].toFixed(1) + ' ' + b1[1].toFixed(1));
        }
      }
      if (g4) {
        g4.innerHTML = '';
        if (vp === 'mobile') {
          g4.appendChild(csIsoPoly(0.32, 0.08, 0.68, 0.28, cy4, 'cs-ui-rail'));
          g4.appendChild(csIsoPoly(0.32, 0.34, 0.68, 0.66, cy4, 'cs-chunk'));
          g4.appendChild(csIsoPoly(0.32, 0.72, 0.68, 0.91, cy4, 'cs-ui-rail'));
        } else if (vp === 'essay') {
          g4.appendChild(csIsoPoly(0.13, 0.10, 0.65, 0.48, cy4, 'cs-chunk'));
          g4.appendChild(csIsoPoly(0.68, 0.10, 0.88, 0.48, cy4, 'cs-ui-rail'));
          g4.appendChild(csIsoPoly(0.24, 0.55, 0.74, 0.89, cy4, 'cs-chunk'));
        } else if (vp === 'llms') {
          [0.24, 0.42, 0.60, 0.78].forEach(function (v) {
            g4.appendChild(csIsoLine(0.22, v, 0.78, v, cy4, { stroke: 'var(--line-strong)', 'stroke-dasharray': '4 3', 'stroke-width': '0.75' }));
          });
        } else {
          g4.appendChild(csIsoPoly(0.05, 0.08, 0.95, 0.30, cy4, 'cs-chunk'));
          if (railFrac > 0) {
            g4.appendChild(csIsoPoly(0.05, 0.36, railFrac - 0.01, 0.90, cy4, 'cs-ui-rail'));
          }
          g4.appendChild(csIsoPoly(spineStart, 0.36, 0.95, 0.60, cy4, 'cs-chunk'));
          g4.appendChild(csIsoPoly(spineStart, 0.66, 0.95, 0.90, cy4, 'cs-chunk'));
        }
      }
      renderCraftPanel(vp);

      // F. Layer 05: Right-Pane Switch Featured State
      csRoot.querySelectorAll('#cs-gate-list [data-cs-gate]').forEach(function (sw) {
        var gid = Number(sw.getAttribute('data-cs-gate'));
        sw.classList.toggle('is-featured', featuredGates.indexOf(gid) !== -1);
      });

      // G. Layer 06: Live Site (Left Reshaped Isometric Slab + Floating UI + Right Window)
      var g6 = document.getElementById('cs-l6-site');
      if (g6) {
        g6.innerHTML = '';
        var cy6 = CS_CY[6];
        if (vp === 'mobile') {
          g6.appendChild(csIsoPoly(0.32, 0.06, 0.68, 0.12, cy6, 'cs-ui-nav'));
          g6.appendChild(csIsoPoly(0.33, 0.17, 0.48, 0.21, cy6, 'cs-ui-ink'));
          g6.appendChild(csIsoPoly(0.50, 0.17, 0.66, 0.21, cy6, 'cs-ui-accent'));
          g6.appendChild(csIsoPoly(0.33, 0.23, 0.62, 0.27, cy6, 'cs-ui-ink'));
          var mFloat = csEl('g', { class: 'cs-float-card' });
          csIsoBlock(mFloat, 0.33, 0.33, 0.67, 0.48, cy6, 4.5, 2.2, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r');
          csIsoBlock(mFloat, 0.33, 0.78, 0.67, 0.91, cy6, 5.2, 2.4, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r');
          [0.54, 0.62, 0.70].forEach(function (v, idx) {
            g6.appendChild(csIsoPoly(0.33, v, 0.67, v + 0.05, cy6, 'cs-ui-row'));
            g6.appendChild(csIsoPoly(0.36, v + 0.014, 0.50, v + 0.034, cy6, idx === 0 ? 'cs-ui-accent' : 'cs-ui-ink'));
          });
          g6.appendChild(mFloat);
        } else if (vp === 'essay') {
          g6.appendChild(csIsoPoly(0.12, 0.05, 0.88, 0.10, cy6, 'cs-ui-nav'));
          g6.appendChild(csIsoPoly(0.13, 0.14, 0.58, 0.18, cy6, 'cs-ui-ink'));
          g6.appendChild(csIsoPoly(0.13, 0.23, 0.65, 0.50, cy6, 'cs-card-shadow'));
          var eFloat = csEl('g', { class: 'cs-float-card' });
          csIsoBlock(eFloat, 0.13, 0.23, 0.65, 0.50, cy6, 5.5, 2.4, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r');
          eFloat.appendChild(csIsoCurve(0.18, 0.36, 0.39, 0.28, 0.60, 0.36, cy6, 'cs-ui-contour', 5.5));
          g6.appendChild(eFloat);
          g6.appendChild(csIsoPoly(0.68, 0.23, 0.88, 0.50, cy6, 'cs-ui-rail'));
          [0.58, 0.66, 0.74, 0.82].forEach(function (v, idx) {
            g6.appendChild(csIsoPoly(0.24, v, idx === 3 ? 0.56 : 0.74, v + 0.035, cy6, 'cs-ui-ink-soft'));
          });
        } else if (vp === 'llms') {
          g6.appendChild(csIsoPoly(0.20, 0.12, 0.50, 0.17, cy6, 'cs-ui-accent'));
          [0.27, 0.36, 0.45, 0.57, 0.66, 0.75].forEach(function (v, idx) {
            var isHead = idx === 0 || idx === 3;
            g6.appendChild(csIsoPoly(isHead ? 0.20 : 0.25, v, isHead ? 0.44 : 0.78, v + 0.032, cy6, isHead ? 'cs-ui-ink' : 'cs-ui-ink-soft'));
          });
        } else {
          g6.appendChild(csIsoPoly(0.04, 0.04, 0.96, 0.09, cy6, 'cs-ui-nav'));
          g6.appendChild(csIsoCurve(0.32, 0.12, 0.70, 0.10, 0.94, 0.26, cy6, 'cs-ui-contour'));
          g6.appendChild(csIsoPoly(0.05, 0.14, 0.27, 0.18, cy6, 'cs-ui-ink'));
          g6.appendChild(csIsoPoly(0.29, 0.14, 0.50, 0.18, cy6, 'cs-ui-accent'));
          g6.appendChild(csIsoPoly(0.52, 0.14, 0.74, 0.18, cy6, 'cs-ui-ink'));
          g6.appendChild(csIsoPoly(0.05, 0.21, 0.62, 0.25, cy6, 'cs-ui-ink'));

          if (railFrac > 0) {
            g6.appendChild(csIsoPoly(0.04, 0.33, railFrac - 0.01, 0.91, cy6, 'cs-ui-rail'));
          }

          [0, 1, 2].forEach(function (i) {
            var cw = (spineW - 0.04) / 3;
            var u0 = spineStart + i * (cw + 0.02);
            g6.appendChild(csIsoPoly(u0, 0.33, u0 + cw, 0.49, cy6, 'cs-ui-row'));
            g6.appendChild(csIsoPoly(u0 + 0.02, 0.36, u0 + cw * 0.66, 0.39, cy6, 'cs-ui-ink'));
          });

          [0.54, 0.61, 0.68].forEach(function (v, idx) {
            g6.appendChild(csIsoPoly(spineStart, v, 0.96, v + 0.046, cy6, 'cs-ui-row'));
            g6.appendChild(csIsoPoly(spineStart + 0.10, v + 0.013, spineStart + 0.28, v + 0.032, cy6, idx === 0 ? 'cs-ui-accent' : 'cs-ui-ink'));
          });

          var dFloat = csEl('g', { class: 'cs-float-card' });
          [0, 1, 2].forEach(function (i) {
            var wcw = (spineW - 0.04) / 3;
            var wu0 = spineStart + i * (wcw + 0.02);
            g6.appendChild(csIsoPoly(wu0, 0.77, wu0 + wcw, 0.91, cy6, 'cs-card-shadow'));
            csIsoBlock(dFloat, wu0, 0.77, wu0 + wcw, 0.91, cy6, 5, 2.4, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r');
          });
          g6.appendChild(dFloat);
        }
      }

      renderLiveSiteWindow();
    }

    function setCsActiveLayer(num) {
      var n = Number(num);
      csLayers.forEach(function (el) {
        var l = Number(el.getAttribute('data-cs-layer'));
        el.classList.toggle('is-active', l === n);
        el.classList.toggle('is-upstream', l > n);
        el.classList.toggle('is-below', l < n);
      });
      csConduits.forEach(function (c) {
        var cid = Number(c.getAttribute('data-cs-conduit'));
        c.classList.toggle('is-upstream', cid >= n);
      });
    }

    function fireCsUpstream(startLayer) {
      if (!csSvg) return;
      var blocked = getTrippedIds().length > 0;
      for (var c = startLayer; c <= 5; c++) {
        (function (cid) {
          var cg = csSvg.querySelector('.cs-conduit[data-cs-conduit="' + cid + '"]');
          if (!cg || cg.classList.contains('is-blocked')) return;
          cg.classList.add('is-firing');
          window.setTimeout(function () { cg.classList.remove('is-firing'); }, 1000);
        })(c);
      }
      var maxLayer = blocked ? 5 : 6;
      for (var l = startLayer; l <= maxLayer; l++) {
        (function (lid) {
          var el = csSvg.querySelector('.cs-layer[data-cs-layer="' + lid + '"]');
          if (!el) return;
          window.setTimeout(function () {
            el.classList.remove('is-rippling');
            void el.offsetWidth;
            el.classList.add('is-rippling');
          }, (lid - startLayer) * 85);
        })(l);
      }
    }

    // Modal Open / Close Choreography
    var closeTimer = null;
    var explodeTimer = null;

    function updateDoorwayTransformOrigin() {
      if (!archDoor || !modalCard) return;
      var dRect = archDoor.getBoundingClientRect();
      var vw = Math.max(300, window.innerWidth);
      var vh = Math.max(300, window.innerHeight);
      var ox = ((dRect.left + dRect.width * 0.5) / vw) * 100;
      var oy = ((dRect.top + dRect.height * 0.5) / vh) * 100;
      ox = Math.max(4, Math.min(96, ox));
      oy = Math.max(4, Math.min(96, oy));
      modalCard.style.setProperty('--arch-origin-x', ox.toFixed(1) + '%');
      modalCard.style.setProperty('--arch-origin-y', oy.toFixed(1) + '%');
    }

    function setPageBackgroundInert(isInert) {
      ['.masthead', 'main', 'footer'].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (!el) return;
        el.inert = isInert;
        if (isInert) el.setAttribute('aria-hidden', 'true');
        else el.removeAttribute('aria-hidden');
      });
    }

    function openArchChamber() {
      if (csState.isOpen) return;
      csState.isOpen = true;
      archModalOpen = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        lastFrameTime = 0;
      }
      if (closeTimer) { window.clearTimeout(closeTimer); closeTimer = null; }
      if (explodeTimer) { window.clearTimeout(explodeTimer); explodeTimer = null; }

      updateDoorwayTransformOrigin();
      if (archDoor) archDoor.setAttribute('aria-expanded', 'true');
      setCsActiveLayer(1);

      if (csSvg && !reduced) {
        csSvg.classList.add('is-collapsed');
      } else if (csSvg) {
        csSvg.classList.remove('is-collapsed');
      }
      if (explodeBtn) {
        explodeBtn.setAttribute('aria-pressed', 'false');
        explodeBtn.textContent = 'Collapse';
      }

      csRoot.hidden = false;
      csRoot.classList.add('is-open');
      document.documentElement.classList.add('is-arch-open');
      setPageBackgroundInert(true);

      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          if (!csState.isOpen) return;
          csRoot.classList.add('is-visible');
          if (!reduced && csSvg) {
            explodeTimer = window.setTimeout(function () {
              if (!csState.isOpen) return;
              csSvg.classList.remove('is-collapsed');
              fireCsUpstream(1);
            }, 150);
          }
          if (modalBody) modalBody.scrollTop = 0;
          if (chaptersScroll) {
            chaptersScroll.scrollTop = 0;
            chaptersScroll.focus({ preventScroll: true });
          }
        });
      });
    }

    function closeArchChamber() {
      if (!csState.isOpen) return;
      csState.isOpen = false;
      if (explodeTimer) { window.clearTimeout(explodeTimer); explodeTimer = null; }

      updateDoorwayTransformOrigin();
      setPageBackgroundInert(false);
      if (archDoor) archDoor.setAttribute('aria-expanded', 'false');

      if (csSvg && !reduced) {
        csSvg.classList.add('is-collapsed');
      }
      csRoot.classList.remove('is-visible');
      document.documentElement.classList.remove('is-arch-open');

      if (window.location.hash === '#architecture') {
        try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
      }

      closeTimer = window.setTimeout(function () {
        csRoot.classList.remove('is-open');
        csRoot.hidden = true;
        archModalOpen = false;
        wakeCanvasLoop();
        if (archDoor) archDoor.focus({ preventScroll: true });
      }, reduced ? 20 : 380);
    }

    csRoot.querySelectorAll('[data-cs-close]').forEach(function (el) {
      el.addEventListener('click', function () {
        closeArchChamber();
      });
    });

    document.querySelectorAll('.masthead a[href^="#"], .masthead .mast-brand a').forEach(function (navLink) {
      navLink.addEventListener('click', function () {
        if (csState.isOpen) closeArchChamber();
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && csState.isOpen) {
        e.preventDefault();
        closeArchChamber();
      }
    });

    // Layer Selection & Scroll Focus
    var observedChapters = Array.prototype.slice.call(csRoot.querySelectorAll('[data-cs-observe]'));

    csLayers.forEach(function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-cs-layer');
        setCsActiveLayer(id);
        var chap = document.getElementById('layer-' + id);
        if (chap) chap.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      });
    });

    var scrollTick = false;
    function syncActiveChapterFromScroll() {
      scrollTick = false;
      if (!csState.isOpen || !observedChapters.length) return;
      var scroller = (window.innerWidth <= 1120 && modalBody) ? modalBody : chaptersScroll;
      if (!scroller) return;
      var sRect = scroller.getBoundingClientRect();
      var probeY = sRect.top + sRect.height * 0.36;
      var bestId = observedChapters[0].getAttribute('data-cs-observe');
      for (var i = 0; i < observedChapters.length; i++) {
        var cRect = observedChapters[i].getBoundingClientRect();
        if (cRect.top <= probeY) {
          bestId = observedChapters[i].getAttribute('data-cs-observe');
        }
      }
      setCsActiveLayer(bestId);
    }

    function onChamberScroll() {
      if (!scrollTick) {
        scrollTick = true;
        window.requestAnimationFrame(syncActiveChapterFromScroll);
      }
    }
    if (chaptersScroll) chaptersScroll.addEventListener('scroll', onChamberScroll, { passive: true });
    if (modalBody) modalBody.addEventListener('scroll', onChamberScroll, { passive: true });

    if (explodeBtn && csSvg) {
      explodeBtn.addEventListener('click', function () {
        var collapsed = csSvg.classList.toggle('is-collapsed');
        explodeBtn.setAttribute('aria-pressed', collapsed ? 'true' : 'false');
        explodeBtn.textContent = collapsed ? 'Explode' : 'Collapse';
        if (!collapsed) fireCsUpstream(1);
      });
    }

    // Live Controls: Layer 01 Rail Ratio
    csRoot.querySelectorAll('#cs-rail-tabs [data-cs-rail]').forEach(function (rBtn) {
      rBtn.addEventListener('click', function () {
        csState.railCols = Number(rBtn.getAttribute('data-cs-rail'));
        if (csState.vpMode !== 'desktop') {
          csState.vpMode = 'desktop';
          csRoot.querySelectorAll('[data-cs-vp]').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-cs-vp') === 'desktop');
          });
        }
        csRoot.querySelectorAll('#cs-rail-tabs [data-cs-rail]').forEach(function (b) {
          b.classList.toggle('is-active', b === rBtn);
        });
        renderFullCausalStack();
        fireCsUpstream(1);
      });
    });

    // Layer 02: Polarity Sync & Swatch Copy
    function syncCsPolarityUI(pol, shouldFire) {
      csRoot.querySelectorAll('#cs-polarity-tabs [data-cs-pol]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-cs-pol') === pol);
      });
      renderFullCausalStack();
      if (shouldFire) fireCsUpstream(2);
    }

    csRoot.querySelectorAll('#cs-polarity-tabs [data-cs-pol]').forEach(function (pBtn) {
      pBtn.addEventListener('click', function () {
        var pol = pBtn.getAttribute('data-cs-pol');
        try { localStorage.setItem('jm-theme', pol); } catch (_) {}
        applyTheme(pol);
        repaintAllCanvases();
        fireCsUpstream(2);
      });
    });

    onArchThemeSync = function (pol) {
      syncCsPolarityUI(pol, false);
    };

    csRoot.querySelectorAll('[data-cs-copy]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var val = chip.getAttribute('data-cs-copy');
        var st = chip.querySelector('strong');
        var orig = st ? st.textContent : '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(val).catch(function () {});
        }
        chip.classList.add('is-copied');
        if (st) st.textContent = 'Copied ✓';
        window.setTimeout(function () {
          chip.classList.remove('is-copied');
          if (st) st.textContent = orig;
        }, 1000);
        fireCsUpstream(2);
      });
    });

    // Layer 03: Brand Scopes
    function setCsBrand(key) {
      var d = csBrandData[key];
      if (!d) return;
      csState.brand = key;
      csRoot.setAttribute('data-cs-brand', key);
      csRoot.querySelectorAll('#cs-brand-tabs [data-cs-brand-btn]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-cs-brand-btn') === key);
      });
      var bProj = document.getElementById('cs-brand-proj');
      var bWordmark = document.getElementById('cs-brand-wordmark');
      var bArrow = document.getElementById('cs-brand-arrow');
      var bDesc = document.getElementById('cs-brand-desc');
      if (bProj) bProj.textContent = d.proj;
      if (bWordmark) bWordmark.textContent = d.wordmark;
      if (bArrow) bArrow.textContent = d.arrow;
      if (bDesc) bDesc.innerHTML = d.descHtml;
      renderFullCausalStack();
      fireCsUpstream(3);
    }

    csRoot.querySelectorAll('#cs-brand-tabs [data-cs-brand-btn]').forEach(function (bBtn) {
      bBtn.addEventListener('click', function () {
        setCsBrand(bBtn.getAttribute('data-cs-brand-btn'));
      });
    });

    if (csSvg) {
      csSvg.querySelectorAll('[data-cs-brand-tile]').forEach(function (tile) {
        tile.addEventListener('click', function (e) {
          e.stopPropagation();
          setCsBrand(tile.getAttribute('data-cs-brand-tile'));
          setCsActiveLayer(3);
        });
      });
    }

    // Layer 04: Frost Blur & Contours
    var blurSlider = document.getElementById('cs-blur-slider');
    var wavesBtn = document.getElementById('cs-waves-toggle');
    if (blurSlider) {
      blurSlider.addEventListener('input', function () {
        csState.blurPx = Number(blurSlider.value);
        csRoot.style.setProperty('--cs-glass-blur', csState.blurPx + 'px');
        var readout = document.getElementById('cs-blur-readout');
        if (readout) readout.textContent = csState.blurPx + 'px';
      });
      blurSlider.addEventListener('change', function () {
        fireCsUpstream(4);
      });
    }
    if (wavesBtn) {
      wavesBtn.addEventListener('click', function () {
        csState.wavesOn = !csState.wavesOn;
        wavesBtn.classList.toggle('is-active', csState.wavesOn);
        wavesBtn.textContent = csState.wavesOn ? 'Contours: On' : 'Contours: Off';
        var demoWaves = document.getElementById('cs-glass-waves-demo');
        if (demoWaves) demoWaves.classList.toggle('is-off', !csState.wavesOn);
        renderFullCausalStack();
        fireCsUpstream(4);
      });
    }

    // Layer 05: Release Gate Switches
    function syncGateStateUI(lastToggledId) {
      var tripped = getTrippedIds();
      var isBlocked = tripped.length > 0;

      csRoot.querySelectorAll('#cs-gate-list [data-cs-gate]').forEach(function (sw) {
        var gid = Number(sw.getAttribute('data-cs-gate'));
        var fail = !!csState.trippedGates[gid];
        sw.classList.toggle('is-fail', fail);
        sw.setAttribute('aria-pressed', fail ? 'true' : 'false');
        var st = sw.querySelector('.cs-gate-state');
        if (st) st.textContent = fail ? 'CLOSED' : 'OPEN';
      });

      var resetBtn = document.getElementById('cs-gate-reset');
      if (resetBtn) resetBtn.hidden = !isBlocked;

      if (csSvg) csSvg.classList.toggle('is-blocked', isBlocked);

      var logEl = document.getElementById('cs-gate-log');
      if (logEl) {
        logEl.classList.toggle('is-fail', isBlocked);
        if (!isBlocked) {
          logEl.textContent = 'All 6 gates open · deploy permitted.';
        } else {
          var focusId = (lastToggledId && csState.trippedGates[lastToggledId]) ? lastToggledId : tripped[0];
          logEl.textContent = gateSpecs[focusId];
        }
      }

      renderFullCausalStack();
      fireCsUpstream(4);
    }

    function toggleGateChannel(gid) {
      csState.trippedGates[gid] = !csState.trippedGates[gid];
      syncGateStateUI(gid);
    }

    csRoot.querySelectorAll('#cs-gate-list [data-cs-gate]').forEach(function (sw) {
      sw.addEventListener('click', function () {
        toggleGateChannel(Number(sw.getAttribute('data-cs-gate')));
      });
    });

    var gateResetBtn = document.getElementById('cs-gate-reset');
    if (gateResetBtn) {
      gateResetBtn.addEventListener('click', function () {
        csState.trippedGates = {};
        syncGateStateUI(0);
      });
    }

    // Global Compiled Target Switcher (Morphs Layers 01 -> 06)
    function setCsViewport(vp) {
      if (vp !== 'desktop' && vp !== 'mobile' && vp !== 'essay' && vp !== 'llms') return;
      csState.vpMode = vp;
      csRoot.querySelectorAll('[data-cs-vp]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-cs-vp') === vp);
      });
      renderFullCausalStack();
      fireCsUpstream(1);
    }

    csRoot.querySelectorAll('[data-cs-vp]').forEach(function (vBtn) {
      vBtn.addEventListener('click', function () {
        setCsViewport(vBtn.getAttribute('data-cs-vp'));
      });
    });

      syncCsPolarityUI(document.documentElement.getAttribute('data-theme') === 'paper' ? 'paper' : 'ink', false);
      archApi = { open: openArchChamber, close: closeArchChamber };
      return archApi;
    }

    if (archDoor) {
      archDoor.addEventListener('pointerenter', function () { ensureArchChamber(); }, { once: true, passive: true });
      archDoor.addEventListener('focus', function () { ensureArchChamber(); }, { once: true, passive: true });
      archDoor.addEventListener('click', function (e) {
        e.preventDefault();
        ensureArchChamber().open();
      });
    }

    // Never auto-open on page reload; clear any stale #architecture hash cleanly
    if (window.location.hash === '#architecture') {
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (_) {}
    }
  }

  ensureLoop();
})();
