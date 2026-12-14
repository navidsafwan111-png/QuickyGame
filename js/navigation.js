/* PLAYLOOP — hash router: #/home, #/games, #/leaderboard, #/achievements, #/profile, #/play/<gameId> */
(function () {
  'use strict';
  const { util: U } = PL;
  const VIEWS = ['home', 'games', 'leaderboard', 'achievements', 'profile'];
  let lastView = 'home';
  let currentView = null;

  function parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [name, arg, extra] = h.split('/');
    return { name: name || 'home', arg: arg ? decodeURIComponent(arg) : '', extra };
  }

  function showView(name) {
    VIEWS.forEach((v) => {
      const el = document.getElementById('view-' + v);
      const active = v === name;
      el.hidden = !active;
      el.classList.toggle('view-enter', active);
    });
    U.$$('.main-nav a').forEach((a) => {
      const on = a.dataset.route === name;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    currentView = name;
  }

  function route() {
    const r = parse();
    if (r.name === 'play') {
      if (!PL.getGame(r.arg)) { location.replace('#/games'); return; }
      if (!currentView) { showView(lastView); PL.App.render(lastView); } // deep link: render a page underneath
      PL.Shell.open(r.arg);
      return;
    }
    if (PL.Shell.isOpen) PL.Shell.close();
    if (!VIEWS.includes(r.name)) { location.replace('#/home'); return; }
    const changed = currentView !== r.name;
    lastView = r.name;
    showView(r.name);
    PL.App.render(r.name, r);
    if (changed) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  PL.Nav = {
    start() { window.addEventListener('hashchange', route); route(); },
    go(path) { location.hash = '#/' + path; },
    play(id) { location.hash = '#/play/' + id; },
    exitGame() { location.hash = '#/' + lastView; },
    refresh() { if (currentView && !PL.Shell.isOpen) PL.App.render(currentView, parse()); },
    get view() { return currentView; }
  };
})();
