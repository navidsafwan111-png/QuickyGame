/* PLAYLOOP — Whack-a-Mole */
(function () {
  'use strict';
  const U = PL.util;
  const DURATION = 30;
  const HOLES = 9;
  const ART = { mole: '🐹', gold: '🌟', bomb: '💣' };

  PL.registerGame({
    id: 'whack-a-mole',
    title: 'Whack-a-Mole',
    icon: '🔨',
    category: 'reflex',
    colors: ['#ffd23d', '#ff8a3d'],
    popularity: 90,
    tagline: '30 seconds. Nine holes. Fast hands.',
    description: 'Critters pop out of their holes — bonk them before they hide! Chain hits for combo multipliers.',
    instructions: [
      'Tap critters 🐹 for 10 points × your combo multiplier.',
      'Golden stars 🌟 are worth 30 points.',
      'Avoid bombs 💣 — they cost 30 points and reset your combo.',
      'Missing a critter or hitting an empty hole resets your combo.',
      'Things get faster as the clock runs down!'
    ],
    controls: { keyboard: 'Number keys 1–9 (numpad layout) · P to pause', touch: 'Tap the critters' },
    pausable: true,
    countdown: true,
    reward: (r) => 10 + r.score / 12,

    create(api) {
      const root = U.el('div', { class: 'wam' });
      const comboEl = U.el('div', { class: 'wam-combo' }, 'Combo x1');
      const grid = U.el('div', { class: 'wam-grid' });
      root.append(comboEl, grid);
      api.stage.append(root);

      const holes = [];
      for (let i = 0; i < HOLES; i++) {
        const critter = U.el('div', { class: 'wam-critter', 'aria-hidden': 'true' });
        const h = U.el('button', { type: 'button', class: 'wam-hole', 'aria-label': 'Hole ' + (i + 1) },
          U.el('div', { class: 'wam-pit' }), U.el('div', { class: 'wam-mask' }, critter));
        grid.append(h);
        holes.push({ el: h, critter, type: null, state: 'down', t: 0, up: 0, cool: 0 });
      }

      let time = DURATION, score = 0, combo = 0, maxCombo = 0, hits = 0, misses = 0, bombs = 0, spawnAcc = 0.4;

      const mult = () => (combo >= 10 ? 4 : combo >= 6 ? 3 : combo >= 3 ? 2 : 1);
      function updateCombo() {
        comboEl.textContent = 'Combo x' + mult() + (combo ? ` · ${combo} streak` : '');
        comboEl.classList.toggle('hot', mult() > 1);
        api.hud('combo', 'Combo', 'x' + mult());
      }

      function spawn(p) {
        const upCount = holes.filter((h) => h.state !== 'down').length;
        const maxUp = p < 0.3 ? 1 : p < 0.65 ? 2 : 3;
        if (upCount >= maxUp) return;
        const free = holes.filter((h) => h.state === 'down' && h.cool <= 0);
        if (!free.length) return;
        const h = U.pick(free);
        const r = Math.random();
        h.type = p > 0.12 && r < 0.14 ? 'bomb' : r < 0.24 ? 'gold' : 'mole';
        h.state = 'up';
        h.t = 0;
        h.up = U.lerp(1.15, 0.6, p) * (h.type === 'gold' ? 0.75 : 1) * U.rand(0.9, 1.1);
        h.critter.textContent = ART[h.type];
        h.el.className = 'wam-hole up type-' + h.type;
      }

      function hide(h) {
        h.state = 'down';
        h.type = null;
        h.cool = 0.25;
        h.el.className = 'wam-hole';
      }

      function floatText(h, text, cls) {
        const f = U.el('span', { class: 'wam-float ' + cls }, text);
        h.el.append(f);
        api.setTimeout(() => f.remove(), 700);
      }

      function whack(h) {
        if (!api.active) return;
        if (h.state !== 'up') {
          combo = 0;
          misses++;
          updateCombo();
          h.el.classList.add('miss');
          api.setTimeout(() => h.el.classList.remove('miss'), 200);
          return;
        }
        if (h.type === 'bomb') {
          score = Math.max(0, score - 30);
          combo = 0;
          bombs++;
          api.sfx('hit');
          floatText(h, '-30', 'neg');
          root.classList.add('shake');
          api.setTimeout(() => root.classList.remove('shake'), 300);
        } else {
          combo++;
          hits++;
          maxCombo = Math.max(maxCombo, combo);
          const pts = (h.type === 'gold' ? 30 : 10) * mult();
          score += pts;
          api.sfx(h.type === 'gold' ? 'bonus' : 'pop');
          floatText(h, '+' + pts, 'pos');
        }
        h.state = 'hit';
        h.t = 0;
        h.el.classList.add('hit');
        api.setScore(score);
        updateCombo();
      }

      holes.forEach((h) => api.on(h.el, 'pointerdown', (e) => { e.preventDefault(); whack(h); }));
      const KEYMAP = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
      api.on(window, 'keydown', (e) => {
        const k = e.key;
        if (KEYMAP[k] !== undefined) { e.preventDefault(); whack(holes[KEYMAP[k]]); }
      });

      api.setScore(0);
      api.hud('time', 'Time', DURATION + 's');
      updateCombo();

      api.loop((dt) => {
        time -= dt;
        const p = U.clamp(1 - time / DURATION, 0, 1);
        api.hud('time', 'Time', Math.max(0, Math.ceil(time)) + 's');
        if (time <= 5) root.classList.add('hurry');
        if (time <= 0) {
          holes.forEach(hide);
          api.end({
            score, title: "Time's up!", icon: '🔨', won: false, sound: 'victory',
            message: maxCombo >= 10 ? 'Unstoppable combo!' : 'Keep a streak going to multiply your points.',
            stats: { maxCombo, hits, misses, bombs },
            details: [['Critters hit', hits], ['Best streak', maxCombo], ['Bombs hit', bombs]]
          });
          return;
        }
        spawnAcc -= dt;
        if (spawnAcc <= 0) { spawn(p); spawnAcc = U.lerp(0.75, 0.32, p) * U.rand(0.8, 1.2); }
        holes.forEach((h) => {
          if (h.cool > 0) h.cool -= dt;
          if (h.state === 'up') {
            h.t += dt;
            if (h.t >= h.up) {
              if (h.type !== 'bomb') { combo = 0; misses++; updateCombo(); }
              hide(h);
            }
          } else if (h.state === 'hit') {
            h.t += dt;
            if (h.t >= 0.22) hide(h);
          }
        });
      });
      return {};
    }
  });
})();
