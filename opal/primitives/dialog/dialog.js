/**
 * Opal dialog. Headless native <dialog> modal primitive: it only writes data-* and aria-* attributes.
 * Native showModal() provides top-layer focus containment, background inertness, and modal semantics.
 *
 * Markup contract:
 *   <button type="button" data-opal-open="my-dialog">Open</button>
 *   <dialog id="my-dialog" data-opal="dialog" [data-close-delay="120"] [closedby="any"]>
 *     <button type="button" data-opal-close>Close</button>
 *   </dialog>
 *
 * - Exports initDialog(dialog, { scope = document } = {}) -> { dialog, open(trigger), close(returnValue) }
 *   and init(scope = document) -> controller[]. Idempotent via WeakMap + data-opal-ready.
 * - Events (bubbles): opal:open { trigger }, opal:closing { returnValue }, opal:close { returnValue }.
 */
const ROOT = 'dialog[data-opal="dialog"]';
const controllers = new WeakMap();
const handledClickEvents = new WeakSet();
const boundTriggers = new WeakSet();

function openTriggersFor(doc, id) {
  if (!id) return [];
  return [...doc.querySelectorAll('[data-opal-open]')].filter(
    (el) => el.getAttribute('data-opal-open') === id,
  );
}

function isOutsideRect(el, event) {
  const rect = el.getBoundingClientRect();
  return (
    event.clientX < rect.left
    || event.clientX > rect.right
    || event.clientY < rect.top
    || event.clientY > rect.bottom
  );
}

export function initDialog(dialog, { scope = document } = {}) {
  if (!dialog) return null;
  if (controllers.has(dialog)) return controllers.get(dialog);

  const doc = dialog.ownerDocument;
  const win = doc.defaultView;
  let closeTimer = 0;
  let lastTrigger = null;
  let downOutside = false;

  const isReducedMotion = () => Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const closeDelay = () => Number(dialog.getAttribute('data-close-delay')) || 0;

  const setTriggersExpanded = (expanded) => {
    for (const el of openTriggersFor(doc, dialog.id)) {
      el.setAttribute('aria-expanded', String(expanded));
    }
  };

  const clearCloseTimer = () => {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = 0;
    }
  };

  const open = (trigger = null) => {
    clearCloseTimer();
    if (dialog.open && dialog.getAttribute('data-state') === 'open') return;
    const candidate = trigger || doc.activeElement;
    if (trigger) {
      lastTrigger = trigger;
    } else if (candidate && (!dialog.contains(candidate) || !lastTrigger)) {
      lastTrigger = candidate;
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    dialog.setAttribute('data-state', 'open');
    setTriggersExpanded(true);
    dialog.dispatchEvent(new CustomEvent('opal:open', {
      bubbles: true,
      detail: { trigger: lastTrigger },
    }));
  };

  const close = (returnValue = '') => {
    if (!dialog.open && dialog.getAttribute('data-state') === 'closed') return;
    const delay = closeDelay();
    const reduced = isReducedMotion();
    if (delay > 0 && !reduced && dialog.getAttribute('data-state') !== 'closing') {
      dialog.setAttribute('data-state', 'closing');
      setTriggersExpanded(false);
      dialog.dispatchEvent(new CustomEvent('opal:closing', {
        bubbles: true,
        detail: { returnValue },
      }));
      clearCloseTimer();
      closeTimer = setTimeout(() => {
        closeTimer = 0;
        if (dialog.open) dialog.close(returnValue);
      }, delay);
      return;
    }
    clearCloseTimer();
    if (dialog.open) {
      dialog.close(returnValue);
    } else {
      dialog.setAttribute('data-state', 'closed');
      setTriggersExpanded(false);
    }
  };

  const initialScope = scope && typeof scope.querySelectorAll === 'function' ? scope : doc;
  for (const trigger of openTriggersFor(initialScope, dialog.id)) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', String(dialog.open));
    if (!boundTriggers.has(trigger)) {
      boundTriggers.add(trigger);
      trigger.addEventListener('click', (event) => {
        handledClickEvents.add(event);
        open(trigger);
      });
    }
  }

  doc.addEventListener('click', (event) => {
    if (handledClickEvents.has(event) || !dialog.id) return;
    const trigger = event.target?.closest?.('[data-opal-open]');
    if (!trigger || trigger.getAttribute('data-opal-open') !== dialog.id) return;
    open(trigger);
  });

  dialog.addEventListener('click', (event) => {
    const closer = event.target?.closest?.('[data-opal-close]');
    if (!closer || closer.closest('dialog') !== dialog) return;
    close(closer.getAttribute('data-opal-close') || '');
  });

  dialog.addEventListener('pointerdown', (event) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    if (dialog.getAttribute('closedby') !== 'any' || !dialog.open || event.target !== dialog) {
      downOutside = false;
      return;
    }
    downOutside = isOutsideRect(dialog, event);
  });

  dialog.addEventListener('pointerup', (event) => {
    if (!downOutside) return;
    downOutside = false;
    if ('closedBy' in HTMLDialogElement.prototype) return;
    if (dialog.getAttribute('closedby') !== 'any' || !dialog.open || event.target !== dialog) return;
    if (isOutsideRect(dialog, event)) close('');
  });

  dialog.addEventListener('pointercancel', () => {
    downOutside = false;
  });

  dialog.addEventListener('cancel', (event) => {
    const delay = closeDelay();
    const reduced = isReducedMotion();
    if (delay > 0 && !reduced && dialog.getAttribute('data-state') !== 'closing') {
      event.preventDefault();
      close('');
    }
  });

  dialog.addEventListener('close', () => {
    clearCloseTimer();
    const rv = dialog.returnValue;
    dialog.returnValue = '';
    dialog.setAttribute('data-state', 'closed');
    setTriggersExpanded(false);
    if (lastTrigger && typeof lastTrigger.focus === 'function' && doc.contains(lastTrigger)) {
      lastTrigger.focus({ preventScroll: true });
    }
    dialog.dispatchEvent(new CustomEvent('opal:close', {
      bubbles: true,
      detail: { returnValue: rv },
    }));
  });

  dialog.setAttribute('data-state', dialog.open ? 'open' : 'closed');
  setTriggersExpanded(dialog.open);
  dialog.setAttribute('data-opal-ready', '');

  const controller = { dialog, open, close };
  controllers.set(dialog, controller);
  return controller;
}

export function init(scope = document) {
  return [...scope.querySelectorAll(ROOT)].map((dialog) => initDialog(dialog, { scope }));
}
