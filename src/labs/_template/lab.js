// Swiss Specimen Sub-Page Scaffold (1 Hz mechanical SVG clock example)
const svg = document.querySelector('[data-tpl-svg]');
if (svg) {
  const viewport = document.querySelector('[data-tpl-viewport]');
  const elT = document.querySelector('[data-tpl-t]');
  const elK = document.querySelector('[data-tpl-k]');
  const elGcd = document.querySelector('[data-tpl-gcd]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let t = 0;
  let running = !reduced;
  let timer = null;

  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

  function draw() {
    const N = 24;
    const cx = 360;
    const cy = 180;
    const R = 128;
    const k = (t * 7) % N;
    const g = gcd(t % N, N);
    const parts = [];

    // Outer hairline orbit ring + 24 station ticks
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${R}" stroke="var(--line)" stroke-width="1" />`);
    for (let i = 0; i < N; i += 1) {
      const a = (i / N) * Math.PI * 2 - Math.PI / 2;
      const x1 = cx + Math.cos(a) * (R - 6);
      const y1 = cy + Math.sin(a) * (R - 6);
      const x2 = cx + Math.cos(a) * (R + 6);
      const y2 = cy + Math.sin(a) * (R + 6);
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--ink-muted)" stroke-width="1" opacity="0.55" />`);
    }

    // Modular chord envelope connecting i -> (i * (2 + (t % 7))) mod 24
    const mult = 2 + (t % 7);
    for (let i = 0; i < N; i += 1) {
      const a1 = (i / N) * Math.PI * 2 - Math.PI / 2;
      const a2 = (((i * mult) % N) / N) * Math.PI * 2 - Math.PI / 2;
      const x1 = cx + Math.cos(a1) * R;
      const y1 = cy + Math.sin(a1) * R;
      const x2 = cx + Math.cos(a2) * R;
      const y2 = cy + Math.sin(a2) * R;
      const active = i === k;
      parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${active ? 'var(--accent-plum)' : 'var(--ink)'}" stroke-width="${active ? '1.8' : '0.85'}" opacity="${active ? '1' : '0.45'}" />`);
    }

    // Active station bead
    const ak = (k / N) * Math.PI * 2 - Math.PI / 2;
    parts.push(`<circle cx="${(cx + Math.cos(ak) * R).toFixed(1)}" cy="${(cy + Math.sin(ak) * R).toFixed(1)}" r="5" fill="var(--accent-plum)" />`);

    svg.innerHTML = parts.join('');
    if (elT) elT.textContent = `t = ${t}`;
    if (elK) elK.textContent = `k = ${k}`;
    if (elGcd) elGcd.textContent = `gcd = ${g}`;
  }

  function start() {
    clearInterval(timer);
    if (!running || document.hidden) return;
    timer = setInterval(() => {
      t += 1;
      draw();
    }, 1000);
  }

  document.querySelectorAll('[data-tpl-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      running = btn.dataset.tplMode === 'tick';
      document.querySelectorAll('[data-tpl-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (running) start();
      else clearInterval(timer);
    });
  });

  document.querySelector('[data-tpl-grid]')?.addEventListener('click', (e) => {
    const active = viewport?.classList.toggle('has-grid');
    e.currentTarget.classList.toggle('is-active', Boolean(active));
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInterval(timer);
    else start();
  });

  draw();
  start();
}
