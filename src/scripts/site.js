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

  // 5. Hero: 3D receding extruded topographic sculpture + borderless Swiss modular hover splice
  var heroStage = document.getElementById('hero-stage');
  var heroH1 = document.getElementById('hero-h1');
  var heroArchDoor = document.getElementById('hero-arch-door');
  var heroElevationPlate = document.getElementById('hero-elevation-plate');
  var heroSpecState = document.getElementById('hero-spec-state');
  var sculptCanvas = document.getElementById('hero-sculpture');
  var sculptCtx = sculptCanvas ? sculptCanvas.getContext('2d') : null;
  var sculptBuf = null;
  var sculptBufCtx = null;
  var isPageScrolling = false;
  var scrollIdleTimer = 0;
  if (heroArchDoor) {
    window.addEventListener('scroll', function () {
      isPageScrolling = true;
      if (scrollIdleTimer) clearTimeout(scrollIdleTimer);
      scrollIdleTimer = setTimeout(function () { isPageScrolling = false; }, 180);
    }, { passive: true });
  }

  function ensureSculptBuf() {
    if (!sculptCanvas) return null;
    if (!sculptBuf) {
      sculptBuf = document.createElement('canvas');
      sculptBufCtx = sculptBuf.getContext('2d');
    }
    if (sculptBuf.width !== sculptCanvas.width) sculptBuf.width = sculptCanvas.width;
    if (sculptBuf.height !== sculptCanvas.height) sculptBuf.height = sculptCanvas.height;
    return sculptBufCtx;
  }
  var scW = 0, scH = 0, scDpr = 1;
  var h1CenterX = 0.56, h1CenterY = 0.46;
  var targetPtrX = 0, targetPtrY = 0, smoothPtrX = 0, smoothPtrY = 0;
  var ptrActive = 0, ptrTargetActive = 0;
  var heroMouseClientX = -9999, heroMouseClientY = -9999;
  var isArchHovered = false, isPlateHovered = false;
  var heroSplice = 0;
  var heroRestPulse = 0;
  var heroRestPulseIdx = [];
  var heroSpliceTiles = [];
  var lastArchActive = false;
  var lastArchTrigger = null;

  // Progressive enhancement: proportional per-glyph Specimen Cell-Flash aligned to italic Serif + CAP/X/BASE guides
  var glyphSpans = [];
  var wordTimers = [];
  var restPeekCooldown = 1.4;
  if (heroArchDoor) {
    var archEm = heroArchDoor.querySelector('.serif-em');
    if (archEm) {
      var archText = archEm.textContent || 'architecture';
      var glyphsHtml = Array.prototype.map.call(archText, function (c, i) {
        var idx = (i + 1 < 10 ? '0' : '') + (i + 1);
        return '<span class="spec-serif-ch" data-i="' + i + '">' +
          '<span class="rad-idx" aria-hidden="true">' + idx + '</span>' +
          '<span class="spec-glyph-serif">' + c + '</span>' +
          '<span class="rad-mono" aria-hidden="true">' + c + '</span>' +
        '</span>';
      }).join('');
      var guidesHtml =
        '<span class="spec-guides" aria-hidden="true">' +
          '<span class="spec-line spec-line--cap"><span class="spec-line-tag">CAP</span></span>' +
          '<span class="spec-line spec-line--x"><span class="spec-line-tag">X</span></span>' +
          '<span class="spec-line spec-line--base"><span class="spec-line-tag">BASE</span></span>' +
        '</span>';
      archEm.innerHTML =
        '<span class="spec-serif-layer">' + glyphsHtml + '</span>' +
        guidesHtml;
      glyphSpans = Array.prototype.slice.call(archEm.querySelectorAll('.spec-serif-ch'));
    }
  }

  function clearWordTimers() {
    for (var i = 0; i < wordTimers.length; i++) clearTimeout(wordTimers[i]);
    wordTimers.length = 0;
  }

  function clearCellClasses(idx) {
    if (glyphSpans[idx]) glyphSpans[idx].classList.remove('is-peek', 'is-peek-cell', 'is-hover-cell');
  }

  function setWordRest(instant) {
    clearWordTimers();
    if (heroSpecState) heroSpecState.textContent = 'CALM · ORGANIC';
    if (instant || reduced || !glyphSpans.length) {
      for (var i = 0; i < glyphSpans.length; i++) {
        clearCellClasses(i);
      }
      if (reduced && heroStage) {
        heroStage.classList.remove('is-arch-active');
        lastArchActive = false;
      }
      return;
    }
    // Mirror the 24ms/glyph enter cascade cleanly in reverse (12 -> 01) with a brief cell-flash glitch on exit
    var total = glyphSpans.length;
    for (var k = 0; k < total; k++) {
      (function (idx, step) {
        wordTimers.push(setTimeout(function () {
          if (!isArchHovered && !isPlateHovered && glyphSpans[idx]) {
            glyphSpans[idx].classList.add('is-peek');
          }
        }, step * 24));
        wordTimers.push(setTimeout(function () {
          if (!isArchHovered && !isPlateHovered) {
            clearCellClasses(idx);
          }
        }, step * 24 + 100));
      })(total - 1 - k, k);
    }
  }

  function startHoverDecode() {
    clearWordTimers();
    if (heroSpecState) heroSpecState.textContent = 'SPECIMEN · GRID';
    if (reduced) {
      if (heroStage) {
        heroStage.classList.add('is-arch-active');
        lastArchActive = true;
      }
      for (var r = 0; r < glyphSpans.length; r++) {
        glyphSpans[r].classList.add('is-peek-cell', 'is-hover-cell');
      }
      return;
    }
    for (var c = 0; c < glyphSpans.length; c++) clearCellClasses(c);
    glyphSpans.forEach(function (sp, i) {
      wordTimers.push(setTimeout(function () {
        if (isArchHovered || isPlateHovered) {
          sp.classList.add('is-peek', 'is-peek-cell', 'is-hover-cell');
        }
      }, i * 24));
      wordTimers.push(setTimeout(function () {
        if (isArchHovered || isPlateHovered) {
          sp.classList.remove('is-peek');
        }
      }, i * 24 + 140));
    });
  }

  function runRestPeek() {
    if (reduced || isArchHovered || isPlateHovered || isPageScrolling || !glyphSpans.length) return;
    clearWordTimers();

    // Pick 2-3 random glyphs for subtle Cell Flash at rest (Split 60%, 400ms hold, 100ms stagger)
    var count = 2 + Math.floor(Math.random() * 2);
    var pool = [];
    for (var p = 0; p < glyphSpans.length; p++) pool.push(p);
    for (var s = pool.length - 1; s > 0; s--) {
      var j = Math.floor(Math.random() * (s + 1));
      var tmp = pool[s];
      pool[s] = pool[j];
      pool[j] = tmp;
    }
    var indices = pool.slice(0, count).sort(function (a, b) { return a - b; });

    // Read layout rects BEFORE mutating classList to avoid forced synchronous layout inside rAF
    if (heroSpliceTiles.length && heroArchDoor && sculptCanvas) {
      var scRect = sculptCanvas.getBoundingClientRect();
      var archRect = heroArchDoor.getBoundingClientRect();
      var padY = 84;
      var wordTop = (archRect.top - scRect.top) - padY;
      var wordBot = (archRect.bottom - scRect.top) + padY;
      var matched = [];
      var seen = {};
      for (var gi = 0; gi < indices.length; gi++) {
        var gEl = glyphSpans[indices[gi]];
        if (!gEl) continue;
        var gr = gEl.getBoundingClientRect();
        var gx = ((gr.left + gr.right) * 0.5) - scRect.left;
        for (var ti = 0; ti < heroSpliceTiles.length; ti++) {
          if (seen[ti]) continue;
          var bt = heroSpliceTiles[ti];
          var tx = bt.x + bt.w * 0.5;
          var ty = bt.y + bt.h * 0.5;
          if (Math.abs(tx - gx) <= bt.w * 0.85 && ty >= wordTop && ty <= wordBot) {
            seen[ti] = true;
            matched.push(ti);
          }
        }
      }
      heroRestPulseIdx = matched;
      heroRestPulse = matched.length ? 1.0 : 0;
    }

    for (var c = 0; c < glyphSpans.length; c++) clearCellClasses(c);
    if (heroSpecState) heroSpecState.textContent = 'SIGNAL · 60%';

    indices.forEach(function (idx, k) {
      wordTimers.push(setTimeout(function () {
        if (!isArchHovered && !isPlateHovered) {
          glyphSpans[idx].classList.add('is-peek', 'is-peek-cell');
        }
      }, k * 100));
      wordTimers.push(setTimeout(function () {
        clearCellClasses(idx);
      }, k * 100 + 400));
    });

    var totalMs = (indices.length - 1) * 100 + 460;
    wordTimers.push(setTimeout(function () {
      if (!isArchHovered && !isPlateHovered && heroSpecState) {
        heroSpecState.textContent = 'CALM · ORGANIC';
      }
    }, totalMs));
  }

  function makeSpliceRng(seed) {
    var a = (seed * 2654435761) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildSpliceTiles() {
    heroSpliceTiles = [];
    heroRestPulseIdx = [];
    heroRestPulse = 0;
    if (!scW || !scH || scW < 768) return;
    // Full-stage radial fluted prism centered on the headline/sculpture core (dense center -> sparse outliers in all directions)
    var ux = 62;
    var uy = 42;
    var originX = 0;
    var originY = 0;
    var cols = Math.max(4, Math.floor(scW / ux));
    var rows = Math.max(4, Math.floor(scH / uy));
    var occ = [];
    for (var gy = 0; gy < rows; gy++) occ.push(new Uint8Array(cols));

    function canPlace(c, r, cw, ch) {
      if (c < 0 || r < 0 || c + cw > cols || r + ch > rows) return false;
      for (var y = r; y < r + ch; y++) {
        for (var x = c; x < c + cw; x++) {
          if (occ[y][x]) return false;
        }
      }
      return true;
    }
    function occupy(c, r, cw, ch) {
      for (var y = r; y < r + ch; y++) {
        for (var x = c; x < c + cw; x++) occ[y][x] = 1;
      }
    }

    var rng = makeSpliceRng(7);
    var pool = [[1, 2], [1, 3], [1, 4], [1, 2], [1, 1], [1, 3]];
    var totalCells = cols * rows;
    var targetFilled = Math.round(totalCells * 0.36);
    var filled = 0;
    var guard = 0;
    var maxAttempts = Math.min(6000, totalCells * 14);

    // Center-grounded radial falloff: dense fluted core around center/architecture, sparse outliers left & right
    while (filled < targetFilled && guard < maxAttempts) {
      guard++;
      var shape = pool[Math.floor(rng() * pool.length)];
      var cw = shape[0], ch = shape[1];
      var c = Math.floor(rng() * cols);
      var r = Math.floor(rng() * rows);
      if (!canPlace(c, r, cw, ch)) continue;
      var nx = (c + cw * 0.5) / cols;
      var ny = (r + ch * 0.5) / rows;
      var dist = Math.hypot((nx - 0.46) * 2.0, (ny - 0.48) * 2.0);
      var prob = dist < 0.50 ? 0.95 : (dist < 0.85 ? 0.32 : 0.11);
      if (rng() > prob) continue;
      occupy(c, r, cw, ch);
      filled += cw * ch;
      heroSpliceTiles.push({
        x: originX + c * ux,
        y: originY + r * uy,
        w: cw * ux,
        h: ch * uy,
        offX: (rng() - 0.5) * 2,
        offY: (rng() - 0.5) * 2,
        delay: 0
      });
    }
    updateSpliceDelaysFromMouse();
  }

  function updateSpliceDelaysFromMouse() {
    if (!sculptCanvas || !heroSpliceTiles.length) return;
    var r = sculptCanvas.getBoundingClientRect();
    var mx = heroMouseClientX > -1000 ? (heroMouseClientX - r.left) : scW * 0.56;
    var my = heroMouseClientY > -1000 ? (heroMouseClientY - r.top) : scH * 0.46;
    var maxD = 1;
    for (var i = 0; i < heroSpliceTiles.length; i++) {
      var t = heroSpliceTiles[i];
      var d = Math.hypot((t.x + t.w * 0.5) - mx, (t.y + t.h * 0.5) - my);
      t.dist = d;
      if (d > maxD) maxD = d;
    }
    for (var j = 0; j < heroSpliceTiles.length; j++) {
      heroSpliceTiles[j].delay = (heroSpliceTiles[j].dist / maxD) * 0.48;
    }
  }

  if (heroStage) {
    heroStage.addEventListener('pointermove', function (e) {
      heroMouseClientX = e.clientX;
      heroMouseClientY = e.clientY;
    }, { passive: true });
  }
  if (heroArchDoor) {
    heroArchDoor.addEventListener('mouseenter', function () {
      isArchHovered = true;
      startHoverDecode();
      updateSpliceDelaysFromMouse();
    });
    heroArchDoor.addEventListener('mouseleave', function () {
      isArchHovered = false;
      if (!isPlateHovered) setWordRest();
    });
    heroArchDoor.addEventListener('focus', function () {
      try { if (!heroArchDoor.matches(':focus-visible')) return; } catch (_) {}
      isArchHovered = true;
      startHoverDecode();
      updateSpliceDelaysFromMouse();
    });
    heroArchDoor.addEventListener('blur', function () {
      isArchHovered = false;
      if (!isPlateHovered) setWordRest();
    });
  }
  if (heroElevationPlate) {
    heroElevationPlate.addEventListener('mouseenter', function () {
      isPlateHovered = true;
      startHoverDecode();
      updateSpliceDelaysFromMouse();
    });
    heroElevationPlate.addEventListener('mouseleave', function () {
      isPlateHovered = false;
      if (!isArchHovered) setWordRest();
    });
    heroElevationPlate.addEventListener('focus', function () {
      try { if (!heroElevationPlate.matches(':focus-visible')) return; } catch (_) {}
      isPlateHovered = true;
      startHoverDecode();
      updateSpliceDelaysFromMouse();
    });
    heroElevationPlate.addEventListener('blur', function () {
      isPlateHovered = false;
      if (!isArchHovered) setWordRest();
    });
  }

  function resizeSculpture() {
    if (!sculptCanvas) return;
    var rect = sculptCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var sizeChanged = Math.abs(rect.width - scW) > 1 || Math.abs(rect.height - scH) > 1;
    scW = rect.width;
    scH = rect.height;
    if (heroH1) {
      var hr = heroH1.getBoundingClientRect();
      h1CenterX = ((hr.left - rect.left) + hr.width * 0.5) / rect.width;
      h1CenterY = ((hr.top - rect.top) + hr.height * 0.5) / rect.height;
    }
    if (!sizeChanged && sculptCanvas.width > 0) return;
    // Crisp Retina DPR up to 2x with a 4.2MP cap so ultrawide monitors stay sharp without choking scroll compositing
    var maxPixels = window.innerWidth < 768 ? 1200000 : 4200000;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (scW * scH * dpr * dpr > maxPixels) {
      dpr = Math.max(1.25, Math.sqrt(maxPixels / (scW * scH)));
    }
    scDpr = dpr;
    var targetW = Math.round(scW * scDpr);
    var targetH = Math.round(scH * scDpr);
    if (sculptCanvas.width !== targetW) sculptCanvas.width = targetW;
    if (sculptCanvas.height !== targetH) sculptCanvas.height = targetH;
    if (sculptBuf) {
      if (sculptBuf.width !== targetW) sculptBuf.width = targetW;
      if (sculptBuf.height !== targetH) sculptBuf.height = targetH;
    }
    heroRestPulse = 0;
    heroRestPulseIdx = [];
    buildSpliceTiles();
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

  function drawSculpture(p) {
    if (!sculptCtx || !scW || !scH) return;
    var needsSplice = !reduced && heroSpliceTiles.length > 0 && (heroSplice > 0.0005 || (heroRestPulse > 0.001 && heroRestPulseIdx.length > 0));
    var ctx = needsSplice ? ensureSculptBuf() : sculptCtx;
    if (!ctx) return;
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

      var depthBell = Math.sin(d * Math.PI * 0.92 + 0.1) * Math.pow(1 - d * 0.72, 0.9);
      if (isPaper) {
        var pAlpha = 0.05 + 0.31 * depthBell;
        var pr = Math.round(58 + 75 * d);
        var pg = Math.round(42 - 9 * d);
        var pb = Math.round(50 + 32 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        var dAlpha = 0.045 + 0.36 * depthBell;
        var rCol = Math.round(202 - 6 * d);
        var gCol = Math.round(142 - 65 * d);
        var bCol = Math.round(168 - 33 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }

      ctx.lineWidth = 0.94 - d * 0.26;
      ctx.stroke();
    }
    ctx.restore();

    if (!needsSplice) {
      fadeCanvasBottom(sculptCtx, scW, scH, scDpr);
      return;
    }

    // Blit calm organic 3D sculpture to display canvas, then apply borderless fluted prism splice
    sculptCtx.save();
    sculptCtx.setTransform(scDpr, 0, 0, scDpr, 0, 0);
    sculptCtx.clearRect(0, 0, scW, scH);
    sculptCtx.drawImage(sculptBuf, 0, 0, sculptBuf.width, sculptBuf.height, 0, 0, scW, scH);

    if (heroSpliceTiles.length) {
      var maxShift = 62 * 0.85 * 0.90;

      if (heroSplice > 0.0005) {
        // Pure continuous refraction (0px -> maxShift -> 0px) at globalAlpha = 1.0: zero double-exposure shutter!
        for (var ti = 0; ti < heroSpliceTiles.length; ti++) {
          var t = heroSpliceTiles[ti];
          var denom = Math.max(0.2, 1 - t.delay);
          var localH = Math.max(0, Math.min(1, (heroSplice - t.delay) / denom));
          if (localH <= 0.001) continue;
          // Smoothstep S-curve (zero velocity at both 0 and 1) so enter & exit glide seamlessly
          var eased = localH * localH * (3 - 2 * localH);
          var shift = maxShift * eased;
          var sx = Math.max(0, Math.min(scW - t.w, t.x + t.offX * shift));
          var sy = Math.max(0, Math.min(scH - t.h, t.y + t.offY * shift));

          var srcW = Math.min(sculptBuf.width, Math.max(1, Math.floor(t.w * scDpr)));
          var srcH = Math.min(sculptBuf.height, Math.max(1, Math.floor(t.h * scDpr)));
          var srcX = Math.max(0, Math.min(sculptBuf.width - srcW, Math.floor(sx * scDpr)));
          var srcY = Math.max(0, Math.min(sculptBuf.height - srcH, Math.floor(sy * scDpr)));

          sculptCtx.save();
          sculptCtx.beginPath();
          sculptCtx.rect(t.x, t.y, t.w, t.h);
          sculptCtx.clip();
          sculptCtx.clearRect(t.x, t.y, t.w, t.h);
          sculptCtx.drawImage(
            sculptBuf,
            srcX, srcY, srcW, srcH,
            t.x, t.y, t.w, t.h
          );
          sculptCtx.restore();
        }
      } else if (heroRestPulse > 0.001 && heroRestPulseIdx.length) {
        // Raised-cosine envelope (0 -> 1 -> 0 with zero slope at both ends) for butter-smooth rest shimmer
        var pulseEnv = 0.5 - 0.5 * Math.cos(heroRestPulse * Math.PI * 2);
        var restShift = maxShift * 0.85 * pulseEnv;
        for (var ri = 0; ri < heroRestPulseIdx.length; ri++) {
          var rt = heroSpliceTiles[heroRestPulseIdx[ri]];
          if (!rt) continue;
          var rsx = Math.max(0, Math.min(scW - rt.w, rt.x + rt.offX * restShift));
          var rsy = Math.max(0, Math.min(scH - rt.h, rt.y + rt.offY * restShift));
          var rSrcW = Math.min(sculptBuf.width, Math.max(1, Math.floor(rt.w * scDpr)));
          var rSrcH = Math.min(sculptBuf.height, Math.max(1, Math.floor(rt.h * scDpr)));
          var rSrcX = Math.max(0, Math.min(sculptBuf.width - rSrcW, Math.floor(rsx * scDpr)));
          var rSrcY = Math.max(0, Math.min(sculptBuf.height - rSrcH, Math.floor(rsy * scDpr)));

          sculptCtx.save();
          sculptCtx.beginPath();
          sculptCtx.rect(rt.x, rt.y, rt.w, rt.h);
          sculptCtx.clip();
          sculptCtx.clearRect(rt.x, rt.y, rt.w, rt.h);
          sculptCtx.drawImage(
            sculptBuf,
            rSrcX, rSrcY, rSrcW, rSrcH,
            rt.x, rt.y, rt.w, rt.h
          );
          sculptCtx.restore();
        }
      }
    }
    sculptCtx.restore();
    fadeCanvasBottom(sculptCtx, scW, scH, scDpr);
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
  var abSkull = document.getElementById('hero-skull-btn');
  var abCtx = abCanvas ? abCanvas.getContext('2d') : null;
  var abBuf = null;
  var abBufCtx = null;
  var abW = 0, abH = 0, abDpr = 1;
  var abHover = 0, abHoverTarget = 0;
  var abPtrX = 0, abPtrY = 0, abSmoothX = 0, abSmoothY = 0;
  var abGlitchHovered = false;
  var abSplice = 0;
  var abRestPulse = 0;
  var abRestPulseIdx = [];
  var abRestCooldown = 2.2;
  var abSpliceTiles = [];
  var abPeekTimer = 0;

  function ensureAbBuf() {
    if (!abCanvas) return null;
    if (!abBuf) {
      abBuf = document.createElement('canvas');
      abBufCtx = abBuf.getContext('2d');
    }
    if (abBuf.width !== abCanvas.width) abBuf.width = abCanvas.width;
    if (abBuf.height !== abCanvas.height) abBuf.height = abCanvas.height;
    return abBufCtx;
  }

  function buildAbSpliceTiles() {
    abSpliceTiles = [];
    if (!abW || !abH) return;
    var cellW = 62;
    var cellH = 42;
    var cols = Math.ceil(abW / cellW);
    var rows = Math.ceil(abH / cellH);
    var occupied = [];
    for (var r = 0; r < rows; r++) {
      occupied[r] = [];
      for (var c = 0; c < cols; c++) occupied[r][c] = false;
    }
    var seed = 41729;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    var centerX = abW * 0.48;
    var centerY = abH * 0.50;
    var maxDist = Math.hypot(abW * 0.54, abH * 0.54) || 1;
    for (var r2 = 0; r2 < rows; r2++) {
      for (var c2 = 0; c2 < cols; c2++) {
        if (occupied[r2][c2]) continue;
        var spanH = 1;
        if (rnd() < 0.52) spanH = Math.min(4, 2 + Math.floor(rnd() * 3));
        if (r2 + spanH > rows) spanH = rows - r2;
        var ok = true;
        for (var dr = 0; dr < spanH; dr++) {
          if (occupied[r2 + dr][c2]) { ok = false; break; }
        }
        if (!ok) spanH = 1;
        for (var dr2 = 0; dr2 < spanH; dr2++) occupied[r2 + dr2][c2] = true;
        var tx = c2 * cellW;
        var ty = r2 * cellH;
        var tw = Math.min(cellW, abW - tx);
        var th = Math.min(spanH * cellH, abH - ty);
        if (tw < 8 || th < 8) continue;
        var normDist = Math.min(1, Math.hypot((tx + tw * 0.5) - centerX, (ty + th * 0.5) - centerY) / maxDist);
        var keepProb = 0.92 * Math.exp(-3.1 * normDist * normDist) + 0.10;
        if (rnd() > keepProb) continue;
        var sign = (rnd() < 0.5 ? -1 : 1);
        abSpliceTiles.push({
          x: tx, y: ty, w: tw, h: th,
          offX: sign * (0.45 + rnd() * 0.55),
          offY: (rnd() - 0.5) * 0.35,
          delay: Math.min(0.42, normDist * 0.28 + rnd() * 0.14)
        });
      }
    }
  }

  function clearAbSkullPeek() {
    if (abPeekTimer) {
      window.clearTimeout(abPeekTimer);
      abPeekTimer = 0;
    }
    if (abSkull) abSkull.classList.remove('is-skull-peek');
  }

  function runAbRestPeek() {
    if (reduced || abGlitchHovered || !abSkull || abSkull.classList.contains('is-barfing')) return;
    clearAbSkullPeek();
    // Pulse 2-4 background prism tiles directly behind the skull in lockstep with the skull flicker
    if (abSpliceTiles.length && abCanvas) {
      var scRect = abCanvas.getBoundingClientRect();
      var sRect = abSkull.getBoundingClientRect();
      var sx = ((sRect.left + sRect.right) * 0.5) - scRect.left;
      var sy = ((sRect.top + sRect.bottom) * 0.5) - scRect.top;
      var candidates = [];
      for (var ti = 0; ti < abSpliceTiles.length; ti++) {
        var bt = abSpliceTiles[ti];
        var tx = bt.x + bt.w * 0.5;
        var ty = bt.y + bt.h * 0.5;
        var dist = Math.hypot(tx - sx, ty - sy);
        if (dist <= 165) {
          candidates.push({ idx: ti, dist: dist });
        }
      }
      candidates.sort(function (a, b) { return a.dist - b.dist; });
      var pickCount = Math.min(candidates.length, 2 + Math.floor(Math.random() * 3));
      var matched = [];
      for (var ci = 0; ci < pickCount; ci++) matched.push(candidates[ci].idx);
      abRestPulseIdx = matched;
      abRestPulse = matched.length ? 1.0 : 0;
    }
    void abSkull.offsetWidth;
    abSkull.classList.add('is-skull-peek');
    abPeekTimer = window.setTimeout(function () {
      if (abSkull) abSkull.classList.remove('is-skull-peek');
      abPeekTimer = 0;
    }, 400);
  }

  if (abSkull) {
    // Build 3 horizontal clip-path slice layers of the skull SVG for crisp scanline rest-flicker
    var baseSkullSvg = abSkull.querySelector('.hero-wire-icon--skull');
    if (baseSkullSvg && !abSkull.querySelector('.hero-skull-slice')) {
      for (var si = 1; si <= 3; si++) {
        var sliceSvg = baseSkullSvg.cloneNode(true);
        sliceSvg.classList.add('hero-skull-slice', 'hero-skull-slice--' + si);
        sliceSvg.setAttribute('aria-hidden', 'true');
        var sparkles = sliceSvg.querySelectorAll('.hw-sparkle');
        for (var sp = 0; sp < sparkles.length; sp++) {
          if (sparkles[sp].parentNode) sparkles[sp].parentNode.removeChild(sparkles[sp]);
        }
        abSkull.appendChild(sliceSvg);
      }
    }
    var onAbSkullEnter = function () {
      abGlitchHovered = true;
      clearAbSkullPeek();
    };
    var onAbSkullLeave = function () {
      abGlitchHovered = false;
    };
    abSkull.addEventListener('pointerenter', onAbSkullEnter);
    abSkull.addEventListener('pointerleave', onAbSkullLeave);
    abSkull.addEventListener('focus', onAbSkullEnter);
    abSkull.addEventListener('blur', onAbSkullLeave);
  }

  function resizeAboutHero() {
    if (!abCanvas) return;
    var r = abCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    abW = r.width;
    abH = r.height;
    abDpr = fitCanvas(abCanvas, abW, abH);
    if (abBuf) {
      if (abBuf.width !== abCanvas.width) abBuf.width = abCanvas.width;
      if (abBuf.height !== abCanvas.height) abBuf.height = abCanvas.height;
    }
    abRestPulse = 0;
    abRestPulseIdx = [];
    buildAbSpliceTiles();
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
    var needsAbSplice = !reduced && abSpliceTiles.length > 0 && (abSplice > 0.0005 || (abRestPulse > 0.001 && abRestPulseIdx.length > 0));
    var ctx = needsAbSplice ? ensureAbBuf() : abCtx;
    if (!ctx) return;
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

    if (!needsAbSplice) {
      fadeCanvasBottom(abCtx, abW, abH, abDpr);
      return;
    }

    // Blit calm About sculpture + apply borderless fluted prism glitch synced to skull
    abCtx.save();
    abCtx.setTransform(abDpr, 0, 0, abDpr, 0, 0);
    abCtx.clearRect(0, 0, abW, abH);
    abCtx.drawImage(abBuf, 0, 0, abBuf.width, abBuf.height, 0, 0, abW, abH);

    var abMaxShift = 62 * 0.85 * 0.90;
    if (abSplice > 0.0005) {
      for (var ti = 0; ti < abSpliceTiles.length; ti++) {
        var t = abSpliceTiles[ti];
        var denom = Math.max(0.2, 1 - t.delay);
        var localH = Math.max(0, Math.min(1, (abSplice - t.delay) / denom));
        if (localH <= 0.001) continue;
        var eased = localH * localH * (3 - 2 * localH);
        var shift = abMaxShift * eased;
        var sx = Math.max(0, Math.min(abW - t.w, t.x + t.offX * shift));
        var sy = Math.max(0, Math.min(abH - t.h, t.y + t.offY * shift));
        var srcW = Math.min(abBuf.width, Math.max(1, Math.floor(t.w * abDpr)));
        var srcH = Math.min(abBuf.height, Math.max(1, Math.floor(t.h * abDpr)));
        var srcX = Math.max(0, Math.min(abBuf.width - srcW, Math.floor(sx * abDpr)));
        var srcY = Math.max(0, Math.min(abBuf.height - srcH, Math.floor(sy * abDpr)));
        abCtx.save();
        abCtx.beginPath();
        abCtx.rect(t.x, t.y, t.w, t.h);
        abCtx.clip();
        abCtx.clearRect(t.x, t.y, t.w, t.h);
        abCtx.drawImage(abBuf, srcX, srcY, srcW, srcH, t.x, t.y, t.w, t.h);
        abCtx.restore();
      }
    } else if (abRestPulse > 0.001 && abRestPulseIdx.length) {
      var pulseEnv = 0.5 - 0.5 * Math.cos(abRestPulse * Math.PI * 2);
      var restShift = abMaxShift * 0.85 * pulseEnv;
      for (var ri = 0; ri < abRestPulseIdx.length; ri++) {
        var rt = abSpliceTiles[abRestPulseIdx[ri]];
        if (!rt) continue;
        var rsx = Math.max(0, Math.min(abW - rt.w, rt.x + rt.offX * restShift));
        var rsy = Math.max(0, Math.min(abH - rt.h, rt.y + rt.offY * restShift));
        var rSrcW = Math.min(abBuf.width, Math.max(1, Math.floor(rt.w * abDpr)));
        var rSrcH = Math.min(abBuf.height, Math.max(1, Math.floor(rt.h * abDpr)));
        var rSrcX = Math.max(0, Math.min(abBuf.width - rSrcW, Math.floor(rsx * abDpr)));
        var rSrcY = Math.max(0, Math.min(abBuf.height - rSrcH, Math.floor(rsy * abDpr)));
        abCtx.save();
        abCtx.beginPath();
        abCtx.rect(rt.x, rt.y, rt.w, rt.h);
        abCtx.clip();
        abCtx.clearRect(rt.x, rt.y, rt.w, rt.h);
        abCtx.drawImage(abBuf, rSrcX, rSrcY, rSrcW, rSrcH, rt.x, rt.y, rt.w, rt.h);
        abCtx.restore();
      }
    }
    abCtx.restore();
    fadeCanvasBottom(abCtx, abW, abH, abDpr);
  }
  if (abCtx) drawAboutHeroExtrude(0);

  // Debounced resize handler (90ms) so live drag-resize never thrashes GPU Metal backing textures
  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      resizeTimer = 0;
      window.requestAnimationFrame(function () {
        resizeSculpture();
        resizeFooterSculpture();
        resizeCaseHero();
        resizeAboutHero();
        resizeHoverPlate();
        repaintAllCanvases();
      });
    }, 90);
  }, { passive: true });

  // Delayed homepage scroll toast (slides in from bottom after 2s at y = 0; slides out as soon as scroll begins)
  var scrollToast = document.getElementById('scroll-toast');
  if (scrollToast) {
    var toastDismissed = false;
    var toastTimer = window.setTimeout(function () {
      if (!toastDismissed && window.scrollY <= 4) {
        scrollToast.classList.add('is-visible');
      }
    }, 2000);
    var onToastScroll = function () {
      if (window.scrollY > 4) dismissToast();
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

    if (sculptCtx && vis.sculpt) {
      var dtSec = dt * 0.001;
      var spliceTarget = (isArchHovered || isPlateHovered) ? 1 : 0;
      // Smooth linear progress fed into per-tile smoothstep S-curve (~520ms enter, ~600ms exit)
      if (spliceTarget > heroSplice) {
        heroSplice = Math.min(1, heroSplice + dtSec / 0.52);
      } else if (spliceTarget < heroSplice) {
        heroSplice = Math.max(0, heroSplice - dtSec / 0.60);
      }
      var nextArchActive = spliceTarget === 1;
      if (heroStage && nextArchActive !== lastArchActive) {
        lastArchActive = nextArchActive;
        heroStage.classList.toggle('is-arch-active', nextArchActive);
      }
      if (heroRestPulse > 0) {
        heroRestPulse = Math.max(0, heroRestPulse - dtSec * 0.85);
      }
      if (!isArchHovered && !isPlateHovered && glyphSpans.length) {
        restPeekCooldown -= dtSec;
        if (restPeekCooldown <= 0) {
          runRestPeek();
          restPeekCooldown = 3.0;
        }
      }
      drawSculpture(phase);
    }
    if (ftCtx && vis.footer) drawFooterSculpture(phase);
    if (caseCtx && vis.caseHero) drawCaseHero(phase);
    if (abCtx && vis.about) {
      var abDtSec = dt * 0.001;
      var abTarget = abGlitchHovered ? 1 : 0;
      if (abTarget > abSplice) abSplice = Math.min(1, abSplice + abDtSec / 0.52);
      else if (abTarget < abSplice) abSplice = Math.max(0, abSplice - abDtSec / 0.60);
      if (abRestPulse > 0) abRestPulse = Math.max(0, abRestPulse - abDtSec * 0.85);
      if (!abGlitchHovered && abSkull) {
        abRestCooldown -= abDtSec;
        if (abRestCooldown <= 0) {
          runAbRestPeek();
          abRestCooldown = 3.0;
        }
      }
      drawAboutHeroExtrude(phase);
    }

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
      1: 'Shared Colors failed: a hardcoded color slipped past the theme · shipping paused.',
      2: 'Readable Contrast failed: text contrast dropped below accessible limits · shipping paused.',
      3: 'Article Integrity failed: unexpected edit detected in a published article · shipping paused.',
      4: 'Mobile Editing failed: mobile case study copy was not trimmed cleanly · shipping paused.',
      5: 'Links & UI Craft failed: a broken link, looping hover, or missing carousel control was found · shipping paused.',
      6: 'AI Summary failed: plain-text site summary is out of sync with the pages · shipping paused.'
    };

    var csBrandData = {
      plum: {
        proj: 'Portfolio',
        wordmark: 'Josh Mateo',
        arrow: '→',
        descHtml: 'Shaping the <em class="serif-em">architecture</em> for quality across Home, About, and Writing.'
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
      var activeIds = csState.vpMode === 'llms' ? [3, 6] : [1, 2, 3, 4, 5, 6];
      for (var i = 0; i < activeIds.length; i++) {
        var id = activeIds[i];
        if (csState.trippedGates[id]) list.push(id);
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

    // Persistent pooled 5-node extruded micro-prism token lattice on Layer 02 (zero DOM churn during view tweens)
    var TOK_ROLES = [
      { tu: 0.22, tv: 0.22, role: 'surface' },
      { tu: 0.78, tv: 0.22, role: 'line' },
      { tu: 0.50, tv: 0.50, role: 'type' },
      { tu: 0.22, tv: 0.78, role: 'brand' },
      { tu: 0.78, tv: 0.78, role: 'glass' }
    ];
    var TOK_PAIRS = [[0, 1], [1, 4], [4, 3], [3, 0], [0, 2], [1, 2], [3, 2], [4, 2]];
    var tokPool = { linksG: null, lines: [], nodes: [], trunk: null };

    (function buildTokenLatticeOnce() {
      var g = document.getElementById('cs-l2-constellation');
      if (!g) return;
      g.innerHTML = '';
      var linksG = csEl('g', { class: 'cs-tok-cluster', 'data-tok-role': 'links' });
      TOK_PAIRS.forEach(function () {
        var ln = csEl('line', {
          stroke: 'var(--cs-accent)',
          'stroke-opacity': '0.34',
          'stroke-width': '0.8'
        });
        linksG.appendChild(ln);
        tokPool.lines.push(ln);
      });
      g.appendChild(linksG);
      tokPool.linksG = linksG;

      // Back-to-front painter's order: [1] back-top -> [0,2,4] mid -> [3] front-bottom
      [1, 0, 2, 4, 3].forEach(function (nIdx) {
        var n = TOK_ROLES[nIdx];
        var cg = csEl('g', { class: 'cs-tok-cluster', 'data-tok-role': n.role });
        var bevL = csEl('polygon', { class: 'cs-micro-bevel-l' });
        var bevR = csEl('polygon', { class: 'cs-micro-bevel-r' });
        var face = csEl('polygon', { class: 'cs-ui-rail' });
        var pin = csEl('rect', { width: '4', height: '4', fill: 'var(--cs-accent)' });
        cg.appendChild(bevL);
        cg.appendChild(bevR);
        cg.appendChild(face);
        cg.appendChild(pin);
        g.appendChild(cg);
        tokPool.nodes.push({ idx: nIdx, spec: n, cg: cg, bevL: bevL, bevR: bevR, face: face, pin: pin });
      });

      var trunk = csEl('line', { id: 'cs-tok-trunk', class: 'cs-tok-trunk', opacity: '0' });
      g.appendChild(trunk);
      tokPool.trunk = trunk;
    })();

    function updateTokenLattice(mapU, mapV, flatMix, vp) {
      if (!tokPool.linksG) return;
      var cy = CS_CY[2];
      var halfU = (mapU(1) - mapU(0)) * 0.052;
      var halfV = (mapV(1) - mapV(0)) * 0.048;
      var nodeLift = 3.5 * (1 - flatMix);
      var mapped = TOK_ROLES.map(function (r) { return [mapU(r.tu), mapV(r.tv)]; });

      tokPool.linksG.classList.toggle('is-dimmed', vp === 'llms');
      TOK_PAIRS.forEach(function (pair, i) {
        var p0 = csIsoPt(mapped[pair[0]][0], mapped[pair[0]][1], cy, 0);
        var p1 = csIsoPt(mapped[pair[1]][0], mapped[pair[1]][1], cy, 0);
        var ln = tokPool.lines[i];
        ln.setAttribute('x1', p0[0].toFixed(1));
        ln.setAttribute('y1', p0[1].toFixed(1));
        ln.setAttribute('x2', p1[0].toFixed(1));
        ln.setAttribute('y2', p1[1].toFixed(1));
      });

      function fp(arr) { return arr.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
      tokPool.nodes.forEach(function (entry) {
        var u = mapped[entry.idx][0];
        var v = mapped[entry.idx][1];
        var role = entry.spec.role;
        var dim = vp === 'llms' ||
                  (vp === 'essay' && (role === 'brand' || role === 'glass')) ||
                  (vp === 'mobile' && role === 'glass');
        entry.cg.classList.toggle('is-dimmed', dim);

        var pBL = csIsoPt(u - halfU, v - halfV, cy, nodeLift);
        var pBT = csIsoPt(u + halfU, v - halfV, cy, nodeLift);
        var pFR = csIsoPt(u + halfU, v + halfV, cy, nodeLift);
        var pFB = csIsoPt(u - halfU, v + halfV, cy, nodeLift);
        entry.face.setAttribute('points', fp([pBL, pBT, pFR, pFB]));
        if (nodeLift <= 0.1) {
          entry.bevL.setAttribute('opacity', '0');
          entry.bevR.setAttribute('opacity', '0');
        } else {
          entry.bevL.setAttribute('opacity', '1');
          entry.bevR.setAttribute('opacity', '1');
          entry.bevL.setAttribute('points', fp([pBL, pFB, [pFB[0], pFB[1] + nodeLift], [pBL[0], pBL[1] + nodeLift]]));
          entry.bevR.setAttribute('points', fp([pFB, pFR, [pFR[0], pFR[1] + nodeLift], [pFB[0], pFB[1] + nodeLift]]));
        }
        var pC = csIsoPt(u, v, cy, nodeLift);
        entry.pin.setAttribute('x', (pC[0] - 2.0).toFixed(1));
        entry.pin.setAttribute('y', (pC[1] - 2.0).toFixed(1));
      });

      if (tokPool.trunk) {
        var t0 = csIsoPt(mapU(0.50), mapV(0.12), cy, 0);
        var t1 = csIsoPt(mapU(0.50), mapV(0.88), cy, 0);
        tokPool.trunk.setAttribute('x1', t0[0].toFixed(1));
        tokPool.trunk.setAttribute('y1', t0[1].toFixed(1));
        tokPool.trunk.setAttribute('x2', t1[0].toFixed(1));
        tokPool.trunk.setAttribute('y2', t1[1].toFixed(1));
        tokPool.trunk.setAttribute('opacity', flatMix.toFixed(2));
      }
    }

    // Render clean collision-free miniature joshmateo.com specimen in Chapter 06
    function renderLiveSiteWindow() {
      var preview = document.getElementById('cs-out-preview');
      if (!preview) return;

      var isBlocked = getTrippedIds().length > 0;
      var pol = document.documentElement.getAttribute('data-theme') === 'paper' ? 'PAPER' : 'INK';
      var lockHtml = isBlocked
        ? '<div class="cs-win-lock-banner"><span>Guardrail Tripped</span><span>Showing Last Good Build</span></div>'
        : '';

      if (csState.vpMode === 'mobile') {
        preview.innerHTML = lockHtml +
          '<div class="cs-win-mobile-split">' +
            '<div class="cs-phone-frame" aria-label="Miniature 375px mobile site preview">' +
              '<div class="cs-phone-top"><span>Josh Mateo</span><span class="cs-mono">' + pol + '</span></div>' +
              '<p class="cs-phone-h1">Shaping the <em>architecture</em> for quality.</p>' +
              '<div class="cs-phone-card"><strong>Hawkins · NETFLIX</strong>Architected the Consumer Design System across TV, Web, Android, iOS, and Email.</div>' +
              '<div class="cs-phone-card"><strong>Encore · Spotify</strong>Scalable cohesion between brand and product.</div>' +
            '</div>' +
            '<div class="cs-mobile-note">' +
              '<strong>Phone View · Focused Read</strong>' +
              'Side rails fold into one clean column and long case studies trim down by 41% so they read naturally on a smaller screen.' +
            '</div>' +
          '</div>';
        return;
      }

      if (csState.vpMode === 'essay') {
        preview.innerHTML = lockHtml +
          '<div class="cs-win-mast">' +
            '<span class="cs-win-brand">Josh Mateo</span>' +
            '<div class="cs-win-nav"><span>WORK</span><span>WRITING</span><span>ABOUT</span><span class="cs-win-crumb">/ ARTICLE</span></div>' +
            '<span class="cs-win-toggle">' + pol + '</span>' +
          '</div>' +
          '<div class="cs-win-essay-body">' +
            '<div><span class="cs-eyebrow">03.2 / Article</span><h4 class="cs-win-essay-h1">Blending Brand and Product</h4></div>' +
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
                '<div><small>Status</small><span>Intact ✓</span></div>' +
              '</div>' +
            '</div>' +
            '<p class="cs-win-essay-prose">By giving elements within a brand a purpose, co-authoring a shared perspective, and connecting that to code, teams scale craft over time.</p>' +
          '</div>';
        return;
      }

      if (csState.vpMode === 'llms') {
        preview.innerHTML = lockHtml +
          '<pre># Josh Mateo\n&gt; Shaping the architecture for quality · Product Design Leader at Netflix (Design Intelligence).\n- Career Arc: Netflix · Spotify · Square · Amplify · The Barbarian Group\n\n## Leadership Approach\n- Skip the rulebooks: foundations create freedom, not bureaucracy\n- Work through the mud together: lead side by side on hard problems\n- Build for how it feels: scale only matters if people love what ships\n\n## Case Studies\n- [Spotify Encore](/work/spotify-encore.html): Brand &amp; product cohesion\n- [Square Online Store](/work/square-online-store.html): Multi-vertical commerce\n- [Amplify Market](/work/amplify-market.html): Shared learning platform\n\n## Writing\n- [Blending Brand and Product](/writing/blending-brand-and-product.html)</pre>';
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
          '<p class="cs-win-h1">Shaping the <em>architecture</em> for quality.</p>' +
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

    // Morph right-pane Chapter 04 Craft specimen across Desktop, Mobile, Essay, and llms.txt
    function renderCraftPanel(vp) {
      var spec = document.getElementById('cs-craft-specimen');
      var demoWaves = document.getElementById('cs-glass-waves-demo');
      if (!spec) return;
      if (demoWaves) demoWaves.classList.toggle('is-off', !csState.wavesOn || vp === 'llms');

      if (vp === 'mobile') {
        spec.innerHTML =
          '<div class="cs-craft-mobile">' +
            '<div class="cs-craft-mobile-card">' +
              '<small>Phone View · Touch Card</small>' +
              '<strong>Encore · Spotify</strong>' +
              '<span>Tappable cards replace hover previews on touch screens.</span>' +
            '</div>' +
            '<span class="cs-craft-mobile-pill">Back to Top ↑</span>' +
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
              '<small>03.2 · Story Details</small>' +
              '<strong>Apr 26, 2021 · 5 min</strong>' +
            '</div>' +
          '</div>';
        return;
      }

      if (vp === 'llms') {
        spec.innerHTML =
          '<div class="cs-craft-llms">' +
            '<strong>Plain Text · Visual Effects Skipped</strong>' +
            '- [Blending Brand and Product](/writing/blending-brand-and-product.html)' +
          '</div>';
        return;
      }

      spec.innerHTML =
        '<div class="cs-mini-pub-card">' +
          '<div class="cs-mini-pub-meta">' +
            '<span><i class="cs-mini-pub-dot" aria-hidden="true"></i>03.2</span>' +
            '<span>ARTICLE · 2021</span>' +
          '</div>' +
          '<div class="cs-mini-pub-body">' +
            '<strong>Blending Brand and Product</strong>' +
            '<span class="cs-mini-pub-cta">READ THE ARTICLE →</span>' +
          '</div>' +
        '</div>';
    }

    // Zero-Allocation 380ms View & Layout Morph Engine (0% CPU when idle; ~22 lightweight attribute frames on click)
    var VP_POSES = {
      desktop: { u0: 0.00, u1: 1.00, v0: 0.00, v1: 1.00, flat: 0 },
      mobile:  { u0: 0.28, u1: 0.72, v0: 0.02, v1: 0.98, flat: 0 },
      essay:   { u0: 0.09, u1: 0.91, v0: 0.02, v1: 0.98, flat: 0 },
      llms:    { u0: 0.16, u1: 0.84, v0: 0.05, v1: 0.95, flat: 1 }
    };
    var curPose = { u0: 0, u1: 1, v0: 0, v1: 1, flat: 0, rail: csState.railCols / 12 };
    var vpTweenRaf = 0;
    var lastBuiltVp = null;
    var dynamicUpdaters = [];

    // Build normalized [0..1] inner wireframes for Layers 01, 04, 06 ONCE per view change; tween updates attributes only
    function buildInnerSilhouettes(vp, pulseFade) {
      lastBuiltVp = vp;
      dynamicUpdaters = [];
      var g1 = document.getElementById('cs-l1-grid');
      var g1Ticks = document.getElementById('cs-l1-bevel-ticks');
      var g4 = document.getElementById('cs-l4-skeleton');
      var g6 = document.getElementById('cs-l6-site');
      if (g1) g1.innerHTML = '';
      if (g1Ticks) g1Ticks.innerHTML = '';
      if (g4) g4.innerHTML = '';
      if (g6) g6.innerHTML = '';

      function fmtPts(arr) { return arr.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }

      function addPoly(parent, cy, cls, coordsFn, lift, visFn) {
        if (!parent) return;
        var el = csEl('polygon', { class: cls });
        parent.appendChild(el);
        dynamicUpdaters.push(function (mapU, mapV, rF, bev1, flatMix) {
          if (visFn && !visFn(rF, flatMix)) {
            el.setAttribute('opacity', '0');
            return;
          }
          if (visFn) el.setAttribute('opacity', '1');
          var c = coordsFn(rF);
          var lf = (lift || 0) * (1 - flatMix);
          el.setAttribute('points', fmtPts([
            csIsoPt(mapU(c[0]), mapV(c[1]), cy, lf),
            csIsoPt(mapU(c[2]), mapV(c[1]), cy, lf),
            csIsoPt(mapU(c[2]), mapV(c[3]), cy, lf),
            csIsoPt(mapU(c[0]), mapV(c[3]), cy, lf)
          ]));
        });
      }

      function addBlock(parent, cy, lift, depth, faceCls, bevLCls, bevRCls, coordsFn) {
        if (!parent) return;
        var bevL = csEl('polygon', { class: bevLCls });
        var bevR = csEl('polygon', { class: bevRCls });
        var face = csEl('polygon', { class: faceCls });
        parent.appendChild(bevL);
        parent.appendChild(bevR);
        parent.appendChild(face);
        dynamicUpdaters.push(function (mapU, mapV, rF, bev1, flatMix) {
          var c = coordsFn(rF);
          var lf = lift * (1 - flatMix);
          var dp = depth * (1 - flatMix);
          var pBL = csIsoPt(mapU(c[0]), mapV(c[1]), cy, lf);
          var pBT = csIsoPt(mapU(c[2]), mapV(c[1]), cy, lf);
          var pFR = csIsoPt(mapU(c[2]), mapV(c[3]), cy, lf);
          var pFB = csIsoPt(mapU(c[0]), mapV(c[3]), cy, lf);
          face.setAttribute('points', fmtPts([pBL, pBT, pFR, pFB]));
          if (dp <= 0.1) {
            bevL.setAttribute('opacity', '0');
            bevR.setAttribute('opacity', '0');
          } else {
            bevL.setAttribute('opacity', '1');
            bevR.setAttribute('opacity', '1');
            bevL.setAttribute('points', fmtPts([pBL, pFB, [pFB[0], pFB[1] + dp], [pBL[0], pBL[1] + dp]]));
            bevR.setAttribute('points', fmtPts([pFB, pFR, [pFR[0], pFR[1] + dp], [pFB[0], pFB[1] + dp]]));
          }
        });
      }

      function addLine(parent, cy, attrs, coordsFn, styleFn) {
        if (!parent) return;
        var el = csEl('line', attrs || {});
        parent.appendChild(el);
        dynamicUpdaters.push(function (mapU, mapV, rF) {
          var c = coordsFn(rF);
          var p0 = csIsoPt(mapU(c[0]), mapV(c[1]), cy, 0);
          var p1 = csIsoPt(mapU(c[2]), mapV(c[3]), cy, 0);
          el.setAttribute('x1', p0[0].toFixed(1));
          el.setAttribute('y1', p0[1].toFixed(1));
          el.setAttribute('x2', p1[0].toFixed(1));
          el.setAttribute('y2', p1[1].toFixed(1));
          if (styleFn) styleFn(el, rF);
        });
      }

      function addCurve(parent, cy, cls, coordsFn, lift) {
        if (!parent) return;
        var el = csEl('path', { class: cls });
        parent.appendChild(el);
        dynamicUpdaters.push(function (mapU, mapV, rF, bev1, flatMix) {
          var c = coordsFn(rF);
          var lf = (lift || 0) * (1 - flatMix);
          var p0 = csIsoPt(mapU(c[0]), mapV(c[1]), cy, lf);
          var pm = csIsoPt(mapU(c[2]), mapV(c[3]), cy, lf);
          var p1 = csIsoPt(mapU(c[4]), mapV(c[5]), cy, lf);
          el.setAttribute('d', 'M ' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' Q ' + pm[0].toFixed(1) + ' ' + pm[1].toFixed(1) + ' ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1));
        });
      }

      function addCheekTick(posFn, accFn) {
        if (!g1Ticks) return;
        var el = csEl('line', { class: 'cs-plinth-tick' });
        g1Ticks.appendChild(el);
        dynamicUpdaters.push(function (mapU, mapV, rF, bev1, flatMix) {
          if (flatMix > 0.85) {
            el.setAttribute('opacity', '0');
            return;
          }
          var pos = posFn(rF);
          var isAcc = accFn(rF);
          if (pos === null) {
            el.setAttribute('opacity', '0');
            return;
          }
          el.setAttribute('opacity', (1 - flatMix).toFixed(2));
          el.setAttribute('class', isAcc ? 'cs-plinth-tick cs-plinth-tick--accent' : 'cs-plinth-tick');
          var topPt = csIsoPt(mapU(pos[0]), mapV(pos[1]), CS_CY[1], 0);
          el.setAttribute('x1', topPt[0].toFixed(1));
          el.setAttribute('y1', topPt[1].toFixed(1));
          el.setAttribute('x2', topPt[0].toFixed(1));
          el.setAttribute('y2', (topPt[1] + bev1).toFixed(1));
        });
      }

      var cy1 = CS_CY[1], cy4 = CS_CY[4], cy6 = CS_CY[6];

      if (vp === 'mobile') {
        addPoly(g1, cy1, 'cs-ui-rail', function () { return [0.07, 0.04, 0.93, 0.96]; });
        [0.23, 0.44, 0.65, 0.83].forEach(function (tv) {
          addLine(g1, cy1, { stroke: 'var(--cs-accent)', 'stroke-opacity': '0.55', 'stroke-width': '0.7' }, function () { return [0.07, tv, 0.93, tv]; });
          addCheekTick(function () { return [1, tv]; }, function () { return false; });
        });
        addCheekTick(function () { return [0.07, 1]; }, function () { return true; });
        addCheekTick(function () { return [0.93, 1]; }, function () { return true; });

        addPoly(g4, cy4, 'cs-ui-rail', function () { return [0.09, 0.06, 0.91, 0.27]; });
        addPoly(g4, cy4, 'cs-chunk', function () { return [0.09, 0.33, 0.91, 0.67]; });
        addPoly(g4, cy4, 'cs-ui-rail', function () { return [0.09, 0.73, 0.91, 0.93]; });

        addPoly(g6, cy6, 'cs-ui-nav', function () { return [0.09, 0.04, 0.91, 0.10]; });
        addPoly(g6, cy6, 'cs-ui-ink', function () { return [0.11, 0.16, 0.46, 0.20]; });
        addPoly(g6, cy6, 'cs-ui-accent', function () { return [0.50, 0.16, 0.86, 0.20]; });
        addPoly(g6, cy6, 'cs-ui-ink', function () { return [0.11, 0.22, 0.77, 0.26]; });
        [0.54, 0.62, 0.70].forEach(function (tv, idx) {
          addPoly(g6, cy6, 'cs-ui-row', function () { return [0.11, tv, 0.89, tv + 0.052]; });
          addPoly(g6, cy6, idx === 0 ? 'cs-ui-accent' : 'cs-ui-ink', function () { return [0.18, tv + 0.015, 0.50, tv + 0.036]; });
        });
        var mFloat = csEl('g', { class: 'cs-float-card' });
        if (g6) g6.appendChild(mFloat);
        addBlock(mFloat, cy6, 4.5, 2.2, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r', function () { return [0.11, 0.32, 0.89, 0.48]; });
        addBlock(mFloat, cy6, 5.2, 2.4, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r', function () { return [0.11, 0.79, 0.89, 0.93]; });
      } else if (vp === 'essay') {
        addPoly(g1, cy1, 'cs-chunk', function () { return [0.04, 0.04, 0.68, 0.96]; });
        addPoly(g1, cy1, 'cs-ui-rail', function () { return [0.72, 0.04, 0.96, 0.96]; });
        addCheekTick(function () { return [0.70, 1]; }, function () { return true; });
        [0.33, 0.66].forEach(function (tv) { addCheekTick(function () { return [1, tv]; }, function () { return false; }); });

        addPoly(g4, cy4, 'cs-chunk', function () { return [0.05, 0.08, 0.68, 0.48]; });
        addPoly(g4, cy4, 'cs-ui-rail', function () { return [0.72, 0.08, 0.96, 0.48]; });
        addPoly(g4, cy4, 'cs-chunk', function () { return [0.18, 0.55, 0.79, 0.91]; });

        addPoly(g6, cy6, 'cs-ui-nav', function () { return [0.04, 0.03, 0.96, 0.08]; });
        addPoly(g6, cy6, 'cs-ui-ink', function () { return [0.05, 0.13, 0.60, 0.17]; });
        addPoly(g6, cy6, 'cs-card-shadow', function () { return [0.05, 0.22, 0.68, 0.50]; });
        var eFloat = csEl('g', { class: 'cs-float-card' });
        if (g6) g6.appendChild(eFloat);
        addBlock(eFloat, cy6, 5.5, 2.4, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r', function () { return [0.05, 0.22, 0.68, 0.50]; });
        addCurve(eFloat, cy6, 'cs-ui-contour', function () { return [0.11, 0.36, 0.37, 0.27, 0.62, 0.36]; }, 5.5);
        addPoly(g6, cy6, 'cs-ui-rail', function () { return [0.72, 0.22, 0.96, 0.50]; });
        [0.58, 0.66, 0.74, 0.82].forEach(function (tv, idx) {
          addPoly(g6, cy6, 'cs-ui-ink-soft', function () { return [0.18, tv, idx === 3 ? 0.57 : 0.79, tv + 0.036]; });
        });
      } else if (vp === 'llms') {
        addLine(g1, cy1, { stroke: 'var(--cs-accent)', 'stroke-width': '1' }, function () { return [0.09, 0.06, 0.09, 0.94]; });
        [0.22, 0.41, 0.60, 0.79].forEach(function (tv) {
          addLine(g1, cy1, { stroke: 'var(--line-strong)', 'stroke-dasharray': '3 3', 'stroke-width': '0.65' }, function () { return [0.16, tv, 0.93, tv]; });
        });
        [0.21, 0.41, 0.61, 0.81].forEach(function (tv) {
          addLine(g4, cy4, { stroke: 'var(--line-strong)', 'stroke-dasharray': '4 3', 'stroke-width': '0.75' }, function () { return [0.09, tv, 0.91, tv]; });
        });
        addPoly(g6, cy6, 'cs-ui-accent', function () { return [0.06, 0.08, 0.50, 0.13]; });
        [0.24, 0.34, 0.44, 0.58, 0.68, 0.78].forEach(function (tv, idx) {
          var isHead = idx === 0 || idx === 3;
          addPoly(g6, cy6, isHead ? 'cs-ui-ink' : 'cs-ui-ink-soft', function () { return [isHead ? 0.06 : 0.13, tv, isHead ? 0.41 : 0.91, tv + 0.035]; });
        });
      } else {
        // Desktop 12-Col Broadsheet (smoothly responds to interpolated rF rail fraction too!)
        addPoly(g1, cy1, 'cs-ui-rail', function (rF) { return [0, 0, Math.max(0.001, rF), 1]; }, 0, function (rF) { return rF > 0.015; });
        [3, 6, 9].forEach(function (c) {
          var cu = c / 12;
          addLine(g1, cy1, {}, function () { return [cu, 0, cu, 1]; }, function (el, rF) {
            var isEdge = Math.abs(cu - rF) < 0.02 && rF > 0.015;
            el.setAttribute('stroke', isEdge ? 'var(--cs-accent)' : 'var(--line-strong)');
            el.setAttribute('stroke-opacity', isEdge ? '0.9' : '0.35');
            el.setAttribute('stroke-width', isEdge ? '1.1' : '0.6');
          });
          addCheekTick(function () { return [cu, 1]; }, function (rF) { return Math.abs(cu - rF) < 0.02 && rF > 0.015; });
        });
        addLine(g1, cy1, { stroke: 'var(--cs-accent)', 'stroke-width': '1.1' }, function (rF) { return [rF, 0, rF, 1]; }, function (el, rF) {
          var showCustom = rF > 0.015 && Math.abs(rF - 0.25) >= 0.02;
          el.setAttribute('stroke-opacity', showCustom ? '0.9' : '0');
        });
        addCheekTick(
          function (rF) { return (rF > 0.015 && Math.abs(rF - 0.25) >= 0.02) ? [rF, 1] : null; },
          function () { return true; }
        );
        [0.33, 0.66].forEach(function (tv) {
          addLine(g1, cy1, { stroke: 'var(--line-strong)', 'stroke-opacity': '0.3', 'stroke-width': '0.6' }, function () { return [0, tv, 1, tv]; });
          addCheekTick(function () { return [1, tv]; }, function () { return false; });
        });

        addPoly(g4, cy4, 'cs-chunk', function () { return [0.05, 0.08, 0.95, 0.30]; });
        addPoly(g4, cy4, 'cs-ui-rail', function (rF) { return [0.05, 0.36, Math.max(0.055, rF - 0.01), 0.90]; }, 0, function (rF) { return rF > 0.02; });
        addPoly(g4, cy4, 'cs-chunk', function (rF) { var ss = rF > 0.015 ? rF + 0.03 : 0.04; return [ss, 0.36, 0.95, 0.60]; });
        addPoly(g4, cy4, 'cs-chunk', function (rF) { var ss = rF > 0.015 ? rF + 0.03 : 0.04; return [ss, 0.66, 0.95, 0.90]; });

        addPoly(g6, cy6, 'cs-ui-nav', function () { return [0.04, 0.04, 0.96, 0.09]; });
        addCurve(g6, cy6, 'cs-ui-contour', function () { return [0.32, 0.12, 0.70, 0.10, 0.94, 0.26]; }, 0);
        addPoly(g6, cy6, 'cs-ui-ink', function () { return [0.05, 0.14, 0.27, 0.18]; });
        addPoly(g6, cy6, 'cs-ui-accent', function () { return [0.29, 0.14, 0.50, 0.18]; });
        addPoly(g6, cy6, 'cs-ui-ink', function () { return [0.52, 0.14, 0.74, 0.18]; });
        addPoly(g6, cy6, 'cs-ui-ink', function () { return [0.05, 0.21, 0.62, 0.25]; });
        addPoly(g6, cy6, 'cs-ui-rail', function (rF) { return [0.04, 0.33, Math.max(0.045, rF - 0.01), 0.91]; }, 0, function (rF) { return rF > 0.02; });

        [0, 1, 2].forEach(function (i) {
          addPoly(g6, cy6, 'cs-ui-row', function (rF) {
            var ss = rF > 0.015 ? rF + 0.03 : 0.04;
            var cw = (0.96 - ss - 0.04) / 3;
            var u0 = ss + i * (cw + 0.02);
            return [u0, 0.33, u0 + cw, 0.49];
          });
          addPoly(g6, cy6, 'cs-ui-ink', function (rF) {
            var ss = rF > 0.015 ? rF + 0.03 : 0.04;
            var cw = (0.96 - ss - 0.04) / 3;
            var u0 = ss + i * (cw + 0.02);
            return [u0 + 0.02, 0.36, u0 + cw * 0.66, 0.39];
          });
        });

        [0.54, 0.61, 0.68].forEach(function (tv, idx) {
          addPoly(g6, cy6, 'cs-ui-row', function (rF) { var ss = rF > 0.015 ? rF + 0.03 : 0.04; return [ss, tv, 0.96, tv + 0.046]; });
          addPoly(g6, cy6, idx === 0 ? 'cs-ui-accent' : 'cs-ui-ink', function (rF) { var ss = rF > 0.015 ? rF + 0.03 : 0.04; return [ss + 0.10, tv + 0.013, ss + 0.28, tv + 0.032]; });
        });

        var dFloat = csEl('g', { class: 'cs-float-card' });
        [0, 1, 2].forEach(function (i) {
          addPoly(g6, cy6, 'cs-card-shadow', function (rF) {
            var ss = rF > 0.015 ? rF + 0.03 : 0.04;
            var wcw = (0.96 - ss - 0.04) / 3;
            var wu0 = ss + i * (wcw + 0.02);
            return [wu0, 0.77, wu0 + wcw, 0.91];
          });
          addBlock(dFloat, cy6, 5, 2.4, 'cs-ui-card', 'cs-card-bevel-l', 'cs-card-bevel-r', function (rF) {
            var ss = rF > 0.015 ? rF + 0.03 : 0.04;
            var wcw = (0.96 - ss - 0.04) / 3;
            var wu0 = ss + i * (wcw + 0.02);
            return [wu0, 0.77, wu0 + wcw, 0.91];
          });
        });
        if (g6) g6.appendChild(dFloat);
      }

      if (pulseFade && !reduced) {
        [g1, g4, g6].forEach(function (grp) {
          if (!grp) return;
          grp.classList.remove('cs-inner-morphing');
          void grp.offsetWidth;
          grp.classList.add('cs-inner-morphing');
        });
      }
    }

    // Apply an arbitrary interpolated pose { u0, u1, v0, v1, flat, rail } across all 6 SVG strata with zero DOM allocations
    function applyStackGeometry(pose) {
      var vp = csState.vpMode;
      var flatMix = pose.flat;
      var rF = pose.rail;
      var isBlocked = getTrippedIds().length > 0;
      var featuredGates = TARGET_FEATURED_GATES[vp] || [1, 2];

      var bev1 = 15 - 12.5 * flatMix;
      var bev2 = 2 * (1 - flatMix);
      var bev3 = 7.5 * (1 - flatMix);
      var bev4 = 10 - 8.5 * flatMix;
      var bev5 = 1.5;
      var bev6 = 4.5 - 3.0 * flatMix;

      var uSpan = pose.u1 - pose.u0;
      var vSpan = pose.v1 - pose.v0;
      function mapU(tu) { return pose.u0 + tu * uSpan; }
      function mapV(tv) { return pose.v0 + tv * vSpan; }
      function fmtPts(arr) { return arr.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }

      reshapeLayerSlab(1, CS_CY[1], pose.u0, pose.u1, pose.v0, pose.v1, bev1);
      reshapeLayerSlab(2, CS_CY[2], pose.u0, pose.u1, pose.v0, pose.v1, bev2);
      reshapeLayerSlab(4, CS_CY[4], pose.u0, pose.u1, pose.v0, pose.v1, bev4);
      reshapeLayerSlab(6, CS_CY[6], pose.u0, pose.u1, pose.v0, pose.v1, bev6);

      var l1Shadow = document.getElementById('cs-l1-shadow');
      if (l1Shadow) {
        var shDrop = bev1 + 3 * (1 - flatMix);
        l1Shadow.setAttribute('points', fmtPts([
          csIsoPt(pose.u0, pose.v0, CS_CY[1] + shDrop, 0),
          csIsoPt(pose.u1, pose.v0, CS_CY[1] + shDrop, 0),
          csIsoPt(pose.u1, pose.v1, CS_CY[1] + shDrop, 0),
          csIsoPt(pose.u0, pose.v1, CS_CY[1] + shDrop, 0)
        ]));
        l1Shadow.style.opacity = (0.55 * (1 - flatMix)).toFixed(2);
      }

      var l4Refract = document.getElementById('cs-l4-refract');
      if (l4Refract) {
        l4Refract.setAttribute('opacity', (1 - flatMix).toFixed(2));
        var rBL = csIsoPt(pose.u0, pose.v0, CS_CY[4], 0);
        var rBT = csIsoPt(pose.u1, pose.v0, CS_CY[4], 0);
        var rFR = csIsoPt(pose.u1, pose.v1, CS_CY[4], 0);
        l4Refract.setAttribute('points', fmtPts([
          [rBL[0] + 2, rBL[1]],
          [rBT[0], rBT[1] + bev4],
          [rFR[0] - 2, rFR[1]]
        ]));
      }

      var l4Waves = document.getElementById('cs-l4-waves');
      if (l4Waves) {
        l4Waves.classList.toggle('is-off', !csState.wavesOn || vp === 'llms');
        var wavePaths = l4Waves.querySelectorAll('.cs-contour');
        if (wavePaths[0]) {
          var a0 = csIsoPt(mapU(0.11), mapV(0.22), CS_CY[4], 0);
          var am = csIsoPt(mapU(0.50), mapV(0.09), CS_CY[4], 0);
          var a1 = csIsoPt(mapU(0.89), mapV(0.25), CS_CY[4], 0);
          wavePaths[0].setAttribute('d', 'M ' + a0[0].toFixed(1) + ' ' + a0[1].toFixed(1) + ' Q ' + am[0].toFixed(1) + ' ' + am[1].toFixed(1) + ' ' + a1[0].toFixed(1) + ' ' + a1[1].toFixed(1));
        }
        if (wavePaths[1]) {
          var b0 = csIsoPt(mapU(0.12), mapV(0.78), CS_CY[4], 0);
          var bm = csIsoPt(mapU(0.54), mapV(0.63), CS_CY[4], 0);
          var b1 = csIsoPt(mapU(0.90), mapV(0.79), CS_CY[4], 0);
          wavePaths[1].setAttribute('d', 'M ' + b0[0].toFixed(1) + ' ' + b0[1].toFixed(1) + ' Q ' + bm[0].toFixed(1) + ' ' + bm[1].toFixed(1) + ' ' + b1[0].toFixed(1) + ' ' + b1[1].toFixed(1));
        }
      }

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
            if (tBev <= 0.1) {
              bevL.setAttribute('opacity', '0');
              bevR.setAttribute('opacity', '0');
            } else {
              bevL.setAttribute('opacity', '1');
              bevR.setAttribute('opacity', '1');
              bevL.setAttribute('points', fmtPts([pBL, pFB, [pFB[0], pFB[1] + tBev], [pBL[0], pBL[1] + tBev]]));
              bevR.setAttribute('points', fmtPts([pFB, pFR, [pFR[0], pFR[1] + tBev], [pFB[0], pFB[1] + tBev]]));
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

        var l5El = csSvg.querySelector('.cs-layer[data-cs-layer="5"]');
        if (l5El) {
          var cy5 = CS_CY[5];
          var gBev = bev5;
          var oBL = csIsoPt(pose.u0, pose.v0, cy5, 0);
          var oBT = csIsoPt(pose.u1, pose.v0, cy5, 0);
          var oFR = csIsoPt(pose.u1, pose.v1, cy5, 0);
          var oFB = csIsoPt(pose.u0, pose.v1, cy5, 0);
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

          var l5EdgeX = 164 + 2 * pose.u0 * 172;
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
      var tokLift = 3.5 * (1 - flatMix);

      for (var li = 0; li < 3; li++) {
        var p1 = csIsoPt(tokAnchors[li][0], tokAnchors[li][1], CS_CY[1], 0);
        var p2Bot = csIsoPt(tokAnchors[li][0], tokAnchors[li][1], CS_CY[2], 0);
        var p2Top = csIsoPt(tokAnchors[li][0], tokAnchors[li][1], CS_CY[2], tokLift);
        var bLift = (csState.brand === brandKeys[li]) ? 2.8 * (1 - flatMix) : 0;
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

      updateTokenLattice(mapU, mapV, flatMix, vp);
      for (var di = 0; di < dynamicUpdaters.length; di++) {
        dynamicUpdaters[di](mapU, mapV, rF, bev1, flatMix);
      }
    }

    function pulseRightSpecimens() {
      if (reduced) return;
      ['cs-grid-vis', 'cs-craft-specimen', 'cs-out-preview'].forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('is-vp-morphing');
        void el.offsetWidth;
        el.classList.add('is-vp-morphing');
      });
    }

    // Morph all 6 isometric strata + 3-channel conduits + right-pane panels across Desktop, Mobile, Essay, and llms.txt
    var llmsOrigCopy = null;
    function syncLlmsChapterCopy(isLlms) {
      var l5Title = csRoot.querySelector('#layer-5 .cs-chap-title');
      var l5Desk = csRoot.querySelector('#layer-5 .cs-copy-desktop');
      var l5Mob = csRoot.querySelector('#layer-5 .cs-mobile-summary');
      var l6Title = csRoot.querySelector('#layer-6 .cs-chap-title');
      var l6Desk = csRoot.querySelector('#layer-6 .cs-copy-desktop');
      var l6Mob = csRoot.querySelector('#layer-6 .cs-mobile-summary');
      var g3Label = csRoot.querySelector('[data-cs-gate="3"] .cs-mono');
      var g6Label = csRoot.querySelector('[data-cs-gate="6"] .cs-mono');
      if (!llmsOrigCopy) {
        llmsOrigCopy = {
          l5Title: l5Title ? l5Title.innerHTML : '',
          l5Desk: l5Desk ? l5Desk.innerHTML : '',
          l5Mob: l5Mob ? l5Mob.innerHTML : '',
          l6Title: l6Title ? l6Title.innerHTML : '',
          l6Desk: l6Desk ? l6Desk.innerHTML : '',
          l6Mob: l6Mob ? l6Mob.innerHTML : '',
          g3: g3Label ? g3Label.textContent : '03 · Article Integrity',
          g6: g6Label ? g6Label.textContent : '06 · AI Summary'
        };
      }
      if (isLlms) {
        if (l5Title) l5Title.innerHTML = 'Keep <em class="serif-em">agent context</em> accurate automatically.';
        var llmsL5Body = 'AI tools only represent your work well when the source stays in sync. Every build automatically verifies article integrity and regenerates the plain-text summary so models never read stale context. Turn off a check below to see how a tripped rule pauses a release.';
        if (l5Desk) l5Desk.textContent = llmsL5Body;
        if (l5Mob) l5Mob.textContent = 'Every build verifies article integrity and regenerates the plain-text summary so AI tools never read stale context.';
        if (l6Title) l6Title.innerHTML = 'Same source, compiled for <em class="serif-em">AI agents</em>.';
        var llmsL6Body = 'When layout, styling, and content stay cleanly separated, the visual stack can drop away entirely. The same source compiles straight into clean, structured Markdown at /llms.txt and /llms-full.txt for any AI tool or workflow.';
        if (l6Desk) l6Desk.textContent = llmsL6Body;
        if (l6Mob) l6Mob.textContent = 'The visual stack drops away and the same source compiles straight into structured Markdown at /llms.txt and /llms-full.txt.';
        if (g3Label) g3Label.textContent = '01 · Article Integrity';
        if (g6Label) g6Label.textContent = '02 · AI Summary';
      } else {
        if (l5Title) l5Title.innerHTML = llmsOrigCopy.l5Title;
        if (l5Desk) l5Desk.innerHTML = llmsOrigCopy.l5Desk;
        if (l5Mob) l5Mob.innerHTML = llmsOrigCopy.l5Mob;
        if (l6Title) l6Title.innerHTML = llmsOrigCopy.l6Title;
        if (l6Desk) l6Desk.innerHTML = llmsOrigCopy.l6Desk;
        if (l6Mob) l6Mob.innerHTML = llmsOrigCopy.l6Mob;
        if (g3Label) g3Label.textContent = llmsOrigCopy.g3;
        if (g6Label) g6Label.textContent = llmsOrigCopy.g6;
      }
      var logEl = document.getElementById('cs-gate-log');
      var resetBtn = document.getElementById('cs-gate-reset');
      var activeTripped = getTrippedIds();
      var blockedNow = activeTripped.length > 0;
      if (csSvg) csSvg.classList.toggle('is-blocked', blockedNow);
      if (resetBtn) resetBtn.hidden = !blockedNow;
      if (logEl) {
        logEl.classList.toggle('is-fail', blockedNow);
        if (!blockedNow) {
          logEl.textContent = isLlms ? 'Both checks passing · ready to ship.' : 'All 6 checks passing · ready to ship.';
        } else {
          logEl.textContent = gateSpecs[activeTripped[0]];
        }
      }
    }

    function renderFullCausalStack(animate, vpChanged) {
      var vp = csState.vpMode;
      var isLlms = vp === 'llms';
      var featuredGates = TARGET_FEATURED_GATES[vp] || [1, 2];

      csRoot.classList.toggle('is-llms-mode', isLlms);
      syncLlmsChapterCopy(isLlms);
      var l5SvgLabel = csSvg ? csSvg.querySelector('.cs-layer[data-cs-layer="5"] .cs-leader text') : null;
      var l6SvgLabel = csSvg ? csSvg.querySelector('.cs-layer[data-cs-layer="6"] .cs-leader text') : null;
      var l5ChapNum = csRoot.querySelector('#layer-5 .cs-chap-num');
      var l6ChapNum = csRoot.querySelector('#layer-6 .cs-chap-num');
      if (l5SvgLabel) l5SvgLabel.textContent = isLlms ? '01 · Guardrails' : '05 · Guardrails';
      if (l6SvgLabel) l6SvgLabel.textContent = isLlms ? '02 · Surfaces' : '06 · Surfaces';
      if (l5ChapNum) l5ChapNum.textContent = isLlms ? '01 / Guardrails' : '05 / Guardrails';
      if (l6ChapNum) l6ChapNum.textContent = isLlms ? '02 / Surfaces' : '06 / Surfaces';
      if (vpChanged && isLlms) {
        if (csState.activeLayer < 5) setCsActiveLayer(5);
        if (chaptersScroll) chaptersScroll.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      }

      csRoot.querySelectorAll('#cs-rail-tabs [data-cs-rail]').forEach(function (b) {
        b.classList.toggle('is-active', vp === 'desktop' && Number(b.getAttribute('data-cs-rail')) === csState.railCols);
      });

      var gridVis = document.getElementById('cs-grid-vis');
      if (gridVis) {
        gridVis.className = 'cs-grid-vis' +
          (vp === 'mobile' ? ' cs-grid-vis--mobile' : vp === 'essay' ? ' cs-grid-vis--essay' : '');
        if (vp === 'mobile') {
          gridVis.innerHTML =
            '<div class="cs-col is-ghost">Left Rail Folded</div>' +
            '<div class="cs-col is-rail">Single Reading Column</div>' +
            '<div class="cs-col is-ghost">Right Margin Folded</div>';
        } else if (vp === 'essay') {
          gridVis.innerHTML =
            '<div class="cs-col">Reading Column · 8 Cols</div>' +
            '<div class="cs-col is-rail">Story Details · 4 Cols</div>';
        } else if (vp === 'llms') {
          gridVis.innerHTML = '<div class="cs-col is-stream">PLAIN TEXT STREAM · NO LAYOUT COLUMNS</div>';
        } else {
          var colsHtml = '';
          for (var gi = 0; gi < 12; gi++) {
            var cls = 'cs-col' + (gi < csState.railCols ? ' is-rail' : '');
            colsHtml += '<div class="' + cls + '">' + (gi + 1) + '</div>';
          }
          gridVis.innerHTML = colsHtml;
        }
      }

      csRoot.querySelectorAll('.cs-tok-chip').forEach(function (chip) {
        chip.classList.toggle('is-dimmed', vp === 'llms');
      });

      renderCraftPanel(vp);

      csRoot.querySelectorAll('#cs-gate-list [data-cs-gate]').forEach(function (sw) {
        var gid = Number(sw.getAttribute('data-cs-gate'));
        sw.classList.toggle('is-featured', featuredGates.indexOf(gid) !== -1);
      });

      renderLiveSiteWindow();
      if (vpChanged && animate && csState.isOpen) {
        pulseRightSpecimens();
      }

      if (lastBuiltVp !== vp) {
        buildInnerSilhouettes(vp, !!(animate && csState.isOpen));
      }

      var baseTarget = VP_POSES[vp] || VP_POSES.desktop;
      var targetPose = {
        u0: baseTarget.u0,
        u1: baseTarget.u1,
        v0: baseTarget.v0,
        v1: baseTarget.v1,
        flat: baseTarget.flat,
        rail: csState.railCols / 12
      };

      if (vpTweenRaf) {
        window.cancelAnimationFrame(vpTweenRaf);
        vpTweenRaf = 0;
      }

      if (!animate || reduced || !csState.isOpen) {
        curPose = targetPose;
        applyStackGeometry(curPose);
        return;
      }

      var startPose = {
        u0: curPose.u0,
        u1: curPose.u1,
        v0: curPose.v0,
        v1: curPose.v1,
        flat: curPose.flat,
        rail: curPose.rail
      };
      var tStart = performance.now();
      var dur = 380;

      function stepMorph(now) {
        var raw = Math.min(1, Math.max(0, (now - tStart) / dur));
        var ease = 1 - Math.pow(1 - raw, 3);
        curPose = {
          u0: startPose.u0 + (targetPose.u0 - startPose.u0) * ease,
          u1: startPose.u1 + (targetPose.u1 - startPose.u1) * ease,
          v0: startPose.v0 + (targetPose.v0 - startPose.v0) * ease,
          v1: startPose.v1 + (targetPose.v1 - startPose.v1) * ease,
          flat: startPose.flat + (targetPose.flat - startPose.flat) * ease,
          rail: startPose.rail + (targetPose.rail - startPose.rail) * ease
        };
        applyStackGeometry(curPose);
        if (raw < 1 && csState.isOpen) {
          vpTweenRaf = window.requestAnimationFrame(stepMorph);
        } else {
          vpTweenRaf = 0;
        }
      }
      vpTweenRaf = window.requestAnimationFrame(stepMorph);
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
      isArchHovered = false;
      isPlateHovered = false;
      setWordRest(true);
      if (archDoor) archDoor.setAttribute('aria-expanded', 'true');
      if (heroElevationPlate) heroElevationPlate.setAttribute('aria-expanded', 'true');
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
      if (vpTweenRaf) { window.cancelAnimationFrame(vpTweenRaf); vpTweenRaf = 0; }

      updateDoorwayTransformOrigin();
      setPageBackgroundInert(false);
      if (archDoor) archDoor.setAttribute('aria-expanded', 'false');
      if (heroElevationPlate) heroElevationPlate.setAttribute('aria-expanded', 'false');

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
        var returnEl = lastArchTrigger || archDoor;
        if (returnEl) returnEl.focus({ preventScroll: true });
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

    // Layer 04 Craft: In-place component specimen switcher (Frosted Card / Quote Plate / Index Grid)
    var craftModeBtns = Array.prototype.slice.call(csRoot.querySelectorAll('#cs-craft-mode-tabs [data-cs-craft-mode]'));
    var craftSpecimenEl = document.getElementById('cs-craft-specimen');
    var craftSpecimens = {
      quote: '<div class="cs-quote-mini"><span class="cs-mono">&lt;ui-quote&gt; · Swiss Drafting Plate</span><p>“Systems stabilize the craft. Platforms accelerate the magic, giving teams the shared foundation to build with real heart.”</p></div>',
      index: '<div class="cs-index-mini"><div><span class="cs-mono">01</span><strong>Sharp Geometry</strong><span>0–3px radii · 1px hairlines</span></div><div><span class="cs-mono">02</span><strong>Calibrated Glass</strong><span>2.5px blur · 48% fill</span></div><div><span class="cs-mono">03</span><strong>Snap Rails</strong><span>Accessible mobile chevrons</span></div></div>'
    };
    function resetCraftModeTabs() {
      craftModeBtns.forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-cs-craft-mode') === 'glass');
      });
    }
    craftModeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-cs-craft-mode');
        craftModeBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        if (mode === 'glass') {
          renderCraftPanel(csState.vpMode);
        } else if (craftSpecimenEl && craftSpecimens[mode]) {
          craftSpecimenEl.innerHTML = craftSpecimens[mode];
        }
      });
    });

    // Live Controls: Layer 01 Layout Split
    csRoot.querySelectorAll('#cs-rail-tabs [data-cs-rail]').forEach(function (rBtn) {
      rBtn.addEventListener('click', function () {
        csState.railCols = Number(rBtn.getAttribute('data-cs-rail'));
        var switchedVp = false;
        if (csState.vpMode !== 'desktop') {
          csState.vpMode = 'desktop';
          switchedVp = true;
          csRoot.querySelectorAll('[data-cs-vp]').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-cs-vp') === 'desktop');
          });
        }
        csRoot.querySelectorAll('#cs-rail-tabs [data-cs-rail]').forEach(function (b) {
          b.classList.toggle('is-active', b === rBtn);
        });
        renderFullCausalStack(true, switchedVp);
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
        if (readout) readout.textContent = csState.blurPx.toFixed(1) + 'px';
      });
      blurSlider.addEventListener('change', function () {
        fireCsUpstream(4);
      });
    }
    if (wavesBtn) {
      wavesBtn.addEventListener('click', function () {
        csState.wavesOn = !csState.wavesOn;
        wavesBtn.classList.toggle('is-active', csState.wavesOn);
        wavesBtn.textContent = csState.wavesOn ? 'Linework: On' : 'Linework: Off';
        var demoWaves = document.getElementById('cs-glass-waves-demo');
        if (demoWaves) demoWaves.classList.toggle('is-off', !csState.wavesOn);
        renderFullCausalStack(false, false);
        fireCsUpstream(4);
      });
    }

    // Layer 05: Guardrails Switches
    function syncGateStateUI(lastToggledId) {
      var tripped = getTrippedIds();
      var isBlocked = tripped.length > 0;

      csRoot.querySelectorAll('#cs-gate-list [data-cs-gate]').forEach(function (sw) {
        var gid = Number(sw.getAttribute('data-cs-gate'));
        var fail = !!csState.trippedGates[gid];
        sw.classList.toggle('is-fail', fail);
        sw.setAttribute('aria-pressed', fail ? 'true' : 'false');
        var st = sw.querySelector('.cs-gate-state');
        if (st) st.textContent = fail ? 'BLOCKED' : 'PASS';
      });

      var resetBtn = document.getElementById('cs-gate-reset');
      if (resetBtn) resetBtn.hidden = !isBlocked;

      if (csSvg) csSvg.classList.toggle('is-blocked', isBlocked);

      var logEl = document.getElementById('cs-gate-log');
      if (logEl) {
        logEl.classList.toggle('is-fail', isBlocked);
        if (!isBlocked) {
          logEl.textContent = csState.vpMode === 'llms'
            ? 'Both checks passing · ready to ship.'
            : 'All 6 checks passing · ready to ship.';
        } else {
          var focusId = (lastToggledId && csState.trippedGates[lastToggledId]) ? lastToggledId : tripped[0];
          logEl.textContent = gateSpecs[focusId];
        }
      }

      renderFullCausalStack(false, false);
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

    // Global Surface View Switcher (Smoothly Tweens Layers 01 -> 06 with Zero Per-Frame DOM Allocations)
    function setCsViewport(vp) {
      if (vp !== 'desktop' && vp !== 'mobile' && vp !== 'essay' && vp !== 'llms') return;
      var changed = csState.vpMode !== vp;
      csState.vpMode = vp;
      csRoot.querySelectorAll('[data-cs-vp]').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-cs-vp') === vp);
      });
      resetCraftModeTabs();
      renderFullCausalStack(changed, changed);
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
        lastArchTrigger = archDoor;
        ensureArchChamber().open();
      });
    }
    if (heroElevationPlate) {
      heroElevationPlate.addEventListener('pointerenter', function () { ensureArchChamber(); }, { once: true, passive: true });
      heroElevationPlate.addEventListener('focus', function () { ensureArchChamber(); }, { once: true, passive: true });
      heroElevationPlate.addEventListener('click', function (e) {
        e.preventDefault();
        lastArchTrigger = heroElevationPlate;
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

  // Accessible Prev/Next chevron controls driven by the design system's [data-carousel="rail"] contract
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

      // Only dock into an explicit immediately-adjacent header (data-carousel-dock) with zero intervening copy.
      // Otherwise couple a compact counter + chevron bar directly above the scrollable strip.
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
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

  /* ========================================================================
     01 / APPROACH TRIO — HOVER-ONLY CIRCLE-MORPH & EXTRUDED RIPPLE ENGINE
     (ZERO IDLE CPU: 100% STATIC AT REST, HONORS PREFERS-REDUCED-MOTION)
     ======================================================================== */
  (function initApproachTrio() {
    var NS = 'http://www.w3.org/2000/svg';
    function svgEl(tag, attrs, parent) {
      var n = document.createElementNS(NS, tag);
      if (attrs) {
        var keys = Object.keys(attrs);
        for (var i = 0; i < keys.length; i++) n.setAttribute(keys[i], attrs[keys[i]]);
      }
      if (parent) parent.appendChild(n);
      return n;
    }

    function prefersReduced() {
      return reduced;
    }

    // 01.1 TRUST — 5x5 Extruding Ripple -> Flat Resolve + Hover Square -> Circle Morph
    var trustSvg = document.getElementById('approach-glyph-trust');
    var trustCard = trustSvg && trustSvg.closest('.approach-row');
    if (trustSvg && trustCard) {
      var N = 5, size = 12, gap = 5.5, step = size + gap, hs = size / 2;
      var tiles = [];
      var trustCoreRect = null;

      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var isCenter = r === 2 && c === 2;
          var cx = 160 + (c - 2) * step;
          var cy = 90 + (r - 2) * step;
          var dx = c - 2, dy = r - 2;
          var dist = Math.hypot(dx, dy);
          var spinSign = ((r * 3 + c * 5) % 2 === 0 ? 1 : -1) * (dist > 0 ? 1 : 0);

          var g = svgEl('g', { transform: 'translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')' }, trustSvg);
          if (isCenter) {
            trustCoreRect = svgEl('rect', { x: -hs, y: -hs, width: size, height: size, rx: 0, ry: 0, 'class': 't-focal-solid' }, g);
            tiles.push({ g: g, cx: cx, cy: cy, dx: dx, dy: dy, dist: dist, isCenter: true });
          } else {
            var backRect = svgEl('rect', { x: -hs, y: -hs, width: size, height: size, 'class': 't-struct', opacity: '0' }, g);
            var struts = [
              svgEl('line', { 'class': 't-struct', opacity: '0' }, g),
              svgEl('line', { 'class': 't-struct', opacity: '0' }, g),
              svgEl('line', { 'class': 't-struct', opacity: '0' }, g),
              svgEl('line', { 'class': 't-struct', opacity: '0' }, g)
            ];
            svgEl('rect', { x: -hs, y: -hs, width: size, height: size, 'class': 't-fill-bg t-struct' }, g);
            tiles.push({ g: g, cx: cx, cy: cy, dx: dx, dy: dy, dist: dist, isCenter: false, spinSign: spinSign, backRect: backRect, struts: struts });
          }
        }
      }

      var tRaf = 0, tLastNow = 0, tHitTime = -1e9, tHitPending = false, tHovered = false, tCircle = 0;
      var T_ACTIVE = 1.95;

      function resetTrustTile(tile) {
        tile.g.setAttribute('transform', 'translate(' + tile.cx.toFixed(2) + ' ' + tile.cy.toFixed(2) + ')');
        tile.backRect.setAttribute('opacity', '0');
        for (var k = 0; k < 4; k++) tile.struts[k].setAttribute('opacity', '0');
      }

      function stepTrust(now) {
        if (tHitPending) {
          tHitTime = now;
          tHitPending = false;
        }
        var dtFrame = Math.max(0, Math.min(0.05, (now - tLastNow) / 1000));
        tLastNow = now;
        var targetMorph = tHovered ? 1 : 0;
        tCircle += (targetMorph - tCircle) * Math.min(1, dtFrame * 11);
        if (Math.abs(targetMorph - tCircle) < 0.002) tCircle = targetMorph;
        var rad = Math.max(0, hs * tCircle);
        trustCoreRect.setAttribute('rx', rad.toFixed(2));
        trustCoreRect.setAttribute('ry', rad.toFixed(2));

        var t = (now - tHitTime) / 1000;
        var waveActive = !prefersReduced() && t >= 0 && t < T_ACTIVE;
        var damp = 3.6, omega = 13.0;

        for (var i = 0; i < tiles.length; i++) {
          var tile = tiles[i];
          if (!waveActive) {
            if (tile.isCenter) {
              tile.g.setAttribute('transform', 'translate(' + tile.cx.toFixed(2) + ' ' + tile.cy.toFixed(2) + ') scale(' + (1 + 0.14 * tCircle).toFixed(3) + ')');
            } else {
              resetTrustTile(tile);
            }
            continue;
          }
          if (tile.isCenter) {
            var s = t < 0.09
              ? 1 - 0.30 * Math.sin((t / 0.09) * Math.PI * 0.5)
              : 1 - 0.30 * Math.exp(-damp * 1.35 * (t - 0.09)) * Math.cos(omega * 1.15 * (t - 0.09));
            tile.g.setAttribute('transform', 'translate(' + tile.cx.toFixed(2) + ' ' + tile.cy.toFixed(2) + ') scale(' + (s * (1 + 0.14 * tCircle)).toFixed(3) + ')');
          } else {
            var localT = t - (0.06 + tile.dist * 0.085);
            if (localT <= 0) { resetTrustTile(tile); continue; }
            var env = Math.exp(-damp * localT) / (0.62 + tile.dist * 0.52);
            var pushMag = 6.5 * env * Math.sin(omega * localT);
            var tx = tile.cx + (tile.dx / tile.dist) * pushMag;
            var ty = tile.cy + (tile.dy / tile.dist) * pushMag;
            var rot = tile.spinSign * 11 * env * Math.sin(omega * 0.9 * localT);
            var extMag = Math.min(7.5, Math.abs(env * Math.sin(omega * 0.85 * localT)) * 12.5);
            var ex = extMag * 0.65, ey = extMag * 0.85;

            tile.g.setAttribute('transform', 'translate(' + tx.toFixed(2) + ' ' + ty.toFixed(2) + ') rotate(' + rot.toFixed(2) + ')');
            if (extMag > 0.35) {
              var op = Math.min(0.85, extMag / 3.0).toFixed(2);
              tile.backRect.setAttribute('x', (-hs + ex).toFixed(2));
              tile.backRect.setAttribute('y', (-hs + ey).toFixed(2));
              tile.backRect.setAttribute('opacity', op);
              var corners = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]];
              for (var k = 0; k < 4; k++) {
                tile.struts[k].setAttribute('x1', corners[k][0]);
                tile.struts[k].setAttribute('y1', corners[k][1]);
                tile.struts[k].setAttribute('x2', (corners[k][0] + ex).toFixed(2));
                tile.struts[k].setAttribute('y2', (corners[k][1] + ey).toFixed(2));
                tile.struts[k].setAttribute('opacity', op);
              }
            } else {
              tile.backRect.setAttribute('opacity', '0');
              for (var m = 0; m < 4; m++) tile.struts[m].setAttribute('opacity', '0');
            }
          }
        }

        if (waveActive || tCircle !== targetMorph) tRaf = window.requestAnimationFrame(stepTrust);
        else tRaf = 0;
      }

      function startTrust() {
        if (prefersReduced()) {
          tCircle = tHovered ? 1 : 0;
          trustCoreRect.setAttribute('rx', (hs * tCircle).toFixed(2));
          trustCoreRect.setAttribute('ry', (hs * tCircle).toFixed(2));
          return;
        }
        if (tRaf) return;
        tLastNow = performance.now();
        tRaf = window.requestAnimationFrame(stepTrust);
      }

      trustCard.addEventListener('mouseenter', function () { tHovered = true; tHitPending = true; startTrust(); });
      trustCard.addEventListener('mouseleave', function () { tHovered = false; startTrust(); });
      trustCard.addEventListener('click', function () { tHitPending = true; startTrust(); });
    }

    // 01.2 TRANSPARENCY — Flat Center Hexagon <-> Circle Vertex Morph
    var transMorph = document.getElementById('transparency-center-morph');
    var transCard = transMorph && transMorph.closest('.approach-row');
    if (transMorph && transCard) {
      var hexVerts = [[160, 74.2], [173.7, 82.1], [173.7, 97.9], [160, 105.8], [146.3, 97.9], [146.3, 82.1]];
      var M = 48;
      var hexPts = [];
      var cirPts = [];
      for (var hi = 0; hi < M; hi++) {
        var edge = Math.floor(hi / 8);
        var f = (hi % 8) / 8;
        var a = hexVerts[edge];
        var b = hexVerts[(edge + 1) % 6];
        hexPts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        var ang = -Math.PI / 2 + (hi / M) * Math.PI * 2;
        cirPts.push([160 + Math.cos(ang) * 14.5, 90 + Math.sin(ang) * 14.5]);
      }

      function buildHexD(t) {
        var d = '';
        for (var i = 0; i < M; i++) {
          var x = hexPts[i][0] + (cirPts[i][0] - hexPts[i][0]) * t;
          var y = hexPts[i][1] + (cirPts[i][1] - hexPts[i][1]) * t;
          d += (i === 0 ? 'M ' : ' L ') + x.toFixed(1) + ' ' + y.toFixed(1);
        }
        return d + ' Z';
      }

      var mProg = 0, mTarget = 0, mRaf = 0, mLastNow = 0;
      function stepTransMorph(now) {
        var dt = Math.max(0, Math.min(0.05, (now - mLastNow) / 1000));
        mLastNow = now;
        mProg = mTarget === 1 ? Math.min(1, mProg + dt * 2.6) : Math.max(0, mProg - dt * 2.8);
        var eased = 1 - Math.pow(1 - mProg, 3);
        transMorph.setAttribute('d', buildHexD(eased));
        if ((mTarget === 1 && mProg < 1) || (mTarget === 0 && mProg > 0)) mRaf = window.requestAnimationFrame(stepTransMorph);
        else mRaf = 0;
      }

      function setTransTarget(val) {
        mTarget = val;
        if (prefersReduced()) {
          mProg = val;
          transMorph.setAttribute('d', buildHexD(val));
          return;
        }
        if (!mRaf) { mLastNow = performance.now(); mRaf = window.requestAnimationFrame(stepTransMorph); }
      }

      transCard.addEventListener('mouseenter', function () { setTransTarget(1); });
      transCard.addEventListener('mouseleave', function () { setTransTarget(0); });
    }

    // 01.3 CURIOSITY — Variable-Spaced Radial Rings (PI-SLICES Extruded Fin Wave) + Center Square->Circle Morph + Extruded Eruption
    var curioSvg = document.getElementById('approach-glyph-curiosity');
    var curioCard = curioSvg && curioSvg.closest('.approach-row');
    if (curioSvg && curioCard) {
      var ccx = 160, ccy = 90;
      var ringSpecs = [
        { r: 17, fins: 16, boost: 0.72 },
        { r: 27, fins: 24, boost: 0.90 },
        { r: 41, fins: 32, boost: 1.08 },
        { r: 58, fins: 40, boost: 1.25 }
      ];

      var rings = ringSpecs.map(function (spec) {
        var rg = svgEl('g', {}, curioSvg);
        var outerCap = svgEl('circle', { 'class': 't-struct', cx: ccx, cy: ccy, r: spec.r, opacity: '0' }, rg);
        var fins = [];
        for (var k = 0; k < spec.fins; k++) {
          var fa = (k / spec.fins) * Math.PI * 2;
          fins.push({ line: svgEl('line', { 'class': 't-struct', opacity: '0' }, rg), cosA: Math.cos(fa), sinA: Math.sin(fa) });
        }
        var innerBase = svgEl('circle', { 'class': 't-struct', cx: ccx, cy: ccy, r: spec.r }, rg);
        return { baseR: spec.r, boost: spec.boost, outerCap: outerCap, innerBase: innerBase, fins: fins };
      });

      var shapeLayer = svgEl('g', {}, curioSvg);
      var pSpecs = [
        { type: 'square',  ang: -75, dist: 62, sz: 9,   spin:  38, delay: 0.00 },
        { type: 'tri',     ang: -38, dist: 70, sz: 10,  spin: -42, delay: 0.03 },
        { type: 'diamond', ang: -6,  dist: 66, sz: 9,   spin:  30, delay: 0.05 },
        { type: 'circle',  ang:  28, dist: 68, sz: 8.5, spin:  20, delay: 0.02 },
        { type: 'square',  ang:  62, dist: 60, sz: 8.5, spin: -36, delay: 0.06 },
        { type: 'tri',     ang: 102, dist: 62, sz: 9.5, spin:  44, delay: 0.04 },
        { type: 'diamond', ang: 142, dist: 70, sz: 9,   spin: -32, delay: 0.01 },
        { type: 'square',  ang: 174, dist: 66, sz: 9.5, spin:  34, delay: 0.05 },
        { type: 'circle',  ang: 208, dist: 64, sz: 8,   spin: -24, delay: 0.03 },
        { type: 'tri',     ang: 242, dist: 60, sz: 9,   spin:  40, delay: 0.07 },
        { type: 'square',  ang: -18, dist: 46, sz: 7.5, spin: -28, delay: 0.08 },
        { type: 'diamond', ang: 158, dist: 48, sz: 7.5, spin:  26, delay: 0.09 }
      ];

      function getShapeVerts(type, sz) {
        var h = sz / 2;
        if (type === 'square')  return [[-h, -h], [h, -h], [h, h], [-h, h]];
        if (type === 'diamond') return [[0, -h * 1.25], [h * 1.25, 0], [0, h * 1.25], [-h * 1.25, 0]];
        if (type === 'tri')     return [[0, -h * 1.2], [h * 1.1, h * 0.85], [-h * 1.1, h * 0.85]];
        return null;
      }

      var particles = pSpecs.map(function (sp) {
        var pg = svgEl('g', { opacity: '0', transform: 'translate(' + ccx + ' ' + ccy + ')' }, shapeLayer);
        var verts = getShapeVerts(sp.type, sp.sz);
        if (verts) {
          var ptsStr = verts.map(function (v) { return v[0].toFixed(1) + ',' + v[1].toFixed(1); }).join(' ');
          var back = svgEl('polygon', { 'class': 't-struct', points: ptsStr }, pg);
          var pStruts = verts.map(function () { return svgEl('line', { 'class': 't-struct' }, pg); });
          svgEl('polygon', { 'class': 't-fill-bg t-struct', points: ptsStr }, pg);
          return { ang: sp.ang, dist: sp.dist, spin: sp.spin, delay: sp.delay, g: pg, verts: verts, back: back, struts: pStruts };
        }
        var pr = sp.sz / 2;
        var cBack = svgEl('circle', { 'class': 't-struct', cx: 0, cy: 0, r: pr }, pg);
        var cStruts = [svgEl('line', { 'class': 't-struct' }, pg), svgEl('line', { 'class': 't-struct' }, pg)];
        svgEl('circle', { 'class': 't-fill-bg t-struct', cx: 0, cy: 0, r: pr }, pg);
        return { ang: sp.ang, dist: sp.dist, spin: sp.spin, delay: sp.delay, g: pg, verts: null, r: pr, back: cBack, struts: cStruts };
      });

      var cCoreG = svgEl('g', { transform: 'translate(' + ccx + ' ' + ccy + ')' }, curioSvg);
      var cCoreRect = svgEl('rect', { x: -6, y: -6, width: 12, height: 12, rx: 0, ry: 0, 'class': 't-focal-solid' }, cCoreG);

      var cRaf = 0, cLastNow = 0, cHitTime = -1e9, cHitPending = false, cHovered = false, cCircle = 0;
      var C_DUR = 1.75;

      function resetRingFlat(ring) {
        ring.innerBase.setAttribute('r', ring.baseR);
        ring.outerCap.setAttribute('opacity', '0');
        for (var k = 0; k < ring.fins.length; k++) ring.fins[k].line.setAttribute('opacity', '0');
      }

      function stepCurio(now) {
        if (cHitPending) {
          cHitTime = now;
          cHitPending = false;
        }
        var dtFrame = Math.max(0, Math.min(0.05, (now - cLastNow) / 1000));
        cLastNow = now;
        var targetMorph = cHovered ? 1 : 0;
        cCircle += (targetMorph - cCircle) * Math.min(1, dtFrame * 11);
        if (Math.abs(targetMorph - cCircle) < 0.002) cCircle = targetMorph;
        var rad = Math.max(0, 6 * cCircle);
        cCoreRect.setAttribute('rx', rad.toFixed(2));
        cCoreRect.setAttribute('ry', rad.toFixed(2));

        var t = (now - cHitTime) / 1000;
        var active = !prefersReduced() && t >= 0 && t < C_DUR;

        if (!active) {
          cCoreG.setAttribute('transform', 'translate(' + ccx + ' ' + ccy + ') scale(' + (1 + 0.14 * cCircle).toFixed(3) + ')');
          for (var ri = 0; ri < rings.length; ri++) resetRingFlat(rings[ri]);
          for (var pi = 0; pi < particles.length; pi++) particles[pi].g.setAttribute('opacity', '0');
          if (cCircle !== targetMorph) cRaf = window.requestAnimationFrame(stepCurio);
          else cRaf = 0;
          return;
        }

        var cs = t < 0.09
          ? 1 - 0.28 * Math.sin((t / 0.09) * Math.PI * 0.5)
          : 1 - 0.28 * Math.exp(-5.0 * (t - 0.09)) * Math.cos(14 * (t - 0.09));
        cCoreG.setAttribute('transform', 'translate(' + ccx + ' ' + ccy + ') scale(' + (cs * (1 + 0.14 * cCircle)).toFixed(3) + ')');

        for (var i = 0; i < rings.length; i++) {
          var ring = rings[i];
          var rt = t - (0.04 + i * 0.085);
          if (rt <= 0) { resetRingFlat(ring); continue; }
          var env = Math.exp(-3.2 * rt);
          var innerR = ring.baseR + 3.2 * env * Math.sin(10.5 * rt);
          ring.innerBase.setAttribute('r', innerR.toFixed(2));

          var band = Math.min(8.5, Math.abs(env * Math.sin(9.0 * rt)) * 10.5 * ring.boost);
          if (band > 0.4) {
            var outerR = innerR + band;
            var rop = Math.min(0.85, band / 2.6).toFixed(2);
            ring.outerCap.setAttribute('r', outerR.toFixed(2));
            ring.outerCap.setAttribute('opacity', rop);
            for (var fk = 0; fk < ring.fins.length; fk++) {
              var fin = ring.fins[fk];
              fin.line.setAttribute('x1', (ccx + fin.cosA * innerR).toFixed(1));
              fin.line.setAttribute('y1', (ccy + fin.sinA * innerR).toFixed(1));
              fin.line.setAttribute('x2', (ccx + fin.cosA * outerR).toFixed(1));
              fin.line.setAttribute('y2', (ccy + fin.sinA * outerR).toFixed(1));
              fin.line.setAttribute('opacity', rop);
            }
          } else {
            ring.outerCap.setAttribute('opacity', '0');
            for (var fk2 = 0; fk2 < ring.fins.length; fk2++) ring.fins[fk2].line.setAttribute('opacity', '0');
          }
        }

        for (var j = 0; j < particles.length; j++) {
          var p = particles[j];
          var lt = t - p.delay;
          if (lt <= 0 || lt >= 1.50) { p.g.setAttribute('opacity', '0'); continue; }
          var u = lt / 1.50;
          var travel = 1 - Math.pow(1 - Math.min(1, u * 1.25), 3);
          var radA = (p.ang * Math.PI) / 180;
          var px = ccx + Math.cos(radA) * p.dist * travel;
          var py = ccy + Math.sin(radA) * p.dist * travel * 0.86;
          var prot = p.spin * travel;
          var fadeIn = Math.min(1, u / 0.14);
          var fadeOut = u > 0.48 ? Math.max(0, 1 - (u - 0.48) / 0.52) : 1;
          var pop = fadeIn * fadeOut * fadeOut;

          var extMag = 6.2 * Math.sin(Math.min(1, u * 1.15) * Math.PI);
          var ex = extMag * 0.65, ey = extMag * 0.85;

          p.g.setAttribute('opacity', pop.toFixed(3));
          p.g.setAttribute('transform', 'translate(' + px.toFixed(2) + ' ' + py.toFixed(2) + ') rotate(' + prot.toFixed(1) + ') scale(' + (0.75 + 0.3 * travel).toFixed(3) + ')');

          if (p.verts) {
            var bPts = [];
            for (var vk = 0; vk < p.verts.length; vk++) {
              bPts.push((p.verts[vk][0] + ex).toFixed(1) + ',' + (p.verts[vk][1] + ey).toFixed(1));
              p.struts[vk].setAttribute('x1', p.verts[vk][0].toFixed(1));
              p.struts[vk].setAttribute('y1', p.verts[vk][1].toFixed(1));
              p.struts[vk].setAttribute('x2', (p.verts[vk][0] + ex).toFixed(1));
              p.struts[vk].setAttribute('y2', (p.verts[vk][1] + ey).toFixed(1));
            }
            p.back.setAttribute('points', bPts.join(' '));
          } else {
            p.back.setAttribute('cx', ex.toFixed(1));
            p.back.setAttribute('cy', ey.toFixed(1));
            var clen = Math.hypot(ex, ey) || 1;
            var ctx = (-ey / clen) * p.r, cty = (ex / clen) * p.r;
            p.struts[0].setAttribute('x1', ctx.toFixed(1)); p.struts[0].setAttribute('y1', cty.toFixed(1));
            p.struts[0].setAttribute('x2', (ctx + ex).toFixed(1)); p.struts[0].setAttribute('y2', (cty + ey).toFixed(1));
            p.struts[1].setAttribute('x1', (-ctx).toFixed(1)); p.struts[1].setAttribute('y1', (-cty).toFixed(1));
            p.struts[1].setAttribute('x2', (-ctx + ex).toFixed(1)); p.struts[1].setAttribute('y2', (-cty + ey).toFixed(1));
          }
        }

        cRaf = window.requestAnimationFrame(stepCurio);
      }

      function startCurio() {
        if (prefersReduced()) {
          cCircle = cHovered ? 1 : 0;
          cCoreRect.setAttribute('rx', (6 * cCircle).toFixed(2));
          cCoreRect.setAttribute('ry', (6 * cCircle).toFixed(2));
          return;
        }
        if (cRaf) return;
        cLastNow = performance.now();
        cRaf = window.requestAnimationFrame(stepCurio);
      }

      curioCard.addEventListener('mouseenter', function () { cHovered = true; cHitPending = true; startCurio(); });
      curioCard.addEventListener('mouseleave', function () { cHovered = false; startCurio(); });
      curioCard.addEventListener('click', function () { cHitPending = true; startCurio(); });
    }
  })();

  ensureLoop();
})();
