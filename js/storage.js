/* PLAYLOOP — namespaced LocalStorage wrapper with in-memory fallback */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});
  const PREFIX = 'playloop:v1:';
  const memory = {};
  let available = false;
  try {
    const k = PREFIX + '__test';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    available = true;
  } catch (e) {
    available = false; // private mode / disabled storage: keep working for this session
  }

  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  function read(key) {
    try {
      return available ? localStorage.getItem(PREFIX + key) : key in memory ? memory[key] : null;
    } catch (e) {
      return null;
    }
  }

  PL.Store = {
    available,
    get(key, fallback) {
      const raw = read(key);
      if (raw == null) return clone(fallback);
      try {
        return JSON.parse(raw);
      } catch (e) {
        return clone(fallback);
      }
    },
    set(key, value) {
      const raw = JSON.stringify(value);
      if (available) {
        try {
          localStorage.setItem(PREFIX + key, raw);
          return true;
        } catch (e) {
          /* quota exceeded: fall through to memory */
        }
      }
      memory[key] = raw;
      return false;
    },
    remove(key) {
      if (available) try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
      delete memory[key];
    },
    clearAll() {
      if (available) {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(PREFIX)) keys.push(k);
        }
        keys.forEach((k) => localStorage.removeItem(k));
      }
      for (const k in memory) delete memory[k];
    }
  };
})();
