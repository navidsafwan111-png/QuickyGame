/* PLAYLOOP — XP, coins, levels, records, achievements, daily challenges */
(function () {
  'use strict';
  const { Store, util: U } = PL;

  const DEFAULT_STATE = {
    xp: 0, coins: 0, coinsEarned: 0, gamesPlayed: 0, wins: 0, recordsBroken: 0,
    playedGames: {}, achievements: {}, recent: [],
    daily: { date: '', done: false }, dailyDone: 0,
    claimedRounds: []
  };
  let state = Object.assign({}, DEFAULT_STATE, Store.get('progress', {}));
  // records: { [gameId]: { plays, lastPlayed, variants: { [variant]: { best, at, runs:[{score,nick,avatar,at}] } } } }
  let records = Store.get('records', {});

  function save() {
    Store.set('progress', state);
    Store.set('records', records);
    PL.emit('progress');
  }

  /* ---------- levels ---------- */
  // Level L -> L+1 costs 100 + (L-1)*50 XP
  function levelInfo(xp) {
    let level = 1, need = 100, rem = Math.max(0, xp);
    while (rem >= need) { rem -= need; level++; need = 100 + (level - 1) * 50; }
    return { level, into: rem, need, pct: Math.round((rem / need) * 100) };
  }

  /* ---------- daily challenges (deterministic per calendar day) ---------- */
  const DAILY = [
    { game: 'snake', text: 'Score 12 or more in Snake Rush', check: (r) => r.score >= 12 },
    { game: 'whack-a-mole', text: 'Score 250+ points in Whack-a-Mole', check: (r) => r.score >= 250 },
    { game: 'number-merge', text: 'Build a 256 tile in Number Merge', check: (r) => (r.stats.maxTile || 0) >= 256 },
    { game: 'memory-match', text: 'Win Memory Match on 4×4 in 20 moves or fewer', check: (r) => r.won && r.variant === '4x4' && r.stats.moves <= 20 },
    { game: 'brick-breaker', text: 'Score 400+ points in Brick Breaker', check: (r) => r.score >= 400 },
    { game: 'reaction', text: 'Average under 350 ms in Reaction Challenge', check: (r) => r.completed && r.score < 350 },
    { game: 'simon-says', text: 'Repeat 7 sequences in Simon Says', check: (r) => r.score >= 7 },
    { game: 'number-rush', text: 'Clear the 5×5 Number Rush grid in under 40 s', check: (r) => r.completed && r.variant === '5' && r.score < 40000 },
    { game: 'sky-dodge', text: 'Survive 30 seconds in Sky Dodge', check: (r) => (r.stats.seconds || 0) >= 30 },
    { game: 'tic-tac-toe', text: 'Beat the computer on Medium in Tic Tac Toe', check: (r) => r.won && r.variant === 'medium' }
  ];
  const DAILY_REWARD = { xp: 100, coins: 150 };
  function getDaily(date = U.dateKey()) {
    const t = DAILY[U.hash('playloop-daily-' + date) % DAILY.length];
    return { game: t.game, text: t.text, check: t.check, date, reward: DAILY_REWARD, done: state.daily.date === date && state.daily.done };
  }

  /* ---------- achievements ---------- */
  const isGame = (c, id) => c && c.def.id === id;
  const ACHIEVEMENTS = [
    { id: 'first-play', icon: '🎮', name: 'First Loop', desc: 'Finish your first game.', test: (s) => s.gamesPlayed >= 1, prog: (s) => [s.gamesPlayed, 1] },
    { id: 'ten-games', icon: '🔟', name: 'Warming Up', desc: 'Finish 10 games.', test: (s) => s.gamesPlayed >= 10, prog: (s) => [s.gamesPlayed, 10] },
    { id: 'fifty-games', icon: '🔥', name: 'Loop Addict', desc: 'Finish 50 games.', test: (s) => s.gamesPlayed >= 50, prog: (s) => [s.gamesPlayed, 50] },
    { id: 'explorer', icon: '🧭', name: 'Explorer', desc: 'Finish a round of all 10 games.', test: (s) => Object.keys(s.playedGames).length >= 10, prog: (s) => [Object.keys(s.playedGames).length, 10] },
    { id: 'level-5', icon: '⭐', name: 'Rising Star', desc: 'Reach level 5.', test: (s) => levelInfo(s.xp).level >= 5, prog: (s) => [levelInfo(s.xp).level, 5] },
    { id: 'level-10', icon: '🌟', name: 'Arcade Legend', desc: 'Reach level 10.', test: (s) => levelInfo(s.xp).level >= 10, prog: (s) => [levelInfo(s.xp).level, 10] },
    { id: 'coins-1000', icon: '🪙', name: 'Coin Collector', desc: 'Earn 1,000 coins in total.', test: (s) => s.coinsEarned >= 1000, prog: (s) => [s.coinsEarned, 1000] },
    { id: 'record-5', icon: '📈', name: 'Record Breaker', desc: 'Beat a personal best 5 times.', test: (s) => s.recordsBroken >= 5, prog: (s) => [s.recordsBroken, 5] },
    { id: 'daily-1', icon: '📅', name: 'Daily Grinder', desc: 'Complete a daily challenge.', test: (s) => s.dailyDone >= 1, prog: (s) => [s.dailyDone, 1] },
    { id: 'daily-5', icon: '🗓️', name: 'Routine', desc: 'Complete 5 daily challenges.', test: (s) => s.dailyDone >= 5, prog: (s) => [s.dailyDone, 5] },
    { id: 'snake-25', icon: '🐍', name: 'Long Boi', desc: 'Score 25 in Snake Rush.', test: (s, c) => isGame(c, 'snake') && c.result.score >= 25 },
    { id: 'mole-combo', icon: '🔨', name: 'Combo Hammer', desc: 'Hit 10 targets in a row in Whack-a-Mole.', test: (s, c) => isGame(c, 'whack-a-mole') && c.result.stats.maxCombo >= 10 },
    { id: 'merge-512', icon: '🧩', name: 'Half-K', desc: 'Build a 512 tile in Number Merge.', test: (s, c) => isGame(c, 'number-merge') && c.result.stats.maxTile >= 512 },
    { id: 'memory-hard', icon: '🧠', name: 'Total Recall', desc: 'Win Memory Match on Hard.', test: (s, c) => isGame(c, 'memory-match') && c.result.won && c.result.variant === '6x4' },
    { id: 'brick-3', icon: '🧱', name: 'Wall Smasher', desc: 'Reach level 3 in Brick Breaker.', test: (s, c) => isGame(c, 'brick-breaker') && c.result.stats.level >= 3 },
    { id: 'reaction-250', icon: '⚡', name: 'Lightning Reflexes', desc: 'Average under 250 ms in Reaction Challenge.', test: (s, c) => isGame(c, 'reaction') && c.result.completed && c.result.score < 250 },
    { id: 'simon-10', icon: '🎵', name: 'Perfect Recall', desc: 'Repeat 10 sequences in Simon Says.', test: (s, c) => isGame(c, 'simon-says') && c.result.score >= 10 },
    { id: 'rush-20', icon: '🏃', name: 'Speed Reader', desc: 'Clear Number Rush 5×5 in under 20 s.', test: (s, c) => isGame(c, 'number-rush') && c.result.completed && c.result.variant === '5' && c.result.score < 20000 },
    { id: 'sky-60', icon: '🚀', name: 'Ace Pilot', desc: 'Survive 60 seconds in Sky Dodge.', test: (s, c) => isGame(c, 'sky-dodge') && c.result.stats.seconds >= 60 },
    { id: 'ttt-hard', icon: '🛡️', name: 'Unbreakable', desc: 'Avoid losing against Hard in Tic Tac Toe.', test: (s, c) => isGame(c, 'tic-tac-toe') && c.result.variant === 'hard' && c.result.stats.outcome !== 'loss' }
  ];
  const ACH_COINS = 50;

  /* ---------- records ---------- */
  function getRecord(gameId, variant = 'default') {
    const g = records[gameId];
    return (g && g.variants && g.variants[variant]) || null;
  }
  function getBest(gameId, variant = 'default') {
    const r = getRecord(gameId, variant);
    return r ? r.best : null;
  }

  function markPlayed(gameId) {
    state.recent = [gameId, ...state.recent.filter((x) => x !== gameId)].slice(0, 6);
    save();
  }

  /**
   * Record a finished round and grant rewards. Each round id can only be claimed once,
   * so restarting/refreshing never duplicates rewards.
   */
  function recordResult(def, result, roundId) {
    if (!roundId || state.claimedRounds.includes(roundId)) return { duplicate: true, xp: 0, coins: 0, achievements: [] };
    state.claimedRounds.push(roundId);
    if (state.claimedRounds.length > 60) state.claimedRounds = state.claimedRounds.slice(-60);

    result.stats = result.stats || {};
    const variant = result.variant || 'default';
    const g = (records[def.id] = records[def.id] || { plays: 0, lastPlayed: 0, variants: {} });
    g.plays++;
    g.lastPlayed = Date.now();
    const v = (g.variants[variant] = g.variants[variant] || { best: null, at: 0, runs: [] });

    const low = !!def.lowerIsBetter;
    const recordable = result.recordable !== false && typeof result.score === 'number' && isFinite(result.score) && (!low || result.score > 0);
    const prevBest = v.best;
    let newBest = false;
    if (recordable) {
      const better = prevBest == null || (low ? result.score < prevBest : result.score > prevBest);
      if (better) {
        v.best = result.score;
        v.at = Date.now();
        newBest = low || result.score > 0;
        if (newBest && prevBest != null) state.recordsBroken++;
      }
      v.runs.push({ score: result.score, nick: PL.Player.nickname, avatar: PL.Player.avatar, at: Date.now() });
      v.runs.sort((a, b) => (low ? a.score - b.score : b.score - a.score));
      v.runs = v.runs.slice(0, 5);
    }

    // Rewards
    let xp = Math.round(U.clamp(def.reward ? def.reward(result) : 10, 5, 150));
    let coins = Math.round(xp * 0.6);
    const bestBonus = newBest && prevBest != null;
    if (bestBonus) { xp += 25; coins += 15; }

    let dailyCompleted = false;
    const daily = getDaily();
    if (!daily.done && daily.game === def.id) {
      let ok = false;
      try { ok = !!daily.check(result); } catch (e) { ok = false; }
      if (ok) {
        state.daily = { date: daily.date, done: true };
        state.dailyDone++;
        xp += DAILY_REWARD.xp;
        coins += DAILY_REWARD.coins;
        dailyCompleted = true;
      }
    }

    const levelBefore = levelInfo(state.xp).level;
    state.xp += xp;
    state.coins += coins;
    state.coinsEarned += coins;
    state.gamesPlayed++;
    state.playedGames[def.id] = true;
    if (result.won) state.wins++;

    const unlocked = [];
    const ctx = { def, result, newBest };
    for (const a of ACHIEVEMENTS) {
      if (state.achievements[a.id]) continue;
      let ok = false;
      try { ok = a.test(state, ctx); } catch (e) { ok = false; }
      if (ok) {
        state.achievements[a.id] = Date.now();
        state.coins += ACH_COINS;
        state.coinsEarned += ACH_COINS;
        unlocked.push(a);
      }
    }
    // Coins from achievements can unlock the coin achievement
    const coinAch = ACHIEVEMENTS.find((a) => a.id === 'coins-1000');
    if (!state.achievements[coinAch.id] && coinAch.test(state)) {
      state.achievements[coinAch.id] = Date.now();
      state.coins += ACH_COINS;
      state.coinsEarned += ACH_COINS;
      unlocked.push(coinAch);
    }
    const levelAfter = levelInfo(state.xp).level;
    save();

    return {
      duplicate: false, xp, coins, newBest, bestBonus, prevBest, best: v.best, variant,
      levelUp: levelAfter > levelBefore ? levelAfter : 0, achievements: unlocked, daily: dailyCompleted
    };
  }

  function resetAll() {
    PL.Store.clearAll();
    state = Object.assign({}, DEFAULT_STATE, { playedGames: {}, achievements: {}, recent: [], daily: { date: '', done: false }, claimedRounds: [] });
    records = {};
  }

  PL.Progress = {
    ACHIEVEMENTS, DAILY, ACH_COINS,
    get state() { return state; },
    get records() { return records; },
    levelInfo,
    get level() { return levelInfo(state.xp); },
    getDaily, getRecord, getBest, markPlayed, recordResult, resetAll,
    gamePlays: (id) => (records[id] ? records[id].plays : 0),
    lastPlayed: (id) => (records[id] ? records[id].lastPlayed : 0)
  };
})();
