/* PLAYLOOP — Number Rush (tap numbers in ascending order) */
(function () {
  'use strict';
  const U = PL.util;
  const PENALTY = 1; // seconds per wrong tap

  PL.registerGame({
    id: 'number-rush',
    title: 'Number Rush',
    icon: '🔟',
    category: 'brain',
    colors: ['#a6ff3d', '#22e1ff'],
    popularity: 70,
    tagline: 'Find 1, 2, 3… as fast as you can.',
    description: 'Numbers are scattered across the grid. Tap them in order from 1 upward. Fastest time wins!',
    instructions: [
      'Tap 1, then 2, then 3… all the way to the last number.',
      'The “Next” counter shows which number to find.',
      'Wrong taps add a 1-second penalty.',
      'Each grid size keeps its own best time.'
    ],
    controls: { keyboard: 'Tab + Enter to select numbers · P to pause', touch: 'Tap the numbers' },
    options: [{ id: 'size', label: 'Grid size', default: '4', choices: [{ value: '3', label: '3×3' }, { value: '4', label: '4×4' }, { value: '5', label: '5×5' }] }],
    scoreLabel: 'Time',
    lowerIsBetter: true,
    formatScore: (v) => U.fmtTime(v),
    pausable: true,
    countdown: true,
    reward: (r) => {
      const n = r.stats.size || 4;
      const base = { 3: 12, 4: 20, 5: 30 }[n] || 15;
      const par = { 3: 10, 4: 25, 5: 45 }[n] || 25;
      return base + Math.max(0, par - (r.stats.seconds || par));
    },

    create(api, opts) {
      const n = parseInt(opts.size, 10) || 4;
      const total = n * n;
      const nums = U.shuffle([...Array(total)].map((_, i) => i + 1));
      const nextEl = U.el('div', { class: 'nr-next' }, 'Next: ', U.el('b', {}, '1'));
      const grid = U.el('div', { class: 'nr-grid', style: { '--n': n } });
      const root = U.el('div', { class: 'nr' }, nextEl, grid);
      api.stage.append(root);

      let next = 1, elapsed = 0, mistakes = 0, done = false;
      const tiles = nums.map((v) => {
        const b = U.el('button', { type: 'button', class: 'nr-tile', style: { '--h': (v * 47) % 360 } }, String(v));
        grid.append(b);
        api.on(b, 'pointerdown', (e) => { e.preventDefault(); tap(v, b); });
        api.on(b, 'keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(v, b); } });
        return b;
      });

      function tap(v, b) {
        if (!api.active || done) return;
        if (v === next) {
          b.classList.add('done');
          b.disabled = true;
          api.sfx('pop');
          next++;
          nextEl.lastChild.textContent = next <= total ? next : '✓';
          api.hud('left', 'Left', total - next + 1);
          if (next > total) finish();
        } else if (!b.classList.contains('done')) {
          elapsed += PENALTY;
          mistakes++;
          api.sfx('error');
          b.classList.remove('wrong');
          void b.offsetWidth; // restart the shake animation
          b.classList.add('wrong');
          api.hud('err', 'Mistakes', mistakes);
        }
      }

      function finish() {
        done = true;
        const ms = Math.round(elapsed * 1000);
        api.setScore(ms);
        api.end({
          score: ms, won: true, title: 'Grid cleared!', icon: '🔟', delay: 500,
          message: mistakes ? `${mistakes} wrong tap${mistakes > 1 ? 's' : ''} cost you ${mistakes * PENALTY}s.` : 'Flawless — no wrong taps!',
          stats: { size: n, seconds: Math.round(elapsed * 10) / 10, mistakes },
          details: [['Grid', n + '×' + n], ['Mistakes', mistakes]]
        });
      }

      api.setScore(0);
      api.hud('left', 'Left', total);
      api.hud('err', 'Mistakes', 0);
      api.loop((dt) => {
        if (done) return;
        elapsed += dt;
        api.setScore(elapsed * 1000);
      });
      return { start() { if (tiles[0]) grid.classList.add('live'); } };
    }
  });
})();
