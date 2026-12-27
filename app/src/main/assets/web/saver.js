/* Lumen screensaver: Unsplash slideshow with a live clock. Runs in the launcher (preview) and as the
   SHIELD's system screensaver (saver.html inside SaverDream). */
(function () {
  'use strict';
  const L = window.Lumen, U = L.unsplash;
  let root, timers = [], list = [], idx = 0, flip = true;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const q = s => root.querySelector(s);

  function build() {
    if (q('.stage')) return;
    root.innerHTML = '<div class="stage"><div class="ph"></div><div class="ph alt"></div></div><div class="shade"></div>' +
      '<div class="clk"><div class="t"></div><div class="d"></div></div><div class="by"></div>';
  }
  function tick() { const c = L.clock(); q('.clk .t').textContent = c.time; q('.clk .d').textContent = c.date; }
  // Small, slow drift so the clock never sits on the same pixels for long.
  function drift() {
    const x = (Math.random() * 3 - 1.5).toFixed(2), y = (-Math.random() * 1.6).toFixed(2);
    q('.clk').style.transform = 'translate(' + x + 'rem,' + y + 'rem)';
  }
  async function show() {
    const phs = root.querySelectorAll('.ph'), el = phs[flip ? 0 : 1], old = phs[flip ? 1 : 0];
    flip = !flip;
    let p = null;
    if (list.length) {
      p = list[idx++ % list.length];
      try { await U.preload(p.full); } catch (e) { /* show what we have */ }
      el.style.backgroundImage = 'url("' + p.full + '")';
      el.style.backgroundColor = p.color;
      U.track(p);
    } else {
      el.style.backgroundImage = L.FALLBACK[idx++ % L.FALLBACK.length];
    }
    void el.offsetWidth;
    el.classList.add('on'); old.classList.remove('on');
    const by = q('.by');
    by.style.opacity = 0;
    setTimeout(() => { by.innerHTML = p ? (p.mock ? 'Sample artwork' : 'Photo by ' + esc(p.name) + '<br>on Unsplash') : ''; by.style.opacity = 1; }, 900);
  }
  async function start(el) {
    stop(); root = el; build(); tick(); drift();
    timers.push(setInterval(tick, 1000), setInterval(drift, 60000), setInterval(show, 25000));
    try {
      list = (await U.photos(L.pref('saverTopic'))).slice();
      for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; }
    } catch (e) { list = []; }
    idx = 0; show();
  }
  function stop() { timers.forEach(clearInterval); timers = []; }
  window.LumenSaver = { start, stop };
  if (document.body && document.body.dataset.autostart) start(document.getElementById('saver'));
})();
