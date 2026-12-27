/* Lumen launcher UI. On the SHIELD, LumenNative is Bridge.java; in a desktop browser a mock stands in. */
(function () {
  'use strict';
  const L = window.Lumen, store = L.store, U = L.unsplash;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = L.N || mockNative();
  const SELF = 'app.lumen.launcher';

  // Apps offered as first favourites when installed, in this order.
  const STARTERS = [
    ['com.nvidia.geforcenow'], ['com.retroarch.aarch64', 'com.retroarch', 'com.retroarch.ra32'],
    ['com.google.android.youtube.tv', 'com.liskovsoft.smarttubetv.beta'], ['tv.onyx.app'],
    ['com.limelight'], ['com.valvesoftware.steamlink'],
  ];

  const S = {
    apps: [], byPkg: {}, favs: [], controllers: [], net: 'none', home: 'off',
    view: 'home', stack: [], focus: {}, lastKind: null, moving: null,
    photo: null, topics: [], saverOn: false, warned: {},
  };
  const j = (s, d) => { try { return JSON.parse(s); } catch (e) { return d; } };

  // ================================================================ data
  function loadApps() {
    S.apps = j(N.apps(), []).filter(a => a.pkg !== SELF).sort((a, b) => a.label.localeCompare(b.label));
    S.byPkg = {}; S.apps.forEach(a => { S.byPkg[a.pkg] = a; });
    let favs = store.get('favs', null);
    if (!favs) {
      favs = [];
      STARTERS.forEach(list => { const p = list.find(x => S.byPkg[x]); if (p) favs.push(p); });
      store.set('favs', favs);
    }
    S.favs = favs.filter(p => S.byPkg[p]);
  }
  function refreshStatus() {
    S.controllers = j(N.controllers(), []);
    S.net = (j(N.network(), {}) || {}).type || 'none';
    S.home = N.homeOverride();
  }
  const img = (pkg, kind) => L.isNative ? 'https://lumen.local/' + kind + '/' + encodeURIComponent(pkg) : N.art(pkg, kind);

  // ================================================================ icons
  const I = {
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 9a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/></svg>',
    eth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M8 20v-4M12 20v-4M16 20v-4M9 9V5h6v4"/></svg>',
    off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M8.5 16a5 5 0 017 0M2 9a15 15 0 015.5-3.5M14 10a10 10 0 015 2.5"/></svg>',
    pad: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 6h9c2.6 0 4.3 2 4.9 4.8l1 5.1c.4 2-1 3.6-2.7 3.6-1.1 0-1.9-.6-2.5-1.6L16 16H8l-1.2 1.9c-.6 1-1.4 1.6-2.5 1.6-1.7 0-3.1-1.6-2.7-3.6l1-5.1C3.2 8 4.9 6 7.5 6zm-.5 3v1.5H5.5V12H7v1.5h1.5V12H10v-1.5H8.5V9H7zm9.5 0a1 1 0 100 2 1 1 0 000-2zm-2 2a1 1 0 100 2 1 1 0 000-2zm4 0a1 1 0 100 2 1 1 0 000-2zm-2 2a1 1 0 100 2 1 1 0 000-2z"/></svg>',
  };

  // ================================================================ tiles
  function tileHtml(app, id, extra) {
    const name = esc(app.label);
    if (app.banner) {
      return '<div class="tile' + (extra || '') + '" data-f="' + id + '"><img alt="' + name + '" src="' + img(app.pkg, 'banner') + '" ' +
        'onerror="this.onerror=null;LumenUI.toIcon(this)"></div>';
    }
    return iconTile(app, id, extra);
  }
  function iconTile(app, id, extra) {
    return '<div class="tile ico' + (extra || '') + '" data-f="' + id + '"><img alt="' + esc(app.label) + '" src="' + img(app.pkg, 'icon') + '" onload="LumenUI.tint(this)"><span class="lab">' + esc(app.label) + '</span></div>';
  }
  window.LumenUI = {
    toIcon(el) {
      const t = el.parentElement, pkg = decodeURIComponent(el.src.split('/').pop());
      const app = S.byPkg[pkg] || { pkg, label: el.alt };
      t.classList.add('ico');
      t.innerHTML = '<img alt="' + esc(app.label) + '" src="' + img(app.pkg, 'icon') + '" onload="LumenUI.tint(this)"><span class="lab">' + esc(app.label) + '</span>';
    },
    // Phone apps have no TV banner: show the icon on a soft wash of its own colour.
    tint(el) {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 12;
        const x = c.getContext('2d'); x.drawImage(el, 0, 0, 12, 12);
        const d = x.getImageData(0, 0, 12, 12).data; let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          const w = 1 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 32;
          r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w;
        }
        if (!n) return;
        const col = [r, g, b].map(v => Math.round(v / n)).join(',');
        el.parentElement.style.background = 'radial-gradient(circle at 50% 42%, rgba(' + col + ',.5), rgba(' + col + ',.14) 62%, #1b1c20)';
      } catch (e) { /* keep plain */ }
    },
  };

  // ================================================================ render
  const acts = {};   // data-f id -> { select, hold, name }
  function act(id, o) { acts[id] = o; return id; }

  function renderDock() {
    let h = '';
    S.favs.forEach((pkg, i) => {
      const a = S.byPkg[pkg];
      h += tileHtml(a, act('fav:' + pkg, { name: a.label, select: () => launch(pkg), hold: () => favMenu(pkg) }), S.moving === pkg ? ' moving' : '');
    });
    h += '<div class="tile add" data-f="' + act('dock:add', { name: 'All apps', select: () => openApps() }) + '">' + I.grid + '</div>';
    $('track').innerHTML = h;
    bindMouse($('track'));
  }

  function renderStatus() {
    const c = L.clock();
    $('time').textContent = c.time; $('date').textContent = c.date;
    let h = '';
    S.controllers.forEach(p => {
      let cls = 'bat', w = '', txt = '';
      if (p.wired) { cls += ' usb'; txt = 'USB'; }
      else if (p.battery == null || p.battery < 0) { cls += ' unk'; txt = '?'; } // not reported (yet)
      else {
        const v = Math.max(0, Math.min(100, p.battery));
        if (v <= 15) cls += ' low'; else if (v <= 35) cls += ' mid';
        w = ' style="width:calc(' + v + '% - .2rem)"'; txt = v + '%';
        if (v <= 10 && !S.warned[p.id]) { S.warned[p.id] = 1; toast(esc(p.name) + ' battery is low (' + v + '%)'); }
        if (v > 20) delete S.warned[p.id];
      }
      h += '<div class="pill" title="' + esc(p.name) + '">' + I.pad + '<span class="' + cls + '"><i' + w + '></i></span>' + (txt ? '<span>' + txt + '</span>' : '') + '</div>';
    });
    h += '<div class="pill dim">' + (S.net === 'ethernet' ? I.eth : S.net === 'wifi' ? I.wifi : I.off) + '</div>';
    h += '<div class="iconbtn" data-f="' + act('gear', { name: 'Settings', select: () => openSheet() }) + '">' + I.gear + '</div>';
    const keep = cur() && cur().getAttribute('data-f') === 'gear';
    $('status').innerHTML = h;
    bindMouse($('status'));
    if (keep) setFocus($('status').querySelector('[data-f="gear"]'));
    renderHints();
  }

  function renderApps() {
    $('grid').innerHTML = S.apps.map(a => tileHtml(a, act('app:' + a.pkg, {
      name: a.label, select: () => launch(a.pkg), hold: () => appMenu(a.pkg),
    }))).join('');
    $('appcount').textContent = S.apps.length + ' apps';
    bindMouse($('grid'));
  }

  // ================================================================ background photo
  let bgA = true;
  function showBg(photo, fallbackIndex) {
    const el = bgA ? $('phA') : $('phB'), old = bgA ? $('phB') : $('phA');
    bgA = !bgA;
    el.classList.toggle('alt', Math.random() < .5);
    el.style.backgroundImage = photo ? 'url("' + photo.full + '")' : L.FALLBACK[fallbackIndex || 0];
    el.style.backgroundColor = photo ? photo.color : '';
    void el.offsetWidth;
    el.classList.add('on'); old.classList.remove('on');
    $('credit').innerHTML = photo ? (photo.mock ? 'Sample artwork · the app shows Unsplash photos here' : 'Photo by ' + esc(photo.name) + ' on Unsplash') : (U.hasKey() ? '' : 'Add an Unsplash key in Settings for photo backgrounds');
  }

  async function nextBackground(force) {
    const rotate = L.pref('rotate');
    const cur = store.get('bg', null);
    const due = !cur || force || (rotate === 'hour' && Date.now() - cur.at > 3600e3) ||
      (rotate === 'day' && new Date(cur.at).toDateString() !== new Date().toDateString());
    if (cur && !due) { if (!S.photo || S.photo.id !== cur.photo.id) { S.photo = cur.photo; showBg(cur.photo); } return; }
    try {
      const list = await U.photos(L.pref('topic'));
      const pool = list.filter(p => !cur || p.id !== cur.photo.id);
      const p = pool[Math.floor(Math.random() * pool.length)] || list[0];
      await setBackground(p);
    } catch (e) {
      if (cur) { S.photo = cur.photo; showBg(cur.photo); }
      else showBg(null, new Date().getDate() % L.FALLBACK.length);
      if (e.message === 'limit') toast('Unsplash hourly limit reached — trying again later');
      else if (e.message === 'key' && L.isNative && U.hasKey()) toast('Unsplash didn’t accept the access key');
    }
  }
  async function setBackground(p, fixed) {
    try { await U.preload(p.full); } catch (e) { /* show anyway */ }
    S.photo = p;
    store.set('bg', { at: Date.now(), photo: p });
    if (fixed) store.set('rotate', 'never');
    showBg(p);
    U.track(p);
  }

  // ================================================================ views
  // home → apps / sheet / gallery / menu, as a stack; Back pops.
  function setView(v) {
    document.body.classList.remove('v-' + S.view);
    S.view = v;
    document.body.classList.add('v-' + v);
    renderHints();
  }
  function push(v) { S.stack.push({ view: S.view, focus: cur() && cur().getAttribute('data-f') }); setView(v); }
  function pop() {
    const prev = S.stack.pop(); if (!prev) return false;
    setView(prev.view);
    const el = prev.focus && layer().querySelector('[data-f="' + cssEsc(prev.focus) + '"]');
    setFocus(el || first());
    return true;
  }
  const cssEsc = s => (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/["\\]/g, '\\$&');
  function layer() {
    return { home: $('home'), apps: $('apps'), sheet: $('sheet'), gallery: $('gallery'), menu: $('menu') }[S.view];
  }
  const first = () => layer().querySelector('[data-f]');

  function openApps() { renderApps(); push('apps'); $('grid').style.transform = ''; setFocus(first()); }

  // ---------------------------------------------------------------- settings
  function openSheet() { push('sheet'); renderSheet(); setFocus(first()); }
  function renderSheet(keepId) {
    const rot = { hour: 'Every hour', day: 'Every day', never: 'Off' }[L.pref('rotate')] || 'Every hour';
    const homeTxt = S.home === 'off' ? 'Set up' : 'On';
    const items = [
      ['sec', 'Background'],
      ['bg.topic', 'Photo topic', L.pref('topicTitle'), () => openTopics('topic')],
      ['bg.pick', 'Choose a photo', '', () => openPhotos()],
      ['bg.rotate', 'Change photo', rot, () => { const o = ['hour', 'day', 'never']; store.set('rotate', o[(o.indexOf(L.pref('rotate')) + 1) % 3]); renderSheet('bg.rotate'); }],
      ['bg.next', 'Next photo now', '', () => { nextBackground(true); toast('Loading a new photo…'); }],
      ['sec', 'Screensaver'],
      ['sv.topic', 'Screensaver topic', L.pref('saverTopicTitle'), () => openTopics('saverTopic')],
      ['sv.preview', 'Preview screensaver', '', () => { closeAll(); startSaver(); }],
      ['sv.set', 'Use Lumen as the screensaver', '', () => N.openScreensaverSettings()],
      ['sec', 'General'],
      ['g.clock', 'Clock', L.pref('h24') ? '24-hour' : '12-hour', () => { store.set('h24', !L.pref('h24')); renderSheet('g.clock'); renderStatus(); }],
      ['g.home', 'Home button opens Lumen', homeTxt, () => S.home === 'off' ? (toast('Turn on “Lumen Home button” in Accessibility'), setTimeout(() => N.openHomeSettings(), 800)) : toast('Already on')],
      ['g.key', 'Unsplash access key', L.isNative ? (store.get('key', '') ? 'Custom' : (N.unsplashKey() ? 'Built in' : 'Not set')) : 'Preview', () => keyMenu()],
      ['g.shield', 'SHIELD settings', '', () => N.openSettings()],
    ];
    $('list').innerHTML = items.map(it => it[0] === 'sec'
      ? '<div class="sec">' + it[1] + '</div>'
      : '<div class="item" data-f="' + act(it[0], { select: it[3] }) + '"><span>' + it[1] + '</span><span class="v">' + esc(it[2] || '') + '</span></div>').join('');
    bindMouse($('list'));
    $('list').style.transform = '';
    if (keepId) setFocus($('list').querySelector('[data-f="' + keepId + '"]'));
  }

  // ---------------------------------------------------------------- gallery: topics + photos
  async function openTopics(which) {
    push('gallery');
    $('gtitle').textContent = which === 'topic' ? 'Background topic' : 'Screensaver topic';
    $('gsub').textContent = 'Unsplash';
    $('ggrid').innerHTML = ''; $('gempty').textContent = 'Loading…';
    try {
      const topics = await U.topics();
      $('gempty').textContent = '';
      const curSlug = L.pref(which);
      $('ggrid').innerHTML = topics.map(t => '<div class="thumb" data-f="' + act('t:' + t.slug, {
        name: t.title,
        select: () => { store.set(which, t.slug); store.set(which + 'Title', t.title); if (which === 'topic') nextBackground(true); pop(); renderSheet(which === 'topic' ? 'bg.topic' : 'sv.topic'); },
      }) + '" style="background-image:url(&quot;' + esc(t.cover) + '&quot;)">' + (t.slug === curSlug ? '<span class="tick">' + I.check + '</span>' : '') +
        '<div class="cap">' + esc(t.title) + '</div></div>').join('');
      afterGallery();
    } catch (e) { galleryError(e); }
  }
  async function openPhotos() {
    push('gallery');
    $('gtitle').textContent = 'Choose a photo';
    $('gsub').textContent = L.pref('topicTitle') + ' · Unsplash';
    $('ggrid').innerHTML = ''; $('gempty').textContent = 'Loading…';
    try {
      const list = await U.photos(L.pref('topic'));
      $('gempty').textContent = '';
      $('ggrid').innerHTML = list.map(p => '<div class="thumb" data-f="' + act('p:' + p.id, {
        name: p.name, select: () => { setBackground(p, true); toast('Background set · photo changes are now off'); pop(); renderSheet('bg.pick'); },
      }) + '" style="background-image:url(&quot;' + esc(p.thumb) + '&quot;)">' + (S.photo && S.photo.id === p.id ? '<span class="tick">' + I.check + '</span>' : '') +
        '<div class="cap"><div class="by">' + esc(p.name) + '</div></div></div>').join('');
      afterGallery();
    } catch (e) { galleryError(e); }
  }
  function afterGallery() { $('ggrid').style.transform = ''; bindMouse($('ggrid')); if (S.view === 'gallery') setFocus(first()); }
  function galleryError(e) {
    $('gempty').textContent = e.message === 'key' ? 'Photos need an Unsplash access key. Add one in Settings › Unsplash access key, or build the app with UNSPLASH_ACCESS_KEY set.'
      : e.message === 'limit' ? 'Unsplash’s hourly limit has been reached. Try again in a little while.'
      : 'Couldn’t reach Unsplash. Check the network and try again.';
  }

  // ---------------------------------------------------------------- small menus
  function menu(title, items, extraHtml) {
    push('menu');
    $('mtitle').textContent = title;
    $('mbody').innerHTML = (extraHtml || '') + items.map((it, i) => '<div class="item" data-f="' + act('m' + i, { select: it[1] }) + '"><span>' + esc(it[0]) + '</span></div>').join('');
    bindMouse($('mbody'));
    setFocus(first());
  }
  function favMenu(pkg) {
    const a = S.byPkg[pkg];
    menu(a.label, [
      ['Move', () => { pop(); S.moving = pkg; renderDock(); setFocus(dockTile(pkg)); toast('Use ◀ ▶ to move it, then select to drop it'); }],
      ['Remove from favourites', () => { saveFavs(S.favs.filter(p => p !== pkg)); pop(); renderDock(); setFocus(first()); }],
      ['App info', () => { pop(); N.appInfo(pkg); }],
    ]);
  }
  function appMenu(pkg) {
    const a = S.byPkg[pkg], fav = S.favs.indexOf(pkg) >= 0;
    menu(a.label, [
      [fav ? 'Remove from favourites' : 'Add to favourites', () => { saveFavs(fav ? S.favs.filter(p => p !== pkg) : S.favs.concat(pkg)); renderDock(); pop(); toast(fav ? 'Removed from favourites' : 'Added to favourites'); }],
      ['App info', () => { pop(); N.appInfo(pkg); }],
    ]);
  }
  function keyMenu() {
    if (!L.isNative) { toast('The preview uses sample images'); return; }
    menu('Unsplash access key', [
      ['Save', () => { const v = $('keyin').value.trim(); store.set('key', v); N.hideKeyboard(); store.set('cache.photos.' + L.pref('topic'), null); pop(); renderSheet('g.key'); nextBackground(true); }],
      ['Use built-in key', () => { store.set('key', ''); N.hideKeyboard(); pop(); renderSheet('g.key'); nextBackground(true); }],
    ], '<div class="note">Free from unsplash.com/developers (create an app, copy its Access Key). Press OK on the box to type.</div>' +
      '<div class="field"><input id="keyin" spellcheck="false" autocomplete="off" value="' + esc(store.get('key', '')) + '" placeholder="Access key"></div>');
    const box = $('keyin');
    act('m.key', { select: () => { box.focus(); N.showKeyboard(); } });
    box.parentElement.setAttribute('data-f', 'm.key');
    setFocus(box.parentElement);
  }
  function saveFavs(list) { S.favs = list; store.set('favs', list); }
  const dockTile = pkg => $('track').querySelector('[data-f="fav:' + cssEsc(pkg) + '"]');
  function closeAll() { while (S.stack.length) pop(); }

  // ================================================================ focus + navigation
  const cur = () => document.querySelector('.focus[data-f]');
  function setFocus(el) {
    if (!el) return;
    const old = cur(); if (old && old !== el) old.classList.remove('focus');
    el.classList.add('focus');
    S.focus[S.view] = el.getAttribute('data-f');
    keepVisible(el);
    if (S.view === 'home') showName(el);
    if (S.view === 'apps') $('appcount').textContent = (acts[el.getAttribute('data-f')] || {}).name || '';
  }
  let nameTimer;
  function showName(el) {
    const a = acts[el.getAttribute('data-f')] || {};
    const n = $('appname'); const txt = el.closest('#track') ? (a.name || '') : '';
    if (n.textContent === txt) return;
    n.classList.add('swap'); clearTimeout(nameTimer);
    nameTimer = setTimeout(() => { n.textContent = txt; n.classList.remove('swap'); }, 90);
  }
  function keepVisible(el) {
    const box = el.closest('.gridbox, .sheet');
    if (el.closest('#track')) {
      const tr = $('track'), view = window.innerWidth, pad = tr.firstElementChild ? tr.firstElementChild.offsetLeft : 0;
      let x = tr._x || 0; const l = el.offsetLeft, w = el.offsetWidth;
      if (l - x < pad) x = l - pad; else if (l + w - x > view - pad) x = l + w - view + pad;
      tr._x = Math.max(0, x); tr.style.transform = 'translateX(' + (-tr._x) + 'px)';
    } else if (box) {
      const inner = box.querySelector('.grid, .list'); if (!inner) return;
      const view = box.clientHeight; let y = inner._y || 0;
      const t = el.offsetTop, h = el.offsetHeight, m = view * .18;
      if (t - y < m) y = t - m; else if (t + h - y > view - m) y = t + h - view + m;
      inner._y = Math.max(0, y); inner.style.transform = 'translateY(' + (-inner._y) + 'px)';
    }
  }
  function move(dir) {
    if (S.moving && S.view === 'home' && (dir === 'left' || dir === 'right')) return shift(dir === 'left' ? -1 : 1);
    const c = cur(), items = Array.from(layer().querySelectorAll('[data-f]'));
    if (!c || !layer().contains(c)) { setFocus(items[0]); return; }
    const r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bs = Infinity;
    for (const el of items) {
      if (el === c) continue;
      const q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
      let main, cross;
      if (dir === 'left') { if (q.right > r.left + 4) continue; main = r.left - q.right; cross = Math.abs(y - cy); }
      else if (dir === 'right') { if (q.left < r.right - 4) continue; main = q.left - r.right; cross = Math.abs(y - cy); }
      else if (dir === 'up') { if (q.bottom > r.top + 4) continue; main = r.top - q.bottom; cross = Math.abs(x - cx); }
      else { if (q.top < r.bottom - 4) continue; main = q.top - r.bottom; cross = Math.abs(x - cx); }
      const s = main + cross * 2.2;
      if (s < bs) { bs = s; best = el; }
    }
    if (best) setFocus(best);
    else if (S.view === 'home' && dir === 'down' && c.closest('#track')) openApps();
  }
  function shift(d) {
    const i = S.favs.indexOf(S.moving), k = i + d;
    if (k < 0 || k >= S.favs.length) return;
    const list = S.favs.slice(); list.splice(i, 1); list.splice(k, 0, S.moving);
    saveFavs(list); renderDock(); setFocus(dockTile(S.moving));
  }

  // ================================================================ launching
  function launch(pkg) {
    const t = cur(); if (t) { t.style.transition = 'transform .3s var(--ease)'; t.style.transform = 'scale(1.18)'; }
    $('launch').classList.add('on');
    setTimeout(() => {
      if (N.launch(pkg) !== 'ok') toast('Couldn’t open that app');
      setTimeout(() => { $('launch').classList.remove('on'); if (t) { t.style.transform = ''; t.style.transition = ''; } }, L.isNative ? 1200 : 600);
    }, 260);
  }

  // ================================================================ screensaver (preview inside the launcher)
  function startSaver() { S.saverOn = true; $('saver').classList.add('on'); window.LumenSaver.start($('saver')); }
  function stopSaver() { S.saverOn = false; $('saver').classList.remove('on'); window.LumenSaver.stop(); }

  // ================================================================ input
  function kindOf(id) {
    if (id == null || id < 0) return 'remote';
    const c = S.controllers.find(x => x.id === id);
    return c ? (c.xbox ? 'xbox' : 'pad') : 'remote';
  }
  window.LumenInput = function (a, id) {
    const k = kindOf(id);
    if (k !== S.lastKind) { S.lastKind = k; renderHints(); }
    handle(a);
  };
  function handle(a) {
    if (S.saverOn) { stopSaver(); return; }
    if (S.moving && (a === 'select' || a === 'back')) { const p = S.moving; S.moving = null; renderDock(); setFocus(dockTile(p)); return; }
    switch (a) {
      case 'up': case 'down': case 'left': case 'right': return move(a);
      case 'select': { const c = cur(); if (c && c.id === 'keyin') return; const o = c && acts[c.getAttribute('data-f')]; if (o && o.select) o.select(); return; }
      case 'hold': case 'options': { const c = cur(); const o = c && acts[c.getAttribute('data-f')]; if (o && o.hold) o.hold(); return; }
      case 'back': if (!pop() && S.view === 'home') setFocus(first()); return;
      case 'apps': return S.view === 'apps' ? pop() : (closeAll(), openApps());
      case 'menu': return S.view === 'sheet' ? pop() : (closeAll(), openSheet());
      case 'home': closeAll(); setFocus($('track').firstElementChild); return;
    }
  }
  document.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT' && e.key !== 'Enter' && e.key !== 'Escape') return;
    const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'select', ' ': 'select',
      Escape: 'back', Backspace: 'back', o: 'options', ContextMenu: 'options', a: 'apps', s: 'menu', z: 'saver' }[e.key];
    if (!m) return; e.preventDefault();
    if (S.lastKind !== 'keyboard') { S.lastKind = 'keyboard'; renderHints(); }
    if (m === 'saver') return S.saverOn ? stopSaver() : startSaver();
    handle(m);
  });
  function bindMouse(root) {
    root.querySelectorAll('[data-f]').forEach(el => {
      if (el._m) return; el._m = 1;
      el.addEventListener('mouseenter', () => { document.body.classList.add('mouse'); setFocus(el); });
      el.addEventListener('click', () => { setFocus(el); handle('select'); });
    });
  }

  // Button prompts in menus follow the controller in hand: Xbox colours, other pads, or the remote.
  function renderHints() {
    const k = S.lastKind || (S.controllers.some(c => c.xbox) ? 'xbox' : S.controllers.length ? 'pad' : (L.isNative ? 'remote' : 'keyboard'));
    const g = (c, t) => '<span class="g ' + c + '">' + t + '</span>';
    const pads = k === 'xbox' || k === 'pad';
    const sel = pads ? g('a', 'A') : k === 'remote' ? g('sq', 'OK') : g('sq', '↵');
    const back = pads ? g('b', 'B') : k === 'remote' ? g('sq', 'BACK') : g('sq', 'Esc');
    const opt = pads ? g('x', 'X') : k === 'remote' ? g('sq', 'Hold OK') : g('sq', 'O');
    const all = pads ? g('y', 'Y') : k === 'remote' ? g('sq', 'Hold OK') : g('sq', 'A');
    const hint = (gl, t) => '<span class="k">' + gl + t + '</span>';
    const cls = 'foot' + (k === 'xbox' ? ' xbox' : '');
    document.querySelectorAll('.foot').forEach(f => { f.className = cls; });
    $('afoot').innerHTML = hint(sel, 'Open') + hint(opt, 'Options') + hint(back, 'Back');
    $('sfoot').innerHTML = hint(sel, 'Select') + hint(back, 'Close');
    $('gfoot').innerHTML = hint(sel, 'Choose') + hint(back, 'Back');
    $('mfoot').innerHTML = hint(sel, 'Select') + hint(back, 'Cancel');
    $('hintline').className = 'hintline' + (k === 'xbox' ? ' xbox' : '');
    $('hintline').innerHTML = S.view === 'home' ? hint(opt, 'Options') + (pads ? hint(all, 'All apps') : '') : '';
  }

  let toastT;
  function toast(t) { const el = $('toast'); el.innerHTML = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3800); }

  // ================================================================ events from Java
  window.LumenEvent = function (name) {
    if (name === 'apps') { loadApps(); renderDock(); if (S.view === 'apps') renderApps(); if (!cur()) setFocus(first()); }
    else if (name === 'home') { if (S.saverOn) stopSaver(); closeAll(); setFocus($('track').firstElementChild); }
    else if (name === 'resume') { $('launch').classList.remove('on'); refreshStatus(); renderStatus(); nextBackground(false); }
    else { refreshStatus(); renderStatus(); }
  };

  // ================================================================ boot
  loadApps(); refreshStatus();
  document.body.classList.add('v-home');
  renderDock(); renderStatus();
  $('track').classList.add('enter');
  setTimeout(() => $('track').classList.remove('enter'), 1200);
  setFocus($('track').firstElementChild);
  nextBackground(false);
  setInterval(renderStatus, 10000);
  setInterval(() => nextBackground(false), 5 * 60e3);

  // ================================================================ desktop mock of the Java bridge
  function mockNative() {
    const q = new URLSearchParams(location.search);
    const list = [
      ['com.nvidia.geforcenow', 'GeForce NOW', '#76b900'], ['com.retroarch.aarch64', 'RetroArch', '#c9c9c9'],
      ['com.google.android.youtube.tv', 'YouTube', '#e62117'], ['tv.onyx.app', 'ONYX', '#e0a050'],
      ['com.limelight', 'Moonlight', '#6fa8dc'], ['com.valvesoftware.steamlink', 'Steam Link', '#3d7ab8'],
      ['com.netflix.ninja', 'Netflix', '#b20710'], ['com.amazon.amazonvideo.livingroom', 'Prime Video', '#1a98ff'],
      ['com.disney.disneyplus', 'Disney+', '#1f3fae'], ['com.plexapp.android', 'Plex', '#e5a00d'],
      ['com.spotify.tv.android', 'Spotify', '#1db954'], ['org.videolan.vlc', 'VLC', '#ff8800'],
      ['org.xbmc.kodi', 'Kodi', '#17b2e7'], ['com.nvidia.tegrazone3', 'NVIDIA Games', '#76b900'],
      ['com.android.chrome', 'Browser', '#8e9aa6'],
    ];
    const col = {}; list.forEach(a => { col[a[0]] = a[2]; });
    const pad = q.get('pad') || 'xbox';
    return {
      apps: () => JSON.stringify(list.map(a => ({ pkg: a[0], label: a[1], banner: a[0] !== 'com.android.chrome' }))),
      controllers: () => JSON.stringify(pad === 'none' ? [] : pad === 'two'
        ? [{ id: 5, name: 'Xbox Wireless Controller', xbox: true, battery: 72 }, { id: 6, name: 'Xbox Wireless Controller', xbox: true, battery: 18 }]
        : [{ id: 5, name: 'Xbox Wireless Controller', xbox: true, battery: pad === 'low' ? 8 : 72 }]),
      network: () => JSON.stringify({ type: q.get('net') || 'wifi' }),
      homeOverride: () => 'on',
      launch: () => 'ok', appInfo: () => toast('(preview) App info'), openSettings: () => toast('(preview) SHIELD settings'),
      openHomeSettings: () => {}, openScreensaverSettings: () => toast('(preview) Opens Settings › Screen saver'),
      unsplashKey: () => 'preview', showKeyboard: () => {}, hideKeyboard: () => {},
      // Stand-in artwork: on the SHIELD every tile is the app's own banner.
      art: (pkg, kind) => {
        const a = list.find(x => x[0] === pkg) || [pkg, pkg, '#666'], c = col[pkg] || '#666', name = esc(a[1]);
        const svg = kind === 'banner'
          ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="' + c + '"/><rect width="320" height="180" fill="url(#g)"/><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient></defs><text x="160" y="102" text-anchor="middle" font-family="Roboto,Arial,sans-serif" font-weight="700" font-size="' + (a[1].length > 10 ? 28 : 36) + '" fill="#fff">' + name + '</text></svg>'
          : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect x="6" y="6" width="84" height="84" rx="22" fill="' + c + '"/><circle cx="48" cy="48" r="20" fill="none" stroke="#fff" stroke-width="7"/></svg>';
        return 'data:image/svg+xml,' + encodeURIComponent(svg);
      },
    };
  }
})();
