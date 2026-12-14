/* PLAYLOOP — Memory Match */
(function () {
  'use strict';
  const U = PL.util;
  const SYMBOLS = ['🍕', '🚀', '🎸', '🐙', '🌈', '⚡', '🍩', '🎲', '👾', '🌵', '🦄', '🔥', '🍉', '🎯', '🪐', '🧁'];
  const GRIDS = { '4x3': [4, 3], '4x4': [4, 4], '6x4': [6, 4] };

  PL.registerGame({
    id: 'memory-match',
    title: 'Memory Match',
    icon: '🃏',
    category: 'puzzle',
    colors: ['#ff3df2', '#8b5cff'],
    popularity: 80,
    tagline: 'Flip, remember, match every pair.',
    description: 'All cards start face down. Flip two at a time to find matching pairs. Fewer moves and less time means a higher score.',
    instructions: [
      'Flip two cards per move.',
      'Matching cards stay face up.',
      'Mismatched cards flip back — remember them!',
      'Score = 120 per pair, minus penalties for extra moves and time.'
    ],
    controls: { keyboard: 'Tab + Enter to flip cards · P to pause', touch: 'Tap cards to flip them' },
    options: [{ id: 'grid', label: 'Difficulty', default: '4x4', choices: [{ value: '4x3', label: 'Easy 4×3' }, { value: '4x4', label: 'Normal 4×4' }, { value: '6x4', label: 'Hard 6×4' }] }],
    pausable: true,
    countdown: false,
    reward: (r) => 10 + (r.stats.pairs || 0) * 2 + r.score / 40,

    create(api, opts) {
      const [cols, rows] = GRIDS[opts.grid] || GRIDS['4x4'];
      const pairs = (cols * rows) / 2;
      const deck = U.shuffle(U.shuffle(SYMBOLS.slice()).slice(0, pairs).flatMap((s) => [s, s]));

      const root = U.el('div', { class: 'mm' });
      const gridEl = U.el('div', { class: 'mm-grid', style: { '--cols': cols, '--rows': rows } });
      root.append(gridEl);
      api.stage.append(root);

      const cards = deck.map((sym, i) => {
        const el = U.el('button', { type: 'button', class: 'mm-card', 'aria-label': 'Hidden card ' + (i + 1) },
          U.el('div', { class: 'mm-inner' },
            U.el('div', { class: 'mm-face mm-back', 'aria-hidden': 'true' }, U.el('span', {}, '?')),
            U.el('div', { class: 'mm-face mm-front', 'aria-hidden': 'true' }, sym)));
        gridEl.append(el);
        return { el, sym, open: false, matched: false };
      });

      let first = null, second = null, lock = false;
      let moves = 0, found = 0, elapsed = 0, started = false;

      function hud() {
        api.hud('moves', 'Moves', moves);
        api.hud('pairs', 'Pairs', `${found}/${pairs}`);
        api.hud('time', 'Time', Math.floor(elapsed) + 's');
      }

      function flip(card) {
        if (!api.active || lock || card.open || card.matched) return;
        started = true;
        card.open = true;
        card.el.classList.add('flipped');
        card.el.setAttribute('aria-label', 'Card ' + card.sym);
        api.sfx('flip');
        if (!first) { first = card; return; }
        second = card;
        moves++;
        if (first.sym === second.sym) {
          first.matched = second.matched = true;
          first.el.classList.add('matched');
          second.el.classList.add('matched');
          found++;
          api.sfx('collect');
          first = second = null;
          hud();
          if (found === pairs) win();
        } else {
          lock = true;
          const a = first, b = second;
          a.el.classList.add('wrong');
          b.el.classList.add('wrong');
          api.setTimeout(() => {
            [a, b].forEach((c) => { c.open = false; c.el.classList.remove('flipped', 'wrong'); c.el.setAttribute('aria-label', 'Hidden card'); });
            first = second = null;
            lock = false;
          }, 750);
          hud();
        }
      }

      function win() {
        const secs = Math.round(elapsed);
        const score = Math.max(pairs * 20, Math.round(pairs * 120 - Math.max(0, moves - pairs) * 15 - secs * 2));
        api.setScore(score);
        api.end({
          score, won: true, title: 'All pairs found!', icon: '🃏', delay: 700,
          message: moves <= pairs * 1.5 ? 'Incredible memory!' : 'Nice! Try to finish in fewer moves next time.',
          stats: { moves, seconds: secs, pairs },
          details: [['Moves', moves], ['Time', secs + 's'], ['Pairs', pairs]]
        });
      }

      cards.forEach((c) => api.on(c.el, 'click', () => flip(c)));
      api.setScore(0);
      hud();
      api.loop((dt) => {
        if (!started) return;
        const before = Math.floor(elapsed);
        elapsed += dt;
        if (Math.floor(elapsed) !== before) hud();
      });
      return {};
    }
  });
})();
