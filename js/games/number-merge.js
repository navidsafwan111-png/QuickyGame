/* PLAYLOOP — Number Merge (a 2048-style sliding puzzle with an original look) */
(function () {
  'use strict';
  const U = PL.util;
  const N = 4;
  const GOAL = 2048;
  const MAX_UNDOS = 3;
  const VEC = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
  const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

  PL.registerGame({
    id: 'number-merge',
    title: 'Number Merge',
    icon: '🔢',
    category: 'puzzle',
    colors: ['#8b5cff', '#22e1ff'],
    popularity: 88,
    tagline: 'Slide, merge, and chase the 2048 tile.',
    description: 'Slide all tiles at once. Two equal tiles that collide merge into one. Reach the 2048 tile to win!',
    instructions: [
      'Swipe or use arrow keys to slide every tile.',
      'Matching numbers merge and add to your score.',
      'A new 2 or 4 appears after every move.',
      'You get 3 undos per game. The game ends when no moves are left.'
    ],
    controls: { keyboard: 'Arrow keys / WASD · U to undo', touch: 'Swipe on the board' },
    pausable: false,
    countdown: false,
    reward: (r) => 8 + Math.log2(Math.max(2, r.stats.maxTile || 2)) * 3 + r.score / 150,

    create(api) {
      const root = U.el('div', { class: 'nm' });
      const board = U.el('div', { class: 'nm-board' });
      const tilesLayer = U.el('div', { class: 'nm-tiles' });
      for (let i = 0; i < N * N; i++) board.append(U.el('div', { class: 'nm-cell' }));
      board.append(tilesLayer);
      const undoBtn = U.el('button', { type: 'button', class: 'btn btn-ghost btn-sm nm-undo' });
      root.append(board, U.el('div', { class: 'nm-bar' }, undoBtn, U.el('span', { class: 'muted small' }, 'Goal: make ' + GOAL)));
      api.stage.append(root);

      let grid = [...Array(N)].map(() => Array(N).fill(null));
      let score = 0, maxTile = 2, undos = MAX_UNDOS, moves = 0, nextId = 1, over = false;
      const history = [];
      const els = new Map();

      function addRandom() {
        const empty = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) empty.push([r, c]);
        if (!empty.length) return;
        const [r, c] = U.pick(empty);
        grid[r][c] = { id: nextId++, v: Math.random() < 0.9 ? 2 : 4, r, c, fresh: true };
      }

      function tileEl(t) {
        const e = U.el('div', { class: 'nm-tile' }, U.el('div', { class: 'nm-tile-in' }));
        tilesLayer.append(e);
        els.set(t.id, e);
        return e;
      }
      function paint(e, t) {
        e.style.setProperty('--r', t.r);
        e.style.setProperty('--c', t.c);
        const inner = e.firstChild;
        if (inner.textContent !== String(t.v)) inner.textContent = t.v;
        e.className = 'nm-tile v' + Math.min(t.v, 4096) + (t.v >= 1024 ? ' big' : t.v >= 128 ? ' mid' : '') + (t.fresh ? ' fresh' : '') + (t.merged ? ' merged' : '');
        t.fresh = false;
        t.merged = false;
      }

      function render(ghosts = []) {
        const alive = new Set();
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const t = grid[r][c];
          if (!t) continue;
          alive.add(t.id);
          paint(els.get(t.id) || tileEl(t), t);
        }
        const ghostIds = new Set();
        ghosts.forEach((g) => {
          const e = els.get(g.id);
          if (!e) return;
          ghostIds.add(g.id);
          e.style.setProperty('--r', g.r);
          e.style.setProperty('--c', g.c);
          e.style.zIndex = 0;
          api.setTimeout(() => { e.remove(); els.delete(g.id); }, 110);
        });
        for (const [id, e] of els) if (!alive.has(id) && !ghostIds.has(id)) { e.remove(); els.delete(id); }
        api.setScore(score);
        api.hud('tile', 'Max tile', maxTile);
        undoBtn.textContent = `↶ Undo (${undos})`;
        undoBtn.disabled = !undos || !history.length || over;
      }

      function canMove() {
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const t = grid[r][c];
          if (!t) return true;
          if (c + 1 < N && grid[r][c + 1] && grid[r][c + 1].v === t.v) return true;
          if (r + 1 < N && grid[r + 1][c] && grid[r + 1][c].v === t.v) return true;
        }
        return false;
      }

      function move(dir) {
        if (!api.active || over) return;
        const [dr, dc] = VEC[dir];
        const snapshot = { cells: grid.map((row) => row.map((t) => (t ? t.v : 0))), score };
        const rows = [...Array(N).keys()], cols = [...Array(N).keys()];
        if (dr === 1) rows.reverse();
        if (dc === 1) cols.reverse();
        const mergedIds = new Set();
        const ghosts = [];
        let moved = false, gained = 0;

        for (const r of rows) for (const c of cols) {
          const t = grid[r][c];
          if (!t) continue;
          let nr = r, nc = c, mergedInto = null;
          for (;;) {
            const tr = nr + dr, tc = nc + dc;
            if (tr < 0 || tr >= N || tc < 0 || tc >= N) break;
            const o = grid[tr][tc];
            if (!o) { nr = tr; nc = tc; continue; }
            if (o.v === t.v && !mergedIds.has(o.id)) mergedInto = o;
            break;
          }
          if (mergedInto) {
            const nt = { id: nextId++, v: t.v * 2, r: mergedInto.r, c: mergedInto.c, merged: true };
            grid[r][c] = null;
            grid[nt.r][nt.c] = nt;
            mergedIds.add(nt.id);
            ghosts.push({ id: t.id, r: nt.r, c: nt.c }, { id: mergedInto.id, r: nt.r, c: nt.c });
            gained += nt.v;
            maxTile = Math.max(maxTile, nt.v);
            moved = true;
          } else if (nr !== r || nc !== c) {
            grid[r][c] = null;
            grid[nr][nc] = t;
            t.r = nr;
            t.c = nc;
            moved = true;
          }
        }
        if (!moved) return;
        history.push(snapshot);
        if (history.length > MAX_UNDOS) history.shift();
        moves++;
        score += gained;
        addRandom();
        render(ghosts);
        api.sfx(gained ? 'merge' : 'move');

        if (maxTile >= GOAL) {
          over = true;
          render();
          api.end({ score, won: true, title: 'You made ' + GOAL + '!', icon: '🏆', delay: 700, stats: { maxTile, moves }, details: [['Biggest tile', maxTile], ['Moves', moves]] });
        } else if (!canMove()) {
          over = true;
          render();
          api.end({ score, title: 'No moves left', icon: '🧩', delay: 800, message: 'Keep your biggest tile in a corner to build long chains.', stats: { maxTile, moves }, details: [['Biggest tile', maxTile], ['Moves', moves]] });
        }
      }

      function undo() {
        if (!api.active || over || !undos || !history.length) return;
        const snap = history.pop();
        undos--;
        score = snap.score;
        grid = snap.cells.map((row, r) => row.map((v, c) => (v ? { id: nextId++, v, r, c } : null)));
        els.forEach((e) => e.remove());
        els.clear();
        api.sfx('whoosh');
        render();
      }

      api.on(window, 'keydown', (e) => {
        if (KEYS[e.code]) { e.preventDefault(); move(KEYS[e.code]); }
        else if (e.code === 'KeyU' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); undo(); }
      });
      api.swipe(board, move, 22);
      api.on(undoBtn, 'click', undo);

      addRandom();
      addRandom();
      render();
      return {};
    }
  });
})();
