/* PLAYLOOP — game registry + shared game shell.
 *
 * Each game registers a definition with PL.registerGame(def). Nothing runs at load time.
 * When a round starts, the shell calls def.create(api, options) and gives the game a scoped
 * API. All timers, listeners, animation frames and observers created through the API are
 * tracked and released when the round ends, restarts, or the player exits.
 */
(function () {
  'use strict';
  const { util: U, Store, Audio, Progress } = PL;

  /* ---------- registry ---------- */
  const registry = [];
  const byId = {};
  PL.registerGame = (def) => {
    def.colors = def.colors || ['#22e1ff', '#8b5cff'];
    def.formatScore = def.formatScore || ((v) => U.fmtNum(v));
    def.scoreLabel = def.scoreLabel || 'Score';
    registry.push(def);
    byId[def.id] = def;
  };
  PL.games = registry;
  PL.getGame = (id) => byId[id] || null;

  /** Variant key for records (games with options keep separate records per option) */
  PL.variantOf = (def, opts) => (def.options && def.options.length ? def.options.map((o) => opts[o.id]).join('|') : 'default');
  PL.variantLabel = (def, variant) => {
    if (!def.options || variant === 'default') return '';
    const parts = String(variant).split('|');
    return def.options.map((o, i) => { const c = o.choices.find((ch) => String(ch.value) === parts[i]); return c ? c.label : parts[i]; }).join(' · ');
  };

  /* ---------- DOM ---------- */
  const view = U.$('#game-view');
  const stage = U.$('#gv-stage');
  const overlay = U.$('#gv-overlay');
  const hudEl = U.$('#gv-hud');
  const nameEl = U.$('#gv-name');
  const emojiEl = U.$('#gv-emoji');
  const btnPause = U.$('#gv-pause');
  const btnRestart = U.$('#gv-restart');
  const btnExit = U.$('#gv-exit');

  let def = null;
  let round = null;
  let options = {};
  let isOpen = false;
  let overlayMode = '';
  let shellTimers = [];
  let prevTitle = document.title;

  // Keep the stage size available to CSS as --sw / --sh (used by DOM games to fit any screen)
  const stageRO = new ResizeObserver(() => {
    stage.style.setProperty('--sw', stage.clientWidth - 24 + 'px');
    stage.style.setProperty('--sh', stage.clientHeight - 24 + 'px');
  });
  stageRO.observe(stage);

  const later = (fn, ms) => { const id = setTimeout(fn, ms); shellTimers.push(id); return id; };
  const clearShellTimers = () => { shellTimers.forEach(clearTimeout); shellTimers = []; };

  /* ---------- options ---------- */
  function loadOptions(d) {
    const saved = (Store.get('options', {})[d.id]) || {};
    const o = {};
    (d.options || []).forEach((opt) => {
      const valid = opt.choices.some((c) => String(c.value) === String(saved[opt.id]));
      o[opt.id] = valid ? String(saved[opt.id]) : String(opt.default);
    });
    return o;
  }
  function saveOptions() {
    const all = Store.get('options', {});
    all[def.id] = options;
    Store.set('options', all);
  }

  /* ---------- scope (cleanup tracking) ---------- */
  function newScope() {
    return { alive: true, timers: new Set(), frames: new Set(), listeners: [], cleanups: [] };
  }
  function disposeScope(s) {
    if (!s.alive) return;
    s.alive = false;
    s.timers.forEach(clearTimeout);
    s.frames.forEach((h) => cancelAnimationFrame(h.id));
    s.listeners.forEach(([t, e, f, o]) => t.removeEventListener(e, f, o));
    s.cleanups.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    s.timers.clear(); s.frames.clear(); s.listeners = []; s.cleanups = [];
  }

  /* ---------- HUD ---------- */
  function resetHud() {
    hudEl.innerHTML = '';
    hudChip('score', def.scoreLabel, def.lowerIsBetter ? '—' : '0', 'hud-score');
    const best = Progress.getBest(def.id, PL.variantOf(def, options));
    hudChip('best', 'Best', best == null ? '—' : def.formatScore(best), 'hud-best');
  }
  function hudChip(key, label, value, cls = '') {
    let chip = hudEl.querySelector(`[data-key="${key}"]`);
    if (!chip) {
      chip = U.el('div', { class: 'hud-chip ' + cls, dataset: { key } }, U.el('span', { class: 'hud-label' }, label), U.el('b', { class: 'hud-val' }));
      hudEl.append(chip);
    }
    const val = chip.querySelector('.hud-val');
    const s = String(value);
    if (val.textContent !== s) val.textContent = s;
    if (label != null) chip.querySelector('.hud-label').textContent = label;
  }

  /* ---------- the per-round API given to games ---------- */
  function makeApi(r) {
    const s = r.scope;
    const api = {
      stage, def, options: r.options, isTouch: U.isTouch,
      get active() { return s.alive && !r.paused && !r.ended && !r.starting; },
      get paused() { return r.paused; },
      get ended() { return r.ended; },
      setTimeout(fn, ms) {
        const id = setTimeout(() => { s.timers.delete(id); if (s.alive) fn(); }, ms);
        s.timers.add(id);
        return id;
      },
      clearTimeout(id) { clearTimeout(id); s.timers.delete(id); },
      on(target, evt, fn, opts) {
        if (!s.alive) return;
        target.addEventListener(evt, fn, opts);
        s.listeners.push([target, evt, fn, opts]);
      },
      cleanup(fn) { s.cleanups.push(fn); },
      /** rAF loop; fn(dt seconds, now) only runs while the round is active (auto-pauses) */
      loop(fn) {
        const h = { id: 0 };
        let last = performance.now();
        const tick = (now) => {
          if (!s.alive) return;
          const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
          last = now;
          if (api.active) {
            try { fn(dt, now); } catch (e) { console.error(e); }
          }
          if (s.alive) h.id = requestAnimationFrame(tick);
        };
        h.id = requestAnimationFrame(tick);
        s.frames.add(h);
      },
      /** Create a crisp, auto-fitting canvas with logical size w×h */
      canvas(w, h, parent = stage) {
        const wrap = U.el('div', { class: 'cv-wrap' });
        const canvas = U.el('canvas', { class: 'game-canvas', width: w, height: h });
        wrap.append(canvas);
        parent.append(wrap);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const fit = () => {
          const bw = wrap.clientWidth, bh = wrap.clientHeight;
          if (!bw || !bh) return;
          const k = Math.min(bw / w, bh / h);
          canvas.style.width = Math.floor(w * k) + 'px';
          canvas.style.height = Math.floor(h * k) + 'px';
        };
        const ro = new ResizeObserver(fit);
        ro.observe(wrap);
        s.cleanups.push(() => ro.disconnect());
        fit();
        const toLocal = (e) => {
          const b = canvas.getBoundingClientRect();
          return { x: ((e.clientX - b.left) * w) / b.width, y: ((e.clientY - b.top) * h) / b.height };
        };
        return { canvas, ctx, wrap, toLocal, w, h };
      },
      /** Swipe detection; cb('up'|'down'|'left'|'right') */
      swipe(el, cb, threshold = 24) {
        let sx = 0, sy = 0, id = null, fired = false;
        api.on(el, 'pointerdown', (e) => { id = e.pointerId; sx = e.clientX; sy = e.clientY; fired = false; });
        api.on(el, 'pointermove', (e) => {
          if (e.pointerId !== id || fired) return;
          const dx = e.clientX - sx, dy = e.clientY - sy;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
          fired = true;
          cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        });
        const stop = (e) => { if (e.pointerId === id) id = null; };
        api.on(el, 'pointerup', stop);
        api.on(el, 'pointercancel', stop);
      },
      setScore(v) { hudChip('score', def.scoreLabel, typeof v === 'number' ? def.formatScore(v) : v); },
      hud(key, label, value) { hudChip(key, label, value); },
      sfx(name) { Audio.play(name); },
      tone: (...a) => Audio.tone(...a),
      best() { return Progress.getBest(def.id, PL.variantOf(def, r.options)); },
      data: {
        get(fallback) { return Store.get('gamedata:' + def.id, fallback); },
        set(v) { Store.set('gamedata:' + def.id, v); }
      },
      end(result) { finish(r, result || {}); }
    };
    return api;
  }

  /* ---------- lifecycle ---------- */
  function open(id) {
    const d = byId[id];
    if (!d) return false;
    if (isOpen && def === d) return true;
    if (isOpen) teardown();
    def = d;
    isOpen = true;
    options = loadOptions(d);
    prevTitle = document.title;
    document.title = d.title + ' — PLAYLOOP';
    view.style.setProperty('--gc1', d.colors[0]);
    view.style.setProperty('--gc2', d.colors[1]);
    view.dataset.game = d.id;
    emojiEl.textContent = d.icon;
    nameEl.textContent = d.title;
    btnPause.hidden = !d.pausable;
    view.hidden = false;
    document.body.classList.add('game-open');
    resetHud();
    showIntro();
    return true;
  }

  function teardown() {
    clearShellTimers();
    if (round) { disposeScope(round.scope); round = null; }
    stage.innerHTML = '';
    stage.className = 'gv-stage';
    hideOverlay();
  }

  function close() {
    if (!isOpen) return;
    teardown();
    isOpen = false;
    def = null;
    view.hidden = true;
    delete view.dataset.game;
    document.body.classList.remove('game-open');
    document.title = prevTitle && !prevTitle.includes(' — PLAYLOOP') ? prevTitle : 'PLAYLOOP — Mini-Game Arcade';
  }

  function startRound() {
    if (!def) return;
    clearShellTimers();
    if (round) disposeScope(round.scope);
    stage.innerHTML = '';
    stage.className = 'gv-stage stage-' + def.id;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const r = (round = {
      id: U.uid(), scope: newScope(), paused: false, ended: false,
      starting: !!def.countdown, instance: null, options: Object.assign({}, options)
    });
    Progress.markPlayed(def.id);
    resetHud();
    hideOverlay();
    btnRestart.disabled = false;
    btnPause.disabled = !def.pausable;
    btnPause.textContent = '⏸';
    const api = makeApi(r);
    try {
      r.instance = def.create(api, r.options) || {};
    } catch (e) {
      console.error(e);
      U.toast({ icon: '⚠️', title: 'Something went wrong', text: 'This game failed to start.' });
      return;
    }
    if (def.countdown) runCountdown(r);
    else if (r.instance.start) r.instance.start();
  }

  function runCountdown(r) {
    let n = 3;
    overlayMode = 'countdown';
    overlay.hidden = false;
    overlay.className = 'gv-overlay is-countdown';
    const tick = () => {
      if (round !== r) return;
      if (n > 0) {
        overlay.innerHTML = '';
        overlay.append(U.el('div', { class: 'countdown-num', key: n }, String(n)));
        Audio.play('countdown');
        n--;
        later(tick, 650);
      } else {
        overlay.innerHTML = '';
        overlay.append(U.el('div', { class: 'countdown-num go' }, 'GO!'));
        Audio.play('go');
        r.starting = false;
        if (r.instance.start) r.instance.start();
        later(() => { if (round === r && overlayMode === 'countdown') hideOverlay(); }, 450);
      }
    };
    tick();
  }

  function pause() {
    const r = round;
    if (!r || r.ended || r.paused || r.starting || !def.pausable) return;
    r.paused = true;
    btnPause.textContent = '▶';
    btnPause.setAttribute('aria-label', 'Resume');
    if (r.instance.onPause) r.instance.onPause();
    showPaused();
  }
  function resume() {
    const r = round;
    if (!r || !r.paused) return;
    hideOverlay();
    r.paused = false;
    btnPause.textContent = '⏸';
    btnPause.setAttribute('aria-label', 'Pause');
    if (r.instance.onResume) r.instance.onResume();
  }

  function finish(r, result) {
    if (r.ended || round !== r) return;
    r.ended = true;
    disposeScope(r.scope); // stop loops, timers and input for this round
    btnPause.disabled = true;
    result.variant = PL.variantOf(def, r.options);
    result.stats = result.stats || {};
    if (result.completed === undefined) result.completed = true;
    const outcome = Progress.recordResult(def, result, r.id);
    Audio.play(result.sound || (result.won ? 'victory' : 'defeat'));
    const d = def;
    later(() => {
      if (round !== r || def !== d) return;
      showResult(result, outcome);
      notifyRewards(outcome);
    }, result.delay != null ? result.delay : 650);
  }

  function notifyRewards(o) {
    if (!o || o.duplicate) return;
    let delay = 300;
    if (o.levelUp) { later(() => { Audio.play('levelup'); U.toast({ icon: '⬆️', title: 'Level up!', text: 'You reached level ' + o.levelUp, type: 'toast-level' }); }, delay); delay += 500; }
    if (o.daily) { later(() => U.toast({ icon: '📅', title: 'Daily challenge complete!', text: '+100 XP · +150 coins', type: 'toast-daily' }), delay); delay += 500; }
    o.achievements.forEach((a) => {
      later(() => { Audio.play('achievement'); U.toast({ icon: a.icon, title: 'Achievement unlocked', text: a.name + ' · +' + Progress.ACH_COINS + ' coins', type: 'toast-ach' }); }, delay);
      delay += 600;
    });
  }

  /* ---------- overlays ---------- */
  function hideOverlay() {
    overlayMode = '';
    overlay.hidden = true;
    overlay.className = 'gv-overlay';
    overlay.innerHTML = '';
  }
  function showOverlay(mode, card) {
    overlayMode = mode;
    overlay.className = 'gv-overlay is-' + mode;
    overlay.innerHTML = '';
    overlay.append(card);
    overlay.hidden = false;
    const primary = card.querySelector('.btn-primary');
    if (primary) setTimeout(() => primary.focus({ preventScroll: true }), 50);
  }

  function bestLine() {
    const variant = PL.variantOf(def, options);
    const best = Progress.getBest(def.id, variant);
    const label = PL.variantLabel(def, variant);
    return U.el('p', { class: 'ov-best' }, '🏆 Personal best', label ? ` (${label})` : '', ': ',
      U.el('b', {}, best == null ? 'not set yet' : def.formatScore(best)));
  }

  function showIntro() {
    const optionsEl = (def.options || []).map((opt) =>
      U.el('div', { class: 'ov-option' },
        U.el('span', { class: 'ov-option-label' }, opt.label),
        U.el('div', { class: 'chip-row', role: 'radiogroup', 'aria-label': opt.label },
          opt.choices.map((c) => U.el('button', {
            type: 'button', class: 'chip' + (String(options[opt.id]) === String(c.value) ? ' active' : ''),
            role: 'radio', 'aria-checked': String(String(options[opt.id]) === String(c.value)),
            onclick: () => { options[opt.id] = String(c.value); saveOptions(); Audio.play('click'); resetHud(); showIntro(); }
          }, c.label)))));
    const card = U.el('div', { class: 'ov-card ov-intro' },
      U.el('div', { class: 'ov-icon', 'aria-hidden': 'true' }, def.icon),
      U.el('h3', { class: 'ov-title' }, def.title),
      U.el('p', { class: 'ov-desc' }, def.description),
      U.el('div', { class: 'ov-howto' },
        U.el('h4', {}, 'How to play'),
        U.el('ul', {}, def.instructions.map((t) => U.el('li', {}, t)))),
      U.el('div', { class: 'ov-controls' },
        U.el('span', {}, U.el('b', {}, '⌨️ '), def.controls.keyboard),
        U.el('span', {}, U.el('b', {}, '👆 '), def.controls.touch)),
      optionsEl,
      bestLine(),
      U.el('div', { class: 'ov-actions' },
        U.el('button', { type: 'button', class: 'btn btn-primary btn-lg', onclick: () => { Audio.play('click'); startRound(); } }, '▶ Play'),
        U.el('button', { type: 'button', class: 'btn btn-ghost', onclick: exitGame }, 'Back to arcade')));
    btnRestart.disabled = true;
    btnPause.disabled = true;
    showOverlay('intro', card);
  }

  function showPaused() {
    const card = U.el('div', { class: 'ov-card ov-paused' },
      U.el('div', { class: 'ov-icon', 'aria-hidden': 'true' }, '⏸'),
      U.el('h3', { class: 'ov-title' }, 'Paused'),
      U.el('p', { class: 'ov-desc' }, 'Take a breather. Press P or Esc to resume.'),
      U.el('div', { class: 'ov-actions' },
        U.el('button', { type: 'button', class: 'btn btn-primary btn-lg', onclick: resume }, '▶ Resume'),
        U.el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { Audio.play('click'); startRound(); } }, '↻ Restart'),
        U.el('button', { type: 'button', class: 'btn btn-ghost', onclick: exitGame }, 'Exit')));
    showOverlay('paused', card);
  }

  function showResult(result, o) {
    const won = !!result.won;
    const title = result.title || (won ? 'Victory!' : 'Game Over');
    const variantLabel = PL.variantLabel(def, o.variant || 'default');
    const scoreText = result.recordable === false ? '—' : def.formatScore(result.score);
    const card = U.el('div', { class: 'ov-card ov-result ' + (won ? 'is-win' : 'is-loss') },
      U.el('div', { class: 'ov-icon', 'aria-hidden': 'true' }, result.icon || (won ? '🏆' : '💥')),
      U.el('h3', { class: 'ov-title' }, title),
      result.message ? U.el('p', { class: 'ov-desc' }, result.message) : null,
      U.el('div', { class: 'ov-score' },
        U.el('span', { class: 'ov-score-label' }, def.scoreLabel + (variantLabel ? ' · ' + variantLabel : '')),
        U.el('span', { class: 'ov-score-val' }, scoreText),
        o.newBest ? U.el('span', { class: 'badge badge-new' }, '★ New personal best!') : null),
      result.details && result.details.length
        ? U.el('dl', { class: 'ov-details' }, result.details.map(([k, v]) => U.el('div', {}, U.el('dt', {}, k), U.el('dd', {}, v))))
        : null,
      U.el('p', { class: 'ov-best' }, '🏆 Personal best: ', U.el('b', {}, o.best == null ? '—' : def.formatScore(o.best))),
      !o.duplicate
        ? U.el('div', { class: 'ov-rewards' },
          U.el('span', { class: 'reward xp' }, '+' + o.xp + ' XP'),
          U.el('span', { class: 'reward coins' }, '+' + o.coins + ' 🪙'),
          o.daily ? U.el('span', { class: 'reward daily' }, '📅 Daily done!') : null)
        : null,
      U.el('div', { class: 'ov-actions' },
        U.el('button', { type: 'button', class: 'btn btn-primary btn-lg', onclick: () => { Audio.play('click'); startRound(); } }, '↻ Play again'),
        def.options ? U.el('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { Audio.play('click'); showIntro(); } }, 'Change mode') : null,
        U.el('button', { type: 'button', class: 'btn btn-ghost', onclick: exitGame }, 'Exit')));
    btnRestart.disabled = false;
    // refresh best chip
    hudChip('best', 'Best', o.best == null ? '—' : def.formatScore(o.best));
    showOverlay('result', card);
  }

  function exitGame() {
    Audio.play('click');
    if (PL.Nav) PL.Nav.exitGame();
    else close();
  }

  /* ---------- controls ---------- */
  btnExit.addEventListener('click', exitGame);
  btnPause.addEventListener('click', () => { if (!round) return; round.paused ? resume() : pause(); });
  btnRestart.addEventListener('click', () => { if (!def) return; Audio.play('click'); startRound(); });

  document.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.target && e.target.matches && e.target.matches('input, textarea, select')) return;
    const playing = round && !round.ended && overlayMode !== 'intro' && overlayMode !== 'result' && overlayMode !== 'paused';
    if (playing && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Spacebar'].includes(e.key)) e.preventDefault();
    if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && round && !round.ended && def.pausable && !round.starting) {
      e.preventDefault();
      round.paused ? resume() : pause();
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', () => pause());
  // Stop the page from scrolling / zooming while dragging inside a game
  stage.addEventListener('touchmove', (e) => { if (isOpen) e.preventDefault(); }, { passive: false });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  PL.Shell = {
    open, close, startRound, pause, resume,
    get isOpen() { return isOpen; },
    get current() { return def; },
    get round() { return round; }
  };
})();
