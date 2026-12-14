/* PLAYLOOP — Brick Breaker */
(function () {
  'use strict';
  const U = PL.util;
  const W = 480, H = 640;
  const COLS = 8, MARGIN = 16, GAP = 6, TOP = 70, BH = 20;
  const BW = (W - MARGIN * 2 - GAP * (COLS - 1)) / COLS;
  const PADDLE_Y = H - 46, PADDLE_H = 14, BALL_R = 7;
  const LEVELS = [
    ['11111111', '11111111', '22222222', '11111111'],
    ['..2222..', '.211112.', '21111112', '21122112', '.211112.', '..2222..'],
    ['33333333', '2......2', '2.1111.2', '2.1331.2', '2.1111.2', '22222222'],
    ['1.1.1.1.', '.2.2.2.2', '3.3.3.3.', '.2.2.2.2', '1.1.1.1.', '22222222'],
    ['33333333', '32222223', '32111123', '32111123', '32222223', '33333333']
  ];
  const HP_COLORS = { 1: ['#22e1ff', '#0ea5c6'], 2: ['#ff3df2', '#b5179e'], 3: ['#ff8a3d', '#d9480f'] };
  const POWERS = [
    { type: 'wide', label: 'W', color: '#a6ff3d', weight: 35 },
    { type: 'multi', label: 'M', color: '#22e1ff', weight: 30 },
    { type: 'slow', label: 'S', color: '#ffd23d', weight: 25 },
    { type: 'life', label: '+', color: '#ff4d6d', weight: 10 }
  ];

  PL.registerGame({
    id: 'brick-breaker',
    title: 'Brick Breaker',
    icon: '🧱',
    category: 'arcade',
    colors: ['#ff8a3d', '#ff3df2'],
    popularity: 92,
    tagline: 'Bounce, smash, and clear 5 levels.',
    description: 'Keep the ball in play with your paddle and destroy every brick. Clear all 5 levels to win!',
    instructions: [
      'Move the paddle to bounce the ball into bricks.',
      'Brighter/orange bricks need more hits.',
      'Catch capsules: W = wide paddle, M = multi-ball, S = slow ball, + = extra life.',
      'You have 3 lives. Where the ball hits the paddle changes its angle.'
    ],
    controls: { keyboard: '← → / A D to move · Space to launch · P to pause', touch: 'Drag to move · tap to launch' },
    pausable: true,
    countdown: true,
    reward: (r) => 10 + r.score / 30,

    create(api) {
      const root = U.el('div', { class: 'bb' });
      api.stage.append(root);
      const { canvas, ctx, toLocal } = api.canvas(W, H, root);

      let level = 1, lives = 3, score = 0, bricks = [], balls = [], caps = [], parts = [];
      let paddle = { x: W / 2, w: 92, target: null };
      let wideT = 0, slowT = 0, banner = 1.6, time = 0, over = false;
      const keys = { left: false, right: false };

      function loadLevel(n) {
        const layout = LEVELS[(n - 1) % LEVELS.length];
        bricks = [];
        layout.forEach((row, r) => [...row].forEach((ch, c) => {
          const hp = parseInt(ch, 10);
          if (hp) bricks.push({ x: MARGIN + c * (BW + GAP), y: TOP + r * (BH + GAP), w: BW, h: BH, hp, max: hp });
        }));
        caps = [];
        resetBall();
        banner = 1.6;
      }
      const baseSpeed = () => 320 + level * 22;
      function resetBall() {
        balls = [{ x: paddle.x, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, stuck: true }];
        wideT = 0; slowT = 0;
      }
      function launch() {
        if (!api.active) return;
        balls.forEach((b) => {
          if (!b.stuck) return;
          b.stuck = false;
          const a = U.rand(-0.35, 0.35);
          const sp = baseSpeed();
          b.vx = Math.sin(a) * sp;
          b.vy = -Math.cos(a) * sp;
          api.sfx('bounce');
        });
      }

      // Input
      api.on(window, 'keydown', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = true; paddle.target = null; }
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = true; paddle.target = null; }
        else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); launch(); }
      });
      api.on(window, 'keyup', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
      });
      api.on(canvas, 'pointermove', (e) => { paddle.target = toLocal(e).x; });
      api.on(canvas, 'pointerdown', (e) => { e.preventDefault(); paddle.target = toLocal(e).x; launch(); });

      function spawnCap(x, y) {
        if (Math.random() > 0.15) return;
        let r = Math.random() * 100;
        const p = POWERS.find((pw) => (r -= pw.weight) < 0) || POWERS[0];
        caps.push({ x, y, vy: 130, ...p });
      }
      function applyPower(p) {
        api.sfx('powerup');
        if (p.type === 'wide') wideT = 12;
        else if (p.type === 'slow') slowT = 8;
        else if (p.type === 'life') lives = Math.min(5, lives + 1);
        else if (p.type === 'multi') {
          const add = [];
          balls.filter((b) => !b.stuck).forEach((b) => {
            [-0.4, 0.4].forEach((da) => {
              if (balls.length + add.length >= 6) return;
              const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vx, -b.vy) + da;
              add.push({ x: b.x, y: b.y, vx: Math.sin(a) * sp, vy: -Math.abs(Math.cos(a) * sp), stuck: false });
            });
          });
          balls.push(...add);
        }
      }
      function burst(x, y, color) {
        for (let i = 0; i < 8; i++) parts.push({ x, y, vx: U.rand(-140, 140), vy: U.rand(-160, 60), t: 0.5, color });
        if (parts.length > 120) parts.splice(0, parts.length - 120);
      }

      function stepBall(b, dt) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); api.sfx('bounce'); }
        else if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx); api.sfx('bounce'); }
        if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy); api.sfx('bounce'); }
        // paddle
        const pw = paddle.w;
        if (b.vy > 0 && b.y + BALL_R >= PADDLE_Y && b.y - BALL_R <= PADDLE_Y + PADDLE_H && b.x >= paddle.x - pw / 2 - BALL_R && b.x <= paddle.x + pw / 2 + BALL_R) {
          const rel = U.clamp((b.x - paddle.x) / (pw / 2), -1, 1);
          const a = rel * 1.05; // up to ~60°
          const sp = Math.min(560, Math.hypot(b.vx, b.vy) + 4);
          b.vx = Math.sin(a) * sp;
          b.vy = -Math.cos(a) * sp;
          b.y = PADDLE_Y - BALL_R;
          api.sfx('bounce');
        }
        // bricks (one collision per sub-step)
        for (const br of bricks) {
          if (br.hp <= 0) continue;
          const cx = U.clamp(b.x, br.x, br.x + br.w), cy = U.clamp(b.y, br.y, br.y + br.h);
          const dx = b.x - cx, dy = b.y - cy;
          if (dx * dx + dy * dy > BALL_R * BALL_R) continue;
          const prevX = b.x - b.vx * dt, prevY = b.y - b.vy * dt;
          const wasOutX = prevX < br.x || prevX > br.x + br.w;
          const wasOutY = prevY < br.y || prevY > br.y + br.h;
          if (wasOutX && !wasOutY) { b.vx = -b.vx; b.x = b.vx > 0 ? br.x + br.w + BALL_R : br.x - BALL_R; }
          else { b.vy = -b.vy; b.y = b.vy > 0 ? br.y + br.h + BALL_R : br.y - BALL_R; }
          br.hp--;
          score += 10;
          if (br.hp <= 0) {
            score += br.max * 5;
            burst(br.x + br.w / 2, br.y + br.h / 2, HP_COLORS[br.max][0]);
            spawnCap(br.x + br.w / 2, br.y + br.h / 2);
            api.sfx('brick');
          } else api.sfx('bounce');
          api.setScore(score);
          break;
        }
        // keep the angle from going too flat
        const sp = Math.hypot(b.vx, b.vy);
        if (Math.abs(b.vy) < sp * 0.28) { b.vy = Math.sign(b.vy || -1) * sp * 0.28; b.vx = Math.sign(b.vx) * Math.sqrt(sp * sp - b.vy * b.vy); }
      }

      function update(dt) {
        time += dt;
        if (banner > 0) banner -= dt;
        if (wideT > 0) wideT -= dt;
        if (slowT > 0) slowT -= dt;
        paddle.w = U.lerp(paddle.w, wideT > 0 ? 140 : 92, Math.min(1, dt * 10));
        // paddle movement
        const kdir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        if (kdir) paddle.x += kdir * 560 * dt;
        else if (paddle.target != null) paddle.x += (paddle.target - paddle.x) * Math.min(1, dt * 18);
        paddle.x = U.clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);

        const speedMul = slowT > 0 ? 0.65 : 1;
        balls.forEach((b) => {
          if (b.stuck) { b.x = paddle.x; b.y = PADDLE_Y - BALL_R - 1; return; }
          const dist = Math.hypot(b.vx, b.vy) * dt * speedMul;
          const steps = Math.max(1, Math.ceil(dist / 4));
          for (let i = 0; i < steps; i++) stepBall(b, (dt * speedMul) / steps);
        });
        balls = balls.filter((b) => b.y < H + 20);
        if (!balls.length) {
          lives--;
          api.sfx('hit');
          if (lives <= 0) return gameOver();
          resetBall();
        }
        caps.forEach((c) => {
          c.y += c.vy * dt;
          if (c.y >= PADDLE_Y - 8 && c.y <= PADDLE_Y + PADDLE_H + 8 && Math.abs(c.x - paddle.x) <= paddle.w / 2 + 14) { c.taken = true; applyPower(c); }
        });
        caps = caps.filter((c) => !c.taken && c.y < H + 20);
        parts.forEach((p) => { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; });
        parts = parts.filter((p) => p.t > 0);

        if (!bricks.some((br) => br.hp > 0)) {
          score += 100 * level;
          api.setScore(score);
          if (level >= LEVELS.length) return victory();
          level++;
          api.sfx('levelup');
          loadLevel(level);
        }
        api.hud('lives', 'Lives', '♥'.repeat(Math.max(0, lives)));
        api.hud('level', 'Level', level + '/' + LEVELS.length);
      }

      function gameOver() {
        over = true;
        draw();
        api.end({ score, title: 'Out of lives', icon: '🧱', message: 'Aim with the paddle edges to steer the ball.', stats: { level, cleared: level - 1 }, details: [['Level reached', level], ['Levels cleared', level - 1]] });
      }
      function victory() {
        over = true;
        draw();
        api.end({ score, won: true, title: 'All levels cleared!', icon: '🏆', stats: { level: LEVELS.length, cleared: LEVELS.length }, details: [['Levels cleared', LEVELS.length], ['Lives left', lives]] });
      }

      function draw() {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#120c2c');
        g.addColorStop(1, '#0a0f24');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,.04)';
        ctx.lineWidth = 1;
        for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }

        bricks.forEach((br) => {
          if (br.hp <= 0) return;
          const [c1, c2] = HP_COLORS[br.hp];
          const bg = ctx.createLinearGradient(0, br.y, 0, br.y + br.h);
          bg.addColorStop(0, c1);
          bg.addColorStop(1, c2);
          ctx.fillStyle = bg;
          U.rr(ctx, br.x, br.y, br.w, br.h, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.25)';
          ctx.fillRect(br.x + 4, br.y + 3, br.w - 8, 3);
        });
        caps.forEach((c) => {
          ctx.fillStyle = c.color;
          U.rr(ctx, c.x - 14, c.y - 8, 28, 16, 8);
          ctx.fill();
          ctx.fillStyle = '#0a0c18';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(c.label, c.x, c.y + 1);
        });
        parts.forEach((p) => { ctx.globalAlpha = Math.max(0, p.t * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); });
        ctx.globalAlpha = 1;
        // paddle
        const pg = ctx.createLinearGradient(paddle.x - paddle.w / 2, 0, paddle.x + paddle.w / 2, 0);
        pg.addColorStop(0, '#22e1ff');
        pg.addColorStop(1, wideT > 0 ? '#a6ff3d' : '#8b5cff');
        ctx.fillStyle = pg;
        U.rr(ctx, paddle.x - paddle.w / 2, PADDLE_Y, paddle.w, PADDLE_H, 7);
        ctx.fill();
        // balls
        balls.forEach((b) => {
          ctx.fillStyle = slowT > 0 ? '#ffd23d' : '#ffffff';
          ctx.beginPath();
          ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (banner > 0) {
          ctx.globalAlpha = Math.min(1, banner);
          ctx.fillStyle = '#fff';
          ctx.font = '900 34px system-ui, sans-serif';
          ctx.fillText('LEVEL ' + level, W / 2, H / 2 + 40);
          ctx.globalAlpha = 1;
        }
        if (balls.some((b) => b.stuck) && !over) {
          ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + 0.35 * Math.sin(time * 5)) + ')';
          ctx.font = '600 16px system-ui, sans-serif';
          ctx.fillText(api.isTouch ? 'Tap to launch' : 'Click or press Space to launch', W / 2, PADDLE_Y - 60);
        }
      }

      loadLevel(1);
      api.setScore(0);
      api.hud('lives', 'Lives', '♥♥♥');
      api.hud('level', 'Level', '1/' + LEVELS.length);
      draw();
      api.loop((dt) => {
        if (over) return;
        update(dt);
        if (!over) draw();
      });
      return { onPause() { keys.left = keys.right = false; } };
    }
  });
})();
