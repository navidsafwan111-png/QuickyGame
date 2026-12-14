/* PLAYLOOP — synthesized sound effects (Web Audio API, no audio files needed) */
(function () {
  'use strict';
  const { Store } = PL;
  let ctx = null;
  let noiseBuf = null;
  const settings = Store.get('settings', {});
  let muted = !!settings.muted;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // Unlock audio on the first user gesture (browser autoplay policy)
  const unlock = () => { if (!muted) ensure(); };
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock);

  function tone(freq, dur = 0.1, type = 'sine', vol = 0.12, delay = 0, slideTo = 0) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur = 0.3, vol = 0.2) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 0.6, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(120, c.currentTime + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    src.connect(f).connect(g).connect(c.destination);
    src.start();
    src.stop(c.currentTime + dur);
  }

  const seq = (notes, step = 0.1, type = 'square', vol = 0.07) =>
    notes.forEach((n, i) => tone(n, step * 1.4, type, vol, i * step));

  const SOUNDS = {
    click: () => tone(660, 0.05, 'square', 0.04),
    collect: () => { tone(880, 0.07, 'square', 0.05); tone(1320, 0.09, 'square', 0.05, 0.06); },
    bonus: () => seq([784, 988, 1319, 1568], 0.05, 'square', 0.05),
    pop: () => tone(480, 0.08, 'sine', 0.14, 0, 900),
    hit: () => { tone(180, 0.2, 'sawtooth', 0.08, 0, 50); noise(0.2, 0.12); },
    explode: () => noise(0.55, 0.3),
    error: () => tone(190, 0.2, 'square', 0.06, 0, 110),
    victory: () => seq([523, 659, 784, 1047, 1319], 0.09, 'square', 0.06),
    defeat: () => seq([392, 330, 262, 196], 0.13, 'triangle', 0.12),
    countdown: () => tone(440, 0.12, 'square', 0.06),
    go: () => tone(880, 0.28, 'square', 0.07),
    achievement: () => seq([784, 988, 1175, 1568], 0.08, 'triangle', 0.12),
    levelup: () => seq([523, 784, 1047, 1568], 0.07, 'square', 0.06),
    merge: () => tone(420, 0.09, 'triangle', 0.12, 0, 700),
    move: () => tone(280, 0.04, 'sine', 0.05),
    flip: () => tone(720, 0.04, 'triangle', 0.07),
    bounce: () => tone(520, 0.04, 'square', 0.035),
    brick: () => tone(760, 0.05, 'square', 0.045, 0, 980),
    powerup: () => seq([523, 659, 880], 0.05, 'triangle', 0.1),
    whoosh: () => tone(300, 0.15, 'sine', 0.06, 0, 900)
  };

  const listeners = new Set();
  PL.Audio = {
    play(name) { if (!muted && SOUNDS[name]) try { SOUNDS[name](); } catch (e) { /* ignore audio errors */ } },
    tone,
    get muted() { return muted; },
    setMuted(m) {
      muted = !!m;
      const s = Store.get('settings', {});
      s.muted = muted;
      Store.set('settings', s);
      if (!muted) { ensure(); this.play('click'); }
      listeners.forEach((fn) => fn(muted));
    },
    toggle() { this.setMuted(!muted); },
    onChange(fn) { listeners.add(fn); }
  };
})();
