/* PLAYLOOP — Sky Dodge (endless survival) */
(function () {
  'use strict';
  const U = PL.util;
  const W = 480, H = 640;
  const PR = 14; // player radius

  PL.registerGame({
    id: 'sky-dodge',
    title: 'Sky Dodge',
    icon: '🚀',
    category: 'arcade',
    colors: ['#3da5ff', '#8b5cff'],
    popularity: 87,
    tagline: 'Weave through a meteor storm.',
    description: 'Pilot your ship through an endless meteor shower. The longer you survive, the more you score — and the wilder it gets.',
    instructions: [
      'Dodge the falling meteors — one hit ends the run.',
      'You score 10 points per second survived.',
      'Grab glowing stars for +25 bonus points.',
      'Meteors fall faster and more often over time.'
    ],
    controls: { keyboard: 'Arrow keys / WASD to fly · P to pause', touch: 'Touch and drag anywhere to steer' },
    pausable: true,
    countdown: true,
    reward: (r) => 10 + (r.stats.seconds || 0) * 1.2,

    create(api) {
      const root = U.el('div', { class: 'sd' });
      api.stage.append(root);
      const { canvas, ctx, toLocal } = api.canvas(W, H, root);

      const ship = { x: W / 2, y: H - 90, tx: null, ty: null };
      const keys = { up: false, down: false, left: false, right: false };
      let rocks = [], stars = [], parts = [], bg = [];
      let t = 0, spawnAcc = 0.6, starAcc = 3, bonus = 0, starsGot = 0, dead = false, deadT = 0, finished = false, flame = 0;
      for (let i = 0; i < 60; i++) bg.push({ x: Math.random() * W, y: Math.random() * H, s: U.rand(0.3, 1.6) });

      const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
      api.on(window, 'keydown', (e) => { const k = KEYS[e.code]; if (k) { e.preventDefault(); keys[k] = true; ship.tx = null; } });
      api.on(window, 'keyup', (e) => { const k = KEYS[e.code]; if (k) keys[k] = false; });
      let dragging = false, dragOffset = 0;
      api.on(canvas, 'pointerdown', (e) => {
        e.preventDefault();
        dragging = true;
        dragOffset = e.pointerType === 'touch' ? 60 : 0; // keep the ship visible above the finger
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        const p = toLocal(e); ship.tx = p.x; ship.ty = p.y - dragOffset;
      });
      api.on(canvas, 'pointermove', (e) => {
        if (!dragging && e.pointerType !== 'mouse') return;
        if (!dragging && e.buttons === 0 && e.pointerType === 'mouse') { const p = toLocal(e); ship.tx = p.x; ship.ty = p.y; return; }
        const p = toLocal(e); ship.tx = p.x; ship.ty = p.y - dragOffset;
      });
      const up = () => { dragging = false; };
      api.on(canvas, 'pointerup', up);
      api.on(canvas, 'pointercancel', up);

      function spawnRock() {
        const r = U.rand(12, 22 + Math.min(14, t * 0.3));
        const sp = Math.min(560, 150 + t * 5 + U.rand(0, 90));
        rocks.push({ x: U.rand(r, W - r), y: -r - 10, r, vy: sp, vx: U.rand(-30, 30) * Math.min(1, t / 30), rot: U.rand(0, 6), vr: U.rand(-2, 2), seed: Math.random() });
      }

      function explode() {
        dead = true;
        api.sfx('explode');
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2, s = U.rand(60, 320);
          parts.push({ x: ship.x, y: ship.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: U.rand(0.4, 0.9), c: U.pick(['#ffd23d', '#ff8a3d', '#ff4d6d', '#fff']) });
        }
      }

      function update(dt) {
        if (!dead) t += dt;
        bg.forEach((s) => { s.y += s.s * (40 + t) * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } });
        if (!dead) {
          const sp = 330;
          const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
          if (kx || ky) { ship.x += kx * sp * dt; ship.y += ky * sp * dt; }
          else if (ship.tx != null) {
            const dx = ship.tx - ship.x, dy = ship.ty - ship.y, d = Math.hypot(dx, dy), max = 720 * dt;
            if (d > 0.5) { const k = Math.min(1, max / d); ship.x += dx * k; ship.y += dy * k; }
          }
          ship.x = U.clamp(ship.x, PR, W - PR);
          ship.y = U.clamp(ship.y, H * 0.3, H - PR - 4);

          spawnAcc -= dt;
          if (spawnAcc <= 0) { spawnRock(); spawnAcc = Math.max(0.16, 0.85 - t * 0.014) * U.rand(0.7, 1.2); }
          starAcc -= dt;
          if (starAcc <= 0) { stars.push({ x: U.rand(20, W - 20), y: -20, vy: 170 }); starAcc = U.rand(3, 5.5); }
        }
        rocks.forEach((r) => { r.y += r.vy * dt; r.x += r.vx * dt; r.rot += r.vr * dt; });
        rocks = rocks.filter((r) => r.y < H + 40 && r.x > -40 && r.x < W + 40);
        stars.forEach((s) => (s.y += s.vy * dt));
        stars = stars.filter((s) => s.y < H + 30 && !s.got);
        parts.forEach((p) => { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98; });
        parts = parts.filter((p) => p.t > 0);

        if (!dead) {
          for (const r of rocks) {
            if (Math.hypot(r.x - ship.x, r.y - ship.y) < r.r * 0.9 + PR * 0.65) { explode(); break; }
          }
          for (const s of stars) {
            if (Math.hypot(s.x - ship.x, s.y - ship.y) < 26) {
              s.got = true; bonus += 25; starsGot++; api.sfx('bonus');
              for (let i = 0; i < 10; i++) parts.push({ x: s.x, y: s.y, vx: U.rand(-120, 120), vy: U.rand(-120, 120), t: 0.4, c: '#ffd23d' });
            }
          }
          api.setScore(score());
          api.hud('time', 'Time', t.toFixed(1) + 's');
        } else {
          deadT += dt;
          if (deadT > 0.9 && !finished) {
            finished = true;
            const secs = Math.round(t * 10) / 10;
            api.end({
              score: score(), title: 'Ship destroyed!', icon: '🚀', delay: 150,
              message: secs >= 30 ? 'Outstanding flying!' : 'Tip: stay low and keep moving sideways.',
              stats: { seconds: secs, stars: starsGot }, details: [['Survived', secs + 's'], ['Stars collected', starsGot]]
            });
          }
        }
      }
      const score = () => Math.floor(t * 10) + bonus;

      function drawRock(r) {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.fillStyle = '#6b5a8f';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2, k = 0.8 + ((Math.sin(r.seed * 50 + i * 2.1) + 1) / 2) * 0.25;
          ctx.lineTo(Math.cos(a) * r.r * k, Math.sin(a) * r.r * k);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#4a3d66';
        ctx.beginPath(); ctx.arc(r.r * 0.25, -r.r * 0.2, r.r * 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(-r.r * 0.3, r.r * 0.3, r.r * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      function draw() {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#070a1c');
        g.addColorStop(1, '#1a1240');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff';
        bg.forEach((s) => { ctx.globalAlpha = 0.25 + s.s * 0.35; ctx.fillRect(s.x, s.y, s.s * 1.6, s.s * 1.6); });
        ctx.globalAlpha = 1;

        stars.forEach((s) => {
          ctx.fillStyle = 'rgba(255,210,61,.2)';
          ctx.beginPath(); ctx.arc(s.x, s.y, 16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffd23d';
          ctx.beginPath();
          for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 10, a = -Math.PI / 2 + (i * Math.PI) / 5 + t * 2; ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); }
          ctx.closePath(); ctx.fill();
        });
        rocks.forEach(drawRock);

        if (!dead) {
          flame += 0.4;
          const x = ship.x, y = ship.y;
          ctx.fillStyle = Math.sin(flame) > 0 ? '#ff8a3d' : '#ffd23d';
          ctx.beginPath(); ctx.moveTo(x - 6, y + 12); ctx.lineTo(x + 6, y + 12); ctx.lineTo(x, y + 22 + Math.sin(flame * 3) * 4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#22e1ff';
          ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x + 15, y + 12); ctx.lineTo(x, y + 6); ctx.lineTo(x - 15, y + 12); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#e6fbff';
          ctx.beginPath(); ctx.arc(x, y - 3, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        parts.forEach((p) => { ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); });
        ctx.globalAlpha = 1;
      }

      api.setScore(0);
      api.hud('time', 'Time', '0.0s');
      draw();
      api.loop((dt) => { update(dt); if (!finished) draw(); });
      return { onPause() { keys.up = keys.down = keys.left = keys.right = false; dragging = false; } };
    }
  });
})();
