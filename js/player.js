/* PLAYLOOP — local player profile (nickname + avatar) */
(function () {
  'use strict';
  const { Store } = PL;
  const AVATARS = ['🦊', '🐼', '🐸', '🤖', '👾', '🐙', '🦄', '🐯', '🐧', '🦖', '👻', '🐝', '🐱', '🐵', '🦉', '🐲'];
  const DEFAULT = { nickname: '', avatar: '🦊', created: 0 };
  let profile = Object.assign({}, DEFAULT, Store.get('profile', {}));

  function save() {
    Store.set('profile', profile);
    PL.emit('profile', profile);
  }
  const sanitize = (n) => String(n || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);

  PL.Player = {
    AVATARS,
    get nickname() { return profile.nickname || 'Player'; },
    get avatar() { return profile.avatar; },
    get created() { return profile.created; },
    hasProfile() { return !!profile.nickname; },
    sanitize,
    setNickname(n) {
      const clean = sanitize(n);
      if (!clean) return false;
      profile.nickname = clean;
      if (!profile.created) profile.created = Date.now();
      save();
      return true;
    },
    setAvatar(a) {
      if (!AVATARS.includes(a)) return false;
      profile.avatar = a;
      save();
      return true;
    }
  };
})();
