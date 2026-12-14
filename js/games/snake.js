/* PLAYLOOP — Snake Rush */
(function () {
  'use strict';
  const U = PL.util;
  const COLS = 20, ROWS = 20, CELL = 24, W = COLS * CELL, H = ROWS * CELL;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const ARROWS = { up: '▲', down: '▼', left: '◀', right: '▶' };

  PL.registerGame({
    id: 'snake',
    title: 'Snake Rush',
    icon: '🐍',
    category: 'arcade',
    colors: ['#a6ff3d', '#16a34a'],
    popularity: 95,
    tagline: 'Eat, grow, and don’t bite yourself.',
    description: 'Guide the snake to food and grow as long as you can. Every bite makes it a little faster!',
    instructions: [
      'Eat pink orbs to grow and score +1.',
      'Golden stars give +3 but vanish quickly.',
      'Hitting a wall or your own tail ends the run.',
      'The snake speeds up with every bite.'
    ],
    controls: { keyboard: 'Arrow keys / WASD · P to pause', touch: 'Swipe on the board or use the D-pad' },
    pausable: true,
    countdown: true,
    reward: (r) => 10 + r.score * 2,

    create(api) {
      const root = U.el('div', { class: 'snk' });
      api.stage.append(root);
      const { canvas, ctx } = api.canvas(W, H, root);
      const pad = U.el('div', { class: 'dpad', 'aria-label': 'Direction pad' },
        ['up', 'left', 'right', 'down'].map((d) => U.el('button', { type: 'button', class: 'dpad-btn dpad-' + d, 'aria-label': d, dataset: { dir: d } }, ARROWS[d])));
      root.append(pad);

      let snake = [{ x: 6, y: 10 }, { x: 5, y: 10 }, { x: 4, y: 10 }];
      let dir = 'right';
      let queue = [];
      let food = null, bonus = null;
      let score = 0, step = 0.14, acc = 0, time = 0, dead = false;

      function freeCell() {
        const occ = new Set(snake.map((s) => s.x + ',' + s.y));
        if (food) occ.add(food.x + ',' + food.y);
        if (bonus) occ.add(bonus.x + ',' + bonus.y);
        const free = [];
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!occ.has(x + ',' + y)) free.push({ x, y });
        return free.length ? U.pick(free) : null;
      }
      food = freeCell();

      function turn(d) {
        if (!api.active) return;
        const last = queue.length ? queue[queue.length - 1] : dir;
        if (d === last) return;
        if (DIRS[d][0] === -DIRS[last][0] && DIRS[d][1] === -DIRS[last][1]) return; // no 180° turns
        if (queue.length < 2) queue.push(d);
      }

      api.on(window, 'keydown', (e) => {
        const d = KEYS[e.code];
        if (d) { e.preventDefault(); turn(d); }
      });
      U.$$('.dpad-btn', pad).forEach((b) => api.on(b, 'pointerdown', (e) => { e.preventDefault(); turn(b.dataset.dir); }));
      api.swipe(canvas, turn, 18);

      function tick() {
        if (queue.length) dir = queue.shift();
        const [dx, dy] = DIRS[dir];
        const head = { x: snake[0].x + dx, y: snake[0].y + dy };
        if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS) return die();
        const eatFood = food && head.x === food.x && head.y === food.y;
        const eatBonus = bonus && head.x === bonus.x && head.y === bonus.y;
        const grow = eatFood || eatBonus;
        const body = grow ? snake : snake.slice(0, -1); // the tail moves away unless we grow
        if (body.some((s) => s.x === head.x && s.y === head.y)) return die();
        snake.unshift(head);
        if (eatFood) {
          score += 1;
          api.sfx('collect');
          food = freeCell();
          step = Math.max(0.06, step - 0.004);
          if (!bonus && score % 5 === 0) { const c = freeCell(); if (c) bonus = Object.assign(c, { t: 6 }); }
        } else if (eatBonus) {
          score += 3;
          api.sfx('bonus');
          bonus = null;
        } else {
          snake.pop();
        }
        api.setScore(score);
        api.hud('len', 'Length', snake.length);
        if (!food) { // filled the whole board!
          dead = true;
          draw();
          api.end({ score, won: true, title: 'Perfect board!', stats: { length: snake.length }, details: [['Length', snake.length]] });
        }
      }

      function die() {
        dead = true;
        api.sfx('hit');
        draw();
        api.end({
          score, title: 'Crashed!', icon: '🐍',
          message: score >= 10 ? 'Great run! Can you go even longer?' : 'Tip: plan your turns early — the snake keeps getting faster.',
          stats: { length: snake.length }, details: [['Length', snake.length], ['Food eaten', score]], sound: 'defeat'
        });
      }

      function draw() {
        ctx.fillStyle = '#0c1024';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#10162f';
        for (let y = 0; y < ROWS; y++) for (let x = (y % 2); x < COLS; x += 2) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);

        if (food) {
          const p = 1 + Math.sin(time * 6) * 0.08;
          const cx = food.x * CELL + CELL / 2, cy = food.y * CELL + CELL / 2;
          ctx.fillStyle = 'rgba(255,61,242,.18)';
          ctx.beginPath(); ctx.arc(cx, cy, CELL * 0.6 * p, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff3df2';
          ctx.beginPath(); ctx.arc(cx, cy, CELL * 0.32 * p, 0, Math.PI * 2); ctx.fill();
        }
        if (bonus) {
          const cx = bonus.x * CELL + CELL / 2, cy = bonus.y * CELL + CELL / 2;
          ctx.globalAlpha = bonus.t < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(time * 10)) : 1;
          star(cx, cy, CELL * 0.48, CELL * 0.2, '#ffd23d');
          ctx.globalAlpha = 1;
        }
        const n = snake.length;
        snake.forEach((s, i) => {
          const t = i / Math.max(1, n - 1);
          ctx.fillStyle = dead && i === 0 ? '#ff4d6d' : `hsl(${95 - t * 40}, 95%, ${62 - t * 22}%)`;
          const pad = i === 0 ? 1 : 2;
          U.rr(ctx, s.x * CELL + pad, s.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, i === 0 ? 8 : 6);
          ctx.fill();
        });
        // eyes
        const h = snake[0];
        const [dx, dy] = DIRS[dir];
        const cx = h.x * CELL + CELL / 2, cy = h.y * CELL + CELL / 2;
        ctx.fillStyle = '#0c1024';
        [-1, 1].forEach((side) => {
          const ex = cx + dx * 4 + dy * side * 5, ey = cy + dy * 4 + dx * side * 5;
          ctx.beginPath(); ctx.arc(ex, ey, 2.6, 0, Math.PI * 2); ctx.fill();
        });
      }

      function star(cx, cy, r1, r2, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + (i * Math.PI) / 5;
          ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      }

      api.setScore(0);
      api.hud('len', 'Length', snake.length);
      draw();
      api.loop((dt) => {
        time += dt;
        acc += dt;
        if (bonus) { bonus.t -= dt; if (bonus.t <= 0) bonus = null; }
        while (acc >= step && !dead) { acc -= step; tick(); }
        if (!dead) draw();
      });
      return {};
    }
  });
})();
