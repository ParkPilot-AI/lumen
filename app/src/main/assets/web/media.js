/* Lumen "what's next": ONYX Continue watching (from ONYX's cloud sync), Trakt (Up next, New tonight,
   watchlist) and "What shall we watch?" (Claude, through the lumen-picks function on ONYX Sync). */
(function () {
  'use strict';
  const L = window.Lumen, store = L.store;
  const nat = () => L.N || window.LumenAppNative; // Java bridge, or app.js's preview stand-in

  // ============================================================ ONYX sync (read-only)
  // Same service, code and scope as ONYX (electron/cloudsync.js, syncmerge.js): Lumen only pulls.
  const SYNC = { host: 'oqxkqxakgyyolthreuod.supabase.co', key: 'sb_publishable_2ze6lKXE84Rxl7cpJtXK7g_2F9NEzCq' };
  const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  const onyx = {
    config() { return store.get('onyx', null); },
    ready() { const c = onyx.config(); return !!(c && /^[A-Z0-9]{20,64}$/.test(cleanCode(c.code)) && c.user); },
    setConfig(c) {
      store.set('onyx', { code: cleanCode(c.code), user: String(c.user || '').trim(), profile: String(c.profile || 'main').trim() || 'main' });
      store.set('onyx.data', null); // new household or profile: start afresh
    },
    clear() { store.set('onyx', null); store.set('onyx.data', null); },
    async scope() {
      const c = onyx.config();
      return (await L.sha256hex('v2|' + c.user.trim().toLowerCase() + '|' + (c.profile || 'main').trim().toLowerCase())).slice(0, 40);
    },
    /** Pull everything new since last time. → true if something changed. */
    async pull() {
      if (!onyx.ready()) return false;
      const c = onyx.config(), scope = await onyx.scope();
      const d = store.get('onyx.data', null) || { seq: 0, progress: {}, favorites: {} };
      let changed = false;
      for (let page = 0; page < 10; page++) {
        const r = await L.request({
          host: SYNC.host, method: 'POST', path: '/rest/v1/rpc/onyx_sync_pull',
          headers: { apikey: SYNC.key, Accept: 'application/json' },
          body: { p_code: cleanCode(c.code), p_scope: scope, p_since: d.seq || 0 },
        });
        if (r.status !== 200 || !Array.isArray(r.data)) { if (page === 0) throw new Error('onyx'); break; }
        for (const e of r.data) {
          if (e.doc !== 'progress' && e.doc !== 'favorites') continue;
          if (e.value == null) delete d[e.doc][e.key]; else d[e.doc][e.key] = e.value;
          changed = true;
        }
        if (r.data.length) d.seq = r.data[r.data.length - 1].seq;
        if (r.data.length < 2000) break;
      }
      d.at = Date.now();
      store.set('onyx.data', d);
      return changed;
    },
    data() { return store.get('onyx.data', null) || { progress: {}, favorites: {} }; },
    /** ONYX's own rule (src/lib/store.js continueWatching): unfinished or "up next", newest first, one per series. */
    continueWatching() {
      const list = Object.values(onyx.data().progress || {})
        .filter(p => p && p.item && !p.watched && (p.pos > 30 || p.upNext) && (p.item.kind === 'movie' || p.item.kind === 'episode'))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      const seen = new Set();
      return list.filter(p => { const k = p.item.kind === 'episode' ? 's' + p.item.seriesId : 'm' + p.item.id; if (seen.has(k)) return false; seen.add(k); return true; })
        .slice(0, 20).map(p => {
          const it = p.item, ep = it.kind === 'episode';
          const left = p.dur > 0 ? Math.max(1, Math.round((p.dur - p.pos) / 60)) : 0;
          return {
            id: 'cw:' + p.key, kind: it.kind, item: it,
            title: ep ? (it.seriesName || it.name) : it.name,
            sub: ep ? 'S' + it.season + ' E' + it.episode + (it.name ? ' · ' + it.name : '') : (p.upNext ? 'Up next' : ''),
            note: p.upNext ? 'Next episode' : left ? left + ' min left' : '',
            pct: p.dur > 0 ? Math.min(100, Math.round(p.pos / p.dur * 100)) : 0,
            art: ep ? (it.icon || it.seriesIcon) : it.icon,
            overview: it.plot || '',
          };
        });
    },
    /** ONYX favourites: channels first, then films and series, in ONYX's own order. */
    favourites() {
      const order = { live: 0, movie: 1, series: 2 };
      return Object.values(onyx.data().favorites || {})
        .filter(f => f && f.item && f.item.name && order[f.kind] != null)
        .sort((a, b) => (order[a.kind] - order[b.kind]) || ((a.i || 0) - (b.i || 0)))
        .map(f => ({
          id: 'fav:' + f.kind + ':' + f.item.id, kind: f.kind, item: Object.assign({ kind: f.kind }, f.item), title: f.item.name,
          sub: f.kind === 'live' ? 'Channel' : f.kind === 'series' ? 'Series' : 'Film', logo: f.kind === 'live',
          tmdbId: f.item.tmdbId, year: f.item.year,
          art: f.item.icon, overview: f.item.plot || '',
        }));
    },
    // Films and series open (and resume) in ONYX; channels open as an ONYX search for the channel's name.
    open(entry) { return entry.kind === 'live' ? nat().openOnyx('', entry.title) : nat().openOnyx(JSON.stringify(entry.item), ''); },
  };

  // ============================================================ Trakt
  // Sign-in: device code (trakt.tv/activate) with the Client ID alone: Trakt stopped issuing client secrets to
  // new apps in Oct 2026, and its sign-in routes (/oauth/*) live on auth.trakt.tv. Data stays on api.trakt.tv.
  // A secret, if an older app has one (TRAKT_CLIENT_SECRET), is still sent.
  const T = { host: 'api.trakt.tv', auth: 'auth.trakt.tv' };
  // The Trakt app: built in (TRAKT_CLIENT_ID secret), or a Client ID sent from the phone setup page.
  const creds = () => {
    let c = {}; try { c = JSON.parse(nat().trakt()) || {}; } catch (e) { /* none */ }
    if (!c.id) c.id = store.get('trakt.id', '');
    return c;
  };
  const tok = () => store.get('trakt.tok', null);
  async function tcall(method, path, body, auth) {
    const c = creds();
    const headers = { 'Content-Type': 'application/json', 'trakt-api-version': '2', 'trakt-api-key': c.id || '' };
    if (auth !== false && tok()) headers.Authorization = 'Bearer ' + tok().access;
    return L.request({ host: path.indexOf('/oauth/') === 0 ? T.auth : T.host, method, path, headers, body });
  }
  // OAuth body: client_id, plus client_secret only for an app that has one.
  const oauthBody = extra => { const c = creds(); const b = Object.assign({ client_id: c.id }, extra); if (c.secret) b.client_secret = c.secret; return b; };
  async function tget(path) {
    let r = await tcall('GET', path);
    if (r.status === 401 && await trakt.refresh()) r = await tcall('GET', path);
    if (r.status !== 200) throw new Error('trakt ' + r.status);
    return r.data;
  }
  const pick = (im, k) => { const u = im && im[k] && im[k][0]; return u ? (/^(https?|data):/.test(u) ? u : 'https://' + u) : ''; };
  // A film or series from any Trakt list → the card/spotlight shape the UI uses.
  function entry(m, kind, extra) {
    const im = m.images || {};
    return Object.assign({
      id: 'tx:' + kind + ':' + m.ids.trakt, kind, title: m.title, year: m.year, tmdbId: m.ids && m.ids.tmdb,
      art: pick(im, 'fanart') || pick(im, 'thumb') || pick(im, 'poster'), wide: pick(im, 'fanart') || pick(im, 'thumb'),
      poster: pick(im, 'poster'), logo: pick(im, 'logo') || pick(im, 'clearart'),
      overview: m.overview || '', genres: m.genres || [], runtime: m.runtime, rating: m.rating, cert: m.certification || '',
    }, extra || {});
  }
  const img = (o) => {
    const im = o && o.images; if (!im) return '';
    const u = (im.fanart && im.fanart[0]) || (im.thumb && im.thumb[0]) || (im.poster && im.poster[0]) || '';
    return u ? (/^(https?|data):/.test(u) ? u : 'https://' + u) : '';
  };
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  async function cached(k, maxAge, f) {
    const c = store.get('cache.' + k, null);
    if (c && Date.now() - c.at < maxAge) return c.v;
    try { const v = await f(); store.set('cache.' + k, { at: Date.now(), v }); return v; } catch (e) { if (c) return c.v; throw e; }
  }

  const trakt = {
    available() { return !!creds().id; },
    signedIn() { return !!tok(); },
    user() { return store.get('trakt.user', ''); },
    async deviceStart() {
      const r = await tcall('POST', '/oauth/device/code', { client_id: creds().id }, false);
      if (r.status !== 200) throw new Error('trakt ' + r.status);
      return r.data; // {device_code, user_code, verification_url, expires_in, interval}
    },
    /** → 'ok' | 'pending' | 'slow' | 'expired' | 'denied' | 'error' */
    async devicePoll(code) {
      const r = await tcall('POST', '/oauth/device/token', oauthBody({ code }), false);
      if (r.status === 200) { trakt.save(r.data); await trakt.loadUser(); return 'ok'; }
      return { 400: 'pending', 429: 'slow', 410: 'expired', 418: 'denied', 404: 'expired', 409: 'ok' }[r.status] || 'error';
    },
    save(t) { store.set('trakt.tok', { access: t.access_token, refresh: t.refresh_token, exp: (t.created_at + t.expires_in) * 1000 }); },
    async refresh() {
      const t = tok(); if (!t) return false;
      const r = await tcall('POST', '/oauth/token', oauthBody({ refresh_token: t.refresh, redirect_uri: 'urn:ietf:wg:oauth:2.0:oob', grant_type: 'refresh_token' }), false);
      if (r.status === 200) { trakt.save(r.data); return true; }
      if (r.status === 400 || r.status === 401) trakt.signOut();
      return false;
    },
    async loadUser() { try { const s = await tget('/users/settings'); store.set('trakt.user', (s.user && (s.user.name || s.user.username)) || ''); } catch (e) { /* keep */ } },
    signOut() {
      const t = tok();
      if (t) tcall('POST', '/oauth/revoke', oauthBody({ token: t.access }), false).catch(() => {});
      ['trakt.tok', 'trakt.user', 'cache.upnext', 'cache.tonight', 'cache.watchlist'].forEach(k => store.set(k, null));
    },
    async ensureFresh() { const t = tok(); if (t && t.exp - Date.now() < 3 * 86400e3) await trakt.refresh(); },

    /** Next unwatched episode of the shows you watched most recently. */
    upNext() {
      return cached('upnext', 30 * 60e3, async () => {
        const watched = (await tget('/sync/watched/shows?extended=noseasons&page=1&limit=30')) || [];
        watched.sort((a, b) => new Date(b.last_watched_at) - new Date(a.last_watched_at));
        const out = [];
        for (const w of watched.slice(0, 14)) {
          const id = w.show && w.show.ids && w.show.ids.trakt; if (!id) continue;
          try {
            const p = await tget('/shows/' + id + '/progress/watched?hidden=false&specials=false');
            const n = p && p.next_episode; if (!n) continue;
            const show = await tget('/shows/' + id + '?extended=full,images');
            out.push({
              id: 'tn:' + id, kind: 'show', title: w.show.title, year: w.show.year, tmdbId: w.show.ids && w.show.ids.tmdb,
              sub: 'S' + n.season + ' E' + n.number + (n.title ? ' · ' + n.title : ''),
              note: 'Next episode', art: img(show), overview: show.overview || '', genres: show.genres, runtime: show.runtime,
            });
            if (out.length >= 10) break;
          } catch (e) { /* skip that show */ }
        }
        return out;
      });
    },
    /** Episodes of your shows airing today (your Trakt calendar). */
    tonight() {
      return cached('tonight.' + ymd(new Date()), 60 * 60e3, async () => {
        const list = (await tget('/calendars/my/shows/' + ymd(new Date()) + '/1?extended=full,images')) || [];
        return list.slice(0, 12).map(x => ({
          id: 'tt:' + x.show.ids.trakt + ':' + x.episode.season + 'x' + x.episode.number, kind: 'show', title: x.show.title, tmdbId: x.show.ids && x.show.ids.tmdb,
          sub: new Date(x.first_aired).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ' · S' + x.episode.season + ' E' + x.episode.number,
          note: 'New tonight', art: img(x.show) || img(x.episode), overview: x.episode.overview || x.show.overview || '', genres: x.show.genres, runtime: x.show.runtime,
        }));
      });
    },
    watchlist() {
      return cached('watchlist', 3 * 3600e3, async () => {
        const out = [];
        for (const type of ['movies', 'shows']) {
          const list = (await tget('/sync/watchlist/' + type + '/added?extended=full,images&page=1&limit=30').catch(() => [])) || [];
          list.forEach(x => {
            const m = x.movie || x.show; if (!m) return;
            out.push({ id: 'tw:' + type + ':' + m.ids.trakt, kind: x.movie ? 'movie' : 'show', title: m.title, year: m.year, note: 'On your watchlist', art: img(m), overview: m.overview || '', genres: m.genres, runtime: m.runtime });
          });
        }
        return out;
      });
    },
    /** New films and series for the spotlight: films trending now that came out in the last six months,
        and series that started a new season in the last month, most-followed first. Public data, so it
        needs only the Client ID, not a sign-in. */
    spotlight() {
      return cached('spot', 6 * 3600e3, async () => {
        const now = Date.now(), from = new Date(now - 30 * 86400e3);
        const [mv, sh] = await Promise.all([
          tget('/movies/trending?extended=full,images&page=1&limit=60').catch(() => []),
          tget('/calendars/all/shows/premieres/' + ymd(from) + '/31?extended=full,images&countries=gb,us').catch(() => []),
        ]);
        const films = (mv || []).map(x => x.movie).filter(m => {
          const r = m && m.released && Date.parse(m.released);
          return r && r <= now && now - r < 183 * 86400e3 && (m.images && (m.images.fanart || []).length);
        }).slice(0, 8).map(m => entry(m, 'movie', { badge: 'New film' }));
        const seen = new Set(), shows = [];
        (sh || []).sort((a, b) => ((b.show && b.show.votes) || 0) - ((a.show && a.show.votes) || 0)).forEach(x => {
          const m = x.show; if (!m || seen.has(m.ids.trakt) || !(m.images && (m.images.fanart || []).length)) return;
          seen.add(m.ids.trakt);
          const n = x.episode && x.episode.season;
          shows.push(entry(m, 'show', { badge: n > 1 ? 'Season ' + n : 'New series' }));
        });
        const out = [];
        for (let i = 0; out.length < 12 && (i < films.length || i < shows.length); i++) {
          if (films[i]) out.push(films[i]);
          if (shows[i] && out.length < 12) out.push(shows[i]);
        }
        return out;
      });
    },
    /** Most watched on Trakt right now: 'movies' or 'shows'. Public data (Client ID only). */
    trending(type) {
      return cached('trend.' + type, 6 * 3600e3, async () => {
        const kind = type === 'shows' ? 'show' : 'movie';
        const r = (await tget('/' + type + '/trending?extended=full,images&page=1&limit=24')) || [];
        return r.map(x => x[kind]).filter(m => m && m.images && ((m.images.fanart || []).length || (m.images.thumb || []).length))
          .slice(0, 16).map(m => entry(m, kind, { sub: [m.year, (m.genres || [])[0] ? (m.genres[0][0].toUpperCase() + m.genres[0].slice(1)).replace(/-/g, ' ') : ''].filter(Boolean).join(' · ') }));
      });
    },
    /** Title search across all films and series. */
    async search(q) {
      const r = (await tget('/search/movie,show?query=' + encodeURIComponent(q) + '&extended=full,images&page=1&limit=12')) || [];
      return r.map(x => x.movie ? entry(x.movie, 'movie') : x.show ? entry(x.show, 'show') : null).filter(Boolean);
    },
    /** The best Trakt match for a title Claude suggested (for its artwork). */
    async find(title, year, kind) {
      const type = kind === 'show' ? 'show' : 'movie';
      const r = (await tget('/search/' + type + '?query=' + encodeURIComponent(title) + (year ? '&years=' + year : '') + '&fields=title&extended=full,images&limit=1')) || [];
      const m = r[0] && r[0][type];
      return m ? entry(m, type) : null;
    },
    // Trakt titles open in ONYX's search (ONYX finds it in your playlist).
    open(entry) { return nat().openOnyx('', entry.title); },
  };

  // ============================================================ What shall we watch?
  const picks = {
    async ask(mood, length, pools) {
      if (!onyx.ready()) throw new Error('nosync');
      const all = [], seen = new Set();
      pools.forEach(list => list.forEach(x => { const k = (x.title || '').toLowerCase(); if (!x.title || seen.has(k)) return; seen.add(k); all.push(x); }));
      if (!all.length) throw new Error('empty');
      const cands = all.slice(0, 80).map(x => ({
        id: x.id, title: x.title, type: x.kind, year: x.year || (x.item && Number(x.item.year)) || undefined,
        note: [x.note, x.sub].filter(Boolean).join(' · '), overview: x.overview || '', genres: x.genres, runtime: x.runtime,
      }));
      const r = await L.request({
        host: SYNC.host, method: 'POST', path: '/functions/v1/lumen-picks',
        headers: { apikey: SYNC.key, Authorization: 'Bearer ' + SYNC.key },
        body: { code: cleanCode(onyx.config().code), mood, length, candidates: cands },
      });
      if (r.status === 200 && r.data && Array.isArray(r.data.picks)) {
        const byId = {}; all.forEach(x => { byId[x.id] = x; });
        return r.data.picks.map(p => Object.assign({}, byId[p.id], { why: p.why })).filter(p => p.id);
      }
      const err = r.data && r.data.error;
      throw new Error(err === 'not_configured' ? 'noai' : err === 'limit' ? 'limit' : err === 'code' ? 'nosync' : 'net');
    },
  };

  // ============================================================ TMDB artwork
  // With a free TMDB key (v3 key, or the long v4 read token), films and series get TMDB's large
  // backdrops (w780 on cards, w1280 in the Spotlight) and title logos instead of provider or Trakt
  // pictures. Lookups use the TMDB id from Trakt or ONYX when there is one, else title + year, and
  // are remembered on the TV (30 days; "not found" for 7). Same approach as ONYX's own artwork.
  const TM = { host: 'api.themoviedb.org', img: 'https://image.tmdb.org/t/p' };
  const tmKey = () => String(store.get('tmdb.key', '') || '').trim();
  const tmNorm = s => String(s || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '');
  let tmActive = 0; const tmQueue = [];
  const tmSlot = () => new Promise(r => (tmActive < 4 ? (tmActive++, r()) : tmQueue.push(r)));
  const tmFree = () => { const n = tmQueue.shift(); n ? n() : tmActive--; };
  const tmdb = {
    available() { return !!tmKey(); },
    async call(path, params) {
      const k = tmKey(), q = [], headers = { Accept: 'application/json' };
      Object.keys(params || {}).forEach(a => { if (params[a] !== '' && params[a] != null) q.push(a + '=' + encodeURIComponent(params[a])); });
      if (k.length > 40) headers.Authorization = 'Bearer ' + k; else q.push('api_key=' + encodeURIComponent(k));
      await tmSlot();
      try {
        const r = await L.request({ host: TM.host, method: 'GET', path: '/3' + path + (q.length ? '?' + q.join('&') : ''), headers });
        if (r.status === 401) throw Object.assign(new Error('key'), { fatal: true });
        if (r.status !== 200) throw new Error('net');
        return r.data;
      } finally { tmFree(); }
    },
    key(x) {
      const kind = x.kind === 'series' || x.kind === 'show' ? 'tv' : 'movie';
      return kind + ':' + (x.tmdbId ? 't' + x.tmdbId : tmNorm(x.title) + '|' + (x.year || ''));
    },
    cache() { return store.get('tmdb.art', null) || {}; },
    /** Saved artwork for an item: {b, p, l} (TMDB paths), null for "not found", undefined if not looked up. */
    known(x) {
      const h = tmdb.cache()[tmdb.key(x)];
      if (!h || Date.now() - h.at > (h.miss ? 7 : 30) * 864e5) return undefined;
      return h.miss ? null : h;
    },
    async lookup(x) {
      const kind = x.kind === 'series' || x.kind === 'show' ? 'tv' : 'movie';
      let id = x.tmdbId;
      if (!id) {
        const run = y => tmdb.call('/search/' + kind, Object.assign({ query: x.title, include_adult: 'false' }, y ? (kind === 'tv' ? { first_air_date_year: y } : { year: y }) : {}));
        let r = await run(x.year);
        if (!(r && r.results && r.results.length) && x.year) r = await run(null);
        const list = (r && r.results) || [];
        const exact = list.filter(o => tmNorm(o.title || o.name) === tmNorm(x.title) || tmNorm(o.original_title || o.original_name) === tmNorm(x.title));
        const pool = exact.length ? exact : list;
        const hit = (x.year && pool.find(o => String(o.release_date || o.first_air_date || '').indexOf(String(x.year)) === 0)) || pool[0];
        id = hit && hit.id;
      }
      let v = null;
      if (id) {
        const d = await tmdb.call('/' + kind + '/' + id, { language: 'en-GB', append_to_response: 'images', include_image_language: 'en,null' });
        const logos = ((d.images && d.images.logos) || []).slice().sort((a, b) => ((b.iso_639_1 === 'en') - (a.iso_639_1 === 'en')) || ((b.vote_average || 0) - (a.vote_average || 0)));
        const back = d.backdrop_path || (((d.images && d.images.backdrops) || [])[0] || {}).file_path;
        v = { b: back || '', p: d.poster_path || '', l: (logos[0] && logos[0].file_path) || '' };
      }
      const c = tmdb.cache(), keys = Object.keys(c);
      if (keys.length > 600) keys.sort((a, b) => c[a].at - c[b].at).slice(0, 150).forEach(k => delete c[k]);
      c[tmdb.key(x)] = v ? Object.assign({ at: Date.now() }, v) : { at: Date.now(), miss: true };
      store.set('tmdb.art', c);
      return v;
    },
    apply(x, v) {
      if (!v) return false;
      let changed = false;
      if (v.b) { const card = TM.img + '/w780' + v.b, wide = TM.img + '/w1280' + v.b; if (x.art !== card) { x.art = card; x.wide = wide; changed = true; } }
      if (v.p && x.poster !== TM.img + '/w500' + v.p) { x.poster = TM.img + '/w500' + v.p; }
      if (v.l && x.logo !== TM.img + '/w500' + v.l) { x.logo = TM.img + '/w500' + v.l; changed = true; }
      return changed;
    },
    /** Use saved artwork right away (no flash of the old picture). */
    applyKnown(list) { if (tmdb.available()) (list || []).forEach(x => { if (x && x.kind !== 'live' && x.title) tmdb.apply(x, tmdb.known(x)); }); return list; },
    /** Look up what isn't saved yet; → true if any picture changed. */
    async enrich(list) {
      if (!tmdb.available()) return false;
      let changed = false;
      await Promise.all((list || []).filter(x => x && x.kind !== 'live' && x.title).map(async x => {
        const k = tmdb.known(x);
        if (k !== undefined) { if (tmdb.apply(x, k)) changed = true; return; }
        try { if (tmdb.apply(x, await tmdb.lookup(x))) changed = true; } catch (e) { if (e.fatal) throw e; }
      }));
      return changed;
    },
  };

  // ============================================================ search with Claude
  // Free text ("something like Slow Horses but lighter", "a feel-good family film") → titles from
  // everything, not just what the household is watching. What they watch is sent as a hint only.
  const ai = {
    async ideas(query, recent) {
      if (!onyx.ready()) throw new Error('nosync');
      const r = await L.request({
        host: SYNC.host, method: 'POST', path: '/functions/v1/lumen-picks',
        headers: { apikey: SYNC.key, Authorization: 'Bearer ' + SYNC.key },
        body: { code: cleanCode(onyx.config().code), mode: 'search', query, recent: (recent || []).slice(0, 25) },
      });
      if (r.status === 200 && r.data && Array.isArray(r.data.ideas)) return r.data.ideas;
      const err = r.data && r.data.error;
      throw new Error(err === 'not_configured' ? 'noai' : err === 'limit' ? 'limit' : err === 'code' ? 'nosync' : 'net');
    },
  };

  window.LumenMedia = { onyx, trakt, picks, ai, tmdb };

  // ============================================================ browser preview: sample data
  if (L.isNative) return;
  const scene = i => {
    const hue = (i * 47) % 360;
    if (i % 2) return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(' + hue + ',55%,45%)"/><stop offset="1" stop-color="hsl(' + ((hue + 40) % 360) + ',50%,14%)"/></linearGradient></defs><rect width="400" height="600" fill="url(#a)"/><circle cx="200" cy="230" r="110" fill="hsl(' + hue + ',70%,75%)" opacity=".3"/></svg>');
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + hue + ',45%,30%)"/><stop offset="1" stop-color="hsl(' + ((hue + 60) % 360) + ',50%,12%)"/></linearGradient></defs><rect width="640" height="360" fill="url(#a)"/><circle cx="' + (140 + i * 61 % 360) + '" cy="120" r="90" fill="hsl(' + hue + ',70%,70%)" opacity=".18"/><path d="M0 300 Q160 ' + (200 + i * 13 % 60) + ' 320 280 T640 260 V360 H0Z" fill="#000" opacity=".35"/></svg>');
  };
  // Square channel logos, as IPTV playlists usually have.
  const logo = (name, i) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" rx="30" fill="hsl(' + (i * 70 + 200) % 360 + ',55%,40%)"/><text x="100" y="118" text-anchor="middle" font-family="Arial" font-weight="700" font-size="44" fill="#fff">' + name.split(' ').map(w => w[0]).join('').slice(0, 3) + '</text></svg>');
  // Made-up titles: the preview's stand-ins, not real programmes.
  const cw = [
    ['episode', 'The Lighthouse Keepers', 2, 4, 'Fog Warning', 2340, 1100], ['movie', 'Northern Lines', 0, 0, '', 6600, 2400],
    ['episode', 'Kitchen Brigade', 5, 9, 'Service', 2700, 0, true], ['episode', 'Deep Field', 1, 2, 'Signal', 3000, 900],
    ['movie', 'Quiet Harbour', 0, 0, '', 5800, 3100], ['episode', 'The Long Road', 3, 1, 'Departure', 2900, 600],
    ['episode', 'Salt Flats', 1, 5, 'Mirage', 2600, 2000], ['movie', 'Paper Moons', 0, 0, '', 6100, 1500],
  ];
  const rows = cw.map((c, i) => ({ key: c[0] + ':' + i, pos: c[6], dur: c[5], upNext: !!c[7], watched: false, updatedAt: Date.now() - i * 3600e3,
    item: c[0] === 'movie' ? { kind: 'movie', id: 100 + i, name: c[1], icon: scene(i) } : { kind: 'episode', id: 200 + i, seriesId: 300 + i, seriesName: c[1], season: c[2], episode: c[3], name: c[4], icon: scene(i), plot: '' } }));
  // Spotlight stand-ins (made up): wide scenes as fanart.
  const spotM = [['The Glass Orchard', 'Drama', 'A family vineyard hides a secret that the harvest will bring to light. When the eldest daughter returns from London to help bring in the grapes, she finds her father’s accounts in disarray, a stranger living in the old press house and a letter that rewrites everything she believed about her mother. Over one long autumn the family must decide what the land is worth, and what they are willing to lose to keep it — while the village watches, and the weather turns.', 0], ['Signal Fire', 'Thriller', 'Stranded on a mountain after their cable car fails, five strangers must decide who to trust before nightfall. ' + 'There is a doctor who will not say where she trained, a teenager with a satellite phone and no signal, a retired climber who knows the mountain better than he admits, and a couple whose story does not quite add up. As the temperature drops and the radio crackles with half-heard warnings, old grudges surface, alliances shift, and the only way down turns out to be the one route nobody wants to take. A tense, beautifully shot survival thriller about fear, faith and the lies we tell to stay alive.', 0], ['North Wind', 'Romance', 'Two sailors racing round the world keep crossing paths in the strangest ports.', 0]];
  const spotS = [['Low Country', 'Comedy', 'A city chef inherits a failing pub in the fens and the regulars who come with it.', 1], ['The Understudy', 'Comedy', 'Opening night is in six days and the lead has vanished.', 2], ['Deep Water', 'Crime', 'A harbour town detective reopens the case that ended her father’s career.', 3]];
  const wide = i => scene(i * 2);
  const mk = (t, i, kind, released) => ({ title: t[0], year: 2026, ids: { trakt: 5000 + i }, released, overview: t[2], genres: [t[1].toLowerCase()], runtime: kind === 'movie' ? 104 + i * 7 : 48, rating: 7.1 + (i % 5) / 5, certification: kind === 'movie' ? '12A' : '', votes: 900 - i,
    images: { fanart: [wide(i + 2)], poster: [scene(i * 2 + 1)], thumb: [wide(i + 2)] } });
  const tshows = [['Harbour Lights', 3, 2, 'The Crossing'], ['Field Notes', 1, 6, 'Migration'], ['Night Market', 2, 1, 'Opening'], ['Summit', 4, 8, 'Whiteout']];
  window.LumenMock = {
    request(spec) {
      const body = typeof spec.body === 'string' ? JSON.parse(spec.body) : (spec.body || {});
      const p = spec.path || '', ok = data => new Promise(res => setTimeout(() => res({ status: 200, data }), 200));
      if (p.indexOf('/rest/v1/rpc/onyx_sync_pull') === 0) {
        const since = body.p_since;
        const favs = [['live', 'BBC One HD'], ['live', 'Channel 4'], ['live', 'Sky Sports Main Event'], ['movie', 'Northern Lines'], ['series', 'Kitchen Brigade'], ['series', 'Deep Field']]
          .map((f, i) => ({ doc: 'favorites', key: f[0] + ':' + (700 + i), value: { kind: f[0], i, item: { id: 700 + i, name: f[1], icon: f[0] === 'live' ? logo(f[1], i) : scene(i + 3) } }, at: 1, seq: 100 + i }));
        return ok(since ? [] : rows.map((r, i) => ({ doc: 'progress', key: r.key, value: r, at: r.updatedAt, seq: i + 1 })).concat(favs));
      }
      if (p.indexOf('/sync/watched/shows') === 0) return ok(tshows.map((t, i) => ({ last_watched_at: new Date(Date.now() - i * 86400e3).toISOString(), show: { title: t[0], year: 2025, ids: { trakt: 900 + i } } })));
      const prog = p.match(/^\/shows\/(\d+)\/progress/);
      if (prog) { const t = tshows[Number(prog[1]) - 900]; return ok({ next_episode: { season: t[1], number: t[2], title: t[3] } }); }
      const show = p.match(/^\/shows\/(\d+)\?/);
      if (show) return ok({ overview: '', genres: ['drama'], runtime: 45, images: { thumb: [scene(Number(show[1]) - 890)] } });
      if (p.indexOf('/calendars/my/shows') === 0) return ok([{ first_aired: new Date(new Date().setHours(21, 0, 0, 0)).toISOString(), episode: { season: 3, number: 3, title: 'Low Tide' }, show: { title: 'Harbour Lights', ids: { trakt: 900 }, images: { thumb: [scene(12)] } } }]);
      if (p.indexOf('/sync/watchlist') === 0) return ok([]);
      if (p.indexOf('/users/settings') === 0) return ok({ user: { username: 'preview' } });
      if (p.indexOf('/oauth/device/code') === 0) return ok({ device_code: 'x', user_code: '7F3K9QX2', verification_url: 'https://trakt.tv/activate', expires_in: 600, interval: 5 });
      if (p.indexOf('/oauth/device/token') === 0) return new Promise(res => setTimeout(() => res({ status: 200, data: { access_token: 'a', refresh_token: 'r', created_at: Date.now() / 1000, expires_in: 7776000 } }), 2500));
      if (p.indexOf('/movies/trending') === 0) return ok(spotM.map((t, i) => ({ movie: mk(t, i, 'movie', new Date(Date.now() - (20 + i * 15) * 86400e3).toISOString().slice(0, 10)) })));
      if (spec.host === 'api.themoviedb.org') {
        if (p.indexOf('/3/search/') === 0) return ok({ results: [{ id: 99000 + (p.length % 50), title: decodeURIComponent((p.match(/query=([^&]*)/) || [])[1] || ''), name: decodeURIComponent((p.match(/query=([^&]*)/) || [])[1] || '') }] });
        const n = Number((p.match(/\/(\d+)\?/) || [])[1]) || 1;
        return ok({ backdrop_path: '/mock' + n + '.jpg', poster_path: '/mockp' + n + '.jpg', images: { logos: [] } });
      }
      if (p.indexOf('/shows/trending') === 0) return ok(spotS.concat(tshows.map(t => [t[0], 'Drama', '', 1])).map((t, i) => ({ show: mk(t, i + 20, 'show') })));
      if (p.indexOf('/calendars/all/shows/premieres') === 0) return ok(spotS.map((t, i) => ({ episode: { season: t[3], number: 1 }, show: mk(t, i + 10, 'show') })));
      if (p.indexOf('/search/') === 0) {
        const q = decodeURIComponent((p.match(/query=([^&]*)/) || [])[1] || '').toLowerCase();
        const all = spotM.map((t, i) => ({ movie: mk(t, i, 'movie') })).concat(spotS.map((t, i) => ({ show: mk(t, i + 10, 'show') })));
        const hit = all.filter(x => (x.movie || x.show).title.toLowerCase().indexOf(q.split(' ')[0]) >= 0);
        return ok(/fields=title/.test(p) ? all.filter(x => (x.movie || x.show).title.toLowerCase() === q).slice(0, 1) : (hit.length ? hit : all.slice(0, 5)));
      }
      if (p.indexOf('/functions/v1/lumen-picks') === 0 && body.mode === 'search') {
        const ideas = [['The Glass Orchard', 2025, 'movie', 'A slow-burn mystery with gorgeous autumn photography.'], ['Low Country', 2024, 'show', 'Warm, funny and easy to dip into after a long day.'],
          ['Signal Fire', 2026, 'movie', 'Tense survival story that never lets up.'], ['The Understudy', 2023, 'show', 'Sharp theatre comedy with a big heart.'], ['North Wind', 2025, 'movie', 'Sweeping and romantic — one for a big screen.']];
        return new Promise(res => setTimeout(() => res({ status: 200, data: { ideas: ideas.map(x => ({ title: x[0], year: x[1], type: x[2], why: x[3] })) } }), 1600));
      }
      if (p.indexOf('/functions/v1/lumen-picks') === 0) {
        const c = body.candidates;
        const why = ['Two episodes from the end, and the fog finally lifts.', 'Cosy and quick — perfect before bed.', 'Big skies and a slow, satisfying story.'];
        return new Promise(res => setTimeout(() => res({ status: 200, data: { picks: c.slice(0, 3).map((x, i) => ({ id: x.id, why: why[i] })) } }), 1400));
      }
      return ok(null);
    },
  };
  // Preview: show the sample household and Trakt as connected.
  if (!store.get('onyx', null)) store.set('onyx', { code: 'PREVIEWPREVIEWPREVIEWPREV', user: 'preview', profile: 'main' });
  if (!store.get('trakt.tok', null) && !/notrakt/.test(location.search)) store.set('trakt.tok', { access: 'a', refresh: 'r', exp: Date.now() + 9e9 });
})();
