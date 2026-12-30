/**
 * Opal carousel-rail. Headless: it creates unstyled prev/next buttons and a counter, and only
 * writes data-*, aria-*, hidden and tabindex. Sites style the parts via [data-opal-part].
 *
 * Markup contract (the rail is any horizontally scrollable container, snap and overflow are site CSS):
 *   <div data-carousel="rail" [data-carousel-dock=".section-head"] [data-carousel-label="Project"]>
 *     <article>..</article> <article>..</article>
 *   </div>
 *
 * - Needs 2+ visible children, otherwise nothing is created. Items should hold focusable content
 *   (links); a scrollable region with none fails Axe scrollable-region-focusable.
 * - Controls are hidden until the rail actually overflows horizontally.
 * - Default placement: a [data-opal-part="row"] (counter + controls) inserted right before the rail.
 *   With data-carousel-dock, the controls are appended to the first matching sibling-scope element,
 *   which gets data-carousel-docked, and there is no counter.
 * - Parts: row, counter, controls, prev, next (all [data-opal-part]).
 * - Buttons get aria-label "Previous item" / "Next item", or "Previous <label>" / "Next <label>"
 *   when data-carousel-label is set. They are disabled at either end.
 * - Rail gets data-state="overflow|fit", data-index (1-based, current item) and data-total.
 * - Idempotent: calling init twice on the same rail is a no-op.
 */
const ROOT = '[data-carousel="rail"]';

const pad2 = (n) => (n < 10 ? `0${n}` : String(n));

function part(name, tag = 'div') {
  const el = document.createElement(tag);
  el.setAttribute('data-opal-part', name);
  return el;
}

export function initCarouselRail(rail) {
  if (rail.hasAttribute('data-opal-ready')) return rail;
  const count = [...rail.children].filter((el) => !el.hidden).length;
  if (count < 2) return rail;

  const noun = rail.getAttribute('data-carousel-label') || 'item';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  const controls = part('controls');
  controls.hidden = true;
  const prev = part('prev', 'button');
  const next = part('next', 'button');
  for (const [btn, word] of [[prev, 'Previous'], [next, 'Next']]) {
    btn.type = 'button';
    btn.setAttribute('aria-label', `${word} ${noun}`);
    controls.append(btn);
  }

  let counter = null;
  let row = null;
  const dockSel = rail.getAttribute('data-carousel-dock');
  const dock = dockSel && rail.parentElement ? rail.parentElement.querySelector(dockSel) : null;
  if (dock) {
    dock.setAttribute('data-carousel-docked', '');
    dock.append(controls);
  } else {
    row = part('row');
    row.hidden = true;
    counter = part('counter', 'span');
    counter.textContent = `01 / ${pad2(count)}`;
    row.append(counter, controls);
    rail.parentNode.insertBefore(row, rail);
  }

  const visibleItems = () => [...rail.children].filter((el) => el.offsetWidth > 0);
  const stride = (items) => {
    if (items.length >= 2) {
      const delta = items[1].offsetLeft - items[0].offsetLeft;
      if (delta > 20) return delta;
    }
    return Math.max(200, Math.round(rail.clientWidth * 0.84));
  };

  const sync = () => {
    const overflow = rail.scrollWidth > rail.clientWidth + 6;
    controls.hidden = !overflow;
    if (row) row.hidden = !overflow;
    rail.setAttribute('data-state', overflow ? 'overflow' : 'fit');
    if (!overflow) return;

    const max = rail.scrollWidth - rail.clientWidth;
    const atStart = rail.scrollLeft <= 2;
    const atEnd = rail.scrollLeft >= max - 2;
    // Disabling a focused button would drop focus to <body>; enable the opposite button and
    // hand focus to it first (a disabled button cannot take focus).
    const focused = document.activeElement;
    if (atEnd && focused === next && !atStart) { prev.disabled = false; prev.focus({ preventScroll: true }); }
    if (atStart && focused === prev && !atEnd) { next.disabled = false; next.focus({ preventScroll: true }); }
    prev.disabled = atStart;
    next.disabled = atEnd;

    const items = visibleItems();
    // Clamp at the ends so the counter never disagrees with the disabled Prev/Next state.
    const index = atEnd ? items.length
      : atStart ? 1
      : Math.min(items.length, Math.max(1, Math.round(rail.scrollLeft / stride(items)) + 1));
    rail.setAttribute('data-index', String(index));
    rail.setAttribute('data-total', String(items.length));
    if (counter) counter.textContent = `${pad2(index)} / ${pad2(items.length)}`;
  };

  const step = (dir) => {
    rail.scrollBy({ left: dir * stride(visibleItems()), behavior: reduced.matches ? 'auto' : 'smooth' });
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));

  let pending = false;
  rail.addEventListener('scroll', () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; sync(); });
  }, { passive: true });

  if (window.ResizeObserver) new ResizeObserver(sync).observe(rail);
  else window.addEventListener('resize', sync, { passive: true });

  rail.setAttribute('data-opal-ready', '');
  sync();
  return rail;
}

export function init(scope = document) {
  return [...scope.querySelectorAll(ROOT)].map(initCarouselRail);
}
