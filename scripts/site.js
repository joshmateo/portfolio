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

  // Cap DPR at 2 and total backing-store pixels at 4 MP; skip reallocation when unchanged
  function fitCanvas(canvas, w, h, maxPixels) {
    var limit = maxPixels || 4000000;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h * dpr * dpr > limit) {
      dpr = Math.max(1, Math.sqrt(limit / (w * h)));
    }
    var targetW = Math.round(w * dpr);
    var targetH = Math.round(h * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    return dpr;
  }

  // Cached trig lookup tables per point count to avoid redundant cos/sin calls every frame
  var trigCache = {};
  function getTrigTable(n) {
    if (trigCache[n]) return trigCache[n];
    var theta = new Float32Array(n);
    var cos = new Float32Array(n);
    var sin = new Float32Array(n);
    var step = (Math.PI * 2) / n;
    for (var i = 0; i < n; i++) {
      var a = i * step;
      theta[i] = a;
      cos[i] = Math.cos(a);
      sin[i] = Math.sin(a);
    }
    trigCache[n] = { theta: theta, cos: cos, sin: sin };
    return trigCache[n];
  }

  // Reusable scratch buffers to avoid per-frame Float32Array GC allocations
  var sculptBufX = new Float32Array(120);
  var sculptBufY = new Float32Array(120);
  var ftBufX = new Float32Array(104);
  var ftBufY = new Float32Array(104);
  var caseBufX = new Float32Array(120);
  var caseBufY = new Float32Array(120);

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

      var trig = getTrigTable(ptsCount);
      for (var i = 0; i < ptsCount; i++) {
        var theta = trig.theta[i];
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
        var lx = trig.cos[i] * rx;
        var ly = trig.sin[i] * ry;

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
        var pAlpha = 0.05 + 0.31 * depthBell;
        var pr = Math.round(58 + 75 * d);
        var pg = Math.round(42 - 9 * d);
        var pb = Math.round(50 + 32 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        ctx.fillStyle = 'rgba(12, 13, 15, 0.09)';
        var dAlpha = 0.045 + 0.36 * depthBell;
        var rCol = Math.round(202 - 6 * d);
        var gCol = Math.round(142 - 65 * d);
        var bCol = Math.round(168 - 33 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }

      ctx.lineWidth = 0.94 - d * 0.26;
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

  function updateVinylContourTrack(pathEl, textPathEl, p, baseR, targetSvgR, spinOffset) {
    if (!pathEl || !vinylSize || !baseR) return;
    var svgPerPx = 240 / vinylSize;
    var targetPx = targetSvgR / svgPerPx;
    // Exact radial scale so outer (98) and mid (74) never collide even on 390px mobile,
    // while solving contour depth d for the matching organic wave shape & tilt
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

    var segs = 64;
    var xs = new Array(segs);
    var ys = new Array(segs);
    var perim = 0;
    for (var i = 0; i < segs; i++) {
      var theta = spinOffset + (i / segs) * Math.PI * 2;
      var rMod = 1.0
        - 0.20 * Math.exp(-Math.pow(angDiff(theta, -1.1 + Math.sin(localT * 0.4) * 0.08) / 0.58, 2))
        - 0.15 * Math.exp(-Math.pow(angDiff(theta, 1.45 + Math.cos(localT * 0.36) * 0.08) / 0.54, 2))
        + 0.08 * Math.cos(theta * 2 + localT * 0.35)
        + 0.035 * Math.sin(theta * 3 - localT * 0.28);
      var lx = Math.cos(theta) * baseR * scale * ax * rMod * svgPerPx;
      var ly = Math.sin(theta) * baseR * scale * ay * rMod * svgPerPx;
      xs[i] = 120 + lx * cosT - ly * sinT;
      ys[i] = 120 + lx * sinT + ly * cosT;
      if (i > 0) {
        perim += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      }
    }
    perim += Math.hypot(xs[0] - xs[segs - 1], ys[0] - ys[segs - 1]);

    // Smooth closed quadratic Bezier path matching the canvas contour geometry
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

    var slices = 46;
    var ptsCount = 104;
    var baseR = Math.max(ftW * 0.46, 540);
    var frontX = ftCenterX;
    var frontY = ftCenterY;
    var ptsX = ftBufX;
    var ptsY = ftBufY;

    // Advance vinyl text orbit along the living contour (pauses smoothly on hover or reduced motion)
    var dp = p - vinylLastPhase;
    vinylLastPhase = p;
    if (!reduced && !vinylHovered && dp > 0 && dp < 1) {
      vinylSpin = (vinylSpin + dp * 0.085) % (Math.PI * 2);
    }
    updateVinylContourTrack(vinylOuterPath, vinylOuterTextPath, p, baseR, 98, vinylSpin);
    updateVinylContourTrack(vinylMidPath, vinylMidTextPath, p, baseR, 74, vinylSpin);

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

      var ftTrig = getTrigTable(ptsCount);
      var a1 = -1.1 + Math.sin(localT * 0.4) * 0.08;
      var a2 = 1.45 + Math.cos(localT * 0.36) * 0.08;
      var scaleX = baseR * scale * ax;
      var scaleY = baseR * scale * ay;
      for (var i = 0; i < ptsCount; i++) {
        var theta = ftTrig.theta[i];
        var ad1 = angDiff(theta, a1) / 0.58;
        var ad2 = angDiff(theta, a2) / 0.54;
        var rMod = 1.0
          - 0.20 * Math.exp(-ad1 * ad1)
          - 0.15 * Math.exp(-ad2 * ad2)
          + 0.08 * Math.cos(theta * 2 + localT * 0.35)
          + 0.035 * Math.sin(theta * 3 - localT * 0.28);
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

      var cTrig = getTrigTable(ptsCount);
      for (var i = 0; i < ptsCount; i++) {
        var theta = cTrig.theta[i];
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
        var lx = cTrig.cos[i] * rx;
        var ly = cTrig.sin[i] * ry;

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
      var alpha = Math.min(0.88, (isPaper ? 0.46 : 0.56) * aBoost * outerRamp * abyssFade);

      ctx.strokeStyle = 'rgba(' + sr + ',' + sg + ',' + sb + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.98 - d * 0.38;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCaseHero(p) {
    renderExtrudedContour(caseCtx, chW, chH, chDpr, caseSlug, p, chPtrActive, chSmoothX, chSmoothY, 74, 120);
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
    renderExtrudedContour(plateCtx, plW, plH, plDpr, activePlateCase, p, 0, 0, 0, 50, 96, 1.48, 0.86);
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

    var slices = 68;
    var ptsCount = 120;
    var baseRadius = Math.max(abW * 0.50, abH * 0.72);
    var magR = Math.min(abW, abH) * 0.3;
    var magR2 = magR * magR;

    // Anchored on the left behind "I make things for the internet", receding smoothly into depth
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

      // Exact same traveling wave sequencing as #hero-sculpture
      var localT = p - d * 1.85;
      // Distinct counter-clockwise torsion with richer rotation than home
      var tilt = 0.52 - d * 1.02 + Math.sin(p * 0.28) * 0.045;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      // Unique About-page sculpted form: 3 deep asymmetric canyons + 2 bold opposing crests
      var cove1 = -1.45 + Math.sin(localT * 0.40) * 0.11;
      var cove2 = 0.35 + Math.cos(localT * 0.36) * 0.11;
      var cove3 = 2.42 + Math.sin(localT * 0.44 + 0.7) * 0.10;
      var crest1 = -0.52 + Math.cos(localT * 0.34) * 0.09;
      var crest2 = 1.48 + Math.sin(localT * 0.32 + 0.4) * 0.09;

      for (var i = 0; i < ptsCount; i++) {
        var theta = trig.theta[i];
        var d1 = angDiff(theta, cove1) / 0.46;
        var d2 = angDiff(theta, cove2) / 0.42;
        var d3 = angDiff(theta, cove3) / 0.48;
        var r1 = angDiff(theta, crest1) / 0.44;
        var r2 = angDiff(theta, crest2) / 0.46;

        var rMod =
          1.0
          - 0.34 * Math.exp(-d1 * d1)
          - 0.28 * Math.exp(-d2 * d2)
          - 0.24 * Math.exp(-d3 * d3)
          + 0.20 * Math.exp(-r1 * r1)
          + 0.16 * Math.exp(-r2 * r2)
          + 0.038 * Math.sin(theta * 2 - localT * 0.55)
          + 0.024 * Math.cos(theta * 4 + localT * 0.48);

        var rx = baseRadius * scale * 0.94 * rMod;
        var ry = baseRadius * scale * 1.22 * rMod;
        var lx = trig.cos[i] * rx;
        var ly = trig.sin[i] * ry;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (abHover > 0.003) {
          var dx = px - abSmoothX;
          var dy = py - abSmoothY;
          var dist2 = dx * dx + dy * dy;
          var w = Math.exp(-dist2 / magR2);
          var depthWeight = 1 - d * 0.45;
          var swell = w * 56 * abHover * depthWeight;
          px += (dx / magR) * swell;
          py += (dy / magR) * swell;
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

      // Exact same volumetric fill, depthBell luminosity & palette as #hero-sculpture
      var depthBell = Math.sin(d * Math.PI * 0.92 + 0.1) * Math.pow(1 - d * 0.72, 0.9);
      if (isPaper) {
        ctx.fillStyle = 'rgba(234, 232, 225, 0.08)';
        var pAlpha = 0.05 + 0.31 * depthBell;
        var pr = Math.round(58 + 75 * d);
        var pg = Math.round(42 - 9 * d);
        var pb = Math.round(50 + 32 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        ctx.fillStyle = 'rgba(12, 13, 15, 0.09)';
        var dAlpha = 0.045 + 0.36 * depthBell;
        var rCol = Math.round(202 - 6 * d);
        var gCol = Math.round(142 - 65 * d);
        var bCol = Math.round(168 - 33 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }

      ctx.lineWidth = 0.94 - d * 0.26;
      ctx.fill();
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

  // Track viewport visibility per canvas so offscreen canvases & hidden tabs use 0% CPU
  var vis = { sculpt: !!sculptCanvas, footer: !!ftCanvas, caseHero: !!caseCanvas, about: !!abCanvas };
  var rafId = 0;
  var lastFrameTime = 0;

  function hasActiveCanvas() {
    return !!((sculptCtx && vis.sculpt) || (ftCtx && vis.footer) || (caseCtx && vis.caseHero) || (abCtx && vis.about) || (plateVisible && hoverPlate));
  }

  function ensureLoop() {
    if (reduced || document.hidden || rafId || !hasActiveCanvas()) return;
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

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
    }, { rootMargin: '150px 0px' });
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

    var dt = lastFrameTime ? Math.min(50, Math.max(0, now - lastFrameTime)) : 16.667;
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

  // 7. Interactive Design System Workbench (/system.html)
  var sysRoot = document.querySelector('[data-sys-workbench]');
  if (sysRoot) {
    var telTheme = document.getElementById('sys-tel-theme');
    var telVp = document.getElementById('sys-tel-vp');
    var gridMetrics = document.getElementById('sys-grid-metrics');

    function updateSysTelemetry() {
      if (telTheme) telTheme.textContent = document.documentElement.getAttribute('data-theme') === 'paper' ? 'Paper' : 'Ink';
      if (telVp) telVp.textContent = window.innerWidth + 'px';
      if (gridMetrics) gridMetrics.textContent = window.innerWidth <= 680 ? '6 mobile tracks' : '12 tracks · ' + window.innerWidth + 'px';
      sysRoot.querySelectorAll('[data-measure-target]').forEach(function (el) {
        var key = el.getAttribute('data-measure-target');
        var out = sysRoot.querySelector('[data-measure="' + key + '"]');
        if (out) {
          var cs = window.getComputedStyle(el);
          out.textContent = Math.round(parseFloat(cs.fontSize)) + 'px / ' + Math.round(parseFloat(cs.lineHeight)) + 'px';
        }
      });
    }
    updateSysTelemetry();
    window.addEventListener('resize', updateSysTelemetry, { passive: true });
    var themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', function () {
        window.setTimeout(updateSysTelemetry, 20);
      });
    }

    // Click-to-copy CSS token chips
    sysRoot.querySelectorAll('[data-copy-token]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var tok = chip.getAttribute('data-copy-token');
        var label = chip.querySelector('strong');
        var orig = label ? label.textContent : '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(tok).catch(function () {});
        }
        chip.classList.add('is-copied');
        if (label) label.textContent = 'Copied ✓';
        window.setTimeout(function () {
          chip.classList.remove('is-copied');
          if (label) label.textContent = orig;
        }, 1100);
      });
    });

    // Live Brand Scoping Sandbox
    var sandbox = document.getElementById('sys-brand-sandbox');
    var sbLabel = document.getElementById('sys-sb-label');
    var brandNames = {
      plum: 'SCOPE · PERSONAL SURFACE',
      netflix: 'SCOPE · NETFLIX HAWKINS',
      spotify: 'SCOPE · SPOTIFY ENCORE',
      square: 'SCOPE · SQUARE ONLINE STORE',
      amplify: 'SCOPE · AMPLIFY MARKET'
    };
    if (sandbox) {
      sandbox.querySelectorAll('[data-set-brand]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var b = btn.getAttribute('data-set-brand');
          sandbox.setAttribute('data-sys-brand', b);
          sandbox.querySelectorAll('[data-set-brand]').forEach(function (x) {
            x.classList.toggle('is-active', x === btn);
          });
          if (sbLabel && brandNames[b]) sbLabel.textContent = brandNames[b];
        });
      });
    }
  }

  /* ==========================================================================
     FULL-SITE 3D Z-AXIS EXTRUDED ARCHITECTURE MODE
     - 2D Spatial Isometric Pan & Zoom Rig (drag, 2-finger pan, wheel, zoom, presets)
     - Isometric & Flat camera modes (Angled removed)
     - 4-Tier 3D Sculptural SVG Object Extruder + Topographic Contour Terraces
     ========================================================================== */
  (function initArchitectureXray() {
    var toggle = document.getElementById('xray-toggle');
    if (!toggle) return;

    var root = document.documentElement;
    var mounted = false;
    var mainEl = document.querySelector('main');
    var footerEl = document.querySelector('footer');
    var stageRig = null;
    var worldEl = null;
    var hudInspect = null;
    var zoomValEl = null;

    // =========================================================================
    // 2D SPATIAL CAMERA PHYSICS FOR LIVE 4-DOF AXIS & SKEW PROJECTION:
    //   scale(z) rotateX(rx) rotateY(ry) rotateZ(rz) skewX(sk) translate3d(-px, -py, 0)
    // Recomputes exact inverse 2x2 Jacobian live whenever user tweaks Axis/Skew!
    // =========================================================================
    var axisState = { rx: 62, ry: 16, rz: -38, skew: 0, depth: 1.5 };
    var INV_UX = 1.15181;
    var INV_UY = -1.31140;
    var INV_VX = 0.21548;
    var INV_VY = 1.67851;
    var V_SCROLL_SIGN = 1;

    function recomputeAxisJacobian() {
      var d2r = Math.PI / 180;
      var cX = Math.cos(axisState.rx * d2r), sX = Math.sin(axisState.rx * d2r);
      var cY = Math.cos(axisState.ry * d2r), sY = Math.sin(axisState.ry * d2r);
      var cZ = Math.cos(axisState.rz * d2r), sZ = Math.sin(axisState.rz * d2r);
      var tS = Math.tan(axisState.skew * d2r);

      var A1 = cZ, B1 = cZ * tS - sZ;
      var A2 = sZ, B2 = sZ * tS + cZ;

      var M11 = cY * A1;
      var M12 = cY * B1;
      var M21 = cX * A2 + sX * sY * A1;
      var M22 = cX * B2 + sX * sY * B1;

      var det = M11 * M22 - M12 * M21;
      if (Math.abs(det) < 0.04) det = det < 0 ? -0.04 : 0.04;

      INV_UX =  M22 / det;
      INV_UY = -M12 / det;
      INV_VX = -M21 / det;
      INV_VY =  M11 / det;
      V_SCROLL_SIGN = M22 < -0.05 ? -1 : 1;
    }

    function applyAxisVars() {
      root.style.setProperty('--xray-depth', String(axisState.depth));
      if (worldEl) {
        worldEl.style.setProperty('--xray-rx', axisState.rx + 'deg');
        worldEl.style.setProperty('--xray-ry', axisState.ry + 'deg');
        worldEl.style.setProperty('--xray-rz', axisState.rz + 'deg');
        worldEl.style.setProperty('--xray-skew', axisState.skew + 'deg');
      }
      recomputeAxisJacobian();
    }

    var cam = { px: 590, py: 400, zoom: 0.48, tpx: 590, tpy: 400, tzoom: 0.48 };
    var camRaf = 0;
    var moveTimer = 0;
    var miniLensEl = null;
    var miniMapEl = null;

    function markStageMoving() {
      if (!stageRig) return;
      stageRig.classList.add('is-moving');
      if (moveTimer) clearTimeout(moveTimer);
      moveTimer = setTimeout(function () {
        if (stageRig) stageRig.classList.remove('is-moving');
      }, 160);
    }

    function getWorldMetrics() {
      var isMob = root.getAttribute('data-xray-vp') === 'mobile';
      var w = isMob ? 410 : 1260;
      var h = (worldEl && worldEl.offsetHeight > 400) ? worldEl.offsetHeight : 3600;
      return { w: w, h: h };
    }

    function clampZoom(z) {
      return Math.max(0.24, Math.min(1.25, z));
    }

    function clampPageCoords() {
      var m = getWorldMetrics();
      var padX = m.w <= 420 ? 40 : 80;
      var padY = 120;
      cam.tpx = Math.max(padX, Math.min(m.w - padX, cam.tpx));
      cam.tpy = Math.max(padY, Math.min(Math.max(padY + 100, m.h - padY), cam.tpy));
    }

    function updateMiniMap() {
      if (!miniLensEl) return;
      var m = getWorldMetrics();
      var u = Math.max(0, Math.min(1, cam.px / m.w));
      var v = Math.max(0, Math.min(1, cam.py / m.h));
      miniLensEl.style.left = (u * 100).toFixed(1) + '%';
      miniLensEl.style.top = (v * 100).toFixed(1) + '%';
      var scaleBox = Math.max(0.55, Math.min(1.8, 0.54 / cam.zoom));
      miniLensEl.style.transform = 'scale(' + scaleBox.toFixed(2) + ')';
    }

    function applyCamImmediate() {
      if (!worldEl) return;
      worldEl.style.setProperty('--page-x', cam.px.toFixed(1) + 'px');
      worldEl.style.setProperty('--page-y', cam.py.toFixed(1) + 'px');
      worldEl.style.setProperty('--cam-zoom', cam.zoom.toFixed(3));
      if (zoomValEl) zoomValEl.textContent = Math.round(cam.zoom * 100) + '%';
      updateMiniMap();
    }

    // Direct 1:1 instant camera update for trackpad two-finger scroll & mouse drag (zero mushy lag!)
    function commitDirectCam() {
      if (camRaf) {
        cancelAnimationFrame(camRaf);
        camRaf = 0;
      }
      clampPageCoords();
      cam.px = cam.tpx;
      cam.py = cam.tpy;
      cam.zoom = cam.tzoom;
      applyCamImmediate();
    }

    // Convert a screen-pixel delta (dsx, dsy) into exact local page delta (dpx, dpy)
    function panByScreenDelta(dsx, dsy) {
      markStageMoving();
      var z = cam.tzoom;
      var sx = dsx / z;
      var sy = dsy / z;
      var du = INV_UX * sx + INV_UY * sy;
      var dv = INV_VX * sx + INV_VY * sy;
      cam.tpx -= du;
      cam.tpy -= dv;
      commitDirectCam();
    }

    // Cursor-anchored pinch/Ctrl+wheel zoom
    function zoomAtScreenPoint(newZoom, clientX, clientY) {
      markStageMoving();
      var z1 = cam.tzoom;
      var z2 = clampZoom(newZoom);
      if (Math.abs(z2 - z1) < 0.0005) return;
      if (stageRig && clientX !== undefined && clientY !== undefined) {
        var r = stageRig.getBoundingClientRect();
        var sx = (clientX - (r.left + r.width / 2 - 120)) / z1;
        var sy = (clientY - (r.top + r.height / 2)) / z1;
        var du = INV_UX * sx + INV_UY * sy;
        var dv = INV_VX * sx + INV_VY * sy;
        var ratio = 1 - (z1 / z2);
        cam.tpx += du * ratio;
        cam.tpy += dv * ratio;
      }
      cam.tzoom = z2;
      commitDirectCam();
    }

    // Smooth animated glide ONLY for discrete preset/button jumps
    function stepCam() {
      camRaf = 0;
      var dx = cam.tpx - cam.px;
      var dy = cam.tpy - cam.py;
      var dz = cam.tzoom - cam.zoom;
      if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(dz) < 0.001) {
        cam.px = cam.tpx;
        cam.py = cam.tpy;
        cam.zoom = cam.tzoom;
        applyCamImmediate();
        return;
      }
      cam.px += dx * 0.22;
      cam.py += dy * 0.22;
      cam.zoom += dz * 0.22;
      applyCamImmediate();
      camRaf = requestAnimationFrame(stepCam);
    }

    function animateToPagePoint(px, py, targetZoom) {
      var m = getWorldMetrics();
      cam.tpx = px !== null ? px : m.w * 0.5;
      cam.tpy = py;
      if (targetZoom !== undefined) cam.tzoom = clampZoom(targetZoom);
      clampPageCoords();
      if (!camRaf) camRaf = requestAnimationFrame(stepCam);
    }

    // Classify an SVG shape leaf into one of 4 3D sculptural Z-tiers (1 = lowest datum, 4 = highest apex)
    function classifySvgLeafTier(node, idx, total) {
      var cur = node;
      while (cur && cur.tagName && cur.tagName.toLowerCase() !== 'svg') {
        var cls = (typeof cur.className === 'string' ? cur.className : (cur.getAttribute && cur.getAttribute('class'))) || '';
        if (/\b(t-focal-solid|p-focal-solid|g-fill|g-dot|t-hover-plane|t-ax-c|t-field-core)\b/.test(cls)) return 4;
        if (/\b(t-focal|p-focal|g-accent|t-ax-px|t-ax-py|t-ax-pz|t-field-mid|t-field-top)\b/.test(cls)) return 3;
        if (/\b(t-struct|p-struct|t-ax-nx|t-ax-ny|t-ax-nz|t-field-bot)\b/.test(cls)) return 2;
        if (/\b(t-hair|p-hair|g-base|t-hover-grid|t-axes-guides|t-field-flux)\b/.test(cls)) return 1;
        cur = cur.parentNode;
      }
      // Fallback: distribute unclassified shapes evenly across tiers 1-4
      return Math.min(4, Math.max(1, Math.floor((idx / Math.max(1, total)) * 4) + 1));
    }

    // Extrude flat 2D site SVG illustrations into real 4-tier CSS-3D sculptural maquettes
    function extrudeIllustrations() {
      var selectors = '.approach-glyph, .publication-glyph, .editorial-principle-glyph, .about-glyph, .next-glyph';
      var svgs = document.querySelectorAll(selectors);
      var shapeSel = 'path, line, polyline, polygon, rect, circle, ellipse';

      svgs.forEach(function (svg) {
        if (svg.classList.contains('xray-svg-source')) return;
        var parent = svg.parentElement;
        if (!parent) return;

        // Ensure unbroken preserve-3d chain from this illustration all the way up to .xray-world
        var anc = parent;
        while (anc && anc !== document.body && anc !== worldEl) {
          anc.classList.add('xray-3d-chain');
          anc = anc.parentElement;
        }

        var leaves = svg.querySelectorAll(shapeSel);
        if (!leaves.length) return;
        var tiersAssigned = [];
        for (var i = 0; i < leaves.length; i++) {
          tiersAssigned.push(classifySvgLeafTier(leaves[i], i, leaves.length));
        }

        svg.classList.add('xray-svg-source');

        var obj = document.createElement('div');
        obj.className = 'xray-3d-object';
        obj.setAttribute('aria-hidden', 'true');
        obj.innerHTML =
          '<div class="xray-3d-plinth"></div>' +
          '<span class="xray-3d-strut xray-3d-strut--tl"></span>' +
          '<span class="xray-3d-strut xray-3d-strut--tr"></span>' +
          '<span class="xray-3d-strut xray-3d-strut--bl"></span>' +
          '<span class="xray-3d-strut xray-3d-strut--br"></span>' +
          '<div class="xray-3d-cap"></div>';

        for (var tier = 1; tier <= 4; tier++) {
          var hasAny = false;
          for (var k = 0; k < tiersAssigned.length; k++) {
            if (tiersAssigned[k] === tier) { hasAny = true; break; }
          }
          if (!hasAny) continue;

          var clone = svg.cloneNode(true);
          clone.classList.remove('xray-svg-source');
          clone.removeAttribute('id');
          clone.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });

          var cloneLeaves = clone.querySelectorAll(shapeSel);
          for (var m = 0; m < cloneLeaves.length; m++) {
            if (tiersAssigned[m] !== tier && cloneLeaves[m].parentNode) {
              cloneLeaves[m].parentNode.removeChild(cloneLeaves[m]);
            }
          }

          var tierWrap = document.createElement('div');
          tierWrap.className = 'xray-3d-tier xray-3d-tier--' + tier;
          tierWrap.appendChild(clone);
          obj.appendChild(tierWrap);
        }

        parent.appendChild(obj);
      });

      // Add stepped 3D topographic elevation terraces to procedural contour canvases
      document.querySelectorAll('.hero-sculpture-wrap, .hero-texture-clip, .footer-texture-clip').forEach(function (clip) {
        if (clip.querySelector('.xray-topo-terrace')) return;
        var t1 = document.createElement('div');
        t1.className = 'xray-topo-terrace xray-topo-terrace--1';
        t1.setAttribute('aria-hidden', 'true');
        var t2 = document.createElement('div');
        t2.className = 'xray-topo-terrace xray-topo-terrace--2';
        t2.setAttribute('aria-hidden', 'true');
        clip.appendChild(t1);
        clip.appendChild(t2);
      });

      // Guarantee unbroken preserve-3d ancestor chains for all Z-extruded headings, cards & ledgers
      var zTargets = '.hero-h1, .manifesto-copy, .work-title, .case-hero-h1, .article-h1, .hero-meta-band, .hero-bottom, .section-rail, .approach-row, .poster-row, .publication-card, .next-card, .about-spine-item, .case-plate, .article-hero-meta';
      document.querySelectorAll(zTargets).forEach(function (el) {
        var anc = el.parentElement;
        while (anc && anc !== document.body && anc !== worldEl) {
          anc.classList.add('xray-3d-chain');
          anc = anc.parentElement;
        }
      });
    }

    function mountOverlay() {
      if (mounted) return;
      mounted = true;

      // 1. Wrap <main> + <footer> inside .xray-stage-rig > .xray-world (display: contents when off)
      if (mainEl && mainEl.parentNode) {
        stageRig = document.createElement('div');
        stageRig.className = 'xray-stage-rig';
        worldEl = document.createElement('div');
        worldEl.className = 'xray-world';

        mainEl.parentNode.insertBefore(stageRig, mainEl);
        stageRig.appendChild(worldEl);
        worldEl.appendChild(mainEl);
        if (footerEl) worldEl.appendChild(footerEl);

        // Inject localized per-section Z=0 base slab, Z=+54px grid sheet & 4 vertical Z-axis laser pillars
        // (eliminates 3800px full-page mega-quads that cause Chromium BSP polygon-splitting flicker!)
        var sections = worldEl.querySelectorAll('main > section, main > article, footer');
        sections.forEach(function (sec) {
          if (sec.querySelector('.xray-sec-base')) return;
          var frag = document.createDocumentFragment();
          var base = document.createElement('div');
          base.className = 'xray-sec-base';
          base.setAttribute('aria-hidden', 'true');
          frag.appendChild(base);

          var grid = document.createElement('div');
          grid.className = 'xray-sec-grid';
          grid.setAttribute('aria-hidden', 'true');
          frag.appendChild(grid);

          ['tl', 'tr', 'bl', 'br'].forEach(function (corner) {
            var pil = document.createElement('span');
            pil.className = 'xray-sec-pillar xray-sec-pillar--' + corner;
            pil.setAttribute('aria-hidden', 'true');
            frag.appendChild(pil);
          });
          sec.insertBefore(frag, sec.firstChild);
        });
      }

      // 2. Extrude all site SVG illustrations into 4-tier 3D sculptural objects
      extrudeIllustrations();

      // 3. Build dynamic section jump buttons for the current page
      var jumpPresetsHtml = '<button type="button" class="xray-hud-btn" data-xray-jump="overview">Overview</button>' +
                            '<button type="button" class="xray-hud-btn is-active" data-xray-jump="hero">Hero</button>';
      var sectionCandidates = [
        { sel: '#approach', label: 'Approach 3D' },
        { sel: '#work', label: 'Work' },
        { sel: '#writing', label: 'Writing 3D' },
        { sel: '.about-spine', label: 'Timeline 3D' },
        { sel: '.case-chapter', label: 'Chapters' },
        { sel: '.article-body', label: 'Essay' },
        { sel: 'footer', label: 'Footer' }
      ];
      sectionCandidates.forEach(function (c) {
        if (document.querySelector(c.sel)) {
          jumpPresetsHtml += '<button type="button" class="xray-hud-btn" data-xray-jump-sel="' + c.sel + '">' + c.label + '</button>';
        }
      });

      // 4. Right-Side Extruded Layer Stack Legend Pills (05 -> 00)
      var legend = document.createElement('aside');
      legend.className = 'xray-legend';
      legend.setAttribute('aria-label', 'Extruded 3D layer stack');
      legend.innerHTML =
        '<button type="button" class="xray-pill" data-xray-layer="5"><strong>05 · 3D Sculptures &amp; Glass</strong><span>Z +372–600px · 4-Tier Maquettes</span></button>' +
        '<button type="button" class="xray-pill" data-xray-layer="4"><strong>04 · Composed Typography</strong><span>Z +354px · Carrier Glass Sheets</span></button>' +
        '<button type="button" class="xray-pill" data-xray-layer="3"><strong>03 · Structural UI &amp; Plates</strong><span>Z +258px · Shadowed Section Cards</span></button>' +
        '<button type="button" class="xray-pill" data-xray-layer="2"><strong>02 · Topographic Contours</strong><span>Z +168–264px · Stepped Relief</span></button>' +
        '<button type="button" class="xray-pill" data-xray-layer="1"><strong>01 · 12-Col Swiss Grid</strong><span>Z +81px · Per-Section Glass</span></button>' +
        '<button type="button" class="xray-pill" data-xray-layer="0"><strong>00 · Base Polarity Slabs</strong><span>Z 0px · 33 Semantic Tokens</span></button>';
      document.body.appendChild(legend);

      var lockedLayer = null;
      legend.querySelectorAll('[data-xray-layer]').forEach(function (pill) {
        var id = pill.getAttribute('data-xray-layer');
        pill.addEventListener('mouseenter', function () {
          if (lockedLayer !== null) return;
          if (id !== '0') root.setAttribute('data-xray-focus', id);
          else root.removeAttribute('data-xray-focus');
        });
        pill.addEventListener('mouseleave', function () {
          if (lockedLayer !== null) return;
          root.removeAttribute('data-xray-focus');
        });
        pill.addEventListener('click', function () {
          if (lockedLayer === id) {
            lockedLayer = null;
            root.removeAttribute('data-xray-focus');
            legend.querySelectorAll('.xray-pill').forEach(function (p) { p.classList.remove('is-active'); });
          } else {
            lockedLayer = id;
            if (id !== '0') root.setAttribute('data-xray-focus', id);
            else root.removeAttribute('data-xray-focus');
            legend.querySelectorAll('.xray-pill').forEach(function (p) { p.classList.toggle('is-active', p === pill); });
          }
        });
      });

      // 5. Bottom-center spatial navigation hint pill
      var panHint = document.createElement('div');
      panHint.className = 'xray-pan-hint';
      panHint.setAttribute('aria-hidden', 'true');
      panHint.textContent = 'DRAG OR 2-FINGER SCROLL TO PAN IN 2D · PINCH / CMD+SCROLL TO ZOOM';
      document.body.appendChild(panHint);

      // 6. Left Architecture Control Rail (Angled option removed: Isometric + Flat only)
      var rail = document.createElement('aside');
      rail.className = 'xray-rail';
      rail.setAttribute('aria-label', '3D Architecture Controls');
      rail.innerHTML =
        '<div>' +
          '<div class="xray-rail-head">' +
            '<span class="xray-rail-kicker">3D EXTRUDED ARCHITECTURE</span>' +
            '<h2 class="xray-rail-title">Spatial Layer Explorer</h2>' +
          '</div>' +
          '<div class="xray-nodes">' +
            '<div class="xray-node">' +
              '<div class="xray-node-head"><span class="xray-node-label">2D Pan &amp; Zoom</span><span class="xray-node-meta" id="xray-zoom-val">48%</span></div>' +
              '<div class="xray-btn-row">' +
                '<button type="button" class="xray-hud-btn" id="xray-zoom-out" aria-label="Zoom out">−</button>' +
                '<button type="button" class="xray-hud-btn" id="xray-zoom-in" aria-label="Zoom in">+</button>' +
                '<button type="button" class="xray-hud-btn" id="xray-cam-reset">Reset</button>' +
              '</div>' +
              '<div class="xray-minimap-row">' +
                '<div class="xray-minimap" id="xray-minimap" title="Click or drag to scrub 2D camera position">' +
                  '<span class="xray-minimap-rail"></span>' +
                  '<span class="xray-minimap-lens" id="xray-minimap-lens"></span>' +
                '</div>' +
                '<div class="xray-jump-col" id="xray-jump-row">' + jumpPresetsHtml + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="xray-node">' +
              '<div class="xray-node-head"><span class="xray-node-label">Explode &amp; Skew</span><button type="button" class="xray-hud-btn" id="xray-axis-reset" style="padding:2px 6px;">Reset</button></div>' +
              '<div class="xray-axis-grid">' +
                '<label class="xray-axis-row"><span class="xray-axis-lbl">Depth</span><input type="range" id="xray-depth-slider" min="0" max="3" step="0.05" value="1.5"><span class="xray-axis-val" id="xray-depth-val">150%</span></label>' +
                '<label class="xray-axis-row"><span class="xray-axis-lbl">Pitch X</span><input type="range" id="xray-rx-slider" min="0" max="80" step="1" value="62"><span class="xray-axis-val" id="xray-rx-val">62°</span></label>' +
                '<label class="xray-axis-row"><span class="xray-axis-lbl">Roll Y</span><input type="range" id="xray-ry-slider" min="-45" max="45" step="1" value="16"><span class="xray-axis-val" id="xray-ry-val">16°</span></label>' +
                '<label class="xray-axis-row"><span class="xray-axis-lbl">Spin Z</span><input type="range" id="xray-rz-slider" min="-80" max="80" step="1" value="-38"><span class="xray-axis-val" id="xray-rz-val">-38°</span></label>' +
                '<label class="xray-axis-row"><span class="xray-axis-lbl">Skew</span><input type="range" id="xray-skew-slider" min="-35" max="35" step="1" value="0"><span class="xray-axis-val" id="xray-skew-val">0°</span></label>' +
              '</div>' +
            '</div>' +
            '<div class="xray-node">' +
              '<div class="xray-node-head"><span class="xray-node-label">Projection</span><span class="xray-node-meta">CAMERA</span></div>' +
              '<div class="xray-btn-row">' +
                '<button type="button" class="xray-hud-btn is-active" data-xray-cam="iso">Isometric</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-cam="flat">Flat</button>' +
              '</div>' +
            '</div>' +
            '<div class="xray-node">' +
              '<div class="xray-node-head"><span class="xray-node-label">Viewport &amp; Grid</span><span class="xray-node-meta">12-COL</span></div>' +
              '<div class="xray-btn-row">' +
                '<button type="button" class="xray-hud-btn is-active" data-xray-vp="desktop">Desktop</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-vp="mobile">Mobile</button>' +
                '<button type="button" class="xray-hud-btn is-active" id="xray-grid-btn">Grid: On</button>' +
              '</div>' +
            '</div>' +
            '<div class="xray-node">' +
              '<div class="xray-node-head"><span class="xray-node-label">Polarity &amp; Brand</span><span class="xray-node-meta">33 TOKENS</span></div>' +
              '<div class="xray-btn-row" style="margin-bottom:6px;">' +
                '<button type="button" class="xray-hud-btn" data-xray-pol="ink">Ink</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-pol="paper">Paper</button>' +
              '</div>' +
              '<div class="xray-btn-row">' +
                '<button type="button" class="xray-hud-btn is-active" data-xray-set-scope="plum">Plum</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-set-scope="netflix">Netflix</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-set-scope="spotify">Spotify</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-set-scope="square">Square</button>' +
                '<button type="button" class="xray-hud-btn" data-xray-set-scope="amplify">Amplify</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="xray-rail-foot">' +
          '<div class="xray-inspect-box" id="xray-hud-inspect">Drag canvas to pan in 2D, or jump to Approach 3D / Writing 3D to inspect sculptural objects.</div>' +
          '<div class="xray-btn-row">' +
            '<a class="xray-hud-btn" href="/system-lab.html">Causal Stack ↗</a>' +
            '<button type="button" class="xray-hud-btn" id="xray-exit-btn">Exit (Esc)</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(rail);
      hudInspect = document.getElementById('xray-hud-inspect');
      zoomValEl = document.getElementById('xray-zoom-val');
      miniMapEl = document.getElementById('xray-minimap');
      miniLensEl = document.getElementById('xray-minimap-lens');

      // 7. Wire up Figma-Grade 1:1 2D Pan & Cursor-Anchored Zoom on Window/Stage
      window.addEventListener('wheel', function (e) {
        if (root.getAttribute('data-xray') !== 'on' || root.getAttribute('data-xray-cam') === 'flat') return;
        if (e.target && e.target.closest && e.target.closest('.xray-rail')) return;
        e.preventDefault();

        // Normalize line-mode mouse wheels (Firefox / Windows) into pixels
        var mult = e.deltaMode === 1 ? 18 : (e.deltaMode === 2 ? 400 : 1);
        var dx = e.deltaX * mult;
        var dy = e.deltaY * mult;

        if (e.ctrlKey || e.metaKey) {
          var factor = Math.exp(-dy * 0.0055);
          zoomAtScreenPoint(cam.tzoom * factor, e.clientX, e.clientY);
        } else {
          markStageMoving();
          var hDx = (e.shiftKey && Math.abs(dx) < 0.5) ? dy : dx;
          var vDy = (e.shiftKey && Math.abs(dx) < 0.5) ? 0 : dy;
          var z = cam.tzoom;
          cam.tpx += (INV_UX * hDx) / z;
          cam.tpy += (INV_VX * hDx + 1.48 * V_SCROLL_SIGN * vDy) / z;
          commitDirectCam();
        }
      }, { passive: false });

      if (stageRig) {
        var dragging = false;
        var dragMoved = false;
        var lastX = 0, lastY = 0;
        var velX = 0, velY = 0;

        stageRig.addEventListener('pointerdown', function (e) {
          if (root.getAttribute('data-xray') !== 'on' || root.getAttribute('data-xray-cam') === 'flat') return;
          if (e.button !== 0) return;
          dragging = true;
          dragMoved = false;
          lastX = e.clientX;
          lastY = e.clientY;
          velX = 0;
          velY = 0;
          stageRig.classList.add('is-dragging');
          try { stageRig.setPointerCapture(e.pointerId); } catch (_) {}
        });

        stageRig.addEventListener('pointermove', function (e) {
          if (!dragging) return;
          var dx = e.clientX - lastX;
          var dy = e.clientY - lastY;
          lastX = e.clientX;
          lastY = e.clientY;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
          velX = dx;
          velY = dy;
          panByScreenDelta(dx, dy);
        });

        function endDrag(e) {
          if (!dragging) return;
          dragging = false;
          stageRig.classList.remove('is-dragging');
          try { stageRig.releasePointerCapture(e.pointerId); } catch (_) {}
          // Subtle coasting release inertia on mouse flick-drag
          if (Math.hypot(velX, velY) > 3) {
            (function coast() {
              if (dragging || Math.hypot(velX, velY) < 0.6) return;
              velX *= 0.88;
              velY *= 0.88;
              panByScreenDelta(velX, velY);
              requestAnimationFrame(coast);
            })();
          }
        }
        stageRig.addEventListener('pointerup', endDrag);
        stageRig.addEventListener('pointercancel', endDrag);

        stageRig.addEventListener('click', function (e) {
          if (dragMoved) {
            e.preventDefault();
            e.stopPropagation();
            dragMoved = false;
          }
        }, true);
      }

      // Interactive 2D Mini-Map Scrubbing (click or drag inside mini-map)
      if (miniMapEl) {
        var scrubbingMini = false;
        function scrubMiniAt(e) {
          var r = miniMapEl.getBoundingClientRect();
          var u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
          var v = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
          var m = getWorldMetrics();
          cam.tpx = u * m.w;
          cam.tpy = v * m.h;
          commitDirectCam();
        }
        miniMapEl.addEventListener('pointerdown', function (e) {
          scrubbingMini = true;
          try { miniMapEl.setPointerCapture(e.pointerId); } catch (_) {}
          scrubMiniAt(e);
        });
        miniMapEl.addEventListener('pointermove', function (e) {
          if (scrubbingMini) scrubMiniAt(e);
        });
        miniMapEl.addEventListener('pointerup', function (e) {
          scrubbingMini = false;
          try { miniMapEl.releasePointerCapture(e.pointerId); } catch (_) {}
        });
      }

      // Zoom buttons & Section Camera Jump Presets
      document.getElementById('xray-zoom-in').addEventListener('click', function () {
        animateToPagePoint(cam.tpx, cam.tpy, cam.tzoom * 1.22);
      });
      document.getElementById('xray-zoom-out').addEventListener('click', function () {
        animateToPagePoint(cam.tpx, cam.tpy, cam.tzoom / 1.22);
      });
      document.getElementById('xray-cam-reset').addEventListener('click', function () {
        var m = getWorldMetrics();
        animateToPagePoint(m.w <= 420 ? 205 : 590, 400, 0.48);
      });

      var jumpRow = document.getElementById('xray-jump-row');
      jumpRow.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          jumpRow.querySelectorAll('button').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
          var preset = btn.getAttribute('data-xray-jump');
          var sel = btn.getAttribute('data-xray-jump-sel');
          var m = getWorldMetrics();
          if (preset === 'overview') {
            animateToPagePoint(m.w * 0.5, m.h * 0.45, 0.27);
          } else if (preset === 'hero') {
            animateToPagePoint(m.w <= 420 ? 205 : 590, 400, 0.48);
          } else if (sel) {
            var target = document.querySelector(sel);
            if (target && worldEl) {
              var y = 0;
              var cur = target;
              while (cur && cur !== worldEl) {
                y += cur.offsetTop || 0;
                cur = cur.offsetParent;
              }
              animateToPagePoint(m.w * 0.5, y + Math.min(440, target.offsetHeight * 0.46), 0.52);
            }
          }
        });
      });

      // Explode Depth + 4-Axis Skew Controls (persisted across reloads in sessionStorage)
      var depthSlider = document.getElementById('xray-depth-slider');
      var depthVal = document.getElementById('xray-depth-val');
      var rxSlider = document.getElementById('xray-rx-slider');
      var rxVal = document.getElementById('xray-rx-val');
      var rySlider = document.getElementById('xray-ry-slider');
      var ryVal = document.getElementById('xray-ry-val');
      var rzSlider = document.getElementById('xray-rz-slider');
      var rzVal = document.getElementById('xray-rz-val');
      var skewSlider = document.getElementById('xray-skew-slider');
      var skewVal = document.getElementById('xray-skew-val');

      try {
        var savedAxis = sessionStorage.getItem('jm-xray-axis');
        if (savedAxis) {
          var parsed = JSON.parse(savedAxis);
          if (typeof parsed.depth === 'number') axisState.depth = parsed.depth;
          if (typeof parsed.rx === 'number') axisState.rx = parsed.rx;
          if (typeof parsed.ry === 'number') axisState.ry = parsed.ry;
          if (typeof parsed.rz === 'number') axisState.rz = parsed.rz;
          if (typeof parsed.skew === 'number') axisState.skew = parsed.skew;
        }
      } catch (_) {}

      function syncAxisUI() {
        depthSlider.value = String(axisState.depth);
        depthVal.textContent = Math.round(axisState.depth * 100) + '%';
        rxSlider.value = String(axisState.rx);
        rxVal.textContent = axisState.rx + '°';
        rySlider.value = String(axisState.ry);
        ryVal.textContent = axisState.ry + '°';
        rzSlider.value = String(axisState.rz);
        rzVal.textContent = axisState.rz + '°';
        skewSlider.value = String(axisState.skew);
        skewVal.textContent = axisState.skew + '°';
        applyAxisVars();
        try { sessionStorage.setItem('jm-xray-axis', JSON.stringify(axisState)); } catch (_) {}
      }
      syncAxisUI();

      depthSlider.addEventListener('input', function () { axisState.depth = Number(depthSlider.value); syncAxisUI(); });
      rxSlider.addEventListener('input', function () { axisState.rx = Number(rxSlider.value); syncAxisUI(); });
      rySlider.addEventListener('input', function () { axisState.ry = Number(rySlider.value); syncAxisUI(); });
      rzSlider.addEventListener('input', function () { axisState.rz = Number(rzSlider.value); syncAxisUI(); });
      skewSlider.addEventListener('input', function () { axisState.skew = Number(skewSlider.value); syncAxisUI(); });

      document.getElementById('xray-axis-reset').addEventListener('click', function () {
        axisState = { rx: 62, ry: 16, rz: -38, skew: 0, depth: 1.5 };
        syncAxisUI();
      });

      // Projection switcher (Isometric vs Flat only)
      rail.querySelectorAll('[data-xray-cam]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var camMode = btn.getAttribute('data-xray-cam');
          if (camMode === 'iso') root.removeAttribute('data-xray-cam');
          else root.setAttribute('data-xray-cam', camMode);
          rail.querySelectorAll('[data-xray-cam]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        });
      });

      // Viewport toggle (re-centers pageX inside new width so switching Desktop <-> Mobile stays centered!)
      rail.querySelectorAll('[data-xray-vp]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var vp = btn.getAttribute('data-xray-vp');
          if (vp === 'mobile') root.setAttribute('data-xray-vp', 'mobile');
          else root.removeAttribute('data-xray-vp');
          rail.querySelectorAll('[data-xray-vp]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
          var m = getWorldMetrics();
          cam.tpx = m.w * 0.5;
          commitDirectCam();
        });
      });

      // Grid plane toggle
      var gridBtn = document.getElementById('xray-grid-btn');
      gridBtn.addEventListener('click', function () {
        var off = root.getAttribute('data-xray-grid') === 'off';
        if (off) root.removeAttribute('data-xray-grid');
        else root.setAttribute('data-xray-grid', 'off');
        gridBtn.classList.toggle('is-active', off);
        gridBtn.textContent = off ? 'Grid: On' : 'Grid: Off';
      });

      // Polarity toggle
      function syncPol() {
        var isPaper = root.getAttribute('data-theme') === 'paper';
        rail.querySelectorAll('[data-xray-pol]').forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-xray-pol') === (isPaper ? 'paper' : 'ink'));
        });
      }
      syncPol();
      rail.querySelectorAll('[data-xray-pol]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var wantPaper = btn.getAttribute('data-xray-pol') === 'paper';
          var isPaper = root.getAttribute('data-theme') === 'paper';
          if (wantPaper !== isPaper) {
            var themeBtn = document.getElementById('theme-toggle');
            if (themeBtn) themeBtn.click();
          }
          syncPol();
        });
      });

      // Brand Scope switcher
      rail.querySelectorAll('[data-xray-set-scope]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var scope = btn.getAttribute('data-xray-set-scope');
          root.setAttribute('data-xray-scope', scope);
          rail.querySelectorAll('[data-xray-set-scope]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        });
      });

      // Exit button
      document.getElementById('xray-exit-btn').addEventListener('click', function () { setXray(false); });

      // Throttled hover readout (skipped completely while stage is moving to prevent repaint flicker)
      var lastHoverTime = 0;
      document.addEventListener('mouseover', function (e) {
        if (root.getAttribute('data-xray') !== 'on' || !hudInspect) return;
        if (stageRig && stageRig.classList.contains('is-moving')) return;
        var now = Date.now();
        if (now - lastHoverTime < 80) return;
        lastHoverTime = now;
        var t = e.target;
        if (!t || (t.closest && (t.closest('.xray-rail') || t.closest('.xray-legend') || t.closest('.masthead')))) return;
        var el = t.closest ? (t.closest('.xray-3d-object, h1, h2, h3, .publication-card, .next-card, .poster-row, .approach-row, .hero-sculpture-wrap, .hero-texture-clip, .hero-meta-band, .hero-bottom') || t) : t;
        if (el.classList && el.classList.contains('xray-3d-object')) {
          var tierCount = el.querySelectorAll('.xray-3d-tier').length;
          hudInspect.innerHTML = '<strong>3D Sculptural Object</strong><br/>' + tierCount + ' extruded Z-tiers · Z +45..228px';
          return;
        }
        var tag = el.tagName.toLowerCase();
        var cls = (typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\s+/)[0] : '';
        hudInspect.innerHTML = '<strong>' + tag + cls + '</strong>';
      }, { passive: true });

      applyCamImmediate();
    }

    function setXray(on) {
      if (on) {
        mountOverlay();
        root.setAttribute('data-xray', 'on');
        toggle.setAttribute('aria-pressed', 'true');
        applyCamImmediate();
        try { sessionStorage.setItem('jm-xray', 'on'); } catch (_) {}
      } else {
        root.removeAttribute('data-xray');
        root.removeAttribute('data-xray-scope');
        root.removeAttribute('data-xray-vp');
        root.removeAttribute('data-xray-cam');
        root.removeAttribute('data-xray-focus');
        root.style.removeProperty('--xray-depth');
        toggle.setAttribute('aria-pressed', 'false');
        try { sessionStorage.removeItem('jm-xray'); } catch (_) {}
      }
    }

    toggle.addEventListener('click', function () { setXray(root.getAttribute('data-xray') !== 'on'); });
    document.addEventListener('keydown', function (e) {
      if (e.shiftKey && (e.key === 'X' || e.key === 'x') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        var tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        setXray(root.getAttribute('data-xray') !== 'on');
      } else if (root.getAttribute('data-xray') === 'on') {
        var activeTag = document.activeElement && document.activeElement.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        if (e.key === 'Escape') {
          setXray(false);
        } else if (root.getAttribute('data-xray-cam') !== 'flat') {
          var step = 95;
          if (e.key === 'ArrowLeft') { e.preventDefault(); panByScreenDelta(step, 0); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); panByScreenDelta(-step, 0); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); panByScreenDelta(0, step); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); panByScreenDelta(0, -step); }
          else if (e.key === '=' || e.key === '+') { e.preventDefault(); animateToPagePoint(cam.tpx, cam.tpy, cam.tzoom * 1.18); }
          else if (e.key === '-') { e.preventDefault(); animateToPagePoint(cam.tpx, cam.tpy, cam.tzoom / 1.18); }
          else if (e.key === '0') { e.preventDefault(); animateToPagePoint(590, 400, 0.48); }
        }
      }
    });

    try {
      if (sessionStorage.getItem('jm-xray') === 'on') setXray(true);
    } catch (_) {}
  })();

  ensureLoop();
})();
