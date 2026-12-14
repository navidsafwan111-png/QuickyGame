/* PLAYLOOP — Tic Tac Toe vs computer */
(function () {
  'use strict';
  const U = PL.util;
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const REWARD = { win: { easy: 10, medium: 20, hard: 40 }, draw: { easy: 5, medium: 8, hard: 20 }, loss: { easy: 5, medium: 5, hard: 6 } };

  function winner(b) {
    for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { who: b[l[0]], line: l };
    return b.every(Boolean) ? { who: 'draw', line: [] } : null;
  }
  const empties = (b) => b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);

  function minimax(b, player, depth) {
    const w = winner(b);
    if (w) return { score: w.who === 'O' ? 10 - depth : w.who === 'X' ? depth - 10 : 0 };
    let best = { score: player === 'O' ? -Infinity : Infinity, move: -1 };
    for (const i of empties(b)) {
      b[i] = player;
      const s = minimax(b, player === 'O' ? 'X' : 'O', depth + 1).score;
      b[i] = null;
      if (player === 'O' ? s > best.score : s < best.score) best = { score: s, move: i };
    }
    return best;
  }
  function findLineMove(b, who) {
    for (const l of LINES) {
      const vals = l.map((i) => b[i]);
      if (vals.filter((v) => v === who).length === 2 && vals.includes(null)) return l[vals.indexOf(null)];
    }
    return -1;
  }
  function aiMove(b, diff) {
    const free = empties(b);
    if (diff === 'easy') {
      const win = findLineMove(b, 'O');
      return win >= 0 && Math.random() < 0.5 ? win : U.pick(free);
    }
    if (diff === 'medium') {
      const win = findLineMove(b, 'O');
      if (win >= 0) return win;
      const block = findLineMove(b, 'X');
      if (block >= 0 && Math.random() < 0.85) return block;
      if (!b[4] && Math.random() < 0.6) return 4;
      return U.pick(free);
    }
    if (free.length === 9) return U.pick([0, 2, 4, 6, 8]);
    return minimax(b.slice(), 'O', 0).move;
  }

  PL.registerGame({
    id: 'tic-tac-toe',
    title: 'Tic Tac Toe',
    icon: '⭕',
    category: 'strategy',
    colors: ['#ff4d6d', '#ffd23d'],
    popularity: 78,
    tagline: 'Outsmart the computer — three in a row.',
    description: 'Classic noughts and crosses against a computer opponent. You are ✕. Get three in a row to win. Who starts alternates each game.',
    instructions: [
      'Tap an empty square to place your ✕.',
      'Line up three in a row — across, down or diagonally.',
      'Easy makes mistakes, Medium plays smart, Hard never loses.',
      'Your record is your best unbeaten streak (wins + draws) per difficulty.'
    ],
    controls: { keyboard: 'Number keys 1–9 (numpad layout)', touch: 'Tap a square' },
    options: [{ id: 'difficulty', label: 'Difficulty', default: 'medium', choices: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] }],
    scoreLabel: 'Streak',
    pausable: false,
    countdown: false,
    reward: (r) => (REWARD[r.stats.outcome] || REWARD.loss)[r.stats.difficulty] || 5,

    create(api, opts) {
      const diff = opts.difficulty || 'medium';
      const data = api.data.get({});
      const rec = (data[diff] = Object.assign({ w: 0, l: 0, d: 0, streak: 0, aiStarts: false }, data[diff]));

      const status = U.el('div', { class: 'ttt-status' });
      const cells = [...Array(9)].map((_, i) => U.el('button', { type: 'button', class: 'ttt-cell', 'aria-label': 'Square ' + (i + 1) }));
      const board = U.el('div', { class: 'ttt-board' }, cells);
      const root = U.el('div', { class: 'ttt' }, status, board);
      api.stage.append(root);

      const b = Array(9).fill(null);
      let turn = rec.aiStarts ? 'O' : 'X', over = false;

      function tally() {
        api.setScore(rec.streak);
        api.hud('w', 'Wins', rec.w);
        api.hud('l', 'Losses', rec.l);
        api.hud('d', 'Draws', rec.d);
      }
      function setStatus(t, cls = '') { status.textContent = t; status.className = 'ttt-status ' + cls; }

      function place(i, who) {
        b[i] = who;
        cells[i].textContent = who === 'X' ? '✕' : '◯';
        cells[i].classList.add(who === 'X' ? 'x' : 'o', 'placed');
        cells[i].setAttribute('aria-label', 'Square ' + (i + 1) + ': ' + (who === 'X' ? 'your mark' : 'computer'));
        api.sfx(who === 'X' ? 'pop' : 'flip');
        const w = winner(b);
        if (w) return finish(w);
        turn = who === 'X' ? 'O' : 'X';
        if (turn === 'O') { setStatus('Computer is thinking…', 'thinking'); api.setTimeout(aiTurn, 420); }
        else setStatus('Your turn — you are ✕', 'yours');
        return null;
      }
      function aiTurn() {
        if (over) return;
        place(aiMove(b, diff), 'O');
      }

      function finish(w) {
        over = true;
        board.classList.add('over');
        w.line.forEach((i) => cells[i].classList.add('win'));
        const outcome = w.who === 'X' ? 'win' : w.who === 'O' ? 'loss' : 'draw';
        if (outcome === 'win') rec.w++; else if (outcome === 'loss') rec.l++; else rec.d++;
        rec.streak = outcome === 'loss' ? 0 : rec.streak + 1;
        rec.aiStarts = !rec.aiStarts;
        api.data.set(data);
        tally();
        setStatus(outcome === 'win' ? 'You win! 🎉' : outcome === 'loss' ? 'The computer wins.' : "It's a draw.", outcome);
        api.end({
          score: rec.streak, won: outcome === 'win', delay: 1000,
          title: outcome === 'win' ? 'You win!' : outcome === 'loss' ? 'Computer wins' : "It's a draw",
          icon: outcome === 'win' ? '🏆' : outcome === 'loss' ? '🤖' : '🤝',
          sound: outcome === 'draw' ? 'collect' : undefined,
          message: outcome === 'loss' ? 'Your unbeaten streak resets. Try again!' : `Unbeaten streak on ${diff}: ${rec.streak}`,
          stats: { outcome, difficulty: diff },
          details: [['Difficulty', diff[0].toUpperCase() + diff.slice(1)], ['Record (W/L/D)', `${rec.w} / ${rec.l} / ${rec.d}`]]
        });
      }

      function playerMove(i) {
        if (!api.active || over || turn !== 'X' || b[i]) return;
        place(i, 'X');
      }
      cells.forEach((c, i) => api.on(c, 'click', () => playerMove(i)));
      const KEYMAP = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
      api.on(window, 'keydown', (e) => { if (KEYMAP[e.key] !== undefined) { e.preventDefault(); playerMove(KEYMAP[e.key]); } });

      tally();
      return {
        start() {
          if (turn === 'O') { setStatus('Computer starts this time…', 'thinking'); api.setTimeout(aiTurn, 600); }
          else setStatus('Your turn — you are ✕', 'yours');
        }
      };
    }
  });
})();
