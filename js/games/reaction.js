/* PLAYLOOP — Reaction Challenge */
(function () {
  'use strict';
  const U = PL.util;
  const ROUNDS = 5;
  const PENALTY = 100; // ms added to the final average per false start

  PL.registerGame({
    id: 'reaction',
    title: 'Reaction Challenge',
    icon: '⚡',
    category: 'reflex',
    colors: ['#22e1ff', '#a6ff3d'],
    popularity: 85,
    tagline: 'Wait for green… then strike.',
    description: 'Five rounds. When the panel turns green, tap as fast as you can. Your average reaction time is your score — lower is better.',
    instructions: [
      'Tap the panel to start a round, then wait while it is red.',
      'As soon as it turns green, tap!',
      'Tapping too early is a false start: the round restarts and +100 ms is added to your final average.',
      'Complete 5 rounds to set a record.'
    ],
    controls: { keyboard: 'Space or Enter', touch: 'Tap the panel' },
    scoreLabel: 'Average',
    lowerIsBetter: true,
    formatScore: (v) => Math.round(v) + ' ms',
    pausable: false,
    countdown: false,
    reward: (r) => (r.completed ? U.clamp(15 + (450 - r.score) / 8, 12, 60) : 5),

    create(api) {
      const title = U.el('div', { class: 'rx-title' });
      const sub = U.el('div', { class: 'rx-sub' });
      const panel = U.el('button', { type: 'button', class: 'rx-panel' }, U.el('div', { class: 'rx-icon', 'aria-hidden': 'true' }), title, sub);
      const dots = U.el('div', { class: 'rx-dots' }, [...Array(ROUNDS)].map(() => U.el('span', { class: 'rx-dot' })));
      const root = U.el('div', { class: 'rx' }, panel, dots);
      api.stage.append(root);

      const times = [];
      let phase = 'ready', t0 = 0, timer = null, falseStarts = 0;

      function set(state, icon, t, s) {
        panel.className = 'rx-panel ' + state;
        panel.firstChild.textContent = icon;
        title.textContent = t;
        sub.textContent = s;
      }
      function updateDots() {
        U.$$('.rx-dot', dots).forEach((d, i) => {
          d.className = 'rx-dot' + (i < times.length ? ' done' : i === times.length ? ' current' : '');
          d.textContent = i < times.length ? Math.round(times[i]) : '';
        });
        api.hud('round', 'Round', Math.min(times.length + 1, ROUNDS) + '/' + ROUNDS);
        api.hud('fs', 'False starts', falseStarts);
        if (times.length) api.setScore(times.reduce((a, b) => a + b, 0) / times.length);
      }

      function ready() {
        phase = 'ready';
        set('is-ready', '👆', times.length ? `Round ${times.length + 1} of ${ROUNDS}` : 'Ready?', 'Tap to start — wait for green!');
      }
      function wait() {
        phase = 'waiting';
        set('is-wait', '✋', 'Wait for green…', 'Don’t tap yet!');
        timer = api.setTimeout(go, U.rand(1300, 3800));
      }
      function go() {
        phase = 'go';
        set('is-go', '⚡', 'TAP!', '');
        t0 = performance.now();
        api.sfx('go');
      }

      function press() {
        if (!api.active) return;
        const now = performance.now();
        if (phase === 'ready' || phase === 'result' || phase === 'early') { api.sfx('click'); wait(); return; }
        if (phase === 'waiting') {
          api.clearTimeout(timer);
          falseStarts++;
          phase = 'early';
          api.sfx('error');
          set('is-early', '🚫', 'Too soon!', `+${PENALTY} ms penalty. Tap to retry this round.`);
          updateDots();
          return;
        }
        if (phase === 'go') {
          const rt = now - t0;
          times.push(rt);
          api.sfx('collect');
          updateDots();
          if (times.length >= ROUNDS) return finish();
          phase = 'result';
          const verdict = rt < 220 ? 'Lightning fast!' : rt < 300 ? 'Great!' : rt < 400 ? 'Good' : 'Keep practicing';
          set('is-result', '⏱️', Math.round(rt) + ' ms', verdict + ' — tap for the next round');
        }
      }

      function finish() {
        const avg = times.reduce((a, b) => a + b, 0) / times.length;
        const best = Math.min(...times);
        const final = Math.round(avg + falseStarts * PENALTY);
        phase = 'done';
        set('is-result', '🏁', final + ' ms', 'Final average');
        api.setScore(final);
        api.end({
          score: final, won: true, title: 'Challenge complete!', icon: '⚡', delay: 500,
          message: final < 250 ? 'Superhuman reflexes!' : final < 330 ? 'Sharp reflexes!' : 'Nice! Try to stay relaxed and focus on the panel.',
          stats: { average: Math.round(avg), fastest: Math.round(best), falseStarts },
          details: [['Raw average', Math.round(avg) + ' ms'], ['Fastest', Math.round(best) + ' ms'], ['False starts', falseStarts + (falseStarts ? ` (+${falseStarts * PENALTY} ms)` : '')]]
        });
      }

      api.on(panel, 'pointerdown', (e) => { e.preventDefault(); press(); });
      api.on(window, 'keydown', (e) => {
        if (e.repeat) return;
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); press(); }
      });
      api.setScore('—');
      updateDots();
      ready();
      return {};
    }
  });
})();
