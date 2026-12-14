/* PLAYLOOP — shared helpers (DOM, math, formatting, events, toasts, modals) */
(function () {
  'use strict';
  const PL = (window.PL = window.PL || {});
  const U = (PL.util = {});

  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /** Create an element: U.el('div', {class:'x', onclick: fn}, child1, 'text') */
  U.el = function (tag, attrs, ...children) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') {
          for (const p in v) {
            if (p.startsWith('--')) n.style.setProperty(p, String(v[p])); // custom properties need setProperty
            else n.style[p] = v[p];
          }
        }
        else if (k === 'dataset') Object.assign(n.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      n.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return n;
  };

  U.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  U.dateKey = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  U.hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  U.fmtNum = (n) => Number(n || 0).toLocaleString('en-US');
  /** ms -> "12.34s" or "1:02.3" */
  U.fmtTime = (ms) => {
    const s = ms / 1000;
    if (s < 60) return s.toFixed(2) + 's';
    const m = Math.floor(s / 60);
    return m + ':' + (s - m * 60).toFixed(1).padStart(4, '0');
  };
  U.timeAgo = (ts) => {
    if (!ts) return '—';
    const d = (Date.now() - ts) / 1000;
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + 'm ago';
    if (d < 86400) return Math.floor(d / 3600) + 'h ago';
    return Math.floor(d / 86400) + 'd ago';
  };
  U.fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  U.isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;

  /** Rounded rect path for canvas (works without ctx.roundRect) */
  U.rr = (ctx, x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  /* ---------- tiny event bus ---------- */
  const bus = new EventTarget();
  PL.on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));
  PL.emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

  /* ---------- toasts ---------- */
  U.toast = function ({ icon = '✨', title = '', text = '', type = '', duration = 3400 } = {}) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    while (root.children.length >= 4) root.firstElementChild.remove();
    const t = U.el('div', { class: 'toast ' + type, role: 'status' },
      U.el('div', { class: 'toast-icon', 'aria-hidden': 'true' }, icon),
      U.el('div', { class: 'toast-body' }, U.el('strong', {}, title), text ? U.el('span', {}, text) : null));
    root.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, duration);
  };

  /* ---------- modal ---------- */
  U.modal = function ({ title, body, actions = [], dismissible = true, className = '' }) {
    const root = document.getElementById('modal-root');
    const prevFocus = document.activeElement;
    const close = () => {
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    };
    const onKey = (e) => { if (e.key === 'Escape' && dismissible) close(); };
    const btns = actions.map((a) =>
      U.el('button', {
        type: 'button', class: 'btn ' + (a.primary ? 'btn-primary' : a.danger ? 'btn-danger' : 'btn-ghost'),
        onclick: () => { if (a.onClick && a.onClick() === false) return; close(); }
      }, a.label));
    const card = U.el('div', { class: 'modal-card ' + className, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      U.el('h2', { class: 'modal-title' }, title), body, btns.length ? U.el('div', { class: 'modal-actions' }, btns) : null);
    const wrap = U.el('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === wrap && dismissible) close(); } }, card);
    root.append(wrap);
    document.addEventListener('keydown', onKey);
    const focusable = card.querySelector('input, button.btn-primary, button');
    if (focusable) setTimeout(() => focusable.focus(), 30);
    return close;
  };
})();
