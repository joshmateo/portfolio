/**
 * Opal theme-toggle. Headless scheme/polarity toggle primitive: it only writes data-* and aria-* attributes.
 * Never touches localStorage, sessionStorage, classList, style, or <meta>.
 *
 * Markup contract:
 *   <button type="button" data-opal="theme-toggle" data-light="paper" data-dark="">Toggle theme</button>
 *
 * - Exports initThemeToggle(options = {}) and init(scope = document, options = {})
 *   returning { getTheme(), setTheme(theme, { persist, userInitiated }), sync() }.
 * - Event (bubbles on target): opal:theme { theme, isLight, matchesSystem, userInitiated }.
 */
const ROOT = '[data-opal="theme-toggle"]';
const boundButtons = new WeakSet();
const activeMqlListeners = new WeakMap();

export function initThemeToggle(options = {}) {
  const scope = options.scope ?? document;
  const target = options.target
    || scope.documentElement
    || scope.ownerDocument?.documentElement
    || document.documentElement;

  const queryButtons = () => [...scope.querySelectorAll(ROOT)];
  const firstBtn = queryButtons()[0];
  const lightValue = options.lightValue ?? firstBtn?.getAttribute('data-light') ?? 'light';
  const darkValue = options.darkValue ?? firstBtn?.getAttribute('data-dark') ?? 'dark';
  const getStored = typeof options.getStored === 'function' ? options.getStored : null;
  const setStored = typeof options.setStored === 'function' ? options.setStored : null;

  const win = target.ownerDocument?.defaultView;
  const mql = win?.matchMedia?.('(prefers-color-scheme: light)') || null;
  const systemTheme = () => (mql?.matches ? lightValue : darkValue);

  const resolveStoredOrSystem = () => {
    if (getStored) {
      const stored = getStored();
      if (stored === lightValue || stored === darkValue) return stored;
      return systemTheme();
    }
    const attr = target.getAttribute('data-theme');
    if (attr === lightValue) return lightValue;
    if (darkValue !== '' && attr === darkValue) return darkValue;
    return systemTheme();
  };

  let currentTheme = resolveStoredOrSystem();

  const paint = (theme) => {
    if (theme !== '') target.setAttribute('data-theme', theme);
    else target.removeAttribute('data-theme');

    const isLight = theme === lightValue;
    for (const btn of queryButtons()) {
      btn.setAttribute('aria-pressed', String(isLight));
      btn.setAttribute('data-state', isLight ? 'on' : 'off');
      if (!boundButtons.has(btn) && !btn.hasAttribute('data-opal-ready')) {
        boundButtons.add(btn);
        btn.addEventListener('click', () => {
          const next = currentTheme === lightValue ? darkValue : lightValue;
          setTheme(next, { persist: true, userInitiated: true });
        });
      }
      btn.setAttribute('data-opal-ready', '');
    }
  };

  const setTheme = (next, { persist = false, userInitiated = false } = {}) => {
    const normalized = next === lightValue ? lightValue : darkValue;
    currentTheme = normalized;
    if (persist && setStored) {
      setStored(normalized, { matchesSystem: normalized === systemTheme() });
    }
    paint(normalized);
    target.dispatchEvent(new CustomEvent('opal:theme', {
      bubbles: true,
      detail: {
        theme: normalized,
        isLight: normalized === lightValue,
        matchesSystem: normalized === systemTheme(),
        userInitiated,
      },
    }));
  };

  const sync = () => {
    currentTheme = resolveStoredOrSystem();
    paint(currentTheme);
  };

  paint(currentTheme);

  const prev = activeMqlListeners.get(target);
  if (prev) prev.mql.removeEventListener?.('change', prev.handler);
  if (mql?.addEventListener) {
    const onSystemChange = () => {
      if (getStored) {
        const stored = getStored();
        if (stored === lightValue || stored === darkValue) return;
      }
      setTheme(systemTheme(), { persist: false, userInitiated: false });
    };
    mql.addEventListener('change', onSystemChange);
    activeMqlListeners.set(target, { mql, handler: onSystemChange });
  }

  return {
    getTheme: () => currentTheme,
    setTheme,
    sync,
  };
}

export function init(scope = document, options = {}) {
  if (scope && typeof scope.querySelectorAll !== 'function') {
    return initThemeToggle(scope);
  }
  return initThemeToggle({ ...options, scope });
}
