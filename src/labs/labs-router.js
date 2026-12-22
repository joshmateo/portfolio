// Design Labs Router · Native View Transitions API (Same-Document)
// - Locks ::view-transition backdrop to var(--bg) and pins .masthead so zero white/chrome flash occurs
// - Choreographs glass panel <-> detail canvas morph (lab-stage) with staggered entrance of
//   the top datum bar (lab-topbar), right dossier/parameter rail (lab-rail), view switch, and crumb
// - Preloads HTML, @layer labs CSS, and target ES module BEFORE startViewTransition() so the
//   DOM update callback runs synchronously (~5ms) with zero stalls or blank canvas frames

const LAB_ROUTE_RE = /^\/labs\/(?:(?:sculpt|glitch)\/)?$/;
const STYLE_ID = 'labs-vt-styles';
const htmlCache = new Map();
let activeTransition = null;
let navSeq = 0;
let currentRoutePath = '';
let currentRouteSearch = '';

function normalizePath(urlLike) {
  try {
    const u = new URL(urlLike, window.location.origin);
    if (u.origin !== window.location.origin) return null;
    let p = u.pathname;
    if (!p.endsWith('/')) p += '/';
    return { pathname: p, search: u.search, href: u.pathname + u.search + u.hash, url: u };
  } catch {
    return null;
  }
}

function isLabRoute(pathname) {
  return LAB_ROUTE_RE.test(pathname);
}

function slugFromPath(pathname) {
  const m = pathname.match(/^\/labs\/([^/]+)\/$/);
  return m ? m[1] : '';
}

function ensureViewTransitionStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* Lock compositor backdrop to active theme surface so zero white flash ever leaks through */
    ::view-transition {
      background: var(--bg);
    }

    .labs-vt-proxy {
      position: fixed;
      z-index: 50;
      pointer-events: none;
      margin: 0;
      overflow: hidden;
      border-radius: 2px;
      background: transparent;
      view-transition-name: lab-stage;
    }
    .labs-vt-proxy canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    /* Pin masthead completely still so primary nav never blinks during swaps */
    ::view-transition-group(lab-masthead) {
      animation: none;
      z-index: 40;
    }
    ::view-transition-old(lab-masthead),
    ::view-transition-new(lab-masthead) {
      animation: none;
    }
    ::view-transition-old(lab-masthead) {
      opacity: 0;
    }

    /* Masthead / Sculpt or / Glitch breadcrumb glides subtly in/out */
    ::view-transition-group(lab-crumb) {
      animation-duration: 320ms;
      animation-timing-function: cubic-bezier(0.19, 1, 0.22, 1);
      z-index: 45;
    }
    ::view-transition-old(lab-crumb) {
      animation: labs-vt-crumb-out 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    ::view-transition-new(lab-crumb) {
      animation: labs-vt-crumb-in 320ms 80ms cubic-bezier(0.19, 1, 0.22, 1) both;
    }

    /* Hero Glass Panel <-> Live Detail Canvas morph (matched plus-lighter cross-fade:
       sum of alpha stays 1.0 throughout, and old reaches 0 before vt.finished -> zero flicker!) */
    ::view-transition-group(lab-stage) {
      animation-duration: 460ms;
      animation-timing-function: cubic-bezier(0.19, 1, 0.22, 1);
      z-index: 25;
    }
    ::view-transition-old(lab-stage),
    ::view-transition-new(lab-stage) {
      height: 100%;
      width: 100%;
      object-fit: cover;
      overflow: clip;
      border-radius: 2px;
      mix-blend-mode: plus-lighter;
    }
    ::view-transition-old(lab-stage) {
      animation: labs-vt-fade-out 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    ::view-transition-new(lab-stage) {
      animation: labs-vt-fade-in 340ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    /* Top Datum Band choreography */
    ::view-transition-group(lab-topbar) {
      animation-duration: 360ms;
      animation-timing-function: cubic-bezier(0.19, 1, 0.22, 1);
      z-index: 20;
    }
    ::view-transition-old(lab-topbar) {
      animation: labs-vt-top-out 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    ::view-transition-new(lab-topbar) {
      animation: labs-vt-top-in 360ms 70ms cubic-bezier(0.19, 1, 0.22, 1) both;
    }

    /* Pin the top right dossier header (01 | LABS ...) in the exact same X/Y slot across pages */
    ::view-transition-group(lab-rail-head) {
      animation-duration: 320ms;
      animation-timing-function: cubic-bezier(0.19, 1, 0.22, 1);
      z-index: 26;
    }
    ::view-transition-old(lab-rail-head),
    ::view-transition-new(lab-rail-head) {
      mix-blend-mode: plus-lighter;
    }
    ::view-transition-old(lab-rail-head) {
      animation: labs-vt-fade-out 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    ::view-transition-new(lab-rail-head) {
      animation: labs-vt-fade-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    /* Below the pinned top header, outgoing rail dissolves cleanly and incoming rail rebuilds downward */
    ::view-transition-group(lab-rail-archive),
    ::view-transition-group(lab-rail-detail) {
      animation: none;
      z-index: 18;
    }
    ::view-transition-old(lab-rail-archive),
    ::view-transition-old(lab-rail-detail) {
      animation: labs-vt-rail-out 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    ::view-transition-new(lab-rail-archive),
    ::view-transition-new(lab-rail-detail) {
      animation: labs-vt-rail-rebuild 380ms 70ms cubic-bezier(0.19, 1, 0.22, 1) both;
    }

    /* Archive bottom-left View Switch */
    ::view-transition-group(lab-view-switch) {
      animation-duration: 340ms;
      animation-timing-function: cubic-bezier(0.19, 1, 0.22, 1);
      z-index: 18;
    }
    ::view-transition-old(lab-view-switch) {
      animation: labs-vt-fade-out 180ms ease both;
    }
    ::view-transition-new(lab-view-switch) {
      animation: labs-vt-rise-in 340ms 120ms cubic-bezier(0.19, 1, 0.22, 1) both;
    }

    /* Root surface: matched cross-fade over locked var(--bg) backdrop (zero gap, zero end-snap) */
    ::view-transition-old(root),
    ::view-transition-new(root) {
      mix-blend-mode: plus-lighter;
    }
    ::view-transition-old(root) {
      animation: labs-vt-fade-out 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    ::view-transition-new(root) {
      animation: labs-vt-fade-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    @keyframes labs-vt-fade-out {
      from { opacity: 1; }
      to { opacity: 0; }
    }
    @keyframes labs-vt-fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes labs-vt-top-out {
      from { opacity: 1; transform: translateY(0); }
      to { opacity: 0; transform: translateY(-10px); }
    }
    @keyframes labs-vt-top-in {
      from { opacity: 0; transform: translateY(-10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes labs-vt-rail-out {
      from { opacity: 1; }
      to { opacity: 0; }
    }
    @keyframes labs-vt-rail-rebuild {
      from {
        opacity: 0;
        clip-path: inset(0 0 100% 0);
      }
      to {
        opacity: 1;
        clip-path: inset(0 0 0% 0);
      }
    }
    @keyframes labs-vt-crumb-out {
      from { opacity: 1; transform: translateX(0); }
      to { opacity: 0; transform: translateX(-8px); }
    }
    @keyframes labs-vt-crumb-in {
      from { opacity: 0; transform: translateX(-10px); }
      to { opacity: 1; transform: translateX(0); }
    }
    @keyframes labs-vt-rise-in {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      ::view-transition-group(*),
      ::view-transition-old(*),
      ::view-transition-new(*) {
        animation: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function createPanelProxy(snap) {
  if (!snap || !snap.rect || snap.rect.width < 20 || snap.rect.height < 20) return null;
  const proxy = document.createElement('div');
  proxy.className = 'labs-vt-proxy';
  proxy.setAttribute('aria-hidden', 'true');
  proxy.style.left = `${snap.rect.left.toFixed(1)}px`;
  proxy.style.top = `${snap.rect.top.toFixed(1)}px`;
  proxy.style.width = `${Math.round(snap.rect.width)}px`;
  proxy.style.height = `${Math.round(snap.rect.height)}px`;
  if (snap.bgColor) proxy.style.background = snap.bgColor;

  if (snap.canvas && snap.canvas.width > 0 && snap.canvas.height > 0) {
    const copy = document.createElement('canvas');
    copy.width = snap.canvas.width;
    copy.height = snap.canvas.height;
    const ctx = copy.getContext('2d');
    if (ctx) {
      try {
        ctx.drawImage(snap.canvas, 0, 0);
      } catch {
        // Ignore if canvas is tainted
      }
    }
    proxy.appendChild(copy);
  }
  document.body.appendChild(proxy);
  return proxy;
}

function clearTransitionNames(root = document) {
  root.querySelectorAll('[data-vt-tagged]').forEach((el) => {
    el.style.viewTransitionName = '';
    el.removeAttribute('data-vt-tagged');
  });
}

function tagElement(el, name) {
  if (!el) return;
  el.style.viewTransitionName = name;
  el.setAttribute('data-vt-tagged', name);
}

function tagChromeForTransition() {
  const masthead = document.querySelector('header.masthead');
  if (masthead) tagElement(masthead, 'lab-masthead');
  const crumb = document.querySelector('.masthead .mast-case-crumb');
  if (crumb) tagElement(crumb, 'lab-crumb');
  // Tag left toolbar separately so the top-right 01/02 dossier header stays 100% pinned in place
  const topbar = document.querySelector('.gs-top-bay, .gl-top-bay');
  if (topbar) tagElement(topbar, 'lab-topbar');
  const railHead = document.querySelector('.dm-row-top, .gs-top-rail-head, .gl-top-rail-head');
  if (railHead) tagElement(railHead, 'lab-rail-head');
  const archiveRail = document.querySelector('[data-dm-dossier]');
  if (archiveRail) tagElement(archiveRail, 'lab-rail-archive');
  const detailRail = document.querySelector('.gs-dossier-rail, .gl-dossier-rail');
  if (detailRail) tagElement(detailRail, 'lab-rail-detail');
  const viewSwitch = document.querySelector('.dm-view-switch');
  if (viewSwitch) tagElement(viewSwitch, 'lab-view-switch');
}

async function fetchPageHtml(href) {
  if (htmlCache.has(href)) return htmlCache.get(href);
  const res = await fetch(href, {
    credentials: 'same-origin',
    headers: { Accept: 'text/html' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  htmlCache.set(href, text);
  return text;
}

function loadStylesheet(href) {
  return new Promise((resolve, reject) => {
    if (!href) {
      resolve(null);
      return;
    }
    const existing = document.querySelector(`link[data-lab-css][href="${CSS.escape(href)}"]`);
    if (existing) {
      resolve(existing);
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute('data-lab-css', '');
    let settled = false;
    const onLoad = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(link);
    };
    const onFail = (reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      link.remove();
      reject(new Error(reason));
    };
    const timer = setTimeout(() => onFail('Stylesheet load timeout'), 2500);
    link.addEventListener('load', onLoad, { once: true });
    link.addEventListener('error', () => onFail('Stylesheet load error'), { once: true });
    document.head.appendChild(link);
  });
}

function syncHeadAndMasthead(doc) {
  if (doc.title) document.title = doc.title;

  const newDesc = doc.querySelector('meta[name="description"]')?.getAttribute('content');
  const curDesc = document.querySelector('meta[name="description"]');
  if (newDesc && curDesc) curDesc.setAttribute('content', newDesc);

  const newCanon = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
  const curCanon = document.querySelector('link[rel="canonical"]');
  if (newCanon && curCanon) curCanon.setAttribute('href', newCanon);

  const curCenter = document.querySelector('.masthead .mast-center');
  const newCenter = doc.querySelector('.masthead .mast-center');
  if (curCenter && newCenter) {
    curCenter.innerHTML = newCenter.innerHTML;
  }
}

function startNativeViewTransition(updateFn, types) {
  if (typeof document.startViewTransition !== 'function') return null;
  try {
    return document.startViewTransition({ update: updateFn, types });
  } catch {
    return document.startViewTransition(updateFn);
  }
}

async function navigateLabs(rawHref, { pushHistory = true } = {}) {
  const dest = normalizePath(rawHref);
  if (!dest || !isLabRoute(dest.pathname)) {
    window.location.href = rawHref;
    return;
  }
  if (!currentRoutePath) {
    const init = normalizePath(window.location.href);
    currentRoutePath = init?.pathname || '';
    currentRouteSearch = init?.search || '';
  }
  if (dest.pathname === currentRoutePath && dest.search === currentRouteSearch) return;

  // Claim ownership of this navigation so any superseded preload/transition aborts cleanly
  const mySeq = ++navSeq;
  if (activeTransition) {
    try { activeTransition.skipTransition(); } catch { /* ignore */ }
    activeTransition = null;
  }

  ensureViewTransitionStyles();

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fromSlug = slugFromPath(currentRoutePath);
  const toSlug = slugFromPath(dest.pathname);
  const enteringDetail = dest.pathname !== '/labs/';
  const transitionTypes = [enteringDetail ? 'lab-enter' : 'lab-exit'];

  let oldProxy = null;
  let newProxy = null;

  try {
    // 1. Preload HTML, @layer labs CSS, and target ES module BEFORE starting View Transition
    const htmlText = await fetchPageHtml(dest.href);
    if (mySeq !== navSeq) return;
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const nextMain = doc.getElementById('main');
    const nextCssHref = doc.querySelector('link[data-lab-css]')?.getAttribute('href') || '';
    const nextJsHref = doc.querySelector('script[data-lab-js]')?.getAttribute('src') || '';
    if (!nextMain) throw new Error('Missing #main in fetched page');

    const oldCssLinks = [...document.querySelectorAll('link[data-lab-css]')].filter(
      (el) => el.getAttribute('href') !== nextCssHref
    );
    const absJsUrl = nextJsHref ? new URL(nextJsHref, window.location.origin).href : '';
    const [, nextMod] = await Promise.all([
      loadStylesheet(nextCssHref),
      absJsUrl ? import(absJsUrl) : Promise.resolve(null),
    ]);
    if (mySeq !== navSeq) return;

    // 2. Tag outgoing elements for the native "old" snapshot
    const useViewTransition = !reduced && typeof document.startViewTransition === 'function';
    if (useViewTransition) {
      clearTransitionNames();
      tagChromeForTransition();
      if (enteringDetail && typeof window.__labsGetPanelSnapshot === 'function') {
        oldProxy = createPanelProxy(window.__labsGetPanelSnapshot(dest.pathname));
      } else {
        tagElement(document.querySelector('[data-canvas-wrap]'), 'lab-stage');
      }
    }

    // 3. Synchronous DOM swap + module mount inside View Transition callback
    const performSwap = () => {
      if (oldProxy) {
        oldProxy.remove();
        oldProxy = null;
      }

      if (typeof window.__labsTeardown === 'function') {
        try {
          window.__labsTeardown();
        } catch {
          // Never block navigation on teardown
        }
        window.__labsTeardown = null;
      }

      const curMain = document.getElementById('main');
      const adoptedMain = document.importNode(nextMain, true);
      if (curMain && curMain.parentNode) {
        curMain.parentNode.replaceChild(adoptedMain, curMain);
      }
      oldCssLinks.forEach((el) => el.remove());
      syncHeadAndMasthead(doc);

      if (pushHistory) {
        window.history.pushState({ labsAjax: true, url: dest.href }, '', dest.href);
      }
      currentRoutePath = dest.pathname;
      currentRouteSearch = dest.search;
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

      if (nextMod && typeof nextMod.mount === 'function') {
        nextMod.mount({
          focusSlug: dest.pathname === '/labs/' ? fromSlug : toSlug,
          viaAjax: true,
        });
      }

      if (useViewTransition) {
        clearTransitionNames();
        tagChromeForTransition();
        if (enteringDetail) {
          tagElement(document.querySelector('[data-canvas-wrap]'), 'lab-stage');
        } else if (typeof window.__labsGetPanelSnapshot === 'function') {
          newProxy = createPanelProxy(window.__labsGetPanelSnapshot(`/labs/${fromSlug}/`));
        }
      }
    };

    if (useViewTransition) {
      const vt = startNativeViewTransition(performSwap, transitionTypes);
      activeTransition = vt;
      await vt.finished.catch(() => {});
      if (activeTransition === vt) activeTransition = null;
    } else {
      performSwap();
    }

    if (mySeq !== navSeq) {
      if (oldProxy) oldProxy.remove();
      if (newProxy) newProxy.remove();
      return;
    }

    // 4. Remove pixel-identical proxy cleanly once native View Transition settles
    if (oldProxy) {
      oldProxy.remove();
      oldProxy = null;
    }
    if (newProxy) {
      newProxy.remove();
      newProxy = null;
    }
    clearTransitionNames();

    const mainEl = document.getElementById('main');
    if (mainEl) {
      mainEl.setAttribute('tabindex', '-1');
      mainEl.focus({ preventScroll: true });
      mainEl.removeAttribute('tabindex');
    }
  } catch {
    if (oldProxy) oldProxy.remove();
    if (newProxy) newProxy.remove();
    clearTransitionNames();
    if (mySeq === navSeq) {
      window.location.href = dest.href;
    }
  }
}

function prefetchLabLink(href) {
  const dest = normalizePath(href);
  if (!dest || !isLabRoute(dest.pathname)) return;
  if (htmlCache.has(dest.href)) return;
  fetchPageHtml(dest.href).catch(() => {});
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!anchor) return;
  if (anchor.hasAttribute('download') || anchor.getAttribute('target') === '_blank') return;

  const dest = normalizePath(anchor.href);
  const curr = normalizePath(window.location.href);
  if (!dest || !curr) return;
  if (!isLabRoute(curr.pathname) || !isLabRoute(dest.pathname)) return;
  if (dest.pathname === curr.pathname && dest.search === curr.search) return;

  e.preventDefault();
  navigateLabs(dest.href, { pushHistory: true });
});

document.addEventListener('pointerenter', (e) => {
  const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!anchor) return;
  prefetchLabLink(anchor.href);
}, true);

window.addEventListener('popstate', () => {
  const curr = normalizePath(window.location.href);
  if (curr && isLabRoute(curr.pathname)) {
    navigateLabs(curr.href, { pushHistory: false });
  } else {
    window.location.reload();
  }
});

const initialRoute = normalizePath(window.location.href);
if (initialRoute) {
  currentRoutePath = initialRoute.pathname;
  currentRouteSearch = initialRoute.search;
}

window.__labsNavigate = (href) => navigateLabs(href, { pushHistory: true });
