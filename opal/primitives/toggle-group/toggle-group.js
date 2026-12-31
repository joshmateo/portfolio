/**
 * Opal toggle-group. Headless: it only writes data-state, aria-*, role, hidden and tabindex.
 *
 * Markup contract:
 *   <div data-opal="toggle-group" data-mode="pressed|tab" data-orientation="horizontal|vertical">
 *     <button data-value="a" [aria-controls="panel-id"]>A</button>
 *     <button data-value="b" data-state="on">B</button>
 *   </div>
 *
 * - One item is "on" at a time. Initial item: [data-state="on"], else the first item.
 * - mode "pressed" (default): items get aria-pressed. Arrows move focus; Enter/Space/click select.
 * - mode "tab": root gets role=tablist, items role=tab + aria-selected; arrows move focus and select;
 *   the element named by aria-controls is shown (hidden removed) only for the selected item.
 * - Keys: Arrow keys per orientation, Home, End. Roving tabindex (selected item is tabbable).
 * - Root gets data-value (selected value). Emits a bubbling "opal:change" CustomEvent
 *   with detail { value, item }.
 * - Idempotent: calling init twice on the same root is a no-op.
 */
const ROOT = '[data-opal="toggle-group"]';
const ITEM = '[data-value]';
const selectors = new WeakMap();

function items(root) {
  return [...root.querySelectorAll(ITEM)].filter((el) =>
    el.closest(ROOT) === root && !el.hidden && !el.disabled && el.getAttribute('aria-disabled') !== 'true');
}

function paint(root, mode, selected) {
  for (const item of items(root)) {
    const on = item === selected;
    item.setAttribute('data-state', on ? 'on' : 'off');
    item.setAttribute('tabindex', on ? '0' : '-1');
    if (mode === 'tab') {
      item.setAttribute('aria-selected', String(on));
      const panelId = item.getAttribute('aria-controls');
      const panel = panelId ? root.ownerDocument.getElementById(panelId) : null;
      if (panel) panel.toggleAttribute('hidden', !on);
    } else {
      item.setAttribute('aria-pressed', String(on));
    }
  }
  root.setAttribute('data-value', selected.getAttribute('data-value'));
}

export function initToggleGroup(root) {
  if (root.hasAttribute('data-opal-ready')) return root;
  const mode = root.getAttribute('data-mode') === 'tab' ? 'tab' : 'pressed';
  const vertical = root.getAttribute('data-orientation') === 'vertical';
  const list = items(root);
  if (!list.length) return root;

  if (mode === 'tab') {
    root.setAttribute('role', 'tablist');
    if (vertical) root.setAttribute('aria-orientation', 'vertical');
    list.forEach((item) => item.setAttribute('role', 'tab'));
  } else {
    root.setAttribute('role', 'group');
  }

  const select = (item, { focus = false, silent = false } = {}) => {
    const changed = root.getAttribute('data-value') !== item.getAttribute('data-value');
    paint(root, mode, item);
    if (focus) item.focus();
    if (changed && !silent) {
      root.dispatchEvent(new CustomEvent('opal:change', {
        bubbles: true,
        detail: { value: item.getAttribute('data-value'), item },
      }));
    }
  };
  selectors.set(root, select);

  const initial = list.find((el) => el.getAttribute('data-state') === 'on') || list[0];
  select(initial, { silent: true });

  root.addEventListener('click', (event) => {
    const item = event.target.closest(ITEM);
    if (item && item.closest(ROOT) === root) select(item);
  });

  root.addEventListener('keydown', (event) => {
    const current = event.target.closest(ITEM);
    if (!current || current.closest(ROOT) !== root) return;
    const all = items(root);
    const at = all.indexOf(current);
    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft';
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight';
    let target = null;
    if (event.key === prevKey) target = all[(at - 1 + all.length) % all.length];
    else if (event.key === nextKey) target = all[(at + 1) % all.length];
    else if (event.key === 'Home') target = all[0];
    else if (event.key === 'End') target = all[all.length - 1];
    if (!target) return;
    event.preventDefault();
    if (mode === 'tab') select(target, { focus: true });
    else target.focus();
  });

  // Roving focus for pressed mode: keep the focused item tabbable until selection changes.
  root.addEventListener('focusin', (event) => {
    const item = event.target.closest(ITEM);
    if (!item || item.closest(ROOT) !== root || mode !== 'pressed') return;
    items(root).forEach((el) => el.setAttribute('tabindex', el === item ? '0' : '-1'));
  });

  root.setAttribute('data-opal-ready', '');
  return root;
}

export function setToggleValue(root, value, { silent = true, focus = false } = {}) {
  if (!root) return false;
  const target = items(root).find((el) => el.getAttribute('data-value') === value);
  if (!target) return false;
  const select = selectors.get(root);
  if (select) {
    select(target, { silent, focus });
  } else {
    const mode = root.getAttribute('data-mode') === 'tab' ? 'tab' : 'pressed';
    paint(root, mode, target);
    if (focus) target.focus();
  }
  return true;
}

export function init(scope = document) {
  return [...scope.querySelectorAll(ROOT)].map(initToggleGroup);
}
