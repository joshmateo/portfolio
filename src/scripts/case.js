(function () {
  var JM = window.__JM;
  if (!JM) return;

  // 1. Click-to-scroll lock for tall media specimens so page scrolling is never hijacked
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

  // 2. Dynamic case study hero line illustration (#case-hero-canvas)
  var caseStage = document.getElementById('case-stage');
  var caseCanvas = document.getElementById('case-hero-canvas');
  var caseCtx = caseCanvas ? caseCanvas.getContext('2d') : null;
  var caseSlug = caseCanvas ? (caseCanvas.getAttribute('data-case') || 'spotify') : '';
  var chW = 0, chH = 0, chDpr = 1;
  var chTargetBaseR = 0, chSmoothBaseR = 0, chGeoReady = false;
  var chPtrX = 0, chPtrY = 0, chSmoothX = 0, chSmoothY = 0, chPtrActive = 0, chPtrTarget = 0;

  function resizeCaseHero() {
    if (!caseCanvas) return;
    var r = caseCanvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    chW = r.width;
    chH = r.height;
    chTargetBaseR = Math.max(chW * 0.64, chH * 0.6);
    if (!chGeoReady || JM.isReduced()) {
      chSmoothBaseR = chTargetBaseR;
      chGeoReady = true;
    }
    chDpr = JM.fitCanvas(caseCanvas, chW, chH);
  }

  function drawCaseHero(p) {
    if (!caseCtx || !chW || !chH) return;
    var wt = JM.widthRamp(chW);
    var slices = Math.round(38 + 16 * wt);
    var ptsCount = Math.round(68 + 20 * wt);
    var rScale = (chTargetBaseR > 0 && chSmoothBaseR > 0) ? (chSmoothBaseR / chTargetBaseR) : 1;
    JM.renderExtrudedContour(caseCtx, chW, chH, chDpr, caseSlug, p, chPtrActive, chSmoothX, chSmoothY, slices, ptsCount, 1, rScale);
  }

  if (caseCanvas) {
    resizeCaseHero();
    drawCaseHero(0);
    if (caseStage) {
      caseStage.addEventListener('pointermove', function (e) {
        if (JM.isReduced()) return;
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
    JM.registerCanvas({
      el: caseCanvas,
      draw: drawCaseHero,
      resize: resizeCaseHero,
      tick: function (p, dt, dtFrames) {
        chPtrActive += (chPtrTarget - chPtrActive) * JM.lerpFactor(0.06, dtFrames);
        var k8 = JM.lerpFactor(0.08, dtFrames);
        chSmoothX += (chPtrX - chSmoothX) * k8;
        chSmoothY += (chPtrY - chSmoothY) * k8;
        chSmoothBaseR += (chTargetBaseR - chSmoothBaseR) * JM.lerpFactor(0.16, dtFrames);
        drawCaseHero(p);
      }
    });
  }

  // 3. Interactive Square WYSIWYG / In-Page Editor Concept Switcher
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
})();
