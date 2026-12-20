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
    abTargetRadius = Math.max(abW * 0.72, abH * 0.64, 620);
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
    var baseRadius = abSmoothRadius || Math.max(abW * 0.72, abH * 0.64, 620);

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
      var scale = 1.24 / (1 + d * 4.35);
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

      var abyssFade = Math.pow(1 - d, 1.55);
      var depthPeak = Math.pow(Math.sin(d * Math.PI), 0.72);
      var doFill = s % 2 === 0;
      if (isPaper) {
        if (doFill) ctx.fillStyle = 'rgba(234, 232, 225, 0.21)';
        var pAlpha = (0.04 + 0.25 * depthPeak) * abyssFade;
        var pr = Math.round(78 + 55 * d);
        var pg = Math.round(48 - 15 * d);
        var pb = Math.round(62 + 20 * d);
        ctx.strokeStyle = 'rgba(' + pr + ', ' + pg + ', ' + pb + ', ' + pAlpha.toFixed(3) + ')';
      } else {
        if (doFill) ctx.fillStyle = 'rgba(12, 13, 15, 0.23)';
        var dAlpha = (0.055 + 0.34 * depthPeak) * abyssFade;
        var rCol = Math.round(182 + 14 * d);
        var gCol = Math.round(126 - 49 * d);
        var bCol = Math.round(152 - 17 * d);
        ctx.strokeStyle = 'rgba(' + rCol + ', ' + gCol + ', ' + bCol + ', ' + dAlpha.toFixed(3) + ')';
      }
      if (doFill) ctx.fill();
      ctx.lineWidth = 0.96 - d * 0.34;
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
    ctx.fillRect(0, 0, abW, abH);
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
})();
