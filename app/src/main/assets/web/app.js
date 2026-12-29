/* Lumen launcher UI. On the SHIELD, LumenNative is Bridge.java; in a desktop browser a mock stands in. */
(function () {
  'use strict';
  const L = window.Lumen, store = L.store, U = L.unsplash;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const N = L.N || mockNative();
  window.LumenAppNative = N;
  const M = () => window.LumenMedia;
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
    tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="12.5" rx="2"/><path d="M8 21h8M12 17.5V21M9 2.5l3 2.5 3-2.5"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9zM19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z"/></svg>',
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
    // Portrait posters sit whole over a blurred copy; landscape stills fill the card.
    // A live CSS blur on every card was too heavy for the SHIELD's GPU and stalled the row animations,
    // so the backdrop is the poster drawn once into a tiny canvas and stretched, which looks the same.
    orient(el) {
      if (el.naturalHeight <= el.naturalWidth * 1.05) return;
      const t = el.parentElement; t.classList.add('portrait');
      try {
        const c = document.createElement('canvas'); c.width = 24; c.height = 14;
        const x = c.getContext('2d'); x.filter = 'blur(1px)';
        x.drawImage(el, 0, el.naturalHeight * .3, el.naturalWidth, el.naturalWidth * 9 / 16, 0, 0, 24, 14);
        t.style.backgroundImage = 'linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,.45)), url(' + c.toDataURL() + ')';
      } catch (e) { /* plain dark backdrop */ }
    },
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

  // Home: Spotlight (new films and series, Trakt), Apps, Up next and New tonight (Trakt). Empty rows are left out.
  const ROWS = { cw: [], spot: [], upnext: [], tonight: [], favs: [], trendM: [], trendS: [] };
  S.spotI = 0; S.spotAt = Date.now();
  function mediaCard(x, open, hold) {
    const id = act(x.id, { name: x.title, sub: [x.sub, x.note].filter(Boolean).join(' · '), select: () => openMedia(x, open), hold });
    const u = L.art(x.art);
    return '<div class="tile media' + (u ? '' : ' noart') + (x.kind === 'live' ? ' logo' : '') + '" data-f="' + esc(id) + '">' +
      (u ? '<img class="fg" alt="" src="' + esc(u) + '" onload="LumenUI.orient(this)" onerror="this.parentElement.classList.add(\'noart\')">' : '') +
      '<div class="mcap"><div class="mt">' + esc(x.title) + '</div>' + (x.sub ? '<div class="ms">' + esc(x.sub) + '</div>' : '') + '</div>' +
      (x.pct ? '<i class="bar"><b style="width:' + x.pct + '%"></b></i>' : '') + '</div>';
  }
  const rowHtml = (key, label, inner) => '<section class="row" data-row="' + key + '"><div class="rhead"><span class="rl">' + label +
    '</span><span class="ri"></span></div><div class="track" id="' + (key === 'apps' ? 'track' : 'track-' + key) + '">' + inner + '</div></section>';

  // ---------------------------------------------------------------- calm re-renders
  // Coming back from an app fires several refreshes in a row (resume, controllers reconnecting, network,
  // ONYX/Trakt updates). Rebuilding the page each time recreated the highlighted card, so its zoom replayed
  // from 100% again and again: the jitter. Now a part is only rebuilt when its content changed, and a
  // rebuilt highlight comes back at full size without animating.
  function setHTML(el, html) {
    if (!el || el._h === html) return false;
    el._h = html; el.innerHTML = html; return true;
  }
  function refocus(el) {
    if (!el) return;
    el.classList.add('nofx'); setFocus(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('nofx')));
  }
  function swapNode(old, html, parent) {
    if (old && old._h === html) return old;
    const t = document.createElement('div'); t.innerHTML = html;
    const n = t.firstElementChild; n._h = html;
    const wasFocus = old && old.classList.contains('focus');
    if (old) old.replaceWith(n); else parent.appendChild(n);
    if (wasFocus) refocus(n);
    return n;
  }

  // ---------------------------------------------------------------- hero slots
  // Two big cards: TV (ONYX by default) and game streaming (GeForce NOW by default). Hold OK to reassign.
  const HERO = {
    tv: { key: 'hero.tv', prefer: ['tv.onyx.app'], title: () => 'TV', sub: 'Live Channels & Streams', icon: 'tv', label: 'TV' },
    game: { key: 'hero.game', prefer: ['com.nvidia.geforcenow'], title: a => a ? a.label : 'GeForce NOW', sub: '', icon: 'pad', label: 'GeForce NOW' },
  };
  function heroPkg(slot) {
    const h = HERO[slot], v = store.get(h.key, null);
    if (v && S.byPkg[v]) return v;
    return h.prefer.find(p => S.byPkg[p]) || null;
  }
  const isHero = pkg => pkg === heroPkg('tv') || pkg === heroPkg('game');
  function assignHero(slot, pkg) {
    store.set(HERO[slot].key, pkg); renderDock();
    toast(esc(S.byPkg[pkg] ? S.byPkg[pkg].label : 'App') + ' is now on the ' + HERO[slot].label + ' card');
  }
  function heroHtml(slot) {
    const h = HERO[slot], pkg = heroPkg(slot), a = pkg && S.byPkg[pkg];
    const id = act('hero:' + slot, {
      name: h.title(a),
      select: () => (pkg ? launch(pkg) : openApps(slot)),
      hold: () => openApps(slot),
    });
    let art;
    if (a && a.banner) art = '<img class="hb" alt="" src="' + img(pkg, 'banner') + '" onerror="this.remove()">';
    else if (a) art = '<div class="hfb"><img alt="" src="' + img(pkg, 'icon') + '"></div>';
    else art = '<div class="hfb">' + I[h.icon] + '</div>';
    let foot = '';
    if (slot === 'game') {
      const pad = S.controllers.length > 0, net = S.net !== 'none';
      foot = '<div class="hstat"><span class="dot ' + (net ? 'ok' : 'warn') + '"></span>' + (net ? (S.net === 'ethernet' ? 'Ethernet' : 'Wi-Fi') : 'Offline') +
        '<span class="sep"></span>' + I.pad + '<span class="' + (pad ? 'ready' : '') + '">' + (pad ? 'Controller Ready' : 'No Gamepad') + '</span></div>';
    }
    return '<div class="hero ' + slot + (a ? '' : ' empty') + '" data-f="' + id + '">' + art +
      '<div class="hscrim"></div><div class="hcap"><div class="ht">' + esc(h.title(a)) + '</div>' +
      '<div class="hs">' + esc(a ? (h.sub || '') : 'Hold OK to choose an app') + '</div>' + foot + '</div></div>';
  }

  const MEDIA_ROWS = ['spot', 'favs', 'upnext', 'tonight', 'trendM', 'trendS'];
  // TMDB artwork: saved pictures go straight in; new lookups run in the background and redraw once.
  let tmT = null, tmBusy = false;
  function enrichArt() {
    const m = M(); if (!m || !m.tmdb.available()) return;
    clearTimeout(tmT);
    tmT = setTimeout(async () => {
      if (tmBusy) { enrichArt(); return; }
      tmBusy = true;
      try { if (await m.tmdb.enrich([].concat(...MEDIA_ROWS.map(k => ROWS[k])))) renderDock(); }
      catch (e) { if (e.fatal) toast('TMDB didn’t accept the API key. Check it in Set up from your phone.'); }
      tmBusy = false;
    }, 400);
  }

  function renderDock() {
    const mm = M(); if (mm && mm.tmdb.available()) MEDIA_ROWS.forEach(k => mm.tmdb.applyKnown(ROWS[k]));
    const c0 = cur(), keep = c0 && $('home').contains(c0) ? c0.getAttribute('data-f') : null;
    let changed = false;
    ['tv', 'game'].forEach(slot => {
      const old = $('heroes').querySelector('.hero.' + slot), html = heroHtml(slot);
      if (!old || old._h !== html) { swapNode(old, html, $('heroes')); changed = true; }
    });
    let apps = '';
    S.favs.filter(p => !isHero(p)).forEach(pkg => {
      const a = S.byPkg[pkg];
      apps += tileHtml(a, act('fav:' + pkg, { name: a.label, select: () => launch(pkg), hold: () => favMenu(pkg) }), S.moving === pkg ? ' moving' : '');
    });
    apps += '<div class="tile add" data-f="' + act('dock:add', { name: 'All apps', select: () => openApps() }) + '">' + I.grid + '</div>';
    if (setHTML($('track'), apps)) changed = true;
    const m = M();
    let h = '';
    h += spotHtml();
    if (ROWS.favs.length) h += rowHtml('favs', 'ONYX favourites', ROWS.favs.map(x => mediaCard(x, () => m.onyx.open(x))).join(''));
    if (ROWS.upnext.length) h += rowHtml('upnext', 'Up next', ROWS.upnext.map(x => mediaCard(x, () => m.trakt.open(x))).join(''));
    if (ROWS.tonight.length) h += rowHtml('tonight', 'New tonight', ROWS.tonight.map(x => mediaCard(x, () => m.trakt.open(x))).join(''));
    if (ROWS.trendM.length) h += rowHtml('trendm', 'Trending films', ROWS.trendM.map(x => mediaCard(x, () => m.trakt.open(x), () => mediaMenu(x))).join(''));
    if (ROWS.trendS.length) h += rowHtml('trends', 'Trending series', ROWS.trendS.map(x => mediaCard(x, () => m.trakt.open(x), () => mediaMenu(x))).join(''));
    const rowsChanged = setHTML($('rows'), h);
    if (rowsChanged) changed = true;
    const parts = [h.indexOf('spotrow') >= 0 ? 'Spotlight' : '', ROWS.favs.length ? 'ONYX favourites' : '', ROWS.upnext.length ? 'Up next' : '', ROWS.trendM.length || ROWS.trendS.length ? 'Trending' : ''].filter(Boolean);
    setHTML($('peek'), h ? '<span>' + esc(parts.join(' · ')) + '</span><i>▾</i>' : '');
    if (!changed) return;
    bindMouse($('home'));
    if (rowsChanged) spotPaint(true);
    const el = keep && $('home').querySelector('[data-f="' + cssEsc(keep) + '"]');
    if (el && S.view === 'home' && !el.classList.contains('focus')) refocus(el);
    else if (el && S.view === 'home') keepVisible(el);
    else layoutRows(cur());
  }

  // Rows start below the clock (bottom-aligned when they all fit). Going down a row that would fall off
  // the screen slides the rows up over the clock's space; the clock fades out until you come back up.
  function layoutRows(el) {
    const view = $('rowsview'), rows = $('rows');
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 20, V = view.clientHeight, H = rows.scrollHeight;
    const clear = Math.round(2.8 * rem);                     // bottom fade + room for the highlight's zoom
    const base = 0;
    let y = base;
    const row = el && el.closest && el.closest('.row');
    if (row) {
      const bottom = row.offsetTop + row.offsetHeight;
      if (y + bottom > V - clear) y = V - clear - bottom;
      if (y + row.offsetTop < 0) y = -row.offsetTop;
    }
    view.scrollTop = 0; view.scrollLeft = 0;   // the WebView must never scroll this box natively; only the transforms move it
    rows.style.transform = 'translate3d(0,' + y + 'px,0)';
  }

  // ================================================================ spotlight
  // One wide card that cycles through new films and series. ◀ ▶ step through them while it is highlighted;
  // otherwise it moves on by itself every 9 seconds. OK opens the title in ONYX.
  function spotHtml() {
    const m = M(), list = ROWS.spot;
    if (!list.length && m && m.trakt.available()) return '';   // still loading, or nothing new
    act('spot', {
      name: 'Spotlight',
      select: () => { const x = ROWS.spot[S.spotI]; if (x) openMedia(x, () => M().trakt.open(x)); else openSetup(); },
      hold: () => { const x = ROWS.spot[S.spotI]; if (x) mediaMenu(x); },
    });
    return '<section class="row spotrow" data-row="spot"><div class="spot" data-f="spot">' +
      '<div class="sbg on" id="sbgA"></div><div class="sbg" id="sbgB"></div><div class="sshade"></div>' +
      '<div class="sinfo" id="sinfo"></div><div class="sdots" id="sdots"></div></div></section>';
  }
  const fmtRun = n => n ? (n >= 60 ? Math.floor(n / 60) + 'h ' + (n % 60 ? (n % 60) + 'm' : '') : n + 'm').trim() : '';
  const cap = s => String(s || '').replace(/(^|-)\w/g, c => c.toUpperCase()).replace(/-/g, ' ');
  function spotInfo(x, measuring) {
    const meta = [x.year, x.rating ? '★ ' + x.rating.toFixed(1) : '', fmtRun(x.runtime), (x.genres || []).slice(0, 2).map(cap).join(', '), x.cert].filter(Boolean);
    return '<div class="sbadge">' + esc(x.badge || 'New') + '</div>' +
      (x.logo ? (measuring ? '<div class="slogo" style="height:5.6rem"></div>' : '<img class="slogo" alt="' + esc(x.title) + '" src="' + esc(L.art(x.logo)) + '" onerror="this.outerHTML=\'<div class=stitle>' + esc(x.title).replace(/'/g, '&#39;') + '</div>\'">')
        : '<div class="stitle">' + esc(x.title) + '</div>') +
      '<div class="smeta">' + meta.map(esc).join('<i>·</i>') + '</div>' +
      (x.overview ? '<div class="sover">' + esc(x.overview) + '</div>' : '');
  }
  // The card is as tall as the longest description in the current set (never shorter than 22rem), so
  // every summary shows in full and the card doesn't change height as it cycles.
  function spotFit() {
    const spot = document.querySelector('.spot'), box = $('sinfo'); if (!spot || !box) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 20;
    const m = document.createElement('div'); m.className = 'sinfo measure'; spot.appendChild(m);
    let h = box.scrollHeight;
    ROWS.spot.forEach(x => { m.innerHTML = spotInfo(x, true); h = Math.max(h, m.scrollHeight); });
    m.remove();
    spot.style.height = Math.ceil(Math.max(22 * rem, 2.2 * rem + h + 4 * rem)) + 'px';
  }
  function spotPaint(instant) {
    const box = $('sinfo'); if (!box) return;
    const list = ROWS.spot;
    if (!list.length) {
      box.innerHTML = '<div class="sbadge">Spotlight</div><div class="stitle">New films and series</div>' +
        '<div class="sover">Add a free Trakt Client ID to see what’s new each week. Select to set it up from your phone.</div>';
      $('sdots').innerHTML = ''; return;
    }
    S.spotI = ((S.spotI % list.length) + list.length) % list.length;
    const x = list[S.spotI];
    const info = spotInfo(x);
    $('sdots').innerHTML = list.map((_, i) => '<i' + (i === S.spotI ? ' class="on"' : '') + '></i>').join('');
    if (instant) spotFit();
    // cross-fade the backdrop once the next picture has loaded
    const a = $('sbgA'), b = $('sbgB'), front = a.classList.contains('on') ? a : b, back = front === a ? b : a;
    const u = L.art(x.wide || x.art);
    const show = () => {
      if (!$('sinfo')) return;
      if (instant) { front.style.backgroundImage = u ? 'url("' + u + '")' : ''; box.innerHTML = info; box.classList.remove('out'); return; }
      back.style.backgroundImage = u ? 'url("' + u + '")' : '';
      back.classList.add('on'); front.classList.remove('on');
      box.classList.add('out');
      setTimeout(() => { if ($('sinfo') === box) { box.innerHTML = info; box.classList.remove('out'); } }, 260);
    };
    if (!u) return show();
    const im = new Image(); im.onload = im.onerror = show; im.src = u;
  }
  function spotGo(d) {
    if (!ROWS.spot.length) return;
    S.spotI += d; S.spotAt = Date.now(); spotPaint(false);
    if (cur() && cur().getAttribute('data-f') === 'spot') showName(cur());
  }
  setInterval(() => {
    if (S.view === 'home' && !S.saverOn && !document.hidden && ROWS.spot.length > 1 && Date.now() - S.spotAt > 9000) spotGo(1);
  }, 1000);

  // Hold OK on a film or series: open it, or ask for more like it.
  function mediaMenu(x) {
    menu(x.title, [
      ['Open in ONYX', () => { pop(); openMedia(x, () => M().trakt.open(x)); }],
      ['More like this', () => { pop(); openSearch('More like ' + x.title + (x.year ? ' (' + x.year + ')' : ''), true); }],
    ]);
  }

  // Films, episodes and shows open in ONYX (Trakt titles as an ONYX search).
  function openMedia(x, open) {
    const t = cur(); if (t) { t.style.transition = 'transform .3s var(--ease)'; t.style.transform = 'scale(1.18)'; }
    $('launch').classList.add('on');
    setTimeout(() => {
      const r = open();
      if (r === 'missing') toast('ONYX isn’t installed on this TV');
      else if (r === 'old') toast('Update ONYX so Lumen can open this directly');
      setTimeout(() => { $('launch').classList.remove('on'); if (t) { t.style.transform = ''; t.style.transition = ''; } }, L.isNative ? 1200 : 600);
    }, 260);
  }

  async function refreshMedia(force) {
    const m = M(); if (!m) return;
    try { await refreshMediaRows(m, force); } finally { enrichArt(); }
  }
  async function refreshMediaRows(m, force) {
    ROWS.cw = m.onyx.ready() ? m.onyx.continueWatching() : [];
    ROWS.favs = m.onyx.ready() ? m.onyx.favourites() : [];
    if (!(m.trakt.available() && m.trakt.signedIn())) { ROWS.upnext = []; ROWS.tonight = []; }
    renderDock();
    if (m.onyx.ready()) {
      try { if (await m.onyx.pull()) { ROWS.cw = m.onyx.continueWatching(); ROWS.favs = m.onyx.favourites(); renderDock(); } } catch (e) { /* offline: keep what we have */ }
    }
    if (m.trakt.available()) {
      if (force) store.set('cache.spot', null);
      if (force) ['cache.trend.movies', 'cache.trend.shows'].forEach(k => store.set(k, null));
      try {
        const [tm, ts] = await Promise.all([m.trakt.trending('movies').catch(() => ROWS.trendM), m.trakt.trending('shows').catch(() => ROWS.trendS)]);
        const ids = l => l.map(x => x.id).join();
        if (ids(tm) !== ids(ROWS.trendM) || ids(ts) !== ids(ROWS.trendS)) { ROWS.trendM = tm; ROWS.trendS = ts; renderDock(); }
      } catch (e) { /* keep */ }
      try { const sp = await m.trakt.spotlight(); if (JSON.stringify(sp.map(x => x.id)) !== JSON.stringify(ROWS.spot.map(x => x.id))) { ROWS.spot = sp; renderDock(); } } catch (e) { /* keep */ }
    }
    if (m.trakt.available() && m.trakt.signedIn()) {
      if (force) ['cache.upnext', 'cache.watchlist'].forEach(k => store.set(k, null));
      try { await m.trakt.ensureFresh(); ROWS.upnext = await m.trakt.upNext(); renderDock(); } catch (e) { /* keep */ }
      try { ROWS.tonight = await m.trakt.tonight(); renderDock(); } catch (e) { /* keep */ }
    }
  }

  // Top bar: greeting on the left; Search, Apps, network, controller (opens Bluetooth), TV settings,
  // Lumen settings and the clock on the right. It sits at 65% until something in it is highlighted.
  function renderStatus() {
    const c = L.clock(), hr = new Date().getHours();
    $('greet').textContent = hr < 12 ? 'Good Morning' : hr < 18 ? 'Good Afternoon' : 'Good Evening';
    let pads = '';
    S.controllers.forEach(p => {
      let cls = 'bat', w = '', txt = '';
      if (p.wired) { cls += ' usb'; txt = 'USB'; }
      else if (p.battery == null || p.battery < 0) { cls += ' unk'; txt = ''; }
      else {
        const v = Math.max(0, Math.min(100, p.battery));
        if (v <= 15) cls += ' low'; else if (v <= 35) cls += ' mid';
        w = ' style="width:calc(' + v + '% - .2rem)"'; txt = v + '%';
        if (v <= 10 && !S.warned[p.id]) { S.warned[p.id] = 1; toast(esc(p.name) + ' battery is low (' + v + '%)'); }
        if (v > 20) delete S.warned[p.id];
      }
      pads += '<span class="' + cls + '" title="' + esc(p.name) + '"><i' + w + '></i></span>' + (txt ? '<span class="pct">' + txt + '</span>' : '');
    });
    const net = S.net !== 'none';
    let h = '<div class="tbtn" data-f="' + act('ask', { name: 'Search', select: () => openSearch('', false) }) + '">' + I.search + '<span>Search</span></div>' +
      '<div class="tbtn" data-f="' + act('allapps', { name: 'Apps', select: () => openApps() }) + '">' + I.grid + '<span>Apps</span></div>' +
      '<span class="netdot ' + (net ? 'ok' : 'warn') + '" title="' + (net ? S.net : 'offline') + '"></span>' +
      '<div class="tbtn pad' + (S.controllers.length ? ' on' : '') + '" data-f="' + act('bt', { name: 'Bluetooth', select: () => N.openBluetooth ? N.openBluetooth() : N.openSettings() }) + '">' + I.pad + pads + '</div>' +
      '<div class="tbtn ic" data-f="' + act('tvset', { name: 'TV settings', select: () => N.openSettings() }) + '">' + I.gear + '</div>' +
      '<div class="tbtn ic" data-f="' + act('gear', { name: 'Lumen settings', select: () => openSheet() }) + '">' + I.sliders + '</div>';
    if ($('clk').textContent !== c.time) $('clk').textContent = c.time;
    const kf = cur() && $('status').contains(cur()) ? cur().getAttribute('data-f') : null;
    if (setHTML($('status'), h)) {
      bindMouse($('status'));
      if (kf) refocus($('status').querySelector('[data-f="' + kf + '"]'));
    }
    // the GeForce NOW card's readiness line follows the network and controllers (rebuilt only if it changed)
    const g = $('heroes') && $('heroes').querySelector('.hero.game');
    if (g) { const n = swapNode(g, heroHtml('game'), $('heroes')); if (n !== g) bindMouse($('heroes')); }
    renderHints();
  }

  function renderApps() {
    const pick = S.pick;
    $('apptitle').textContent = pick ? 'Choose the app for the ' + HERO[pick].label + ' card' : 'All apps';
    $('grid').innerHTML = S.apps.map(a => tileHtml(a, act('app:' + a.pkg, {
      name: a.label,
      select: () => { if (pick) { S.pick = null; pop(); assignHero(pick, a.pkg); setFocus($('heroes').querySelector('.hero.' + pick)); } else launch(a.pkg); },
      hold: () => (pick ? null : appMenu(a.pkg)),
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
    if (S.view === 'setup') N.phoneStop();
    if (S.view === 'apps') S.pick = null;
    if (S.view === 'traktv') S.tpoll = null;
    setView(prev.view);
    const el = prev.focus && layer().querySelector('[data-f="' + cssEsc(prev.focus) + '"]');
    setFocus(el || first());
    return true;
  }
  const cssEsc = s => (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/["\\]/g, '\\$&');
  function layer() {
    return { home: $('home'), apps: $('apps'), sheet: $('sheet'), gallery: $('gallery'), menu: $('menu'), search: $('search'), setup: $('setup'), traktv: $('traktv') }[S.view];
  }
  const visible = el => el.offsetParent !== null || el.getClientRects().length > 0;
  const first = () => Array.from(layer().querySelectorAll('[data-f]')).find(visible) || null;

  function openApps(pick) {
    S.pick = typeof pick === 'string' ? pick : null;
    renderApps(); push('apps'); $('grid').style.transform = '';
    const curPkg = S.pick && heroPkg(S.pick);
    setFocus((curPkg && $('grid').querySelector('[data-f="app:' + cssEsc(curPkg) + '"]')) || first());
  }

  // ---------------------------------------------------------------- settings
  function openSheet() { push('sheet'); renderSheet(); setFocus(first()); }
  function renderSheet(keepId) {
    const homeTxt = S.home === 'off' ? 'Set up' : 'On';
    const items = [
      ['sec', 'Watching'],
      ['w.onyx', 'ONYX (for AI search)', M().onyx.ready() ? 'On · ' + (M().onyx.config().profile || 'main') : 'Set up', () => openSetup()],
      ['w.trakt', 'Trakt', M().trakt.signedIn() ? (M().trakt.user() || 'Signed in') : 'Sign in', () => M().trakt.signedIn() ? traktMenu() : openTrakt()],
      ['w.phone', 'Set up from your phone', 'Sync code, keys', () => openSetup()],
      ['sec', 'Screensaver'],
      ['sv.topic', 'Screensaver topic', L.pref('saverTopicTitle'), () => openTopics('saverTopic')],
      ['sv.preview', 'Preview screensaver', '', () => { closeAll(); startSaver(); }],
      ['sv.set', 'Use Lumen as the screensaver', '', () => N.openScreensaverSettings()],
      ['sec', 'General'],
      ['g.clock', 'Clock', L.pref('h24') ? '24-hour' : '12-hour', () => { store.set('h24', !L.pref('h24')); renderSheet('g.clock'); renderStatus(); }],
      ['g.home', 'Home button opens Lumen', homeTxt, () => S.home === 'off' ? (toast('Turn on “Lumen Home button” in Accessibility'), setTimeout(() => N.openHomeSettings(), 800)) : toast('Already on')],
      ['g.key', 'Unsplash key (screensaver)', L.isNative ? (store.get('key', '') ? 'Custom' : (N.unsplashKey() ? 'Built in' : 'Not set')) : 'Preview', () => keyMenu()],
      ['g.tmdb', 'TMDB artwork', M() && M().tmdb.available() ? 'On' : 'Off', () => toast(M() && M().tmdb.available()
        ? 'Large pictures and title logos from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.'
        : 'Add a free TMDB API key in Set up from your phone for large, sharp film and series pictures')],
      ['g.hero', 'TV card app', heroPkg('tv') ? S.byPkg[heroPkg('tv')].label : 'Choose', () => { closeAll(); openApps('tv'); }],
      ['g.game', 'GeForce NOW card app', heroPkg('game') ? S.byPkg[heroPkg('game')].label : 'Choose', () => { closeAll(); openApps('game'); }],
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
        select: () => { store.set(which, t.slug); store.set(which + 'Title', t.title); pop(); renderSheet(which === 'topic' ? 'bg.topic' : 'sv.topic'); },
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
      ['Launch', () => { pop(); launch(pkg); }],
      ['App info', () => { pop(); N.appInfo(pkg); }],
      ['Assign to TV', () => { pop(); assignHero('tv', pkg); setFocus($('heroes').querySelector('.hero.tv')); }],
      ['Assign to GeForce NOW', () => { pop(); assignHero('game', pkg); setFocus($('heroes').querySelector('.hero.game')); }],
      ['Move in the dock', () => { pop(); S.moving = pkg; renderDock(); setFocus(dockTile(pkg)); toast('Use ◀ ▶ to move it, then select to drop it'); }],
      ['Remove from the dock', () => { saveFavs(S.favs.filter(p => p !== pkg)); pop(); renderDock(); setFocus($('track').firstElementChild); }],
    ]);
  }
  function appMenu(pkg) {
    const a = S.byPkg[pkg], fav = S.favs.indexOf(pkg) >= 0;
    menu(a.label, [
      ['Assign to TV', () => { closeAll(); assignHero('tv', pkg); setFocus($('heroes').querySelector('.hero.tv')); }],
      ['Assign to GeForce NOW', () => { closeAll(); assignHero('game', pkg); setFocus($('heroes').querySelector('.hero.game')); }],
      [fav ? 'Remove from the dock' : 'Add to the dock', () => { saveFavs(fav ? S.favs.filter(p => p !== pkg) : S.favs.concat(pkg)); renderDock(); pop(); toast(fav ? 'Removed from the dock' : 'Added to the dock'); }],
      ['App info', () => { pop(); N.appInfo(pkg); }],
    ]);
  }
  function keyMenu() {
    if (!L.isNative) { toast('The preview uses sample images'); return; }
    menu('Unsplash access key', [
      ['Save', () => { const v = $('keyin').value.trim(); store.set('key', v); N.hideKeyboard(); pop(); renderSheet('g.key'); }],
      ['Use built-in key', () => { store.set('key', ''); N.hideKeyboard(); pop(); renderSheet('g.key'); }],
    ], '<div class="note">Free from unsplash.com/developers (create an app, copy its Access Key). Press OK on the box to type.</div>' +
      '<div class="field"><input id="keyin" readonly spellcheck="false" autocomplete="off" value="' + esc(store.get('key', '')) + '" placeholder="Access key"></div>');
    const box = $('keyin');
    act('m.key', { select: () => typeInto('key', 'Unsplash access key') });
    box.parentElement.setAttribute('data-f', 'm.key');
    setFocus(box.parentElement);
  }
  function saveFavs(list) { S.favs = list; store.set('favs', list); }
  const dockTile = pkg => $('track').querySelector('[data-f="fav:' + cssEsc(pkg) + '"]');
  function closeAll() { while (S.stack.length) pop(); }

  // ================================================================ search
  // Type or say anything: a title, an actor, a mood, "like X but funnier". Titles come from Trakt (every
  // film and series), ideas from Claude, and the ONYX button searches your own channels and playlist.
  const TRY = ['Something funny for tonight', 'A gripping thriller', 'Feel-good family film', 'Short episodes before bed', 'Best new series this year', 'Something visually stunning'];
  let sT = null, sRun = 0;
  function recentTitles() {
    const m = M(), out = [];
    try { (m.onyx.ready() ? m.onyx.continueWatching() : []).concat(ROWS.upnext).forEach(x => { if (x.title && out.indexOf(x.title) < 0) out.push(x.title); }); } catch (e) { /* none */ }
    return out;
  }
  // Typing: on the TV a native Android text box (Bridge.textInput) sends text back through LumenText;
  // in a desktop browser the page's own box is used.
  function typeInto(id, title) {
    const box = $(id === 'q' ? 'q' : 'keyin');
    const r = N.textInput ? N.textInput(id, title, box.value) : 'no';
    if (r !== 'ok') { box.readOnly = false; box.focus(); }
  }
  window.LumenText = function (id, text, done) {
    if (id === 'q') {
      if (S.view !== 'search') return;
      $('q').value = text;
      if (done) { clearTimeout(sT); runSearch(true); } else searchInput();
    } else if (id === 'key' && $('keyin')) { $('keyin').value = text; }
  };
  function openSearch(q, run) {
    if (S.view !== 'search') push('search');
    const box = $('q');
    box.value = q || '';
    act('q', { name: 'Search', select: () => typeInto('q', 'Search films, series and channels') });
    bindMouse($('search'));
    if (q && run) runSearch(true);
    else if (q) runSearch(false);
    else searchIdle();
    if (!q) setFocus($('search').querySelector('[data-f="q"]'));
  }
  function sect(label, inner, id) {
    return '<div class="ssec"' + (id ? ' id="' + id + '"' : '') + '><div class="sh">' + label + '</div>' + inner + '</div>';
  }
  function searchIdle() {
    const recent = recentTitles();
    const tries = (recent[0] ? ['More like ' + recent[0]] : []).concat(TRY);
    let h = sect('Try asking', '<div class="chips">' + tries.map((t, i) => '<div class="chip" data-f="' + act('try' + i, { select: () => { $('q').value = t; runSearch(true); } }) + '">' + I.spark + esc(t) + '</div>').join('') + '</div>');
    if (ROWS.spot.length) h += sect('New this month', '<div class="strk"><div class="track">' + ROWS.spot.map(x => scard(x)).join('') + '</div></div>');
    $('sbody').innerHTML = h;
    bindMouse($('search'));
  }
  function scard(x, why) {
    const id = act('s:' + x.id, { name: x.title, select: () => openMedia(x, () => M().trakt.open(x)), hold: () => mediaMenu(x) });
    const u = L.art(x.wide || x.art);
    const sub = [x.kind === 'show' ? 'Series' : x.kind === 'movie' ? 'Film' : '', x.year].filter(Boolean).join(' · ');
    return '<div class="scard" data-f="' + esc(id) + '"><div class="sart' + (u ? '' : ' noart') + '">' +
      (u ? '<img class="fg" alt="" src="' + esc(u) + '" onload="LumenUI.orient(this)" onerror="this.parentElement.classList.add(\'noart\')">' : '<span>' + esc(x.title) + '</span>') +
      '</div><div class="st">' + esc(x.title) + '</div><div class="ss">' + esc(sub) + '</div>' + (why ? '<div class="sw">' + esc(why) + '</div>' : '') + '</div>';
  }
  function searchInput() { clearTimeout(sT); sT = setTimeout(() => runSearch(false), 650); }
  // full: also ask Claude (on Search/Enter, or a suggestion); otherwise titles only, while typing.
  async function runSearch(full) {
    const q = $('q').value.trim(), m = M(), run = ++sRun;
    if (!q) { searchIdle(); return; }
    const keepIdeas = !full && $('s-ideas') && $('s-ideas').dataset.q === q ? $('s-ideas').outerHTML : null;
    const chips = '<div class="chips">' +
      '<div class="chip" data-f="' + act('s.onyx', { select: () => openMedia({ title: q }, () => N.openOnyx('', q)) }) + '">' + I.search + 'Search ONYX for “' + esc(q) + '”</div>' +
      (full ? '' : '<div class="chip" data-f="' + act('s.ask', { select: () => runSearch(true) }) + '">' + I.spark + 'Ask Claude</div>') + '</div>';
    $('sbody').innerHTML = chips +
      (full ? sect('Ideas from Claude', '<div class="thinking"><i></i><i></i><i></i></div>', 's-ideas') : (keepIdeas || '')) +
      sect('Titles', m.trakt.available() ? '<div class="thinking"><i></i><i></i><i></i></div>' :
        '<div class="perr">Add a free Trakt Client ID (Settings › Set up from your phone) to search every film and series.</div>', 's-titles');
    bindMouse($('search'));
    if (full && $('search').contains(cur()) && cur().getAttribute('data-f') !== 'q') setFocus($('search').querySelector('[data-f="s.onyx"]'));
    const fill = (id, html) => {
      const el = $(id); if (run !== sRun || !el) return;
      const had = el.contains(cur());
      el.innerHTML = '<div class="sh">' + el.querySelector('.sh').textContent + '</div>' + html;
      bindMouse(el);
      if (had || !$('search').contains(cur())) setFocus($('search').querySelector('[data-f="s.onyx"]'));
    };
    if (m.trakt.available()) {
      m.trakt.search(q).then(list => fill('s-titles', list.length ? '<div class="strk"><div class="track">' + list.map(x => scard(x)).join('') + '</div></div>' : '<div class="perr">No films or series called that. Try the ONYX search for channels.</div>'))
        .catch(() => fill('s-titles', '<div class="perr">Couldn’t reach Trakt. Check the network.</div>'));
    }
    if (!full) return;
    try {
      const ideas = await m.ai.ideas(q, recentTitles());
      if (run !== sRun) return;
      const cards = await Promise.all(ideas.map(async x => {
        let e = null;
        const norm = t => String(t || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '');
        if (m.trakt.available()) { try { e = await m.trakt.find(x.title, x.year, x.type); } catch (err) { /* plain card */ } }
        if (e && norm(e.title) !== norm(x.title)) e = null;   // a different title: show Claude's own instead
        return Object.assign(e || { id: 'ai:' + x.title, kind: x.type, title: x.title, year: x.year }, { why: x.why });
      }));
      fill('s-ideas', cards.length ? '<div class="strk"><div class="track">' + cards.map(x => scard(x, x.why)).join('') + '</div></div>' : '<div class="perr">No ideas for that one. Try describing it differently.</div>');
      if ($('s-ideas')) $('s-ideas').dataset.q = q;
    } catch (e) {
      const msg = {
        nosync: 'Connect ONYX (Settings › ONYX) to switch on AI search. Title search works without it.',
        noai: 'AI search isn’t switched on yet: add ANTHROPIC_API_KEY to the lumen-picks function’s secrets in Supabase.',
        limit: 'That’s today’s AI searches used up. Title search still works.',
      }[e.message] || 'Couldn’t reach the AI service. Check the network and try again.';
      fill('s-ideas', '<div class="perr">' + esc(msg) + '</div>');
    }
  }

  // ================================================================ set up from your phone
  function qrSvg(text) {
    try { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; }
  }
  function openSetup() {
    push('setup');
    const r = j(N.phoneStart(), {});
    $('sstat').className = 'sstat';
    if (!r.url) { $('sqr').innerHTML = ''; $('surl').textContent = '—'; $('spin').textContent = '—'; $('sstat').textContent = 'Lumen isn’t connected to a network.'; }
    else { $('sqr').innerHTML = qrSvg(r.url); $('surl').textContent = r.url.replace(/^http:\/\//, '').replace(/\/$/, ''); $('spin').textContent = r.pin; $('sstat').textContent = 'Waiting for your phone…'; }
    act('s.done', { select: () => pop() });
    bindMouse($('setup'));
    setFocus(first());
  }
  window.LumenPhone = function (v) {
    const m = M(), saved = [];
    if (v.code || v.user || v.profile) {
      const c = m.onyx.config() || {};
      const next = { code: v.code || c.code || '', user: v.user || c.user || '', profile: v.profile || c.profile || 'main' };
      m.onyx.setConfig(next);
      saved.push(m.onyx.ready() ? 'ONYX connected' : 'ONYX needs both the sync code and username');
    }
    if (v.tmdbkey) { store.set('tmdb.key', v.tmdbkey); store.set('tmdb.art', null); saved.push('TMDB key saved'); setTimeout(enrichArt, 500); }
    if (v.traktid) { store.set('trakt.id', v.traktid); store.set('cache.spot', null); saved.push('Trakt Client ID saved'); }
    if (v.unsplash) { store.set('key', v.unsplash); saved.push('Unsplash key saved (screensaver)'); }
    $('sstat').className = 'sstat ok';
    $('sstat').textContent = saved.length ? saved.join(' · ') : 'Nothing to change';
    refreshMedia(true);
    if (S.view === 'setup') setTimeout(() => { if (S.view === 'setup') { pop(); if (S.view === 'sheet') renderSheet('w.onyx'); } }, 1800);
  };

  // ================================================================ Trakt sign-in (device code)
  async function openTrakt() {
    const m = M();
    if (!m.trakt.available()) { toast('Add a Trakt Client ID first: Settings › Set up from your phone'); return; }
    push('traktv');
    act('t.cancel', { select: () => pop() });
    bindMouse($('traktv'));
    setFocus(first());
    $('tcode').textContent = '…'; $('tqr').innerHTML = ''; $('tstat').className = 'sstat'; $('tstat').textContent = 'Getting a code…';
    let d;
    try { d = await m.trakt.deviceStart(); } catch (e) { $('tstat').textContent = 'Couldn’t reach Trakt. Try again in a moment.'; return; }
    if (S.view !== 'traktv') return;
    $('tcode').textContent = d.user_code; $('turl').textContent = d.verification_url.replace(/^https?:\/\//, '');
    $('tqr').innerHTML = qrSvg(d.verification_url);
    $('tstat').textContent = 'Waiting for you to approve Lumen…';
    const token = {}; S.tpoll = token;
    let wait = (d.interval || 5) * 1000; const until = Date.now() + d.expires_in * 1000;
    while (S.tpoll === token && Date.now() < until) {
      await new Promise(r => setTimeout(r, wait));
      if (S.tpoll !== token) return;
      const r = await m.trakt.devicePoll(d.device_code);
      if (r === 'ok') {
        $('tstat').className = 'sstat ok'; $('tstat').textContent = 'Signed in' + (m.trakt.user() ? ' as ' + m.trakt.user() : '');
        refreshMedia(true);
        setTimeout(() => { if (S.view === 'traktv') { pop(); if (S.view === 'sheet') renderSheet('w.trakt'); } }, 1500);
        return;
      }
      if (r === 'slow') wait += 1000;
      if (r === 'denied') { $('tstat').textContent = 'Sign-in was declined.'; return; }
      if (r === 'expired') break;
    }
    if (S.tpoll === token) $('tstat').textContent = 'The code ran out. Press Back and try again.';
  }
  function traktMenu() {
    const m = M();
    menu('Trakt' + (m.trakt.user() ? ' · ' + m.trakt.user() : ''), [
      ['Refresh now', () => { pop(); refreshMedia(true); toast('Refreshing from Trakt…'); }],
      ['Sign out', () => { m.trakt.signOut(); pop(); refreshMedia(false); renderSheet('w.trakt'); toast('Signed out of Trakt'); }],
    ]);
  }

  // ================================================================ focus + navigation
  const cur = () => document.querySelector('.focus[data-f]');
  function setFocus(el) {
    if (!el) return;
    const old = cur(); if (old && old !== el) old.classList.remove('focus');
    el.classList.add('focus');
    S.focus[S.view] = el.getAttribute('data-f');
    if (S.view === 'home') {
      const b = document.body, f = el.getAttribute('data-f');
      b.classList.toggle('below', !!el.closest('#more'));
      b.classList.toggle('topfocus', !!el.closest('#topbar'));
      b.classList.toggle('amb-tv', f === 'hero:tv');
      b.classList.toggle('amb-game', f === 'hero:game');
      S.homeFocus = f; store.set('homeFocus', f);
    }
    keepVisible(el);
    if (S.view === 'home') showName(el);
    if (S.view === 'apps') $('appcount').textContent = (acts[el.getAttribute('data-f')] || {}).name || '';
  }
  // The highlighted tile's name (and episode / time left) appears in its row's heading.
  function showName(el) {
    const row = el.closest('.row');
    document.querySelectorAll('#rows .row').forEach(r => { if (r !== row) { r.classList.remove('cur'); const ri = r.querySelector('.ri'); if (ri) ri.textContent = ''; } });
    if (!row) return;
    row.classList.add('cur');
    const a = acts[el.getAttribute('data-f')] || {};
    if (!row.querySelector('.ri')) return;
    row.querySelector('.ri').textContent = [a.name, a.sub].filter(Boolean).join(' · ');
  }
  function keepVisible(el) {
    const box = el.closest('.gridbox, .sheet');
    if (el.closest('#rows')) layoutRows(el);
    if (el.closest('.track')) scrollTrack(el.closest('.track'), el);
    else if (box) {
      const inner = box.querySelector('.grid, .list'); if (!inner) return;
      const view = box.clientHeight; let y = inner._y || 0;
      const t = el.offsetTop, h = el.offsetHeight, m = view * .18;
      if (t - y < m) y = t - m; else if (t + h - y > view - m) y = t + h - view + m;
      inner._y = Math.max(0, y); inner.style.transform = 'translateY(' + (-inner._y) + 'px)';
    }
  }
  // Sideways: once the highlight passes the second tile, the row slides so the highlighted tile sits second
  // from the left (the one before it peeks in), and it stops when the last tile is fully in view.
  // Widths come from the rows box itself, not window.innerWidth: on the TV's WebView innerWidth can be
  // wider than the screen, which left the last apps cut off.
  function scrollTrack(tr, el) {
    const tiles = Array.from(tr.children);
    if (!tiles.length) return;
    const first = tiles[0], last = tiles[tiles.length - 1];
    const box = tr.parentElement;
    const viewW = box.clientWidth || document.documentElement.clientWidth;
    const pad = parseFloat(getComputedStyle(tr).paddingLeft) || 0;
    const zoom = Math.ceil(el.offsetWidth * .06);                 // the highlight grows 10%, 5% each side
    const pos = el.offsetLeft - first.offsetLeft;                 // where this tile sits in the row
    const step = tiles.length > 1 ? tiles[1].offsetLeft - first.offsetLeft : el.offsetWidth;
    const content = last.offsetLeft + last.offsetWidth - first.offsetLeft;
    const max = Math.max(0, content - (viewW - 2 * pad) + (content > viewW - 2 * pad ? zoom : 0));
    let x = Math.max(0, Math.min(max, pos - step));
    // never leave the highlighted tile itself partly off screen
    if (pad + pos - x + el.offsetWidth + zoom > viewW) x = pad + pos + el.offsetWidth + zoom - viewW;
    if (pad + pos - x - zoom < 0) x = Math.max(0, pad + pos - zoom);
    tr._x = x;
    tr.style.transform = 'translate3d(' + (-x) + 'px,0,0)';
    // once the slide settles, check what is really on screen and nudge if the TV disagrees with the maths
    clearTimeout(tr._chk);
    tr._chk = setTimeout(() => {
      if (cur() !== el) return;
      const v = box.getBoundingClientRect(), r = el.getBoundingClientRect();
      let d = 0;
      if (r.right > v.right - pad * .4) d = r.right - (v.right - pad * .4);
      else if (r.left < v.left + pad * .4 && tr._x > 0) d = -Math.min(tr._x, (v.left + pad * .4) - r.left);
      if (Math.abs(d) > 1) { tr._x += d; tr.style.transform = 'translate3d(' + (-tr._x) + 'px,0,0)'; }
    }, 480);
  }

  function move(dir) {
    if (S.moving && S.view === 'home' && (dir === 'left' || dir === 'right')) return shift(dir === 'left' ? -1 : 1);
    const c = cur();
    let items = Array.from(layer().querySelectorAll('[data-f]')).filter(visible);
    if (!c || !layer().contains(c)) { setFocus(items[0]); return; }
    if (c.getAttribute('data-f') === 'spot' && (dir === 'left' || dir === 'right')) { spotGo(dir === 'left' ? -1 : 1); return; }
    // from the hero cards: Up goes to the top bar, Down to the dock (at the first tile on screen)
    if (c.closest('#heroes') && dir === 'down') {
      const t = Array.from($('track').children).find(e => e.getBoundingClientRect().left >= -2) || $('track').firstElementChild;
      setFocus(t); return;
    }
    // between rows on the lower page: always the next row, at the card nearest sideways
    if (c.closest('#rows') && (dir === 'up' || dir === 'down')) {
      const rowsL = Array.from($('rows').children), ri = rowsL.indexOf(c.closest('.row')), next = rowsL[ri + (dir === 'down' ? 1 : -1)];
      if (next) {
        const cx = c.getBoundingClientRect().left + c.offsetWidth / 2;
        let best = null, bd = Infinity;
        next.querySelectorAll('[data-f]').forEach(e => { const q = e.getBoundingClientRect(), d = Math.abs(q.left + q.width / 2 - cx); if (d < bd) { bd = d; best = e; } });
        if (best) { setFocus(best); return; }
      }
    }
    if (c.closest('#more') && dir === 'up' && c.closest('.row') === $('rows').firstElementChild) {
      setFocus(dockTile(S.homeDock) || $('track').firstElementChild); return;
    }
    if (c.closest('#track') && dir === 'down') {   // down from the dock: the first row below (the Spotlight when shown)
      const row = $('rows').firstElementChild; if (!row) return;
      const cands = Array.from(row.querySelectorAll('[data-f]')), cx = c.getBoundingClientRect().left;
      setFocus(cands.find(e => e.getBoundingClientRect().right > cx) || cands[0]); return;
    }
    if (c.closest('#track') && dir === 'up') {
      setFocus($('heroes').querySelector(c.getBoundingClientRect().left + c.offsetWidth / 2 < window.innerWidth / 2 ? '.hero.tv' : '.hero.game')); return;
    }    if (document.activeElement && document.activeElement.tagName === 'INPUT' && (dir === 'up' || dir === 'down')) { document.activeElement.blur(); N.hideKeyboard(); }
    if (c.closest('#track')) S.homeDock = (c.getAttribute('data-f') || '').replace(/^fav:/, '');
    const tr = c.closest('.track, #status');
    if (tr && (dir === 'left' || dir === 'right')) {   // sideways never jumps to another row
      const sib = Array.from(tr.children).filter(e => e.hasAttribute('data-f')), i = sib.indexOf(c) + (dir === 'left' ? -1 : 1);
      if (sib[i]) setFocus(sib[i]);
      return;
    }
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
  }
  function shift(d) {
    const dock = S.favs.filter(p => !isHero(p)), i = dock.indexOf(S.moving), k = i + d;
    if (i < 0 || k < 0 || k >= dock.length) return;
    const list = S.favs.slice(), a = list.indexOf(S.moving), b = list.indexOf(dock[k]);
    list[a] = dock[k]; list[b] = S.moving;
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
      case 'home': closeAll(); restoreFocus(); return;
    }
  }
  document.addEventListener('keydown', e => {
    if (e.target && e.target.id === 'q') {
      if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); N.hideKeyboard(); clearTimeout(sT); runSearch(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); N.hideKeyboard(); }
      return;
    }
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
    $('pfoot').innerHTML = hint(sel, 'Select') + hint(opt, 'More like this') + hint(back, 'Close');
    $('ufoot').innerHTML = hint(back, 'Close');
    $('tfoot').innerHTML = hint(back, 'Cancel');
    $('hintline').className = 'hintline' + (k === 'xbox' ? ' xbox' : '');
    $('hintline').innerHTML = '';
  }

  let toastT;
  function toast(t) { const el = $('toast'); el.innerHTML = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3800); }

  // ================================================================ events from Java
  window.LumenEvent = function (name) {
    if (name === 'apps') { loadApps(); renderDock(); if (S.view === 'apps') renderApps(); if (!cur()) setFocus(first()); }
    else if (name === 'home') { if (S.saverOn) stopSaver(); closeAll(); restoreFocus(); }
    else if (name === 'resume') {
      $('launch').classList.remove('on'); refreshStatus(); renderStatus();
      if (S.view === 'home' && !cur()) restoreFocus();
      clearTimeout(S.resT); S.resT = setTimeout(() => refreshMedia(false), 600);   // after the return animation
    }
    else { clearTimeout(S.evT); S.evT = setTimeout(() => { refreshStatus(); renderStatus(); }, 250); }   // bursts → one update
  };

  // ================================================================ boot
  // Focus memory: Home (or coming back from an app) returns to the last highlighted card or tile.
  function restoreFocus() {
    const f = S.homeFocus || store.get('homeFocus', 'hero:tv');
    const el = $('home').querySelector('[data-f="' + cssEsc(f) + '"]') || $('heroes').querySelector('.hero.tv');
    if (el && !el.classList.contains('focus')) setFocus(el);
  }
  $('q').addEventListener('input', searchInput);
  $('sform').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); N.hideKeyboard(); clearTimeout(sT); runSearch(true); });
  loadApps(); refreshStatus();
  document.body.classList.add('v-home');
  renderDock(); renderStatus();
  $('main').classList.add('enter');
  setTimeout(() => $('main').classList.remove('enter'), 1200);
  restoreFocus();
  refreshMedia(false);
  setInterval(renderStatus, 10000);
  setInterval(() => refreshMedia(false), 10 * 60e3);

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
      launch: () => 'ok', appInfo: () => toast('(preview) App info'), openSettings: () => toast('(preview) TV settings'), openBluetooth: () => toast('(preview) Bluetooth settings'),
      openHomeSettings: () => {}, openScreensaverSettings: () => toast('(preview) Opens Settings › Screen saver'),
      unsplashKey: () => 'preview', showKeyboard: () => {}, hideKeyboard: () => {},
      trakt: () => (/notrakt/.test(location.search) ? '{}' : '{"id":"preview","secret":"x"}'),
      openOnyx: (item, q) => { toast('(preview) Opens ONYX at ' + esc(item ? JSON.parse(item).name || JSON.parse(item).seriesName || 'that title' : '“' + q + '”')); return 'ok'; },
      phoneStart: () => JSON.stringify({ url: 'http://192.168.1.40:8642/', pin: '4821' }), phoneStop: () => {},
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
