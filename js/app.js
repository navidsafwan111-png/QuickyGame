/* PLAYLOOP — page rendering (home, all games, leaderboard, achievements, profile) */
(function () {
  'use strict';
  const { util: U, Progress, Player, Audio } = PL;
  const el = U.el;

  const CATEGORIES = [
    { id: 'all', label: 'All', icon: '✨' },
    { id: 'arcade', label: 'Arcade', icon: '🕹️' },
    { id: 'puzzle', label: 'Puzzle', icon: '🧩' },
    { id: 'reflex', label: 'Reflex', icon: '⚡' },
    { id: 'brain', label: 'Brain', icon: '🧠' },
    { id: 'strategy', label: 'Strategy', icon: '♟️' }
  ];
  const catLabel = (id) => (CATEGORIES.find((c) => c.id === id) || {}).label || id;

  const ui = { homeFilter: 'all', gamesFilter: 'all', search: '', lbGame: null };

  /* ---------- shared components ---------- */
  function bestText(def) {
    const rec = Progress.records[def.id];
    if (!rec) return null;
    const lastVariant = PL.variantOf(def, (PL.Store.get('options', {})[def.id]) || defaultOptions(def));
    let best = rec.variants[lastVariant] ? rec.variants[lastVariant].best : null;
    if (best == null) {
      const any = Object.values(rec.variants).find((v) => v.best != null);
      best = any ? any.best : null;
    }
    return best == null ? null : def.formatScore(best);
  }
  function defaultOptions(def) {
    const o = {};
    (def.options || []).forEach((opt) => (o[opt.id] = String(opt.default)));
    return o;
  }

  function gameCard(def, { size = '' } = {}) {
    const best = bestText(def);
    const plays = Progress.gamePlays(def.id);
    return el('article', { class: 'game-card ' + size, style: { '--c1': def.colors[0], '--c2': def.colors[1] } },
      el('a', { href: '#/play/' + def.id, class: 'gc-link', 'aria-label': 'Play ' + def.title },
        el('div', { class: 'gc-art' },
          el('span', { class: 'gc-emoji', 'aria-hidden': 'true' }, def.icon),
          el('span', { class: 'gc-cat' }, catLabel(def.category)),
          el('span', { class: 'gc-play', 'aria-hidden': 'true' }, '▶')),
        el('div', { class: 'gc-body' },
          el('h3', {}, def.title),
          el('p', {}, def.tagline),
          el('div', { class: 'gc-meta' },
            el('span', {}, '🏆 ', best == null ? 'No record' : best),
            el('span', {}, '▶ ', plays + (plays === 1 ? ' play' : ' plays'))))));
  }

  function filterChips(active, onPick) {
    return el('div', { class: 'chip-row filter-row', role: 'tablist', 'aria-label': 'Game categories' },
      CATEGORIES.map((c) => el('button', {
        type: 'button', class: 'chip' + (active === c.id ? ' active' : ''), role: 'tab', 'aria-selected': String(active === c.id),
        onclick: () => { Audio.play('click'); onPick(c.id); }
      }, c.icon + ' ' + c.label)));
  }

  function sectionHead(title, sub, link) {
    return el('div', { class: 'section-head' },
      el('div', {}, el('h2', {}, title), sub ? el('p', { class: 'muted' }, sub) : null),
      link ? el('a', { class: 'link-more', href: link.href }, link.label + ' →') : null);
  }

  function xpBar(info) {
    return el('div', { class: 'xp-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(info.need), 'aria-valuenow': String(info.into), 'aria-label': 'Level progress' },
      el('span', { style: { width: info.pct + '%' } }));
  }

  function dailyCard() {
    const d = Progress.getDaily();
    const g = PL.getGame(d.game);
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const mins = Math.max(0, Math.round((midnight - now) / 60000));
    return el('div', { class: 'daily-card' + (d.done ? ' done' : ''), style: { '--c1': g.colors[0], '--c2': g.colors[1] } },
      el('div', { class: 'daily-icon', 'aria-hidden': 'true' }, g.icon),
      el('div', { class: 'daily-body' },
        el('span', { class: 'eyebrow' }, '📅 Daily challenge'),
        el('h3', {}, d.text),
        el('p', { class: 'muted small' }, d.done ? '✅ Completed! Come back tomorrow for a new one.' : `Reward: +${d.reward.xp} XP · +${d.reward.coins} 🪙 · resets in ${Math.floor(mins / 60)}h ${mins % 60}m`)),
      d.done ? el('span', { class: 'badge badge-done' }, 'Done') : el('a', { class: 'btn btn-primary', href: '#/play/' + g.id }, 'Play'));
  }

  function statTiles() {
    const s = Progress.state;
    const lv = Progress.level;
    const achCount = Object.keys(s.achievements).length;
    const tiles = [
      ['⭐', 'Level', lv.level, `${lv.into}/${lv.need} XP`],
      ['🪙', 'Coins', U.fmtNum(s.coins), `${U.fmtNum(s.coinsEarned)} earned`],
      ['🎮', 'Games played', U.fmtNum(s.gamesPlayed), `${s.wins} wins`],
      ['🎖️', 'Achievements', `${achCount}/${Progress.ACHIEVEMENTS.length}`, 'unlocked'],
      ['📈', 'Records broken', s.recordsBroken, 'personal bests'],
      ['📅', 'Dailies done', s.dailyDone, 'challenges']
    ];
    return el('div', { class: 'stat-grid' }, tiles.map(([i, label, val, sub]) =>
      el('div', { class: 'stat-tile' }, el('span', { class: 'stat-ico', 'aria-hidden': 'true' }, i),
        el('div', {}, el('span', { class: 'stat-label' }, label), el('b', { class: 'stat-val' }, val), el('span', { class: 'stat-sub' }, sub)))));
  }

  /* ---------- HOME ---------- */
  function renderHome(root) {
    const s = Progress.state;
    const lv = Progress.level;
    const games = PL.games;
    // Featured rotates daily
    const seed = U.hash(U.dateKey());
    const featured = [0, 1, 2].map((i) => games[(seed + i * 3) % games.length]);
    const popular = [...games].sort((a, b) => (Progress.gamePlays(b.id) - Progress.gamePlays(a.id)) || (b.popularity - a.popularity)).slice(0, 4);
    const recent = s.recent.map(PL.getGame).filter(Boolean);
    const shown = games.filter((g) => ui.homeFilter === 'all' || g.category === ui.homeFilter);

    root.innerHTML = '';
    root.append(
      el('section', { class: 'hero' },
        el('div', { class: 'hero-text' },
          el('span', { class: 'eyebrow' }, Player.hasProfile() ? `Welcome back, ${Player.nickname}!` : 'Welcome to the arcade!'),
          el('h1', {}, 'Quick games.', el('br'), el('span', { class: 'grad-text' }, 'Endless loops.')),
          el('p', { class: 'lead' }, '10 bite-sized games you can master in seconds. Beat your records, earn XP and coins, and unlock achievements — all right in your browser.'),
          el('div', { class: 'hero-actions' },
            el('button', { type: 'button', class: 'btn btn-primary btn-lg', onclick: () => { Audio.play('click'); PL.Nav.play(U.pick(games).id); } }, '🎲 Play a random game'),
            el('a', { class: 'btn btn-ghost btn-lg', href: '#/games' }, 'Browse all games'))),
        el('div', { class: 'hero-panel' },
          el('div', { class: 'hero-player' },
            el('span', { class: 'avatar avatar-lg' }, Player.avatar),
            el('div', {}, el('b', {}, Player.nickname), el('span', { class: 'muted small' }, `Level ${lv.level} · ${U.fmtNum(s.coins)} 🪙`))),
          xpBar(lv),
          el('p', { class: 'muted small' }, `${lv.need - lv.into} XP to level ${lv.level + 1}`),
          dailyCard())),

      el('section', { class: 'section' }, sectionHead('🔥 Featured today', 'Hand-picked for today. A new trio every day.'),
        el('div', { class: 'grid featured-grid' }, featured.map((g) => gameCard(g, { size: 'card-lg' })))),

      el('section', { class: 'section' }, sectionHead('📈 Popular', 'Ranked by how often you play them on this device.'),
        el('div', { class: 'grid game-grid' }, popular.map((g) => gameCard(g)))),

      el('section', { class: 'section' }, sectionHead('🕒 Recently played', null),
        recent.length
          ? el('div', { class: 'recent-row' }, recent.map((g) => el('a', { class: 'recent-item', href: '#/play/' + g.id, style: { '--c1': g.colors[0], '--c2': g.colors[1] } },
            el('span', { class: 'recent-ico', 'aria-hidden': 'true' }, g.icon),
            el('span', {}, el('b', {}, g.title), el('small', { class: 'muted' }, U.timeAgo(Progress.lastPlayed(g.id) || Date.now()))))))
          : el('p', { class: 'empty' }, 'Nothing here yet — pick a game below and start your first loop!')),

      el('section', { class: 'section', id: 'home-all' }, sectionHead('🎮 All games', null, { href: '#/games', label: 'Open library' }),
        filterChips(ui.homeFilter, (c) => { ui.homeFilter = c; renderHome(root); document.getElementById('home-all').scrollIntoView({ block: 'start' }); }),
        el('div', { class: 'grid game-grid' }, shown.map((g) => gameCard(g)))),

      el('section', { class: 'section' }, sectionHead('📊 Your stats', 'Saved locally in this browser.', { href: '#/profile', label: 'Profile' }), statTiles()),

      el('section', { class: 'section' }, sectionHead('📅 Daily challenge', 'A new challenge every day. Rewards can be claimed once per day.'), dailyCard())
    );
  }

  /* ---------- ALL GAMES ---------- */
  function renderGames(root) {
    const q = ui.search.trim().toLowerCase();
    const list = PL.games.filter((g) => (ui.gamesFilter === 'all' || g.category === ui.gamesFilter) &&
      (!q || (g.title + ' ' + g.tagline + ' ' + g.category).toLowerCase().includes(q)));
    root.innerHTML = '';
    const grid = el('div', { class: 'grid game-grid' }, list.length ? list.map((g) => gameCard(g)) : el('p', { class: 'empty' }, 'No games match your search.'));
    const search = el('input', {
      type: 'search', class: 'input', placeholder: 'Search games…', value: ui.search, 'aria-label': 'Search games',
      oninput: (e) => { ui.search = e.target.value; const pos = e.target.selectionStart; renderGames(root); const n = root.querySelector('input[type=search]'); n.focus(); n.setSelectionRange(pos, pos); }
    });
    root.append(
      el('div', { class: 'page-head' }, el('h1', {}, 'All Games'), el('p', { class: 'muted' }, `${PL.games.length} games · tap a card to play`)),
      el('div', { class: 'toolbar' }, filterChips(ui.gamesFilter, (c) => { ui.gamesFilter = c; renderGames(root); }), search),
      grid);
  }

  /* ---------- LEADERBOARD (local) ---------- */
  function renderLeaderboard(root) {
    const games = PL.games;
    if (!ui.lbGame) ui.lbGame = games[0].id;
    const def = PL.getGame(ui.lbGame);
    const rec = Progress.records[def.id];
    root.innerHTML = '';

    const overview = el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Game'), el('th', {}, 'Personal best'), el('th', {}, 'Plays'), el('th', {}, 'Last played'))),
      el('tbody', {}, games.map((g) => {
        const r = Progress.records[g.id];
        return el('tr', { class: g.id === def.id ? 'sel' : '', onclick: () => { ui.lbGame = g.id; renderLeaderboard(root); } },
          el('td', {}, el('button', { type: 'button', class: 'linkish', onclick: (e) => { e.stopPropagation(); ui.lbGame = g.id; renderLeaderboard(root); } }, g.icon + ' ' + g.title)),
          el('td', {}, bestText(g) || '—'),
          el('td', {}, r ? r.plays : 0),
          el('td', {}, r ? U.timeAgo(r.lastPlayed) : '—'));
      })));

    const variants = def.options
      ? def.options[0].choices.map((c) => String(c.value))
      : ['default'];
    const boards = variants.map((v) => {
      const vr = rec && rec.variants[v];
      const runs = vr ? vr.runs : [];
      return el('div', { class: 'lb-board' },
        el('h3', {}, PL.variantLabel(def, v) || 'Top runs'),
        runs.length
          ? el('ol', { class: 'lb-list' }, runs.map((run, i) => el('li', {},
            el('span', { class: 'lb-rank rank-' + (i + 1) }, '#' + (i + 1)),
            el('span', { class: 'lb-name' }, run.avatar + ' ' + run.nick),
            el('b', { class: 'lb-score' }, def.formatScore(run.score)),
            el('span', { class: 'lb-date muted small' }, U.fmtDate(run.at)))))
          : el('p', { class: 'empty small' }, 'No runs yet.'));
    });

    root.append(
      el('div', { class: 'page-head' },
        el('h1', {}, '🏆 Local Records'),
        el('p', { class: 'notice' }, 'ℹ️ These rankings are stored only in this browser on this device. PLAYLOOP has no online leaderboard — every run listed here is yours.')),
      el('div', { class: 'lb-layout' },
        el('div', { class: 'panel' }, el('h2', { class: 'panel-title' }, 'Overview'), el('div', { class: 'table-wrap' }, overview)),
        el('div', { class: 'panel' },
          el('div', { class: 'lb-head' },
            el('h2', { class: 'panel-title' }, def.icon + ' ' + def.title),
            el('select', { class: 'input select', 'aria-label': 'Choose game', onchange: (e) => { ui.lbGame = e.target.value; renderLeaderboard(root); } },
              games.map((g) => el('option', { value: g.id, selected: g.id === def.id }, g.title)))),
          el('p', { class: 'muted small' }, `Top 5 local runs · ${def.lowerIsBetter ? 'lower is better' : 'higher is better'}`),
          el('div', { class: 'lb-boards' }, boards),
          el('a', { class: 'btn btn-primary', href: '#/play/' + def.id }, '▶ Play ' + def.title))));
  }

  /* ---------- ACHIEVEMENTS ---------- */
  function renderAchievements(root) {
    const s = Progress.state;
    const list = Progress.ACHIEVEMENTS;
    const got = list.filter((a) => s.achievements[a.id]).length;
    root.innerHTML = '';
    root.append(
      el('div', { class: 'page-head' }, el('h1', {}, '🎖️ Achievements'),
        el('p', { class: 'muted' }, `${got} of ${list.length} unlocked · each one is worth +${Progress.ACH_COINS} 🪙`),
        el('div', { class: 'xp-bar wide' }, el('span', { style: { width: Math.round((got / list.length) * 100) + '%' } }))),
      el('div', { class: 'ach-grid' }, list.map((a) => {
        const at = s.achievements[a.id];
        const p = !at && a.prog ? a.prog(s) : null;
        return el('div', { class: 'ach-card' + (at ? ' unlocked' : '') },
          el('span', { class: 'ach-ico', 'aria-hidden': 'true' }, at ? a.icon : '🔒'),
          el('div', {},
            el('b', {}, a.name),
            el('p', { class: 'muted small' }, a.desc),
            at ? el('span', { class: 'ach-date small' }, '✓ Unlocked ' + U.fmtDate(at))
              : p ? el('div', { class: 'ach-prog' }, el('div', { class: 'xp-bar slim' }, el('span', { style: { width: Math.min(100, Math.round((p[0] / p[1]) * 100)) + '%' } })), el('span', { class: 'small muted' }, `${Math.min(p[0], p[1])}/${p[1]}`)) : null));
      })));
  }

  /* ---------- PROFILE ---------- */
  function renderProfile(root) {
    const s = Progress.state;
    const lv = Progress.level;
    root.innerHTML = '';
    const nickInput = el('input', { class: 'input', id: 'nick-input', maxlength: '16', value: Player.hasProfile() ? Player.nickname : '', placeholder: 'Your nickname', 'aria-label': 'Nickname' });
    const fav = Object.entries(Progress.records).sort((a, b) => b[1].plays - a[1].plays)[0];
    const favDef = fav && PL.getGame(fav[0]);
    const settings = PL.Store.get('settings', {});

    root.append(
      el('div', { class: 'page-head' }, el('h1', {}, '👤 My Profile')),
      el('div', { class: 'profile-layout' },
        el('div', { class: 'panel profile-card' },
          el('span', { class: 'avatar avatar-xl' }, Player.avatar),
          el('h2', {}, Player.nickname),
          el('p', { class: 'muted' }, `Level ${lv.level} · ${U.fmtNum(s.xp)} XP total`),
          xpBar(lv),
          el('p', { class: 'muted small' }, `${lv.into}/${lv.need} XP to level ${lv.level + 1}`),
          el('div', { class: 'profile-coins' }, '🪙 ', el('b', {}, U.fmtNum(s.coins)), ' coins'),
          Player.created ? el('p', { class: 'muted small' }, 'Playing since ' + U.fmtDate(Player.created)) : null),

        el('div', { class: 'panel' },
          el('h2', { class: 'panel-title' }, 'Nickname & avatar'),
          el('form', { class: 'nick-form', onsubmit: (e) => {
            e.preventDefault();
            if (Player.setNickname(nickInput.value)) { Audio.play('collect'); U.toast({ icon: '✅', title: 'Profile saved', text: 'Hi, ' + Player.nickname + '!' }); renderProfile(root); }
            else U.toast({ icon: '⚠️', title: 'Please enter a nickname' });
          } }, nickInput, el('button', { type: 'submit', class: 'btn btn-primary' }, 'Save')),
          el('div', { class: 'avatar-grid', role: 'radiogroup', 'aria-label': 'Avatar' }, Player.AVATARS.map((a) => el('button', {
            type: 'button', class: 'avatar-pick' + (a === Player.avatar ? ' active' : ''), role: 'radio', 'aria-checked': String(a === Player.avatar), 'aria-label': 'Avatar ' + a,
            onclick: () => { Player.setAvatar(a); Audio.play('pop'); renderProfile(root); }
          }, a))),

          el('h2', { class: 'panel-title' }, 'Statistics'),
          el('dl', { class: 'kv' },
            [['Games played', U.fmtNum(s.gamesPlayed)], ['Wins / victories', U.fmtNum(s.wins)], ['Different games tried', Object.keys(s.playedGames).length + ' / ' + PL.games.length],
              ['Personal bests broken', s.recordsBroken], ['Daily challenges', s.dailyDone], ['Achievements', Object.keys(s.achievements).length + ' / ' + Progress.ACHIEVEMENTS.length],
              ['Coins earned (total)', U.fmtNum(s.coinsEarned)], ['Favourite game', favDef ? favDef.icon + ' ' + favDef.title : '—']]
              .map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))),

          el('h2', { class: 'panel-title' }, 'Settings'),
          el('label', { class: 'switch-row' },
            el('span', {}, '🔊 Sound effects'),
            el('input', { type: 'checkbox', class: 'switch', checked: !Audio.muted, onchange: (e) => Audio.setMuted(!e.target.checked) })),
          el('label', { class: 'switch-row' },
            el('span', {}, '🌀 Reduce animations'),
            el('input', { type: 'checkbox', class: 'switch', checked: !!settings.reduceMotion, onchange: (e) => { const st = PL.Store.get('settings', {}); st.reduceMotion = e.target.checked; PL.Store.set('settings', st); applySettings(); } })),

          el('div', { class: 'danger-zone' },
            el('div', {}, el('b', {}, 'Reset all progress'), el('p', { class: 'muted small' }, 'Deletes your nickname, records, XP, coins and achievements from this browser.')),
            el('button', { type: 'button', class: 'btn btn-danger', onclick: confirmReset }, 'Reset')))));
  }

  function confirmReset() {
    U.modal({
      title: 'Reset all progress?',
      body: el('p', { class: 'muted' }, 'This permanently deletes everything PLAYLOOP has saved in this browser. This cannot be undone.'),
      actions: [
        { label: 'Cancel' },
        { label: 'Yes, reset everything', danger: true, onClick: () => { Progress.resetAll(); location.hash = '#/home'; location.reload(); } }
      ]
    });
  }

  /* ---------- header + onboarding ---------- */
  function renderHeader() {
    const lv = Progress.level;
    const chip = document.getElementById('player-chip');
    chip.innerHTML = '';
    chip.append(el('span', { class: 'avatar' }, Player.avatar),
      el('span', { class: 'pc-text' }, el('b', {}, Player.nickname), el('small', {}, `Lv ${lv.level} · ${U.fmtNum(Progress.state.coins)} 🪙`)));
  }

  function syncSound() {
    U.$$('.sound-toggle').forEach((b) => {
      b.textContent = Audio.muted ? '🔇' : '🔊';
      b.setAttribute('aria-pressed', String(!Audio.muted));
      b.title = Audio.muted ? 'Sound off' : 'Sound on';
    });
  }

  function applySettings() {
    const st = PL.Store.get('settings', {});
    document.body.classList.toggle('reduce-motion', !!st.reduceMotion);
  }

  function onboarding() {
    if (Player.hasProfile()) return;
    let chosen = Player.avatar;
    const input = el('input', { class: 'input', maxlength: '16', placeholder: 'e.g. PixelPanda', 'aria-label': 'Nickname' });
    const grid = el('div', { class: 'avatar-grid' }, Player.AVATARS.map((a) => el('button', {
      type: 'button', class: 'avatar-pick' + (a === chosen ? ' active' : ''), 'aria-label': 'Avatar ' + a,
      onclick: (e) => { chosen = a; U.$$('.avatar-pick', grid).forEach((b) => b.classList.remove('active')); e.currentTarget.classList.add('active'); }
    }, a)));
    const err = el('p', { class: 'form-error', hidden: true }, 'Please type a nickname (1–16 characters).');
    const submit = () => {
      if (!Player.setNickname(input.value)) { err.hidden = false; input.focus(); return false; }
      Player.setAvatar(chosen);
      Audio.play('achievement');
      U.toast({ icon: chosen, title: 'Welcome, ' + Player.nickname + '!', text: 'Your progress saves automatically in this browser.' });
      return true;
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && submit()) close(); });
    const close = U.modal({
      title: '👋 Welcome to PLAYLOOP',
      className: 'onboard',
      body: el('div', {}, el('p', { class: 'muted' }, 'Pick a nickname and avatar. Everything is stored only on this device — no account needed.'), input, err, grid),
      actions: [
        { label: 'Skip for now', onClick: () => { Player.setNickname('Player'); } },
        { label: "Let's play!", primary: true, onClick: submit }
      ],
      dismissible: false
    });
  }

  const RENDERERS = { home: renderHome, games: renderGames, leaderboard: renderLeaderboard, achievements: renderAchievements, profile: renderProfile };

  PL.App = {
    render(name) {
      const root = document.getElementById('view-' + name);
      if (RENDERERS[name]) RENDERERS[name](root);
    }
  };

  /* ---------- boot ---------- */
  U.$$('.sound-toggle').forEach((b) => b.addEventListener('click', () => Audio.toggle()));
  Audio.onChange(syncSound);
  PL.on('progress', renderHeader);
  PL.on('profile', renderHeader);
  applySettings();
  syncSound();
  renderHeader();
  PL.Nav.start();
  onboarding();
})();
