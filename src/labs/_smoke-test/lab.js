// Route-scoped ES module for the _smoke-test lab (never loaded on core pages or /labs/index.html)
const trigger = document.querySelector('[data-smoke-trigger]');
const countEl = document.querySelector('[data-smoke-count]');
const statusEl = document.querySelector('[data-smoke-status]');

if (trigger && countEl && statusEl) {
  let count = 0;
  statusEl.textContent = 'ES module active (isolated to /labs/_smoke-test/).';
  trigger.addEventListener('click', () => {
    count += 1;
    countEl.textContent = String(count);
    statusEl.textContent = `Interaction count: ${count}`;
  });
}
