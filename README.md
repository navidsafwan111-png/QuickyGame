# PLAYLOOP — Lightweight Browser Game Arcade

PLAYLOOP is a collection of 10 short, replayable mini-games that run entirely in the browser.
It is built with **plain HTML5, CSS3 and vanilla JavaScript**. There is no backend, database, account system, framework, build step or external library.
Progress is saved in the browser's **LocalStorage**.

## Run it locally

**Option A: open the file.** Double-click `index.html`. Everything works from `file://`, because the project uses classic scripts and has no modules or fetch calls.

**Option B: use a local static server (recommended).** Any static server works, for example:

```bash
# Python 3
python -m http.server 8000
# or Node.js
npx serve .
```

Then open <http://localhost:8000>.

**Deploy:** upload the folder as-is to any static host (GitHub Pages, Netlify, Cloudflare Pages, S3, an Apache/Nginx folder, and so on). No configuration is needed.

## The games

| # | Game | Category | Controls (keyboard / touch) | Record |
|---|------|----------|-----------------------------|--------|
| 1 | 🐍 **Snake Rush** | Arcade | Arrows/WASD · swipe or on-screen D-pad | High score |
| 2 | 🔨 **Whack-a-Mole** | Reflex | Numpad-layout keys 1–9 · tap | High score (30 s rounds, combos, bombs, golden targets) |
| 3 | 🔢 **Number Merge** | Puzzle | Arrows/WASD, U = undo · swipe | High score (3 undos, win at 2048) |
| 4 | 🃏 **Memory Match** | Puzzle | Tab+Enter · tap | Score per grid (Easy 4×3 / Normal 4×4 / Hard 6×4) |
| 5 | 🧱 **Brick Breaker** | Arcade | ←/→, Space · drag/tap or mouse | High score (5 levels, 3 lives, 4 power-ups) |
| 6 | ⚡ **Reaction Challenge** | Reflex | Space/Enter · tap | Lowest 5-round average (+100 ms per false start) |
| 7 | 🎵 **Simon Says** | Brain | Q W A S or 1–4 · tap | Most sequences repeated |
| 8 | 🔟 **Number Rush** | Brain | Tab+Enter · tap | Best time per grid (3×3 / 4×4 / 5×5, +1 s per wrong tap) |
| 9 | 🚀 **Sky Dodge** | Arcade | Arrows/WASD · drag (or move the mouse) | High score (time survived + stars) |
| 10 | ⭕ **Tic Tac Toe** | Strategy | Numpad keys 1–9 · tap | Best unbeaten streak per difficulty (Easy / Medium / Hard) |

Every game has a start screen with instructions, Play, a live score display, a personal best, Restart, Exit and a game-over or victory screen.
The real-time games (Snake, Whack-a-Mole, Brick Breaker, Sky Dodge, Memory Match and Number Rush) can be paused with the ⏸ button or **P / Esc**. They also pause automatically when the tab loses focus.

## Features

- **Home page**: hero, today's featured games, popular games, recently played, all games with category filters, player stats, daily challenge and footer.
- **Pages**: Home, All Games (with filters and search), Leaderboard, Achievements and My Profile. They use hash routing, so the browser back button and deep links work (for example `#/play/snake`).
- **Progression**: XP, levels, coins, 20 achievements (+50 coins each), a daily challenge (+100 XP and +150 coins, claimable once per day), per-game records with a top-5 run history, and a recently played list.
- **Duplicate-reward protection**: every round gets a unique ID that can be claimed only once. Rewards are granted only when a round finishes, so exiting mid-round, restarting or refreshing never pays out twice.
- **Local leaderboard**: clearly labelled as *Local Records* stored only on this device. There are no fake online rankings.
- **Profile**: nickname and avatar (chosen on the first visit), statistics, a sound toggle, a reduce-animations toggle and a reset-all-progress option.
- **Audio**: every sound effect is synthesized with the Web Audio API, so there are no audio files. The mute setting is saved.
- **Responsive design**: desktop top navigation, a mobile bottom tab bar, touch controls in every game, no page scrolling or zooming while playing, and safe-area support for notched phones.
- **Accessibility**: keyboard play for every game, visible focus rings, ARIA labels, and support for `prefers-reduced-motion`.

## Project structure

