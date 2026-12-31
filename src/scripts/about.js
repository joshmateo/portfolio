(function () {
  var JM = window.__JM;
  if (!JM) return;

  // 1. About Hero — Extruded 3D Swiss Geometric-to-Circle Sculpture + 3-Band Skull Rest Slice & Fluted Prism Glitch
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
  var abSkullCx = 0, abSkullCy = 0, abSkullPosValid = false;
  var abPeekTimer = 0;
  var abBufX = new Float64Array(120);
  var abBufY = new Float64Array(120);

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
    if (JM.isReduced() || abGlitchHovered || !abSkull || abSkull.classList.contains('is-barfing')) return;
    clearAbSkullPeek();
    if (abSpliceTiles.length && abSkullPosValid) {
      var sx = abSkullCx;
      var sy = abSkullCy;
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

  var abTargetRadius = 0, abSmoothRadius = 0, abGeoReady = false;
  function resizeAboutHero() {
    if (!abCanvas) return;
    var r = abCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    abW = r.width;
    abH = r.height;
    abTargetRadius = Math.max(abW * 0.50, abH * 0.66, 480);
    if (!abGeoReady || JM.isReduced()) {
      abSmoothRadius = abTargetRadius;
      abGeoReady = true;
    }
    abDpr = JM.fitCanvas(abCanvas, abW, abH);
    if (abBuf) {
      if (abBuf.width !== abCanvas.width) abBuf.width = abCanvas.width;
      if (abBuf.height !== abCanvas.height) abBuf.height = abCanvas.height;
    }
    abRestPulse = 0;
    abRestPulseIdx = [];
    if (abSkull) {
      var sRect = abSkull.getBoundingClientRect();
      abSkullCx = ((sRect.left + sRect.right) * 0.5) - r.left;
      abSkullCy = ((sRect.top + sRect.bottom) * 0.5) - r.top;
      abSkullPosValid = sRect.width > 0 && sRect.height > 0;
    } else {
      abSkullPosValid = false;
    }
    buildAbSpliceTiles();
  }

  function drawAboutHeroExtrude(p) {
    if (!abCtx || !abW || !abH) return;
    var reduced = JM.isReduced();
    var needsAbSplice = !reduced && abSpliceTiles.length > 0 && (abSplice > 0.0005 || (abRestPulse > 0.001 && abRestPulseIdx.length > 0));
    var ctx = needsAbSplice ? ensureAbBuf() : abCtx;
    if (!ctx) return;
    var isPaper = JM.isPaper();

    ctx.save();
    ctx.setTransform(abDpr, 0, 0, abDpr, 0, 0);
    ctx.clearRect(0, 0, abW, abH);

    var wt = JM.widthRamp(abW);
    var slices = Math.round(36 + 16 * wt);
    var ptsCount = Math.round(72 + 24 * wt);
    var aTrig = JM.getTrigTable(ptsCount);
    var baseRadius = abSmoothRadius || Math.max(abW * 0.50, abH * 0.66, 480);

    var frontX = abW * 0.50;
    var frontY = abH * 0.49;
    var rearX = abW * 0.45;
    var rearY = abH * 0.47;
    var magR = Math.min(abW, abH) * 0.34;
    var magR2 = magR * magR;
    var invMagR = 1 / magR;
    var invMagR2 = 1 / magR2;
    var ptrCull = magR * 2.8;
    var hasPtr = abHover > 0.004;

    var ptsX = abBufX;
    var ptsY = abBufY;

    for (var s = 0; s < slices; s++) {
      var d = s / (slices - 1);
      var scale = 1.28 / (1 + d * 3.0);
      var perspPos = 1 - (1 / (1 + d * 2.15));
      var cx = frontX + (rearX - frontX) * perspPos;
      var cy = frontY + (rearY - frontY) * perspPos;

      var localT = p * 0.44 - d * 1.48;
      var tilt = 0.24 - d * 0.42 + Math.sin(p * 0.16) * 0.03;
      var cosT = Math.cos(tilt);
      var sinT = Math.sin(tilt);

      var ax = 1.18 - d * 0.12;
      var ay = 0.86 + d * 0.14;
      var cove1 = -0.74 + Math.sin(localT * 0.32) * 0.14;
      var cove2 = 1.12 + Math.cos(localT * 0.28) * 0.15;
      var cove3 = -2.42 + Math.sin(localT * 0.26 + 1.1) * 0.13;
      var ridge1 = 0.26 + Math.cos(localT * 0.25) * 0.12;
      var ridge2 = 2.48 + Math.sin(localT * 0.29 + 0.7) * 0.11;

      var h2 = localT * 0.40;
      var cosH2 = Math.cos(h2);
      var sinH2 = Math.sin(h2);
      var h3 = -localT * 0.31;
      var cosH3 = Math.cos(h3);
      var sinH3 = Math.sin(h3);
      var h4 = localT * 0.22;
      var cosH4 = Math.cos(h4);
      var sinH4 = Math.sin(h4);

      var scaleX = baseRadius * scale * ax;
      var scaleY = baseRadius * scale * ay;
      var depthPtr = 46 * abHover * (1 - d * 0.56);

      for (var i = 0; i < ptsCount; i++) {
        var theta = aTrig.theta[i];
        var d1 = JM.angDiff(theta, cove1) * 1.7241;
        var d2 = JM.angDiff(theta, cove2) * 1.8519;
        var d3 = JM.angDiff(theta, cove3) * 1.5625;
        var dr1 = JM.angDiff(theta, ridge1) * 1.6667;
        var dr2 = JM.angDiff(theta, ridge2) * 1.7241;

        var rMod =
          1.0
          - 0.25 * JM.fastGauss(d1)
          - 0.21 * JM.fastGauss(d2)
          - 0.15 * JM.fastGauss(d3)
          + 0.13 * JM.fastGauss(dr1)
          + 0.09 * JM.fastGauss(dr2)
          + 0.048 * (aTrig.cos2[i] * cosH2 - aTrig.sin2[i] * sinH2)
          + 0.032 * (aTrig.sin3[i] * cosH3 + aTrig.cos3[i] * sinH3)
          + 0.018 * (aTrig.cos4[i] * cosH4 - aTrig.sin4[i] * sinH4);

        var lx = aTrig.cos[i] * scaleX * rMod;
        var ly = aTrig.sin[i] * scaleY * rMod;

        var px = cx + lx * cosT - ly * sinT;
        var py = cy + lx * sinT + ly * cosT;

        if (hasPtr) {
          var dx = px - abSmoothX;
          var dy = py - abSmoothY;
          if (dx > -ptrCull && dx < ptrCull && dy > -ptrCull && dy < ptrCull) {
            var wgt = JM.fastGauss(Math.sqrt((dx * dx + dy * dy) * invMagR2));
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

      var depthBell = Math.sin(d * Math.PI * 0.92 + 0.1) * Math.pow(1 - d * 0.72, 0.9);
      if (isPaper) {
        var pAlpha = 0.06 + 0.32 * depthBell;
        var pr = Math.round(58 + 75 * d);
        var pg = Math.round(42 - 9 * d);
        var pb = Math.round(50 + 32 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        var dAlpha = 0.06 + 0.38 * depthBell;
        var rCol = Math.round(202 - 6 * d);
        var gCol = Math.round(142 - 65 * d);
        var bCol = Math.round(168 - 33 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }
      ctx.lineWidth = 0.96 - d * 0.26;
      ctx.stroke();
    }
    ctx.restore();

    if (!needsAbSplice) {
      JM.fadeCanvasBottom(abCtx, abW, abH, abDpr);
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
      var restEase = Math.sin(abRestPulse * Math.PI);
      var restShift = abMaxShift * 0.56 * restEase;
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
    JM.fadeCanvasBottom(abCtx, abW, abH, abDpr);
  }

  if (abCanvas) {
    resizeAboutHero();
    drawAboutHeroExtrude(0);
    if (abStage) {
      abStage.addEventListener('pointermove', function (e) {
        if (JM.isReduced()) return;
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
    JM.registerCanvas({
      el: abCanvas,
      draw: drawAboutHeroExtrude,
      resize: resizeAboutHero,
      tick: function (p, dt, dtFrames) {
        abHover += (abHoverTarget - abHover) * JM.lerpFactor(0.05, dtFrames);
        var k8 = JM.lerpFactor(0.08, dtFrames);
        abSmoothX += (abPtrX - abSmoothX) * k8;
        abSmoothY += (abPtrY - abSmoothY) * k8;
        abSmoothRadius += (abTargetRadius - abSmoothRadius) * JM.lerpFactor(0.16, dtFrames);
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
        drawAboutHeroExtrude(p);
      }
    });
  }

  // 2. About hero skull easter egg (flashy chromatic sparkle barf on click)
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

      if (JM.isReduced()) return;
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

  // 3. About Experience — Live Optics Portrait Relief (1.5s scroll-enter scramble -> 32-level contour + 5 CV callouts + ASCII/Dots hover)
  var opStage = document.getElementById('about-optics-stage');
  var opCanvas = document.getElementById('about-optics-canvas');
  if (opStage && opCanvas) {
    var opCtx = opCanvas.getContext('2d');
    var ASCII_RAMP = ' .·:-=+*#%@';
    var SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%+-/:';
    var INTRO_HOLD = 1.50;
    var INTRO_WAVE = 0.90;
    var INTRO_TOTAL = INTRO_HOLD + INTRO_WAVE + 0.90;
    var CV_ANCHORS = [
      { id: 'OPTICS-01',  u: 0.47, v: 0.22, bw: 0.21, bh: 0.075, side: 'left',  dy: -0.045, delay: 0.00 },
      { id: 'SIGNAL-02',  u: 0.42, v: 0.31, bw: 0.17, bh: 0.068, side: 'left',  dy:  0.035, delay: 0.10 },
      { id: 'PROFILE-03', u: 0.66, v: 0.27, bw: 0.10, bh: 0.105, side: 'right', dy: -0.040, delay: 0.18 },
      { id: 'CRAFT-04',   u: 0.66, v: 0.68, bw: 0.18, bh: 0.135, side: 'right', dy:  0.015, delay: 0.26 },
      { id: 'INK-05',     u: 0.56, v: 0.88, bw: 0.15, bh: 0.110, side: 'left',  dy: -0.020, delay: 0.34 }
    ];

    function opHash2(c, r, seed) {
      var n = Math.imul(c, 374761393) + Math.imul(r, 668265263) + Math.imul(seed || 0, 1442695041);
      n = (n ^ (n >>> 13)) * 1274126177;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }

    function opDecode(target, progress, seed) {
      if (progress >= 1) return target;
      if (progress <= 0) return '';
      var locked = Math.floor(progress * target.length);
      var out = target.slice(0, locked);
      var revealLen = Math.min(target.length, locked + 3);
      for (var i = locked; i < revealLen; i++) {
        var ch = target[i];
        if (ch === ' ' || ch === '-' || ch === '.') { out += ch; continue; }
        out += SCRAMBLE_CHARS[Math.floor(opHash2(i * 13, seed, 7) * SCRAMBLE_CHARS.length)];
      }
      return out;
    }

    function opPalette() {
      var ink = document.documentElement.getAttribute('data-theme') !== 'paper';
      var cs = window.getComputedStyle(document.documentElement);
      var bgToken = (cs.getPropertyValue('--bg') || '').trim() || (ink ? '#0c0d0f' : '#eae8e1');
      return {
        ink: ink,
        bg: bgToken,
        fgRgb: ink ? '241, 240, 236' : '17, 18, 20'
      };
    }

    function opBlur(src, w, h, passes) {
      var k = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136];
      var a = new Float32Array(src);
      var b = new Float32Array(w * h);
      for (var p = 0; p < passes; p++) {
        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            var s = 0;
            for (var j = -2; j <= 2; j++) s += a[y * w + Math.max(0, Math.min(w - 1, x + j))] * k[j + 2];
            b[y * w + x] = s;
          }
        }
        for (var y2 = 0; y2 < h; y2++) {
          for (var x2 = 0; x2 < w; x2++) {
            var s2 = 0;
            for (var j2 = -2; j2 <= 2; j2++) s2 += b[Math.max(0, Math.min(h - 1, y2 + j2)) * w + x2] * k[j2 + 2];
            a[y2 * w + x2] = s2;
          }
        }
      }
      return a;
    }

    var opImg = new Image();
    opImg.crossOrigin = 'anonymous';
    var opDpr = Math.min(window.devicePixelRatio || 1, 2);
    var opW = 0, opH = 0;
    var opSW = 0, opSH = 0;
    var opRaw = null, opSmooth = null;
    var opCrop = { sx: 0, sy: 0, sw: 682, sh: 1024 };
    var opColor = null, opPhoto = null, opAscii = null, opDots = null, opContour = null;
    var opFlow = 0, opLastTs = 0, opSeed = 1, opLastScramble = 0;
    var opPtrIn = false, opTU = 0.5, opTV = 0.4, opSU = 0.5, opSV = 0.4, opPull = 0;
    var opArmed = !JM.isReduced();
    var opIntro = false, opIntroStart = 0;
    var opInView = false, opRaf = 0;
    var opTiles = new Map();

    function opBuildScrambleLayers() {
      if (!opRaw || !opW || !opH) return;
      var pal = opPalette();
      var baseCols = 16;
      var baseRows = Math.max(6, Math.round(baseCols * (opH / opW)));
      var fineCols = baseCols * 4;
      var fineRows = baseRows * 4;
      var stepX = opW / fineCols;
      var stepY = opH / fineRows;

      // Grayscale photo layer
      var cp = document.createElement('canvas');
      cp.width = Math.round(opW * opDpr);
      cp.height = Math.round(opH * opDpr);
      var gp = cp.getContext('2d');
      gp.setTransform(opDpr, 0, 0, opDpr, 0, 0);
      gp.fillStyle = pal.bg;
      gp.fillRect(0, 0, opW, opH);
      gp.filter = pal.ink ? 'grayscale(100%) contrast(1.22) brightness(0.96)' : 'grayscale(100%) contrast(1.15)';
      gp.drawImage(opImg, opCrop.sx, opCrop.sy, opCrop.sw, opCrop.sh, 0, 0, opW, opH);
      gp.filter = 'none';
      opPhoto = cp;

      // ASCII layer
      var ca = document.createElement('canvas');
      ca.width = Math.round(opW * opDpr);
      ca.height = Math.round(opH * opDpr);
      var ga = ca.getContext('2d');
      ga.setTransform(opDpr, 0, 0, opDpr, 0, 0);
      ga.fillStyle = pal.bg;
      ga.fillRect(0, 0, opW, opH);
      var fs = Math.max(5, Math.min(stepX, stepY) * 0.84);
      ga.font = '500 ' + fs.toFixed(1) + 'px "IBM Plex Mono", monospace';
      ga.textAlign = 'center';
      ga.textBaseline = 'middle';
      for (var r = 0; r < fineRows; r++) {
        var sy = Math.min(opSH - 1, Math.floor(((r + 0.5) / fineRows) * opSH));
        for (var col = 0; col < fineCols; col++) {
          var sx = Math.min(opSW - 1, Math.floor(((col + 0.5) / fineCols) * opSW));
          var l = opRaw[sy * opSW + sx];
          if (l < 0.09) continue;
          var idx = Math.max(1, Math.min(ASCII_RAMP.length - 1, Math.floor(l * ASCII_RAMP.length)));
          ga.fillStyle = 'rgba(' + pal.fgRgb + ', ' + (0.24 + l * 0.76).toFixed(2) + ')';
          ga.fillText(ASCII_RAMP[idx], (col + 0.5) * stepX, (r + 0.5) * stepY);
        }
      }
      opAscii = ca;

      // Dots layer
      var cd = document.createElement('canvas');
      cd.width = Math.round(opW * opDpr);
      cd.height = Math.round(opH * opDpr);
      var gd = cd.getContext('2d');
      gd.setTransform(opDpr, 0, 0, opDpr, 0, 0);
      gd.fillStyle = pal.bg;
      gd.fillRect(0, 0, opW, opH);
      var maxR = Math.min(stepX, stepY) * 0.40;
      for (var r2 = 0; r2 < fineRows; r2++) {
        var sy2 = Math.min(opSH - 1, Math.floor(((r2 + 0.5) / fineRows) * opSH));
        for (var col2 = 0; col2 < fineCols; col2++) {
          var sx2 = Math.min(opSW - 1, Math.floor(((col2 + 0.5) / fineCols) * opSW));
          var l2 = opRaw[sy2 * opSW + sx2];
          if (l2 < 0.09) continue;
          var rad = Math.max(0.7, Math.pow(l2, 0.92) * maxR);
          gd.beginPath();
          gd.arc((col2 + 0.5) * stepX, (r2 + 0.5) * stepY, rad, 0, Math.PI * 2);
          gd.fillStyle = 'rgba(' + pal.fgRgb + ', ' + (0.24 + l2 * 0.76).toFixed(2) + ')';
          gd.fill();
        }
      }
      opDots = cd;
    }

    function opDrawContours() {
      if (!opContour || !opSmooth) return;
      var pal = opPalette();
      var g = opContour.getContext('2d');
      g.setTransform(opDpr, 0, 0, opDpr, 0, 0);
      g.clearRect(0, 0, opW, opH);

      var levels = 32;
      var step = 0.88 / levels;
      var phaseSteps = opFlow * 3.0;
      var firstIdx = Math.floor((0.035 - phaseSteps * step) / step);
      var lastIdx = Math.ceil((0.94 - phaseSteps * step) / step);
      var cellW = opW / (opSW - 1);
      var cellH = opH / (opSH - 1);

      g.lineCap = 'round';
      g.lineJoin = 'round';

      for (var worldIdx = firstIdx; worldIdx <= lastIdx; worldIdx++) {
        var thresh = (worldIdx + phaseSteps) * step;
        if (thresh < 0.035 || thresh > 0.94) continue;
        var tNorm = (thresh - 0.035) / (0.94 - 0.035);
        var edgeFade = Math.min(1, Math.min(tNorm / 0.14, (1 - tNorm) / 0.14));
        var isMajor = ((worldIdx % 4) + 4) % 4 === 0;
        var alpha = (isMajor ? 0.82 : 0.24 + tNorm * 0.34) * edgeFade;
        if (alpha < 0.02) continue;

        g.strokeStyle = 'rgba(' + pal.fgRgb + ', ' + alpha.toFixed(2) + ')';
        g.lineWidth = isMajor ? 1.6 : 0.72;
        g.beginPath();

        for (var y = 0; y < opSH - 1; y++) {
          var row0 = y * opSW;
          var row1 = (y + 1) * opSW;
          var py = y * cellH;
          for (var x = 0; x < opSW - 1; x++) {
            var v0 = opSmooth[row0 + x];
            var v1 = opSmooth[row0 + x + 1];
            var v2 = opSmooth[row1 + x + 1];
            var v3 = opSmooth[row1 + x];
            var mask = 0;
            if (v0 >= thresh) mask |= 8;
            if (v1 >= thresh) mask |= 4;
            if (v2 >= thresh) mask |= 2;
            if (v3 >= thresh) mask |= 1;
            if (mask === 0 || mask === 15) continue;

            var px = x * cellW;
            var pts = [];
            if ((mask & 8) !== (mask & 4 ? 8 : 0)) pts.push([px + (Math.abs(v1 - v0) < 1e-5 ? 0.5 : (thresh - v0) / (v1 - v0)) * cellW, py]);
            if ((mask & 4) !== (mask & 2 ? 4 : 0)) pts.push([px + cellW, py + (Math.abs(v2 - v1) < 1e-5 ? 0.5 : (thresh - v1) / (v2 - v1)) * cellH]);
            if ((mask & 2) !== (mask & 1 ? 2 : 0)) pts.push([px + (Math.abs(v2 - v3) < 1e-5 ? 0.5 : (thresh - v3) / (v2 - v3)) * cellW, py + cellH]);
            if ((mask & 1) !== (mask & 8 ? 1 : 0)) pts.push([px, py + (Math.abs(v3 - v0) < 1e-5 ? 0.5 : (thresh - v0) / (v3 - v0)) * cellH]);
            if (pts.length >= 2) {
              g.moveTo(pts[0][0], pts[0][1]);
              g.lineTo(pts[1][0], pts[1][1]);
            }
            if (pts.length === 4) {
              g.moveTo(pts[2][0], pts[2][1]);
              g.lineTo(pts[3][0], pts[3][1]);
            }
          }
        }
        g.stroke();
      }
    }

    function opBuildSamples() {
      if (!opImg.complete || !opImg.naturalWidth || opW < 40 || opH < 40) return;
      var nw = opImg.naturalWidth;
      var nh = opImg.naturalHeight;
      var boxAspect = opW / opH;
      var natAspect = nw / nh;
      var sx = 0, sy = 0, sw = nw, sh = nh;
      if (boxAspect > natAspect) {
        sh = nw / boxAspect;
        sy = Math.max(0, Math.min(nh - sh, (nh - sh) * 0.06));
      } else {
        sw = nh * boxAspect;
        sx = (nw - sw) * 0.5;
      }
      opCrop = { sx: sx, sy: sy, sw: sw, sh: sh };
      opSW = Math.min(200, Math.max(96, Math.round(opW * 0.24)));
      opSH = Math.max(64, Math.round(opSW * (opH / opW)));

      var off = document.createElement('canvas');
      off.width = opSW;
      off.height = opSH;
      var octx = off.getContext('2d');
      octx.drawImage(opImg, sx, sy, sw, sh, 0, 0, opSW, opSH);
      var data = octx.getImageData(0, 0, opSW, opSH).data;
      opRaw = new Float32Array(opSW * opSH);

      for (var y = 0; y < opSH; y++) {
        var ny = y / opSH;
        for (var x = 0; x < opSW; x++) {
          var nx = x / opSW;
          var i = (y * opSW + x) * 4;
          var l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          var srcU = (sx + nx * sw) / nw;
          var srcV = (sy + ny * sh) / nh;
          var rightFade = srcU > 0.72 && srcV < 0.46 ? Math.max(0.04, 1 - ((srcU - 0.72) / 0.14)) : 1;
          var leftFade = srcU < 0.22 && srcV < 0.44 ? Math.max(0.04, srcU / 0.22) : 1;
          l *= rightFade * leftFade;
          if (srcV < 0.45 && srcU > 0.24 && srcU < 0.72) l = Math.pow(l, 0.88) * 1.10;
          else if (srcV >= 0.46) l *= 0.86;
          l = Math.max(0, Math.min(1, (l - 0.5) * 1.2 + 0.5));
          opRaw[y * opSW + x] = l;
        }
      }
      opSmooth = opBlur(opRaw, opSW, opSH, 3);

      var cc = document.createElement('canvas');
      cc.width = Math.round(opW * opDpr);
      cc.height = Math.round(opH * opDpr);
      var gc = cc.getContext('2d');
      gc.setTransform(opDpr, 0, 0, opDpr, 0, 0);
      gc.drawImage(opImg, sx, sy, sw, sh, 0, 0, opW, opH);
      opColor = cc;

      opContour = document.createElement('canvas');
      opContour.width = Math.round(opW * opDpr);
      opContour.height = Math.round(opH * opDpr);
      opBuildScrambleLayers();
      opDrawContours();
      opStage.classList.add('is-ready');
    }

    function opDrawHover(g) {
      var pal = opPalette();
      var aspect = opW / opH;
      var inv2Sig2 = 1 / (2 * 0.12 * 0.12);
      var baseCols = 16;
      var baseRows = Math.max(6, Math.round(baseCols * (opH / opW)));
      var fineCols = baseCols * 4;
      var fineRows = baseRows * 4;
      var reduced = JM.isReduced();

      opTiles.forEach(function (st) { st.target = 0; });

      function activateCell(fc, fr, modePick) {
        var u = (fc + 0.5) / fineCols;
        var v = (fr + 0.5) / fineRows;
        var sy = Math.min(opSH - 1, Math.floor(v * opSH));
        var sx = Math.min(opSW - 1, Math.floor(u * opSW));
        if (opSmooth[sy * opSW + sx] < 0.09) return;
        var key = fc + ':' + fr;
        var prev = opTiles.get(key);
        if (prev) {
          prev.target = 1;
          prev.mode = modePick;
        } else {
          opTiles.set(key, {
            scale: reduced ? 1 : 0.001,
            target: 1,
            mode: modePick,
            fc: fc, fr: fr, fineCols: fineCols, fineRows: fineRows,
            speedMul: 0.72 + opHash2(fc * 11, fr * 23, 71) * 0.66
          });
        }
      }

      function visit(c, r, depth, cols, rows) {
        var u = (c + 0.5) / cols;
        var v = (r + 0.5) / rows;
        var du = (opSU - u) * aspect;
        var dv = opSV - v;
        var intensity = Math.exp(-(du * du + dv * dv) * inv2Sig2) * opPull;
        if (intensity < 0.06) return;
        var sizeJitter = opHash2(c + depth * 31, r + depth * 67, 42);
        var wantSub = (depth === 0 && (intensity < 0.72 || sizeJitter > 0.38)) ||
                      (depth === 1 && (intensity < 0.42 || sizeJitter > 0.45));
        if (wantSub && depth < 2) {
          var nc = cols * 2, nr = rows * 2;
          visit(c * 2, r * 2, depth + 1, nc, nr);
          visit(c * 2 + 1, r * 2, depth + 1, nc, nr);
          visit(c * 2, r * 2 + 1, depth + 1, nc, nr);
          visit(c * 2 + 1, r * 2 + 1, depth + 1, nc, nr);
          return;
        }
        if (opHash2(c + depth * 97, r + depth * 53, 19) > Math.pow(intensity, 0.88) * 1.47) return;
        var tick = Math.floor((opSeed + c * 3 + r * 7) / 3);
        var modePick = opHash2(c + 19, r + 37 + depth * 11, tick) < 0.5 ? 'ascii' : 'dots';
        var span = 1 << (2 - depth);
        for (var dy = 0; dy < span; dy++) {
          for (var dx = 0; dx < span; dx++) activateCell(c * span + dx, r * span + dy, modePick);
        }
      }

      if (opPull > 0.02) {
        for (var r = 0; r < baseRows; r++) {
          for (var c = 0; c < baseCols; c++) visit(c, r, 0, baseCols, baseRows);
        }
      }

      opTiles.forEach(function (st, key) {
        var rate = (st.target > st.scale ? 0.13 : 0.10) * st.speedMul;
        st.scale += (st.target - st.scale) * Math.min(1, rate);
        if (st.target === 0 && st.scale < 0.015) { opTiles.delete(key); return; }
        var eased = 1 - Math.pow(1 - Math.max(0, Math.min(1, st.scale)), 3);
        var cw = opW / st.fineCols;
        var ch = opH / st.fineRows;
        var cx = (st.fc + 0.5) * cw;
        var cy = (st.fr + 0.5) * ch;
        var drawW = cw * eased;
        var drawH = ch * eased;

        var u = (st.fc + 0.5) / st.fineCols;
        var v = (st.fr + 0.5) / st.fineRows;
        var sy = Math.min(opSH - 1, Math.floor(v * opSH));
        var sx = Math.min(opSW - 1, Math.floor(u * opSW));
        var baseL = opSmooth[sy * opSW + sx];
        if (baseL < 0.09) return;

        g.clearRect(cx - drawW * 0.5 - 0.5, cy - drawH * 0.5 - 0.5, drawW + 1, drawH + 1);

        var flowMod = !reduced ? Math.sin(opFlow * Math.PI * 2 - (u * 5.5 + v * 4.5)) * 0.12 : 0;
        var l = Math.max(0.09, Math.min(1, baseL + flowMod));
        g.fillStyle = 'rgba(' + pal.fgRgb + ', ' + ((0.24 + l * 0.76) * eased).toFixed(2) + ')';
        if (st.mode === 'dots') {
          var rad = Math.max(0.7, Math.pow(l, 0.92) * Math.min(cw, ch) * 0.40) * eased;
          g.beginPath();
          g.arc(cx, cy, rad, 0, Math.PI * 2);
          g.fill();
        } else {
          var glyph = ASCII_RAMP[Math.max(1, Math.min(ASCII_RAMP.length - 1, Math.floor(l * ASCII_RAMP.length)))];
          var fs = Math.max(5, Math.min(cw, ch) * 0.84) * eased;
          g.font = '500 ' + fs.toFixed(1) + 'px "IBM Plex Mono", monospace';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(glyph, cx, cy);
        }
      });
    }

    function opDrawCv(g, elapsedSec) {
      if (opW < 240 || opH < 220 || !opImg.naturalWidth) return;
      var pal = opPalette();
      var fg = 'rgba(' + pal.fgRgb + ',';
      var tick = Math.floor(elapsedSec * 24);
      var nw = opImg.naturalWidth || 682;
      var nh = opImg.naturalHeight || 1024;

      for (var i = 0; i < CV_ANCHORS.length; i++) {
        var a = CV_ANCHORS[i];
        var localP = opIntro
          ? Math.max(0, Math.min(1, (elapsedSec - (INTRO_HOLD + INTRO_WAVE - 0.15 + a.delay)) / 0.52))
          : 1;
        if (localP <= 0) continue;

        var cu = (a.u * nw - opCrop.sx) / Math.max(1, opCrop.sw);
        var cv = (a.v * nh - opCrop.sy) / Math.max(1, opCrop.sh);
        if (cu < -0.05 || cu > 1.05 || cv < -0.05 || cv > 1.05) continue;

        var dist = Math.hypot((opSU - cu) * (opW / opH), opSV - cv);
        var near = !opIntro && opPtrIn && dist < 0.20;

        var bw = a.bw * (nw / Math.max(1, opCrop.sw)) * opW;
        var bh = a.bh * (nh / Math.max(1, opCrop.sh)) * opH;
        var bx = cu * opW - bw * 0.5;
        var by = cv * opH - bh * 0.5;
        var cLen = 7 * Math.min(1, localP * 2);

        g.strokeStyle = fg + ((near ? 0.65 : 0.28) * localP).toFixed(2) + ')';
        g.lineWidth = 1;
        g.strokeRect(bx + 5, by + 5, Math.max(2, bw - 10), Math.max(2, bh - 10));

        g.strokeStyle = fg + ((near ? 0.96 : 0.72) * Math.min(1, localP * 1.4)).toFixed(2) + ')';
        g.lineWidth = 1.15;
        g.beginPath();
        g.moveTo(bx, by + cLen); g.lineTo(bx, by); g.lineTo(bx + cLen, by);
        g.moveTo(bx + bw - cLen, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw, by + cLen);
        g.moveTo(bx, by + bh - cLen); g.lineTo(bx, by + bh); g.lineTo(bx + cLen, by + bh);
        g.moveTo(bx + bw - cLen, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by + bh - cLen);
        g.stroke();

        var isLeft = a.side === 'left';
        var lineP = Math.min(1, localP * 1.6);
        var edgeX = isLeft ? bx : bx + bw;
        var edgeY = by + bh * 0.5;
        var lx = isLeft ? Math.max(88, Math.min(bx - 16, opW * 0.16)) : Math.min(opW - 88, Math.max(bx + bw + 16, opW * 0.84));
        var ly = Math.max(24, Math.min(opH - 22, (cv + a.dy) * opH));
        var curLx = edgeX + (lx - edgeX) * lineP;
        var curLy = edgeY + (ly - edgeY) * Math.max(0, (lineP - 0.5) * 2);

        g.strokeStyle = fg + ((near ? 0.55 : 0.30) * localP).toFixed(2) + ')';
        g.lineWidth = 0.85;
        g.beginPath();
        g.moveTo(edgeX, edgeY);
        g.lineTo(curLx, edgeY);
        if (lineP > 0.5) g.lineTo(lx, curLy);
        g.stroke();

        var textP = Math.max(0, (localP - 0.15) / 0.85);
        var labelTxt = opDecode(a.id, textP, tick);
        var coordTxt = opDecode('X' + a.u.toFixed(3) + ' Y' + a.v.toFixed(3), textP, tick + 19);

        if (textP > 0.05) {
          g.save();
          g.globalAlpha = 0.78 * localP;
          g.fillStyle = pal.bg;
          g.fillRect(isLeft ? lx - 80 : lx + 2, ly - 14, 78, 24);
          g.restore();
        }

        g.font = '500 9.5px "IBM Plex Mono", monospace';
        g.textAlign = isLeft ? 'right' : 'left';
        g.textBaseline = 'alphabetic';
        g.fillStyle = fg + (near ? 0.96 : 0.82).toFixed(2) + ')';
        g.fillText(labelTxt, lx + (isLeft ? -5 : 5), ly - 4);
        g.font = '400 8px "IBM Plex Mono", monospace';
        g.fillStyle = fg + '0.52)';
        g.fillText(coordTxt, lx + (isLeft ? -5 : 5), ly + 6);
      }
    }

    function opDrawIntro(g, elapsedSec) {
      if (!opColor || !opContour || !opPhoto || !opAscii || !opDots) return;
      if (elapsedSec < INTRO_HOLD) {
        g.drawImage(opColor, 0, 0, opW, opH);
        return;
      }
      var p = Math.min(1, (elapsedSec - INTRO_HOLD) / INTRO_WAVE);
      var eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      var waveY = eased;
      var tick = Math.floor(elapsedSec * 22);
      var splitPx = Math.round(waveY * opH);
      if (splitPx > 0) g.drawImage(opContour, 0, 0, opContour.width, (splitPx / opH) * opContour.height, 0, 0, opW, splitPx);
      if (splitPx < opH) {
        var remH = opH - splitPx;
        g.drawImage(opColor, 0, (splitPx / opH) * opColor.height, opColor.width, (remH / opH) * opColor.height, 0, splitPx, opW, remH);
      }
      if (p < 1) {
        var bandH = 0.22, rows = 28, cols = 18;
        var cw = opW / cols, ch = opH / rows;
        for (var r = 0; r < rows; r++) {
          var v = (r + 0.5) / rows;
          var dist = Math.abs(v - waveY);
          if (dist > bandH) continue;
          var env = 1 - dist / bandH;
          for (var c = 0; c < cols; c++) {
            var u = (c + 0.5) / cols;
            var sy = Math.min(opSH - 1, Math.floor(v * opSH));
            var sx = Math.min(opSW - 1, Math.floor(u * opSW));
            if (opRaw[sy * opSW + sx] < 0.06) continue;
            var rnd = opHash2(c, r, tick);
            if (rnd > env * 0.95) continue;
            var pick = rnd < 0.34 ? opPhoto : (rnd < 0.66 ? opAscii : opDots);
            var slip = (opHash2(c + 7, r + 3, tick) - 0.5) * 26 * env;
            var span = rnd > 0.62 ? 2 : 1;
            var sxPx = (c / cols) * pick.width;
            var syPx = (r / rows) * pick.height;
            var swPx = Math.min(pick.width - sxPx, (span / cols) * pick.width);
            var shPx = (1 / rows) * pick.height;
            g.drawImage(pick, sxPx, syPx, swPx, shPx, (c / cols) * opW + slip, (r / rows) * opH, cw * span, ch + 0.5);
          }
        }
      }
    }

    function opFrame(ts) {
      opRaf = 0;
      if (!opInView || document.hidden) return;
      var dt = opLastTs ? Math.min(0.05, (ts - opLastTs) / 1000) : 0.016;
      opLastTs = ts;
      var reduced = JM.isReduced();

      if (!reduced) {
        opFlow += dt * 0.5 * 0.35;
        opDrawContours();
      }
      opPull += ((opPtrIn ? 1 : 0) - opPull) * 0.12;
      opSU += (opTU - opSU) * 0.18;
      opSV += (opTV - opSV) * 0.18;
      if (opPtrIn && ts - opLastScramble > 95) {
        opSeed += 1;
        opLastScramble = ts;
      }

      opCtx.setTransform(opDpr, 0, 0, opDpr, 0, 0);
      opCtx.clearRect(0, 0, opW, opH);
      if (opArmed && opColor) {
        opStage.classList.remove('is-contour');
        opCtx.drawImage(opColor, 0, 0, opW, opH);
      } else if (opIntro && opColor && opContour) {
        var el = (ts - opIntroStart) / 1000;
        if (el < INTRO_TOTAL) {
          if (el >= INTRO_HOLD + INTRO_WAVE) opStage.classList.add('is-contour');
          else opStage.classList.remove('is-contour');
          opDrawIntro(opCtx, el);
          opDrawCv(opCtx, el);
        } else {
          opIntro = false;
          opStage.classList.add('is-contour');
          opCtx.drawImage(opContour, 0, 0, opW, opH);
          opDrawHover(opCtx);
          opDrawCv(opCtx, 99);
        }
      } else if (opContour) {
        opStage.classList.add('is-contour');
        opCtx.drawImage(opContour, 0, 0, opW, opH);
        opDrawHover(opCtx);
        opDrawCv(opCtx, 99);
      }
      if (!reduced) opRaf = window.requestAnimationFrame(opFrame);
    }

    function opStart() {
      if (!opRaf && opInView && !document.hidden) {
        opLastTs = 0;
        opRaf = window.requestAnimationFrame(opFrame);
      }
    }

    function opResize() {
      var rect = opStage.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      opDpr = Math.min(window.devicePixelRatio || 1, 2);
      opW = Math.round(rect.width);
      opH = Math.round(rect.height);
      opCanvas.width = Math.round(opW * opDpr);
      opCanvas.height = Math.round(opH * opDpr);
      opBuildSamples();
      if (opInView && opArmed && opColor) {
        opArmed = false;
        opIntro = true;
        opIntroStart = performance.now();
      }
      if (JM.isReduced() && opContour) {
        opStage.classList.add('is-contour');
        opCtx.setTransform(opDpr, 0, 0, opDpr, 0, 0);
        opCtx.clearRect(0, 0, opW, opH);
        opCtx.drawImage(opContour, 0, 0, opW, opH);
        opDrawCv(opCtx, 99);
      } else {
        opStart();
      }
    }

    var opTouchHoldTimer = 0;
    var opLastTapTs = 0;
    function opSetPointer(e) {
      var rect = opStage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      opTU = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      opTV = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      opPtrIn = true;
      opStart();
    }

    opStage.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') {
        window.clearTimeout(opTouchHoldTimer);
        var now = performance.now();
        if (!JM.isReduced() && now - opLastTapTs < 340) {
          opLastTapTs = 0;
          opPtrIn = false;
          opArmed = false;
          opIntro = true;
          opIntroStart = now;
          opStart();
          return;
        }
        opLastTapTs = now;
        opSetPointer(e);
      }
    }, { passive: true });
    opStage.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') window.clearTimeout(opTouchHoldTimer);
      opSetPointer(e);
    }, { passive: true });
    function opClearPointer() {
      opPtrIn = false;
      if (JM.isReduced() && opContour) {
        opCtx.setTransform(opDpr, 0, 0, opDpr, 0, 0);
        opCtx.clearRect(0, 0, opW, opH);
        opCtx.drawImage(opContour, 0, 0, opW, opH);
        opDrawCv(opCtx, 99);
      }
    }

    opStage.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'touch') {
        window.clearTimeout(opTouchHoldTimer);
        opTouchHoldTimer = window.setTimeout(opClearPointer, 650);
      }
    }, { passive: true });
    opStage.addEventListener('pointercancel', function () {
      window.clearTimeout(opTouchHoldTimer);
      opClearPointer();
    }, { passive: true });
    opStage.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'touch') opClearPointer();
    });
    opStage.addEventListener('click', function (e) {
      if (JM.isReduced() || (e.pointerType && e.pointerType === 'touch')) return;
      if ('ontouchstart' in window && performance.now() - opLastTapTs < 500) return;
      opArmed = false;
      opIntro = true;
      opIntroStart = performance.now();
      opStart();
    });

    if ('IntersectionObserver' in window) {
      var opIo = new IntersectionObserver(function (entries) {
        var entry = entries[0];
        opInView = entry.isIntersecting;
        if (opInView) {
          if (opArmed && entry.intersectionRatio >= 0.25 && opColor) {
            opArmed = false;
            opIntro = true;
            opIntroStart = performance.now();
          }
          opStart();
        }
      }, { threshold: [0.02, 0.25] });
      opIo.observe(opStage);
    } else {
      opInView = true;
    }

    var opThemeObs = new MutationObserver(function () {
      opBuildScrambleLayers();
      opDrawContours();
      if (JM.isReduced() && opContour) {
        opCtx.setTransform(opDpr, 0, 0, opDpr, 0, 0);
        opCtx.clearRect(0, 0, opW, opH);
        opCtx.drawImage(opContour, 0, 0, opW, opH);
        opDrawCv(opCtx, 99);
      }
    });
    opThemeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && opInView) opStart();
    });

    window.addEventListener('resize', opResize);
    opImg.onload = opResize;
    opImg.src = '/media/about/josh-portrait.webp';
  }

  // 4. About Spine — Continuous Scroll-Drawn Vertical Spine + Independent Quote Glyph Draw-Reveal
  var spineEl = document.querySelector('.about-spine');
  if (spineEl) {
    var spineChildren = Array.prototype.slice.call(spineEl.children).filter(function (el) {
      return el.classList.contains('about-spine-item') || el.classList.contains('about-spine-quote-band');
    });
    if (spineChildren.length > 1) {
      var svgNS = 'http://www.w3.org/2000/svg';
      var wireSvg = document.createElementNS(svgNS, 'svg');
      wireSvg.setAttribute('class', 'about-spine-wire');
      wireSvg.setAttribute('aria-hidden', 'true');
      spineEl.insertBefore(wireSvg, spineEl.firstChild);

      var segments = [];
      var quoteGlyphs = [];
      var wireRaf = 0;

      function buildSpineWire() {
        while (wireSvg.firstChild) wireSvg.removeChild(wireSvg.firstChild);
        segments = [];
        quoteGlyphs = [];
        if (window.matchMedia('(max-width: 1120px)').matches) {
          spineEl.classList.remove('has-spine-wire');
          wireSvg.style.display = 'none';
          return;
        }
        spineEl.classList.add('has-spine-wire');
        wireSvg.style.display = '';

        var spineRect = spineEl.getBoundingClientRect();
        var sw = Math.max(1, Math.round(spineRect.width));
        var sh = Math.max(1, Math.round(spineRect.height));
        wireSvg.setAttribute('viewBox', '0 0 ' + sw + ' ' + sh);

        var firstNode = spineEl.querySelector('.about-spine-node');
        if (!firstNode) return;
        var fnRect = firstNode.getBoundingClientRect();
        var spineX = (fnRect.left - spineRect.left) + fnRect.width * 0.5;
        var reduced = JM.isReduced();

        // Build clean vertical connector segments between every consecutive node / quote plate border
        for (var i = 0; i < spineChildren.length - 1; i++) {
          var curEl = spineChildren[i];
          var nextEl = spineChildren[i + 1];
          var y1 = 0;
          var y2 = 0;

          if (curEl.classList.contains('about-spine-item')) {
            var n1 = curEl.querySelector('.about-spine-node');
            if (!n1) continue;
            y1 = (n1.getBoundingClientRect().bottom - spineRect.top) + 8;
          } else {
            var pl1 = curEl.querySelector('.quote-plate');
            if (!pl1) continue;
            y1 = pl1.getBoundingClientRect().bottom - spineRect.top;
          }

          if (nextEl.classList.contains('about-spine-item')) {
            var n2 = nextEl.querySelector('.about-spine-node');
            if (!n2) continue;
            y2 = (n2.getBoundingClientRect().top - spineRect.top) - 8;
          } else {
            var pl2 = nextEl.querySelector('.quote-plate');
            if (!pl2) continue;
            y2 = pl2.getBoundingClientRect().top - spineRect.top;
          }

          if (y2 <= y1 + 4) continue;
          var d = 'M ' + spineX.toFixed(1) + ' ' + y1.toFixed(1) + ' L ' + spineX.toFixed(1) + ' ' + y2.toFixed(1);

          var guide = document.createElementNS(svgNS, 'path');
          guide.setAttribute('class', 'about-spine-wire-guide');
          guide.setAttribute('d', d);
          wireSvg.appendChild(guide);

          var inkPath = document.createElementNS(svgNS, 'path');
          inkPath.setAttribute('class', 'about-spine-wire-ink');
          inkPath.setAttribute('d', d);
          wireSvg.appendChild(inkPath);

          var segLen = Math.max(1, y2 - y1);
          inkPath.style.strokeDasharray = segLen.toFixed(1);
          inkPath.style.strokeDashoffset = reduced ? '0' : segLen.toFixed(1);

          segments.push({
            y1: y1,
            y2: y2,
            len: segLen,
            inkPath: inkPath,
            cur: reduced ? 1 : 0,
            target: reduced ? 1 : 0
          });
        }

        // Independent scroll draw-reveal for each quote plate's own geometric glyph
        var bands = spineEl.querySelectorAll('.about-spine-quote-band');
        for (var j = 0; j < bands.length; j++) {
          var band = bands[j];
          var glyph = band.querySelector('.quote-plate-glyph');
          if (!glyph) continue;
          var strokes = Array.prototype.slice.call(glyph.querySelectorAll('.quote-plate-stroke'));
          var dots = Array.prototype.slice.call(glyph.querySelectorAll('.quote-plate-dot'));
          var strokeMeta = strokes.map(function (st) {
            var slen = st.getTotalLength();
            st.style.strokeDasharray = slen.toFixed(1);
            st.style.strokeDashoffset = reduced ? '0' : slen.toFixed(1);
            return { el: st, len: slen };
          });
          if (reduced) {
            dots.forEach(function (dot) { dot.classList.add('is-lit'); });
          }
          quoteGlyphs.push({
            band: band,
            strokes: strokeMeta,
            dots: dots,
            cur: reduced ? 1 : 0,
            target: reduced ? 1 : 0
          });
        }
        updateSpineScroll();
      }

      function tickSpineWire() {
        wireRaf = 0;
        var stillMoving = false;
        var reduced = JM.isReduced();

        for (var i = 0; i < segments.length; i++) {
          var seg = segments[i];
          if (reduced) {
            seg.cur = 1;
          } else {
            seg.cur += (seg.target - seg.cur) * 0.16;
            if (Math.abs(seg.target - seg.cur) > 0.002) stillMoving = true;
            else seg.cur = seg.target;
          }
          seg.inkPath.style.strokeDashoffset = (seg.len * (1 - seg.cur)).toFixed(1);
        }

        for (var j = 0; j < quoteGlyphs.length; j++) {
          var qg = quoteGlyphs[j];
          if (reduced) {
            qg.cur = 1;
          } else {
            qg.cur += (qg.target - qg.cur) * 0.14;
            if (Math.abs(qg.target - qg.cur) > 0.002) stillMoving = true;
            else qg.cur = qg.target;
          }
          // Draw first quote mark across 0..0.65, second quote mark across 0.25..1.0
          if (qg.strokes[0]) {
            var p0 = Math.max(0, Math.min(1, qg.cur / 0.68));
            qg.strokes[0].el.style.strokeDashoffset = (qg.strokes[0].len * (1 - p0)).toFixed(1);
          }
          if (qg.strokes[1]) {
            var p1 = Math.max(0, Math.min(1, (qg.cur - 0.24) / 0.72));
            qg.strokes[1].el.style.strokeDashoffset = (qg.strokes[1].len * (1 - p1)).toFixed(1);
          }
          if (qg.dots[0]) qg.dots[0].classList.toggle('is-lit', qg.cur > 0.52);
          if (qg.dots[1]) qg.dots[1].classList.toggle('is-lit', qg.cur > 0.84);
        }

        if (stillMoving) wireRaf = window.requestAnimationFrame(tickSpineWire);
      }

      function updateSpineScroll() {
        if (!segments.length && !quoteGlyphs.length) return;
        var spineTop = spineEl.getBoundingClientRect().top;
        var vh = window.innerHeight || 800;
        var playheadY = vh * 0.68 - spineTop;

        for (var i = 0; i < segments.length; i++) {
          var seg = segments[i];
          var p = (playheadY - seg.y1) / Math.max(1, seg.y2 - seg.y1);
          seg.target = Math.max(0, Math.min(1, p));
        }

        for (var j = 0; j < quoteGlyphs.length; j++) {
          var qg = quoteGlyphs[j];
          var rect = qg.band.getBoundingClientRect();
          var qp = (vh * 0.84 - rect.top) / Math.max(1, vh * 0.42);
          qg.target = Math.max(0, Math.min(1, qp));
        }

        if (!wireRaf) wireRaf = window.requestAnimationFrame(tickSpineWire);
      }

      buildSpineWire();
      window.addEventListener('scroll', updateSpineScroll, { passive: true });
      window.addEventListener('resize', buildSpineWire);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(buildSpineWire);
      }
    }
  }
})();
