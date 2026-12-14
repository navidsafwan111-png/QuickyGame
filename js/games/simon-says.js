/* PLAYLOOP — Simon Says (color + tone memory) */
(function () {
  'use strict';
  const U = PL.util;
  const PADS = [
    { name: 'green', freq: 415, key: ['Digit1', 'KeyQ', 'Numpad7'] },
    { name: 'red', freq: 310, key: ['Digit2', 'KeyW', 'Numpad9'] },
    { name: 'yellow', freq: 252, key: ['Digit3', 'KeyA', 'Numpad1'] },
    { name: 'blue', freq: 209, key: ['Digit4', 'KeyS', 'Numpad3'] }
  ];

  PL.registerGame({
    id: 'simon-says',
    title: 'Simon Says',
    icon: '🎵',
    category: 'brain',
    colors: ['#3da5ff', '#22e07a'],
    popularity: 75,
    tagline: 'Watch the lights. Repeat the pattern.',
    description: 'Simon plays a sequence of lights and tones. Repeat it exactly. Each round adds one more step!',
    instructions: [
      'Watch and listen to the sequence.',
      'Repeat it by pressing the pads in the same order.',
      'Each success adds one more step and speeds things up.',
      'One wrong pad ends the game.'
    ],
    controls: { keyboard: 'Q W / A S or keys 1–4', touch: 'Tap the colored pads' },
    scoreLabel: 'Rounds',
    pausable: false,
    countdown: false,
    reward: (r) => 8 + r.score * 4,

    create(api) {
      const hub = U.el('div', { class: 'sim-hub' }, U.el('b', {}, '0'), U.el('span', {}, 'Get ready'));
      const pads = PADS.map((p, i) => U.el('button', { type: 'button', class: 'sim-pad sim-' + p.name, 'aria-label': p.name + ' pad', dataset: { i } },
        U.el('span', { class: 'sim-key', 'aria-hidden': 'true' }, ['Q', 'W', 'A', 'S'][i])));
      const board = U.el('div', { class: 'sim-board' }, pads, hub);
      const root = U.el('div', { class: 'sim' }, board);
      api.stage.append(root);

      const seq = [];
      let pos = 0, inputOn = false, score = 0;

      function setHub(n, text) {
        hub.firstChild.textContent = n;
        hub.lastChild.textContent = text;
      }
      function light(i, ms) {
        const pad = pads[i];
        pad.classList.add('lit');
        api.tone(PADS[i].freq, ms / 1000, 'triangle', 0.18);
        api.setTimeout(() => pad.classList.remove('lit'), ms);
      }

      function nextRound() {
        seq.push(U.randInt(0, 3));
        pos = 0;
        inputOn = false;
        board.classList.remove('your-turn');
        setHub(seq.length, 'Watch…');
        const on = Math.max(220, 520 - seq.length * 22);
        const gap = Math.round(on * 0.45);
        seq.forEach((p, k) => api.setTimeout(() => light(p, on), 500 + k * (on + gap)));
        api.setTimeout(() => {
          inputOn = true;
          board.classList.add('your-turn');
          setHub(seq.length, 'Your turn!');
        }, 500 + seq.length * (on + gap));
      }

      function press(i) {
        if (!api.active || !inputOn) return;
        light(i, 220);
        if (i !== seq[pos]) {
          inputOn = false;
          board.classList.remove('your-turn');
          board.classList.add('fail');
          pads[seq[pos]].classList.add('hint');
          setHub('✕', 'Wrong pad!');
          api.end({
            score, title: 'Wrong pad!', icon: '🎵', delay: 1000, sound: 'error',
            message: `The correct pad was ${PADS[seq[pos]].name}. You repeated ${score} sequence${score === 1 ? '' : 's'}.`,
            stats: { rounds: score }, details: [['Sequence length reached', seq.length]]
          });
          return;
        }
        pos++;
        if (pos >= seq.length) {
          inputOn = false;
          board.classList.remove('your-turn');
          score = seq.length;
          api.setScore(score);
          setHub(seq.length, 'Nice!');
          api.setTimeout(() => api.sfx('collect'), 200);
          api.setTimeout(nextRound, 900);
        }
      }

      pads.forEach((p, i) => api.on(p, 'pointerdown', (e) => { e.preventDefault(); press(i); }));
      api.on(window, 'keydown', (e) => {
        if (e.repeat) return;
        const i = PADS.findIndex((p) => p.key.includes(e.code));
        if (i >= 0) { e.preventDefault(); press(i); }
      });
      api.setScore(0);
      return { start() { api.setTimeout(nextRound, 400); } };
    }
  });
})();