```
index.html              Single page: header, 5 views, game player, script tags
css/
  style.css             Design tokens, layout, site components
  games.css             Game shell (HUD, overlays) + per-game styles
  responsive.css        Tablet / mobile / landscape overrides
js/
  utils.js              DOM helper, formatting, event bus, toasts, modals
  storage.js            Namespaced LocalStorage wrapper (in-memory fallback)
  audio.js              Web Audio sound effects + mute preference
  player.js             Nickname + avatar
  progression.js        XP/levels, coins, records, achievements, daily challenge
  game-shell.js         Game registry + shared runner (start/pause/restart/exit/results)
  navigation.js         Hash router
  app.js                Page rendering + onboarding
  games/*.js            One file per game (10 files)
assets/images/          Logo + favicon (SVG)
```

### How the games plug in

Each game file calls `PL.registerGame({...})` with its metadata and a `create(api, options)` function. Loading a game file only registers it. **No game code runs until the player presses Play.**

The shell gives each round a scoped `api` object: `api.loop`, `api.setTimeout`, `api.on`, `api.canvas`, `api.swipe`, `api.setScore`, `api.hud` and `api.end`.
Every animation frame, timer, event listener and resize observer created through that API is tracked. All of them are released when the round ends, restarts or is exited, so only one game is ever active.
To add or replace a game, drop in a new file under `js/games/` and add a `<script>` tag.

### LocalStorage keys

All keys are prefixed `playloop:v1:`. They are `profile`, `progress` (XP, coins, achievements, daily status, recent games), `records`, `settings` (mute, reduce motion), `options` (the last chosen difficulty or grid for each game) and `gamedata:<game>` (game-specific data such as Tic Tac Toe win/loss/draw totals).

## Testing results

The project was tested end to end in **headless Chrome** using a scripted test (Chrome DevTools Protocol). The test served the folder from a local static server, simulated real input in every game, and recorded console errors and network requests. **Result: 73 of 73 checks passed.** It covered:

- The homepage loads, the onboarding modal appears on the first visit, and the nickname and avatar are saved.
- All 5 navigation routes render, the active tab is highlighted, the category filter works, and all 10 cards link to their game.
- **All 10 games were played to completion**:
  - Snake: crashed into a wall.
  - Whack-a-Mole: a full 30-second round with 100+ hits.
  - Number Merge: moves, merges and undo, then played until stuck.
  - Memory Match: one deliberate mismatch, then solved for a victory.
  - Brick Breaker: bricks hit, then lives lost until game over.
  - Reaction: one false start (penalty applied), then 5 rounds.
  - Simon Says: 3 correct sequences, then a deliberate wrong pad.
  - Number Rush: one wrong tap (penalty applied), then cleared.
  - Sky Dodge: score rises over time, then a collision.
  - Tic Tac Toe: Easy and Hard games finished, and the Hard AI never lost.
- Pause and resume (P key), restart from the result screen, and exit all work. After exiting, **no animation frames keep running**, and exiting mid-game grants no reward.
- Scores, records (including per-difficulty records), XP, coins and achievements update. A page refresh keeps all progress and the nickname. The same round cannot be rewarded twice. The mute preference persists.
- On a mobile viewport (390×844, touch), no page has horizontal overflow, the bottom tab bar is shown, and every game's play area fits inside the screen.
- **There were zero JavaScript errors or console errors, and zero external network requests.** The site also runs directly from `file://` without errors.

Bugs found and fixed during testing:
- CSS custom properties set through the DOM helper were being ignored. This broke the card colours and the Memory Match and Number Rush grids.
- On mobile, the bottom navigation was pinned inside the header because of `backdrop-filter`.
- The leaderboard table overflowed on narrow screens.
- The daily challenge card text was squeezed on mobile.
- In Simon Says, the "your turn" state stayed visible after the player completed a sequence.

## Known limitations

- Progress lives only in this browser's LocalStorage. Clearing site data, using a private window or switching devices starts fresh, and there is no export or sync.
- The leaderboard is local only, by design. There is no online multiplayer or global ranking.
- Sound effects are simple synthesized tones. Some browsers stay silent until the first tap or click (autoplay policy).
- Game icons are emoji, so they look slightly different on Windows, macOS, Android and iOS.
- The code targets modern evergreen browsers from 2022 onward (it uses `ResizeObserver`, CSS `color-mix()` and `aspect-ratio`). Very old browsers are not supported.
- Automated tests ran in Chrome only. Firefox and Safari use the same standard APIs but were not run in this environment.
- In Tic Tac Toe, Hard mode plays perfectly, so the best possible result there is a draw. This is intentional, and there is an achievement for not losing to it.
