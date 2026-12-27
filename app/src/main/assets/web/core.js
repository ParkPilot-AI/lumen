/* Lumen core: native bridge, settings, Unsplash, clock. Shared by the launcher and the screensaver. */
(function () {
  'use strict';
  const N = window.LumenNative || null;
  const isNative = !!N;

  // ------------------------------------------------------------ settings (per-app WebView storage)
  const store = {
    get(k, d) { try { const v = localStorage.getItem('lumen.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('lumen.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const DEFAULTS = { topic: 'wallpapers', topicTitle: 'Wallpapers', rotate: 'hour', saverTopic: 'nature', saverTopicTitle: 'Nature', h24: true };
  const pref = k => store.get(k, DEFAULTS[k]);

  // ------------------------------------------------------------ clock
  function clock(date) {
    const d = date || new Date();
    const h24 = pref('h24');
    return {
      time: d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: !h24 }).replace(/\s?(am|pm)$/i, m => ' ' + m.trim().toUpperCase()),
      date: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    };
  }

  // ------------------------------------------------------------ Unsplash
  // Calls go through Java (LumenNative.api) with the access key; images load straight from images.unsplash.com.
  const APP = 'lumen_shield_launcher';
  const UTM = 'utm_source=' + APP + '&utm_medium=referral';
  let seq = 0;
  const pending = {};
  window.__lumenDone = function (id, status, body) {
    const p = pending[id]; if (!p) return; delete pending[id];
    p(status, body);
  };
  const settle = (res, rej) => (status, body) => {
    if (status >= 200 && status < 300) { try { res(JSON.parse(body)); } catch (e) { rej(e); } }
    else rej(new Error(status === 401 ? 'key' : status === 403 ? 'limit' : 'net'));
  };
  function key() { return store.get('key', '') || (N && N.unsplashKey ? N.unsplashKey() : ''); }
  function hasKey() { return !isNative || !!key(); }
  function api(path) {
    if (!isNative) return Mock.api(path);
    if (!key()) return Promise.reject(new Error('key'));
    return new Promise((res, rej) => {
      const id = ++seq; pending[id] = settle(res, rej);
      N.api(id, path, key());
      setTimeout(() => { if (pending[id]) { delete pending[id]; rej(new Error('net')); } }, 20000);
    });
  }
  const withUtm = u => u + (u.indexOf('?') < 0 ? '?' : '&') + UTM;
  function model(p) {
    const raw = p.urls.raw;
    const sep = raw.indexOf('?') < 0 ? '?' : '&';
    return {
      id: p.id, color: p.color || '#222',
      full: raw + sep + 'w=1920&h=1080&fit=crop&crop=entropy&q=80&fm=jpg',
      thumb: raw + sep + 'w=480&h=270&fit=crop&crop=entropy&q=70&fm=jpg',
      name: (p.user && p.user.name) || 'Unknown',
      userUrl: p.user && p.user.links ? withUtm(p.user.links.html) : '',
      url: p.links ? withUtm(p.links.html) : '',
      dl: p.links ? p.links.download_location : '',
      mock: !!p.mock,
    };
  }
  const HOUR = 3600e3;
  async function cached(k, maxAge, fetcher) {
    const c = store.get('cache.' + k, null);
    if (c && Date.now() - c.at < maxAge) return c.v;
    try { const v = await fetcher(); store.set('cache.' + k, { at: Date.now(), v }); return v; }
    catch (e) { if (c) return c.v; throw e; }
  }
  const unsplash = {
    hasKey,
    topics() {
      return cached('topics', 7 * 24 * HOUR, async () =>
        (await api('/topics?per_page=24&order_by=featured')).map(t => ({
          slug: t.slug, title: t.title,
          cover: t.cover_photo ? model(t.cover_photo).thumb : '',
        })));
    },
    // 30 landscape photos from a topic, from a random page so the set changes from day to day.
    photos(slug) {
      return cached('photos.' + slug, 12 * HOUR, async () => {
        const page = 1 + Math.floor(Math.random() * 5);
        const list = await api('/topics/' + encodeURIComponent(slug) + '/photos?per_page=30&orientation=landscape&page=' + page);
        return list.map(model);
      });
    },
    // Unsplash asks apps to report each photo they use (counts a download; doesn't fetch the image).
    track(photo) {
      if (!photo || !photo.dl || photo.mock) return;
      const seen = store.get('tracked', {});
      const today = new Date().toDateString();
      if (seen[photo.id] === today) return;
      seen[photo.id] = today;
      const keys = Object.keys(seen); if (keys.length > 300) keys.slice(0, 100).forEach(k => delete seen[k]);
      store.set('tracked', seen);
      api(photo.dl.replace(/^https:\/\/api\.unsplash\.com/, '')).catch(() => {});
    },
    preload(url) {
      return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(url); i.onerror = rej; i.src = url; });
    },
  };

  // ------------------------------------------------------------ other web services (Trakt, ONYX Sync, AI)
  // spec = {host, method, path, headers, body}; Java only lets through its allow-listed hosts.
  // → {status, data} (data parsed as JSON when it can be).
  function request(spec) {
    if (!isNative) return window.LumenMock ? window.LumenMock.request(spec) : Promise.resolve({ status: 0, data: null });
    return new Promise(res => {
      const id = ++seq;
      pending[id] = (status, body) => { let data = null; try { data = body ? JSON.parse(body) : null; } catch (e) { data = body; } res({ status, data }); };
      N.request(id, JSON.stringify(Object.assign({ method: 'GET', headers: {} }, spec, { body: spec.body == null ? null : (typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body)) })));
      setTimeout(() => { if (pending[id]) { delete pending[id]; res({ status: 0, data: null }); } }, 35000);
    });
  }
  // Network artwork goes through Lumen's own cache (Java), never hotlinked.
  const art = url => !url ? '' : (isNative ? 'https://lumen.local/img?u=' + encodeURIComponent(url) : url);
  async function sha256hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  }

  // Offline / no-key backgrounds: soft gradients, so the screen is never blank.
  const FALLBACK = [
    'linear-gradient(160deg,#1c2541 0%,#3a506b 45%,#c07a5a 100%)',
    'linear-gradient(170deg,#0f2027 0%,#203a43 50%,#2c5364 100%)',
    'linear-gradient(150deg,#2b1d3a 0%,#5b3a68 50%,#d3826b 100%)',
    'linear-gradient(165deg,#0b1f1a 0%,#1f4037 55%,#99c199 100%)',
  ];

  // ------------------------------------------------------------ browser preview mock
  const Mock = (function () {
    if (isNative) return null;
    // Stand-in scenery drawn in SVG (the real app shows Unsplash photos here).
    const P = [
      ['#1d2b53', '#7e5a9b', '#f2a65a', '#2a2140', '#3b2c55', '#4e3a6b'],
      ['#8fb8de', '#cfe1f2', '#f7d9b9', '#5d7896', '#47607a', '#2f4257'],
      ['#06121f', '#0c2a3a', '#2fd3a0', '#0b1b26', '#0e2431', '#12303f'],
      ['#f3c48a', '#f6a96c', '#fff1c9', '#c46a3a', '#a2512d', '#7e3b21'],
      ['#0d3b4c', '#2d7f8c', '#bde6e1', '#17505e', '#0f3d49', '#0a2c36'],
      ['#2c3e2d', '#6f8f6a', '#e9e3c4', '#3f5b3d', '#2f472f', '#1f3321'],
      ['#3a1c32', '#a34a5e', '#ffcf9f', '#5a2a45', '#43203a', '#2e1629'],
      ['#101820', '#2b3a4a', '#9fb4c7', '#1a2633', '#141e29', '#0e161f'],
    ];
    function rnd(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
    function scene(i) {
      const c = P[i % P.length], r = rnd(i + 3);
      let ridges = '';
      for (let L = 0; L < 3; L++) {
        let d = 'M0 1080 ', x = 0;
        const base = 560 + L * 150;
        while (x <= 1920) { d += 'L' + x + ' ' + Math.round(base - r() * (260 - L * 60)) + ' '; x += 120 + Math.round(r() * 160); }
        d += 'L1920 1080Z';
        ridges += '<path d="' + d + '" fill="' + c[3 + L] + '"/>';
      }
      const sx = 400 + Math.round(r() * 1100), sy = 260 + Math.round(r() * 200);
      const aur = i % 8 === 2 ? '<path d="M0 300 C 500 120, 900 420, 1920 200" stroke="' + c[2] + '" stroke-width="90" fill="none" opacity=".35" filter="url(#b)"/>' : '';
      return 'data:image/svg+xml,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"><defs>' +
        '<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".6" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient>' +
        '<filter id="b" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="40"/></filter></defs>' +
        '<rect width="1920" height="1080" fill="url(#s)"/>' + aur +
        '<circle cx="' + sx + '" cy="' + sy + '" r="70" fill="' + c[2] + '" opacity=".85" filter="url(#b)"/><circle cx="' + sx + '" cy="' + sy + '" r="46" fill="#fff" opacity=".55"/>' +
        ridges + '</svg>');
    }
    const photo = (i, slug) => ({ id: 'm' + slug + i, mock: true, urls: { raw: scene(i) + '#' }, user: { name: 'Sample image', links: { html: '' } }, links: { html: '', download_location: '' } });
    const TOPICS = ['Wallpapers', 'Nature', 'Travel', 'Architecture', 'Textures', 'Film', 'Street', 'Experimental'];
    function api(path) {
      let out;
      if (path.indexOf('/topics?') === 0) out = TOPICS.map((t, i) => ({ slug: t.toLowerCase(), title: t, cover_photo: photo(i, 'c') }));
      else if (path.indexOf('/topics/') === 0) {
        const slug = path.split('/')[2].split('?')[0];
        const o = TOPICS.findIndex(t => t.toLowerCase() === slug);
        out = Array.from({ length: 12 }, (_, i) => photo(i + Math.max(0, o), slug));
      } else out = {};
      return new Promise(res => setTimeout(() => res(out), 120));
    }
    return { api, scene };
  })();
  // Mock "raw" URLs are data URIs: model() would append resize params, so strip them back off.
  if (Mock) {
    const m = model;
    // eslint-disable-next-line no-func-assign
    model = function (p) { const o = m(p); if (p.mock) { o.full = o.thumb = p.urls.raw.slice(0, -1); } return o; };
  }

  window.Lumen = { N, isNative, store, pref, DEFAULTS, clock, unsplash, FALLBACK, request, art, sha256hex };
})();
