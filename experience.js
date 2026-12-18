/*
 * Experience layer for the GW2 legendary tracker.
 *
 * Sits on top of app.js without changing how it loads or stores anything:
 *   - turns the long page into realms (Vision / Aurora) and views (Home, Journey, Maps, Insights, Materials)
 *   - works out "your next step" from what app.js rendered
 *   - official item icons + hover cards from the public GW2 API (items, skins, minis, currencies)
 *   - painted backdrop, drifting motes, celebrations
 *
 * Backdrops live in art/. Drop a screenshot in as art/<map>.jpg (istan, kourna,
 * sandswept-isles, jahai-bluffs, thunderhead-peaks, dragonfall, bloodstone-fen, ember-bay,
 * bitterfrost-frontier, lake-doric, draconis-mons, sirens-landing) and that map's card uses it.
 */
(() => {
  'use strict';

  const API = 'https://api.guildwars2.com/v2';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };

  const REALMS = {
    vision: {
      name: 'Vision', season: 'Living World Season 4', art: 'art/istan.jpg', item: 91048,
      tagline: 'Six visions across the Crystal Desert, twenty insights, one legendary.',
      sections: { journey: 'vision-roadmap', maps: 'vision1', insights: 'vision2', materials: 'vision-materials' },
      ids: { coll: 'vision1', ins: 'vision2', mats: 'materials' },
      stepItems: [null, 91098, 91035, 71820, 90985, 91041, 91048],
      insightVerb: 'Kneel at', insightHow: 'Type /kneel and stay down until Meditative Rest ends.',
    },
    aurora: {
      name: 'Aurora', season: 'Living World Season 3', art: 'art/grove.jpg', item: 81908,
      tagline: 'Six map masters, twenty-one electrum infusions, one legendary.',
      sections: { journey: 'aurora-roadmap', maps: 'aurora1', insights: 'aurora2', materials: 'aurora-materials' },
      ids: { coll: 'aurora1', ins: 'aurora2', mats: 'auroraMaterials' },
      stepItems: [null, 81780, 81729, 71820, 81796, 81861, 81908],
      insightVerb: 'Infuse', insightHow: 'Carry a Xunlai Electrum Ingot and interact with the insight.',
    },
  };
  const VIEWS = [
    ['home', 'Home'], ['journey', 'Journey'], ['maps', 'Maps'], ['insights', 'Insights'], ['materials', 'Materials'],
  ];
  const MAP_HUES = {
    'istan': '#45d9c9', 'sandswept-isles': '#e9c46a', 'kourna': '#e59a5b', 'jahai-bluffs': '#c77dff',
    'thunderhead-peaks': '#8ecbff', 'dragonfall': '#f6d860', 'bloodstone-fen': '#ff5d73', 'ember-bay': '#ff8c42',
    'bitterfrost-frontier': '#a5e4ff', 'lake-doric': '#9bd88f', 'draconis-mons': '#c8e05a', 'sirens-landing': '#5fc9c0',
  };
  // Items the recipes name without a game ID.
  const NAME_IDS = { 'Gift of Battle': 19678, 'Icy Runestone': 19676, 'Gift of Valor': 82008 };

  const STATE_KEY = 'gw2_xp_state';
  const SEEN_KEY = 'gw2_xp_seen';
  const CODEX_KEY = 'gw2_xp_codex_v2';
  const state = Object.assign({ realm: 'vision', view: 'home', calm: false }, store.get(STATE_KEY, {}), { sub: '' });
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flashTarget = null;

  const slug = (s) => String(s || '').toLowerCase().replace(/^domain of /, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ------------------------------------------------------------------ scene
  const scene = el(`
    <div class="xp-scene" aria-hidden="true">
      <div class="xp-art xp-art-a"></div>
      <div class="xp-art xp-art-b"></div>
      <div class="xp-mist xp-mist-1"></div>
      <div class="xp-mist xp-mist-2"></div>
      <div class="xp-ribbons"><i></i><i></i><i></i></div>
      <div class="xp-veil"></div>
      <canvas class="xp-fx"></canvas>
      <div class="xp-sideglow xp-sideglow-l"></div>
      <div class="xp-sideglow xp-sideglow-r"></div>

    </div>`);
  let artFront = 'a', artUrl = '';
  function setArt(url) {
    if (!url || url === artUrl) return;
    artUrl = url;
    const img = new Image();
    img.onload = () => {
      if (url !== artUrl) return; // a newer backdrop was asked for meanwhile
      const next = artFront === 'a' ? 'b' : 'a';
      const layer = $('.xp-art-' + next, scene);
      layer.style.backgroundImage = `url("${url}")`;
      layer.classList.add('on');
      $('.xp-art-' + artFront, scene).classList.remove('on');
      artFront = next;
    };
    img.src = url;
  }

  // ------------------------------------------------------------------ nav
  const nav = el(`
    <nav class="xp-nav" aria-label="Tracker">
      <a class="xp-brand" href="#" data-go="home"><span class="xp-brand-mark">✦</span><span class="xp-brand-text">Legendary<br>Journey</span></a>
      <div class="xp-realms" role="tablist" aria-label="Legendary">
      </div>
      <div class="xp-tabs" role="tablist" aria-label="View">
      </div>
      <div class="xp-tools">
        <span class="xp-sync" id="xpSync" title=""></span>
        <button type="button" class="xp-tool" id="xpRefresh" title="Refresh from the game API">↻ <span>Refresh</span></button>
        <button type="button" class="xp-tool" id="xpSettings" title="API key, auto-refresh and notes">⚙ <span>Settings</span></button>
      </div>
    </nav>`);

  function buildRealmButtons() {
    $('.xp-realms', nav).innerHTML = Object.keys(REALMS).map((k) => {
      const R = REALMS[k];
      const icon = R.item ? `<span class="gw-slot xp-realm-icon" data-gw="items:${R.item}"></span>` : `<span class="xp-realm-icon xp-realm-glyph">${R.glyph || '✦'}</span>`;
      return `<button type="button" class="xp-realm" data-realm="${k}" role="tab">${icon}<span>${R.name}</span><b class="xp-realm-pct"></b></button>`;
    }).join('');
  }
  const viewsOf = (key) => REALMS[key].views || VIEWS;

  // ------------------------------------------------------------------ home
  const R_CIRC = 2 * Math.PI * 92;
  const home = el(`
    <section class="xp-home" id="xpHome">
      <div class="xp-hero">
        <div class="xp-hero-copy">
          <p class="xp-kicker"></p>
          <h1 class="xp-title"></h1>
          <div class="xp-brush"></div>
          <p class="xp-tagline"></p>
          <div class="xp-next" id="xpNext"></div>
        </div>
        <div class="xp-orb" id="xpOrb">
          <svg viewBox="0 0 220 220" aria-hidden="true">
            <circle class="xp-orb-track" cx="110" cy="110" r="92"/>
            <circle class="xp-orb-arc" cx="110" cy="110" r="92" stroke-dasharray="${R_CIRC}" stroke-dashoffset="${R_CIRC}"/>
          </svg>
          <div class="xp-orb-core">
            <span class="gw-slot xp-orb-icon" id="xpOrbIcon"></span>
            <strong class="xp-orb-pct" id="xpOrbPct">—</strong>
            <span class="xp-orb-label" id="xpOrbLabel">of the achievement road</span>
          </div>
        </div>
      </div>
      <div class="xp-tiles" id="xpTiles"></div>
    </section>`);

  // ------------------------------------------------------------------ drawer, tip, toast
  const drawer = el(`
    <aside class="xp-drawer" id="xpDrawer" aria-label="Settings" hidden>
      <div class="xp-drawer-scrim" data-close></div>
      <div class="xp-drawer-panel" role="dialog" aria-modal="true">
        <div class="xp-drawer-head"><h2>Settings</h2><button type="button" class="xp-tool" data-close>✕ Close</button></div>
        <label class="auto-toggle xp-calm-toggle" for="xpCalm">
          <input id="xpCalm" type="checkbox" />
          <span class="switch" aria-hidden="true"></span>
          <span class="auto-copy"><strong>Calm mode</strong><small>Turns off the drifting motes and moving backdrop. Lighter on the laptop while the game is running.</small></span>
        </label>
        <div class="xp-drawer-body" id="xpDrawerBody"></div>
      </div>
    </aside>`);
  const tip = el('<div class="xp-tip" role="tooltip" hidden></div>');
  const toastBox = el('<div class="xp-toasts" aria-live="polite"></div>');

  function toast(msg, kind) {
    const t = el(`<div class="xp-toast ${kind || ''}">${msg}</div>`);
    toastBox.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3100);
  }

  // ------------------------------------------------------------------ routing
  function go(realm, view, opts) {
    if (realm && Object.hasOwn(REALMS, realm)) state.realm = realm;
    if (view) state.view = view;
    if (!viewsOf(state.realm).some((v) => v[0] === state.view)) state.view = viewsOf(state.realm)[0][0];
    state.sub = state.view === 'maps' && opts && opts.sub ? opts.sub : '';
    store.set(STATE_KEY, { realm: state.realm, view: state.view, calm: state.calm });
    const hash = '#' + state.realm + '/' + state.view + (state.sub ? '/' + state.sub : '');
    if (location.hash !== hash) history[opts && opts.replace ? 'replaceState' : 'pushState'](null, '', hash);
    applyRoute();
    if (!opts || !opts.keepScroll) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function applyRoute() {
    const R = REALMS[state.realm];
    document.body.dataset.realm = state.realm;
    document.body.dataset.view = state.view;
    document.body.dataset.palette = R.palette || state.realm;
    const tabsHtml = viewsOf(state.realm).map(([k, label]) => `<button type="button" class="xp-tab" data-view="${k}" role="tab">${label}</button>`).join('');
    const tabs = $('.xp-tabs', nav);
    if (tabs.dataset.sig !== tabsHtml) { tabs.dataset.sig = tabsHtml; tabs.innerHTML = tabsHtml; }
    $$('.xp-realm', nav).forEach((b) => { const on = b.dataset.realm === state.realm; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $$('.xp-tab', nav).forEach((b) => { const on = b.dataset.view === state.view; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    Object.keys(REALMS).forEach((k) => { if (REALMS[k].root) REALMS[k].root.hidden = k !== state.realm; });
    const target = R.custom ? null : R.sections[state.view];
    $$('main.container > details.panel').forEach((p) => {
      const on = p.dataset.section === target;
      p.classList.toggle('xp-on', on);
      if (on) { p.classList.remove('xp-enter'); void p.offsetWidth; p.classList.add('xp-enter'); }
    });
    home.hidden = R.custom || state.view !== 'home';
    if (R.custom) {
      R.show(state.view);
      setArt(R.artFor ? R.artFor() : R.art);
      updateRealmBadges();
    } else {
      syncMapPage();
      $('.xp-kicker', home).textContent = 'Legendary accessory · ' + R.season;
      $('.xp-title', home).textContent = R.name;
      $('.xp-tagline', home).textContent = R.tagline;
      const orbIcon = $('#xpOrbIcon');
      if (orbIcon.dataset.gw !== 'items:' + R.item) { orbIcon.dataset.gw = 'items:' + R.item; orbIcon.innerHTML = ''; orbIcon.classList.remove('gw-ready'); }
      updateHome();
    }
    scanCodex();
    if (fx.ctx) pickAmbient();
  }

  function updateRealmBadges() {
    Object.keys(REALMS).forEach((k) => {
      const R = REALMS[k];
      const b = $(`.xp-realm[data-realm="${k}"] .xp-realm-pct`, nav);
      if (!b) return;
      if (R.custom) { b.textContent = R.badge ? R.badge() : ''; return; }
      const r = readRealm(k);
      b.textContent = r.loaded ? r.pct + '%' : '';
    });
  }

  // ------------------------------------------------------------------ reading what app.js rendered
  function hasKey() { const i = $('#apiKey'); return !!(i && i.value.trim().length >= 20); }

  function readRealm(key) {
    const R = REALMS[key];
    const box = $('#' + R.ids.coll);
    const colls = $$('.coll', box);
    const out = { loaded: colls.length > 0, maps: colls.length, mapsDone: 0, steps: 0, stepsDone: 0, ins: 0, insMax: 0, mats: 0, matsReady: 0 };
    colls.forEach((c) => {
      const all = $$('li.step-item', c);
      const done = $$('li.step-item.done-item', c);
      out.steps += all.length; out.stepsDone += done.length;
      if (all.length && all.length === done.length) out.mapsDone++;
    });
    const num = $('#' + R.ids.ins + ' .v2-num');
    if (num) {
      const m = num.textContent.match(/(\d+)\s*\/\s*(\d+)/);
      if (m) { out.ins = Math.min(+m[1], +m[2]); out.insMax = +m[2]; }
    }
    const cards = $$('#' + R.ids.mats + ' .mat-card');
    out.mats = cards.length;
    out.matsReady = cards.filter((c) => !$('.mat-badge.partial, .mat-badge.missing', c)).length;
    const total = out.steps + out.insMax;
    out.pct = total ? Math.round(((out.stepsDone + out.ins) / total) * 100) : 0;
    out.score = out.stepsDone + out.ins;
    return out;
  }

  function computeNext(key) {
    const R = REALMS[key];
    const box = $('#' + R.ids.coll);
    const colls = $$('.coll', box);
    if (!colls.length) {
      const st = $('#status');
      if (st && st.classList.contains('err') && hasKey()) return { type: 'error', msg: st.textContent.trim() };
      return { type: hasKey() ? 'loading' : 'nokey' };
    }
    for (const c of colls) {
      const li = $('li.step-item:not(.done-item)', c);
      if (li) return { type: 'step', coll: c, li };
    }
    const insBox = $('#' + R.ids.ins);
    const d = readRealm(key);
    if (d.insMax && d.ins < d.insMax) {
      const open = $('.insight:not(.checked)', insBox);
      return { type: 'insight', node: open, left: d.insMax - d.ins };
    }
    if (d.mats && d.matsReady < d.mats) return { type: 'materials', left: d.mats - d.matsReady };
    return { type: 'forge' };
  }

  const wpButton = (code, label) => code
    ? `<button type="button" class="wp-copy xp-wp" data-code="${esc(code)}" title="Click to copy, then paste into game chat"><span class="xp-wp-ico">⌖</span> ${esc(label || 'Copy waypoint')}</button>` : '';

  function renderNext() {
    const key = state.realm;
    const R = REALMS[key];
    if (R.custom) return;
    const box = $('#xpNext');
    const n = computeNext(key);
    let html = '';
    if (n.type === 'nokey') {
      html = `<p class="xp-next-kicker">Start here</p><h2>Link your account</h2>
        <p class="xp-next-note">Paste a Guild Wars 2 API key once and the tracker reads your progress straight from the game. The key stays in this browser.</p>
        <div class="xp-next-actions"><button type="button" class="xp-btn primary" data-open-settings>Add API key</button>
        <a class="xp-btn" href="?demo#${key}/home">See it with sample data</a></div>`;
    } else if (n.type === 'loading') {
      html = `<p class="xp-next-kicker">One moment</p><h2>Reading your account…</h2><p class="xp-next-note">Fetching achievements and materials from the game API.</p><div class="xp-shimmer"></div>`;
    } else if (n.type === 'error') {
      html = `<p class="xp-next-kicker">Something is off</p><h2>Could not load your progress</h2><p class="xp-next-note">${esc(n.msg)}</p>
        <div class="xp-next-actions"><button type="button" class="xp-btn primary" data-open-settings>Open settings</button></div>`;
    } else if (n.type === 'step') {
      const name = ($('.step-main .txt', n.li) || {}).firstChild ? $('.step-main .txt', n.li).firstChild.textContent.trim() : 'Next item';
      const collName = $('h3', n.coll).textContent.trim();
      const all = $$('li.step-item', n.coll);
      const done = $$('li.step-item.done-item', n.coll).length;
      const note = $('.step-note', n.li);
      const tags = $('.step-tags', n.li);
      const icon = $('[data-gw]', n.li);
      const code = note && $('.wp-copy', note) ? $('.wp-copy', note).dataset.code : '';
      const guide = $$('.coll-links a', n.coll).pop();
      const mapSlug = n.coll.dataset.map || '';
      html = `<p class="xp-next-kicker">Your next step · ${esc(collName)} · ${done + 1} of ${all.length}</p>
        <h2><span class="gw-slot xp-next-icon" data-gw="${esc(icon ? icon.dataset.gw : '')}"></span>${esc(name)}</h2>
        ${tags ? `<div class="step-tags">${tags.innerHTML}</div>` : ''}
        ${note ? `<p class="xp-next-note">${note.innerHTML}</p>` : ''}
        <div class="xp-next-actions">
          ${wpButton(code, 'Copy waypoint')}
          <button type="button" class="xp-btn primary" data-show-step="${esc(mapSlug)}" data-step-index="${all.indexOf(n.li)}">Open this map</button>
          ${guide ? `<a class="xp-btn" href="${esc(guide.href)}" target="_blank" rel="noreferrer">Guide ↗</a>` : ''}
          <a class="xp-btn" href="${esc(videoUrl(name + ' ' + collName))}" target="_blank" rel="noreferrer">Videos ↗</a>
        </div>`;
    } else if (n.type === 'insight') {
      const a = n.node && $('.insight-main a', n.node);
      const tipText = n.node && $('.insight-tip', n.node);
      const wp = n.node && $('.wp-copy', n.node);
      const icon = n.node && $('[data-gw]', n.node);
      html = `<p class="xp-next-kicker">Your next step · ${n.left} insight${n.left === 1 ? '' : 's'} to go</p>
        <h2>${icon ? `<span class="gw-slot xp-next-icon" data-gw="${esc(icon.dataset.gw)}"></span>` : ''}${esc(R.insightVerb)} ${esc(a ? a.textContent.trim() : 'the next insight')}</h2>
        <p class="xp-next-note">${tipText ? esc(tipText.textContent.trim()) + ' ' : ''}<em>${esc(R.insightHow)}</em></p>
        <div class="xp-next-actions">
          ${wp ? wpButton(wp.dataset.code, 'Copy waypoint') : ''}
          <button type="button" class="xp-btn primary" data-go-view="insights">Open the insight list</button>
        </div>`;
    } else if (n.type === 'materials') {
      html = `<p class="xp-next-kicker">Your next step</p><h2>Gather the last materials</h2>
        <p class="xp-next-note">The achievement road is done. ${n.left} forge component${n.left === 1 ? ' is' : 's are'} still short of materials.</p>
        <div class="xp-next-actions"><button type="button" class="xp-btn primary" data-go-view="materials">See what is missing</button></div>`;
    } else {
      html = `<p class="xp-next-kicker">The road is walked</p><h2>To the Mystic Forge</h2>
        <p class="xp-next-note">Everything the tracker can see is ready. Combine the four components and claim ${esc(R.name)}.</p>
        <div class="xp-next-actions"><button type="button" class="xp-btn primary" data-go-view="journey">Final step</button></div>`;
    }
    if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html; box.classList.remove('xp-pop'); void box.offsetWidth; box.classList.add('xp-pop'); }
  }

  let orbShown = -1;
  function countTo(node, to) {
    const from = orbShown < 0 ? 0 : orbShown;
    orbShown = to;
    if (state.calm || reduceMotion) { node.textContent = to + '%'; return; }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 900);
      node.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))) + '%';
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function meter(done, total) {
    const p = total ? Math.round((done / total) * 100) : 0;
    return `<span class="xp-meter"><i style="width:${p}%"></i></span>`;
  }

  let lastOrbKey = '';
  function updateHome() {
    updateRealmBadges();
    if (REALMS[state.realm].custom) return;
    const d = readRealm(state.realm);
    const orbKey = state.realm + ':' + (d.loaded ? d.pct : 'x');
    if (orbKey !== lastOrbKey) {
      lastOrbKey = orbKey;
      const arc = $('.xp-orb-arc', home);
      arc.style.strokeDashoffset = String(R_CIRC * (1 - (d.loaded ? d.pct : 0) / 100));
      const pctNode = $('#xpOrbPct');
      if (d.loaded) countTo(pctNode, d.pct); else { pctNode.textContent = '—'; orbShown = -1; }
      $('#xpOrbLabel').textContent = d.loaded ? `${d.stepsDone + d.ins} of ${d.steps + d.insMax} steps walked` : 'waiting for your account';
    }
    const tiles = [
      ['journey', 'The Journey', 'Seven steps from first purchase to the Mystic Forge', '', '✧'],
      ['maps', 'Maps', d.loaded ? `${d.mapsDone} of ${d.maps} collections complete` : 'Six map collections', d.loaded ? meter(d.stepsDone, d.steps) : '', '◈'],
      ['insights', 'Insights', d.insMax ? `${d.ins} of ${d.insMax} done` : 'Mastery insights to visit', d.insMax ? meter(d.ins, d.insMax) : '', '◉'],
      ['materials', 'Materials', d.mats ? `${d.matsReady} of ${d.mats} forge components ready` : 'What the forge still needs', d.mats ? meter(d.matsReady, d.mats) : '', '⬡'],
    ];
    const html = tiles.map(([v, t, sub, m, g], i) => `
      <button type="button" class="xp-tile" data-go-view="${v}" style="--i:${i}">
        <span class="xp-tile-glyph">${g}</span>
        <span class="xp-tile-body"><strong>${t}</strong><span>${esc(sub)}</span>${m}</span>
        <span class="xp-tile-go">→</span>
      </button>`).join('');
    const tilesBox = $('#xpTiles');
    if (tilesBox.dataset.sig !== html) { tilesBox.dataset.sig = html; tilesBox.innerHTML = html; }
    renderNext();
    celebrate(d);
  }

  function celebrate(d) {
    if (!d.loaded || window.GW2_DEMO) return;
    const seen = store.get(SEEN_KEY, {});
    const prev = seen[state.realm];
    if (typeof prev === 'number' && d.score > prev) {
      const gain = d.score - prev;
      toast(`<strong>+${gain} step${gain === 1 ? '' : 's'}</strong> on ${REALMS[state.realm].name} since last time`, 'gold');
      const orb = $('#xpOrb').getBoundingClientRect();
      burst(orb.left + orb.width / 2, orb.top + orb.height / 2, 46);
    }
    if (prev !== d.score) { seen[state.realm] = d.score; store.set(SEEN_KEY, seen); }
  }

  // ------------------------------------------------------------------ decorating app.js output
  const artCache = {};
  function probeArt(name, cb) {
    if (name in artCache) { if (artCache[name]) cb(artCache[name]); return; }
    artCache[name] = '';
    const url = 'art/' + name + '.jpg';
    const img = new Image();
    img.onload = () => { artCache[name] = url; $$(`.coll[data-map="${name}"]`).forEach((c) => applyArt(c, url)); if (state.sub === name) syncMapPage(); };
    img.src = url;
  }
  function applyArt(card, url) { card.classList.add('has-art'); card.style.setProperty('--art', `url("${url}")`); }

  function ringSvg(p) {
    const c = 2 * Math.PI * 20;
    return `<svg class="xp-ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" class="t"/><circle cx="24" cy="24" r="20" class="a" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`;
  }

  const stepName = (li) => { const t = $('.step-main .txt', li); return t && t.firstChild ? t.firstChild.textContent.trim() : ''; };
  // Goes straight to the wiki page when one has that exact name, otherwise to the wiki's search results.
  const wikiUrl = (q) => 'https://wiki.guildwars2.com/index.php?title=Special:Search&go=Go&search=' + encodeURIComponent(q);
  const videoUrl = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent('Guild Wars 2 ' + q);

  function decorateCollections() {
    $$('.coll').forEach((c) => {
      if (c.dataset.xp) return;
      c.dataset.xp = '1';
      const metaText = ($('.coll-meta', c) || {}).textContent || '';
      const mapName = metaText.split('·')[0].trim();
      const s = slug(mapName);
      c.dataset.map = s;
      c.dataset.mapName = mapName;
      c.style.setProperty('--hue', MAP_HUES[s] || '#8cc8c8');
      const all = $$('li.step-item', c);
      const doneList = $$('li.step-item.done-item', c);
      const done = doneList.length;
      const st = all.length && done === all.length ? 'done' : done > 0 ? 'partial' : 'todo';
      c.dataset.state = st;
      const title = (($('h3', c) || {}).textContent || mapName).trim();
      const label = st === 'done' ? 'Complete' : st === 'partial' ? 'In progress' : 'Not started';
      const links = $$('.coll-links a', c);
      const wikiHref = links[0] ? links[0].href : '';
      const guideHref = links[1] ? links[1].href : wikiHref;
      const next = all.find((li) => !li.classList.contains('done-item'));

      // every step: in-game description (filled in by the codex), then wiki / guide / video links
      all.forEach((li, i) => {
        const name = stepName(li);
        const isDone = li.classList.contains('done-item');
        const wiki = $('.item-wiki', li);
        const main = $('.step-main', li);
        if (!main) return;
        li.dataset.stepIndex = i;
        main.insertAdjacentHTML('afterbegin', `<span class="xp-step-no">Step ${i + 1} · ${isDone ? 'done' : 'to do'}</span>`);
        const help = (window.GW2_STEP_HELP || {})[s + '|' + name];
        const helpCode = help && help.code ? String(help.code).replace(/^\[&/, '').replace(/\]$/, '') : '';
        main.insertAdjacentHTML('beforeend', `
          ${help ? `<span class="xp-step-how"><b class="h">What to do</b>${esc(help.what)}${help.where ? `<i>Where: ${esc(help.where)}</i>` : ''}${help.needs ? `<i>First: ${esc(help.needs)}</i>` : ''}${help.timed ? `<i>Timing: ${esc(help.timed)}</i>` : ''}${help.conf && help.conf !== 'high' ? '<i>Not fully confirmed on the wiki: double-check with the guide.</i>' : ''}${helpCode ? `<button type="button" class="wp-copy xp-wp" data-code="${esc(helpCode)}" title="Click to copy, then paste into game chat"><span class="xp-wp-ico">⌖</span> Copy nearest waypoint</button>` : ''}</span>` : ''}
          <span class="xp-step-desc" hidden></span>
          ${$('.step-note', li) ? '' : '<span class="xp-step-nohint" hidden>The game gives no hint for this one. The guide has the exact spot.</span>'}
          <span class="xp-step-links">
            <a href="${esc(wiki ? wiki.href : wikiUrl(name))}" target="_blank" rel="noreferrer">Wiki ↗</a>
            ${guideHref ? `<a href="${esc(guideHref)}" target="_blank" rel="noreferrer">Guide ↗</a>` : ''}
            <a href="${esc(videoUrl(name + ' ' + title))}" target="_blank" rel="noreferrer">Videos ↗</a>
          </span>`);
      });

      const banner = el(`
        <button type="button" class="xp-map-banner" title="Open ${esc(mapName)}">
          <span class="xp-map-text"><span class="xp-map-name">${esc(mapName)}</span><span class="xp-map-title">${esc(title)}</span></span>
          <span class="xp-map-status"><span class="xp-map-state">${st === 'done' ? '✓ ' : ''}${label}</span>
            <span class="xp-map-count">${ringSvg(all.length ? done / all.length : 0)}<b>${done}<small>/${all.length}</small></b></span></span>
        </button>`);
      const bar = el(`
        <div class="xp-map-bar">
          <button type="button" class="xp-btn" data-maps-back>← All maps</button>
          <span class="xp-map-pos"></span>
          <button type="button" class="xp-btn" data-map-step="-1">‹ Previous map</button>
          <button type="button" class="xp-btn" data-map-step="1">Next map ›</button>
        </div>`);
      const stats = el(`
        <div class="xp-map-stats">
          <div class="xp-stat"><b>${done}<small> / ${all.length}</small></b><span>steps done</span></div>
          <div class="xp-stat"><b>${all.length - done}</b><span>still to do</span></div>
          <div class="xp-stat wide">${next
            ? `<span>Next up</span><b class="xp-stat-next">${esc(stepName(next))}</b><button type="button" class="xp-btn primary" data-jump-step="${all.indexOf(next)}">Take me to it</button>`
            : '<span>Status</span><b class="xp-stat-next">Every step here is done ✓</b>'}</div>
          <div class="xp-stat links"><span>Help for this map</span>
            <span class="xp-step-links">
              ${wikiHref ? `<a href="${esc(wikiHref)}" target="_blank" rel="noreferrer">Wiki ↗</a>` : ''}
              ${guideHref ? `<a href="${esc(guideHref)}" target="_blank" rel="noreferrer">Full guide ↗</a>` : ''}
              <a href="${esc(videoUrl(title + ' collection guide'))}" target="_blank" rel="noreferrer">Videos ↗</a>
            </span></div>
        </div>`);
      c.prepend(stats); c.prepend(banner); c.prepend(bar);
      // events on a clock for this map, with a live countdown; steps that name one of them get the countdown too
      const tk = timerByMap[mapName], segs = timedSegs(tk);
      stats.insertAdjacentHTML('afterend', `<div class="xp-map-timers"><span class="xp-buy-label">Events on a clock in ${esc(mapName)}</span>${segs.length
        ? `<div class="xp-timers">${segs.map((sg) => timerCard(tk, sg, false)).join('')}</div>`
        : '<p class="xp-soon-none">Nothing here runs on a fixed clock. Events on this map start on their own, so check the map when you arrive or use the group finder.</p>'}</div>`);
      all.forEach((li) => {
        const text = li.textContent.toLowerCase();
        segs.forEach((sg) => {
          const nm = TIMERS[tk].segs[sg].name;
          if (text.indexOf(nm.toLowerCase()) === -1) return;
          const links = $('.xp-step-links', li);
          if (links) links.insertAdjacentHTML('beforebegin', `<span class="xp-timer-chip">⏱ <b>${esc(nm)}</b> <span data-timer="${esc(tk + '|' + sg)}">…</span></span>`);
        });
        if (/time-?gate|daily|per day|once a day/i.test(li.textContent)) {
          const links = $('.xp-step-links', li);
          if (links) links.insertAdjacentHTML('beforebegin', '<span class="xp-timer-chip">⏱ <b>Daily reset</b> <span data-timer="reset|daily">…</span></span>');
        }
      });
      if (artCache[s]) applyArt(c, artCache[s]); else probeArt(s);
    });
    syncMapPage();
    fillStepDescriptions();
    if (flashTarget) { const f = flashTarget; flashTarget = null; flashStep(f.map, f.index); }
  }

  // Show the item's own in-game text under each step, like the tooltip in the achievement panel.
  function fillStepDescriptions() {
    $$('li.step-item').forEach((li) => {
      const desc = $('.xp-step-desc', li);
      if (!desc || desc.dataset.done) return;
      const node = $('[data-gw]', li);
      const ref = node && node.dataset.gw;
      const d = ref ? codex[ref] : null;
      if (ref && !d) return; // not looked up yet
      desc.dataset.done = '1';
      const text = d && !d.x && d.d ? String(d.d).replace(/<c=[^>]*>/g, '').replace(/<\/c>/g, '').replace(/<br\s*\/?>/g, ' ').replace(/\s*\n+\s*/g, ' ').trim() : '';
      if (text && (/hint/i.test(text) || !$('.step-note', li))) { desc.textContent = text; desc.hidden = false; delete desc.dataset.xpLinked; }
      else if (!text && !$('.recipe-note', li) && !$('.xp-step-how', li)) { const no = $('.xp-step-nohint', li); if (no) no.hidden = false; }
    });
  }

  // Maps view: no sub = overview grid of map cards; sub = that map's own page.
  function syncMapPage() {
    const R = REALMS[state.realm];
    if (R.custom) return;
    const sub = state.view === 'maps' ? state.sub : '';
    const cards = $$(`#${R.ids.coll} .coll`);
    const current = sub ? cards.find((c) => c.dataset.map === sub) : null;
    document.body.dataset.sub = current ? sub : '';
    Object.keys(REALMS).forEach((k) => { if (!REALMS[k].custom) $$(`#${REALMS[k].ids.coll} .coll`).forEach((c) => c.classList.toggle('xp-open', c === current)); });
    if (current) {
      const i = cards.indexOf(current);
      const pos = $('.xp-map-pos', current); if (pos) pos.textContent = `Map ${i + 1} of ${cards.length}`;
      setArt(artCache[sub] || R.art);
    } else setArt(R.art);
    if (fx.ctx) pickAmbient();
  }
  function flashStep(mapSlug, index) {
    const R = REALMS[state.realm];
    const card = $(`#${R.ids.coll} .coll[data-map="${mapSlug}"]`);
    if (!card) return;
    const li = $$('li.step-item', card)[index];
    requestAnimationFrame(() => {
      (li || card).scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      if (li) { li.classList.remove('xp-flash'); void li.offsetWidth; li.classList.add('xp-flash'); }
    });
  }
  function showStep(mapSlug, index) { go(null, 'maps', { sub: mapSlug, keepScroll: true }); flashStep(mapSlug, index); }

  // Every name that has a wiki page (items, vendors, places, events, weapon sets) becomes a link to it.
  const TERMS = window.GW2_WIKI_TERMS || {};
  const termKeys = Object.keys(TERMS).sort((a, b) => b.length - a.length);
  const escapeRe = (k) => k.replace(/[^A-Za-z0-9 ]/g, (ch) => '\\' + ch);
  const termRe = termKeys.length ? new RegExp('(?<![A-Za-z])(' + termKeys.map(escapeRe).join('|') + ')(?![A-Za-z])', 'g') : null;
  const LINK_ZONES = '.xp-step-how, .step-note, .recipe-note, .xp-step-desc, .insight, .rm-step, .tip-callout, .checklist, .mat-next, .xp-next-note, .chr-detail';
  const LINK_SKIP = 'a, button, input, textarea, select, .txt, .xp-step-links, .xp-step-no, .wp-label';
  function linkifyTerms() {
    if (!termRe) return;
    $$(LINK_ZONES).forEach((zone) => {
      if (zone.dataset.xpLinked) return;
      zone.dataset.xpLinked = '1';
      const walker = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach((node) => {
        if (!node.parentElement || node.parentElement.closest(LINK_SKIP)) return;
        const text = node.nodeValue;
        termRe.lastIndex = 0;
        if (!termRe.test(text)) return;
        termRe.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let last = 0, m;
        while ((m = termRe.exec(text))) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          const a = document.createElement('a');
          a.className = 'xp-term';
          a.href = 'https://wiki.guildwars2.com/wiki/' + encodeURIComponent(TERMS[m[1]].replace(/ /g, '_'));
          a.target = '_blank'; a.rel = 'noreferrer';
          a.dataset.wiki = TERMS[m[1]];
          if (!VEND.npcs[TERMS[m[1]]] && !VEND.items[TERMS[m[1]]]) a.title = 'Open “' + TERMS[m[1]] + '” on the wiki: what it is, what it needs and where to get it';
          a.textContent = m[1];
          frag.appendChild(a);
          last = m.index + m[1].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        node.parentNode.replaceChild(frag, node);
      });
    });
  }

  // ------------------------------------------------------------------ vendors (data built from the wiki, see vendors.js)
  const VEND = window.GW2_VENDORS || { items: {}, npcs: {} };
  const wikiPage = (title) => 'https://wiki.guildwars2.com/wiki/' + encodeURIComponent(String(title).replace(/ /g, '_'));
  const coin = (v) => {
    const g = Math.floor(v / 10000), sv = Math.floor((v % 10000) / 100), c = v % 100;
    return [g ? g.toLocaleString() + 'g' : '', sv ? sv + 's' : '', c ? c + 'c' : ''].filter(Boolean).join(' ') || '0c';
  };
  const costText = (o, times) => (o.c || []).map((c) => (c[1] === 'Coin' ? coin(c[0] * (times || 1)) : (c[0] * (times || 1)).toLocaleString() + ' ' + c[1])).join(' + ') || 'see the wiki';
  const offerCache = {};
  function offersFor(title) {
    if (offerCache[title]) return offerCache[title];
    const seen = new Set();
    const list = (VEND.items[title] || []).filter((o) => { const k = o.v + '|' + JSON.stringify(o.c); if (seen.has(k)) return false; seen.add(k); return true; });
    const rank = (o) => ((o.c || []).length === 1 && o.c[0][1] === 'Coin' ? 0 : 2) + ((VEND.npcs[o.v] || {}).img ? 0 : 1);
    list.sort((a, b) => rank(a) - rank(b));
    return (offerCache[title] = list);
  }
  const npcWhere = (name) => { const n = VEND.npcs[name] || {}; return (n.loc || []).join(', '); };
  const soldBy = {};
  Object.keys(VEND.items).forEach((item) => VEND.items[item].forEach((o) => { (soldBy[o.v] = soldBy[o.v] || {})[item] = o; }));

  // Hover card for a linked name: a vendor shows their portrait and where they stand, an item shows who sells it.
  function wikiTipHtml(title, host) {
    const n = VEND.npcs[title];
    const isBtn = host && host.tagName === 'BUTTON';
    const foot = isBtn ? 'Click to copy the waypoint, then paste it into game chat' : 'Click to open the wiki page';
    const offers = offersFor(title);
    if (n && (n.img || (n.loc || []).length)) {
      const sells = Object.keys(soldBy[title] || {}).slice(0, 6);
      return `
        ${n.img ? `<img class="xp-tip-portrait" src="${esc(n.img)}" alt="" onerror="this.remove()" />` : ''}
        <div class="xp-tip-head"><div><strong>${esc(title)}</strong><span>${esc([(n.race || [])[0], (n.svc || []).join(', ')].filter(Boolean).join(' · ') || (n.kind === 'place' ? 'Place' : 'Character'))}</span></div></div>
        ${(n.loc || []).length ? `<div class="xp-tip-own"><span>${n.kind === 'place' ? 'Part of' : 'Find them in'}</span><b>${esc(n.loc.join(', '))}</b></div>` : ''}
        ${n.wp ? `<div class="xp-tip-own"><span>Nearest waypoint</span><b>${esc(n.wp.n)}${n.wp.m ? ' · ' + esc(n.wp.m) : ''}</b></div>` : ''}
        ${sells.length ? `<ul class="xp-tip-offers">${sells.map((item) => `<li><span><b>${esc(item)}</b></span><em>${esc(costText(soldBy[title][item]))}</em></li>`).join('')}</ul>` : ''}
        <div class="xp-tip-foot">${foot}</div>`;
    }
    if (offers.length) {
      const top = offers.slice(0, 12);
      return `
        <div class="xp-tip-head"><div><strong>${esc(title)}</strong><span>Where to buy it</span></div></div>
        <ul class="xp-tip-offers">${top.map((o) => {
          const v = VEND.npcs[o.v] || {};
          return `<li>${v.img ? `<img src="${esc(v.img)}" alt="" />` : '<i></i>'}<span><b>${esc(o.v)}</b>${npcWhere(o.v) ? `<small>${esc(npcWhere(o.v))}</small>` : ''}</span><em>${esc(costText(o))}${o.q > 1 ? ' for ' + o.q : ''}</em></li>`;
        }).join('')}</ul>
        <div class="xp-tip-foot">${offers.length > top.length ? `+ ${offers.length - top.length} more vendors on the wiki · ` : ''}Click to open the wiki page</div>`;
    }
    return '';
  }
  function showWikiTip(host, x, y) {
    if (tipHost !== host) {
      const html = wikiTipHtml(host.dataset.wiki, host);
      if (!html) { hideTip(); return; }
      tipHost = host;
      tip.innerHTML = html;
      tip.hidden = false;
    }
    placeTip(x, y);
  }

  // Materials: clear "have X of Y" meters, and under anything a vendor sells, who to talk to and what it costs.
  function decorateMaterials() {
    $$('.mat-qty').forEach((q) => {
      if (q.dataset.xp) return;
      const m = q.textContent.match(/need\s+([\d,.\s]+?)\s*·\s*have\s+([\d,.\s]+)/i);
      if (!m) return;
      q.dataset.xp = '1';
      const need = parseInt(m[1].replace(/\D/g, ''), 10) || 0, have = parseInt(m[2].replace(/\D/g, ''), 10) || 0;
      q.dataset.need = need; q.dataset.have = have;
      q.classList.add('xp-hn');
      q.dataset.st = have >= need ? 'ok' : have > 0 ? 'part' : 'none';
      q.innerHTML = `<span class="xp-hn-text">Have <b>${have.toLocaleString()}</b> of <b>${need.toLocaleString()}</b>${have < need ? ` · need <b>${(need - have).toLocaleString()}</b> more` : ' ✓'}</span><span class="xp-hn-bar"><i style="width:${need ? Math.min(100, Math.round((have / need) * 100)) : 0}%"></i></span>`;
    });
    // every material name opens its wiki page
    $$('.mat-leaf, .mat-kids > summary, .mat-head').forEach((row) => {
      if (row.dataset.xpLink) return;
      row.dataset.xpLink = '1';
      const slot = $('[data-gw-name]', row);
      const name = slot && slot.dataset.gwName;
      if (!name || !slot.dataset.gw) return; // things like "500 crafting" are not items
      const link = (text) => { const l = document.createElement('a'); l.className = 'xp-mat-link'; l.href = wikiUrl(name); l.target = '_blank'; l.rel = 'noreferrer'; l.title = 'Open ' + name + ' on the wiki'; l.textContent = text; return l; };
      const h3 = $('h3', row);
      if (h3) { const t = h3.textContent; h3.textContent = ''; h3.appendChild(link(t)); return; }
      const node = [...row.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim() === name);
      if (node) { const l = link(name); row.replaceChild(l, node); l.before(' '); l.after(' '); }
    });
    $$('.mat-leaf, .mat-head').forEach((row) => {
      if (row.dataset.xpBuy) return;
      row.dataset.xpBuy = '1';
      const slot = $('[data-gw-name]', row);
      const name = slot && slot.dataset.gwName;
      const title = name && (VEND.items[name] ? name : TERMS[name] && VEND.items[TERMS[name]] ? TERMS[name] : '');
      if (!title) return;
      const offers = offersFor(title);
      if (!offers.length) return;
      const q = $('.mat-qty', row);
      const short = q && q.dataset.need ? Math.max(0, q.dataset.need - q.dataset.have) : 0;
      const chip = (o) => {
        const v = VEND.npcs[o.v] || {};
        const times = short ? Math.ceil(short / (o.q || 1)) : 0;
        const wp = v.wp && v.wp.c ? String(v.wp.c).replace(/^\[&/, '').replace(/\]$/, '') : '';
        return `<div class="xp-vendor" data-wiki="${esc(o.v)}">
          ${v.img ? `<img src="${esc(v.img)}" alt="" loading="lazy" />` : '<i></i>'}
          <span><b>${esc(o.v)}</b><small>${esc(npcWhere(o.v) || 'location not listed')}</small></span>
          <em>${esc(costText(o))}${o.q > 1 ? ' for ' + o.q : ' each'}${times > 1 ? `<small>${esc(costText(o, times))} for the ${short.toLocaleString()} you still need</small>` : ''}</em>
          <span class="xp-vendor-go">
            ${wp ? `<button type="button" class="wp-copy xp-wp" data-code="${esc(wp)}"><span class="xp-wp-ico">⌖</span> ${esc(v.wp.n)}</button>` : '<span class="xp-vendor-nowp">no waypoint found</span>'}
            <a href="${esc(wikiPage(v.title || o.v))}" target="_blank" rel="noreferrer">who ↗</a>
          </span>
        </div>`;
      };
      // every vendor is listed here; only very long lists fold the rest behind one click, still on this page
      const first = offers.slice(0, 24), rest = offers.slice(24);
      row.insertAdjacentHTML('afterend', `
        <details class="xp-buy-drop">
          <summary><span class="xp-buy-caret">▸</span><b>Where to buy</b><span class="xp-buy-count">${offers.length} vendor${offers.length === 1 ? '' : 's'}</span><span class="xp-buy-first">${esc(offers[0].v)}${offers.length > 1 ? ' and ' + (offers.length - 1) + ' more' : ''}</span></summary>
          <div class="xp-buy">
            ${first.map(chip).join('')}
            ${rest.length ? `<details class="xp-buy-all"><summary>Show the other ${rest.length} vendors</summary><div class="xp-buy-rest">${rest.map(chip).join('')}</div></details>` : ''}
          </div>
        </details>`);
    });

    // Progress as a number: every PARTIAL / READY / MISSING badge becomes a percentage, and each card gets a bar.
    $$('.mat-badge.partial, .mat-badge.ready, .mat-badge.missing').forEach((bd) => {
      if (bd.dataset.xpPct) return;
      const leaf = bd.closest('.mat-leaf'), sum = bd.closest('.mat-kids > summary'), head = bd.closest('.mat-head');
      const scope = leaf || (sum ? sum.parentElement : head ? head.closest('.mat-card') : null);
      if (!scope) return;
      const qs = $$('.mat-qty[data-need]', scope);
      if (!qs.length) return;
      bd.dataset.xpPct = '1';
      const pct = Math.floor((qs.reduce((t, q) => t + (+q.dataset.need ? Math.min(1, q.dataset.have / q.dataset.need) : 1), 0) / qs.length) * 100);
      bd.title = bd.textContent.trim() + (qs.length > 1 ? ` · ${qs.filter((q) => +q.dataset.have >= +q.dataset.need).length} of ${qs.length} materials complete` : '');
      bd.textContent = pct + '%';
      bd.classList.add('xp-pct');
      bd.style.setProperty('--pct', pct + '%');
      if (head && !$('.xp-card-bar', head.parentElement)) head.insertAdjacentHTML('afterend', `<div class="xp-card-bar" data-st="${pct >= 100 ? 'ok' : ''}" style="--pct:${pct}%"><i style="width:${pct}%"></i><u class="xp-bar-spark" aria-hidden="true"></u><span>${pct}% of the materials for this</span></div>`);
    });
  }

  // ------------------------------------------------------------------ event timers (fixed daily schedule, see timers.js)
  const TIMERS = window.GW2_TIMERS || {};
  const timerByMap = {};
  Object.keys(TIMERS).forEach((k) => { timerByMap[TIMERS[k].name] = k; });
  const dayCache = {};
  function daySchedule(key) {
    if (dayCache[key]) return dayCache[key];
    const ev = TIMERS[key], out = [];
    let t = 0, guard = 0;
    const push = (seq) => { for (const x of seq) { if (t >= 1440) return; out.push({ seg: String(x.r), start: t, dur: x.d }); t += x.d; } };
    push(ev.partial || []);
    while (t < 1440 && (ev.pattern || []).length && guard++ < 400) push(ev.pattern);
    return (dayCache[key] = out);
  }
  function nextOf(key, seg, nowMin) {
    if (!TIMERS[key]) return null;
    const sch = daySchedule(key).filter((x) => x.seg === seg);
    if (!sch.length) return null;
    for (const x of sch) if (x.start + x.dur > nowMin) return x;
    return { start: sch[0].start + 1440, dur: sch[0].dur };
  }
  const timedSegs = (key) => (key && TIMERS[key] ? Object.keys(TIMERS[key].segs).filter((i) => TIMERS[key].segs[i].name) : []);
  const span = (sec) => {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), ss = sec % 60;
    if (h >= 48) return `${Math.floor(h / 24)}d ${h % 24}h`;
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : m >= 10 ? `${m}m` : `${m}m ${String(ss).padStart(2, '0')}s`;
  };
  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  function tickTimers() {
    if (document.hidden) return;
    const now = Date.now(), nowMin = (now / 60000) % 1440, dayStart = now - nowMin * 60000;
    $$('[data-timer]').forEach((n) => {
      if (!n.offsetParent) return;
      const parts = n.dataset.timer.split('|');
      let txt = '', on = false;
      if (parts[0] === 'reset') {
        let at = dayStart + 86400000;
        if (parts[1] === 'weekly') { // Monday 07:30 UTC
          const d = new Date(now);
          at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((8 - d.getUTCDay()) % 7), 7, 30);
          if (at <= now) at += 7 * 86400000;
        }
        txt = 'in ' + span((at - now) / 1000) + ' · ' + new Date(at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
      } else {
        const x = nextOf(parts[0], parts[1], nowMin);
        if (!x) return;
        if (x.start <= nowMin) { on = true; txt = 'On now · ' + span((x.start + x.dur - nowMin) * 60) + ' left'; }
        else txt = 'Starts in ' + span((x.start - nowMin) * 60) + ' · ' + clock(dayStart + x.start * 60000) + ' your time';
      }
      if (n.textContent !== txt) n.textContent = txt;
      if (n.classList.contains('on') !== on) { n.classList.toggle('on', on); const card = n.closest('.xp-timer'); if (card) card.classList.toggle('on', on); }
    });
  }
  function timerCard(key, seg, withMap) {
    const sg = TIMERS[key].segs[seg];
    const code = (sg.chatlink || '').replace(/^\[&/, '').replace(/\]$/, '');
    return `<div class="xp-timer">
        <div class="xp-timer-text"><b>${esc(sg.name)}</b>${withMap ? `<small>${esc(TIMERS[key].name)}</small>` : ''}<span data-timer="${esc(key + '|' + seg)}">…</span></div>
        ${code ? `<button type="button" class="wp-copy xp-wp" data-code="${esc(code)}" title="Click to copy, then paste into game chat"><span class="xp-wp-ico">⌖</span> Copy waypoint</button>` : ''}
        <a class="xp-timer-wiki" href="${esc(wikiPage(sg.link || sg.name))}" target="_blank" rel="noreferrer">Wiki ↗</a>
      </div>`;
  }
  // Home: what is coming up on the maps of this legendary, plus the daily and weekly resets for time-gated steps.
  let soonSig = '';
  function renderSoon() {
    let soon = $('#xpSoon');
    if (!soon) { const t = $('#xpTiles'); if (!t) return; t.insertAdjacentHTML('afterend', '<section class="xp-soon" id="xpSoon"></section>'); soon = $('#xpSoon'); }
    const R = REALMS[state.realm];
    const maps = R.custom ? [] : $$(`#${R.ids.coll} .coll`).map((c) => c.dataset.mapName).filter((n) => timerByMap[n]);
    const sig = state.realm + '|' + maps.join(',');
    if (sig === soonSig) return;
    soonSig = sig;
    const nowMin = (Date.now() / 60000) % 1440;
    const rows = [];
    maps.forEach((n) => timedSegs(timerByMap[n]).forEach((seg) => rows.push({ key: timerByMap[n], seg, at: (nextOf(timerByMap[n], seg, nowMin) || {}).start || 0 })));
    rows.sort((a, b) => a.at - b.at);
    soon.innerHTML = `
      <h2 class="xp-soon-title">Coming up <small>events on a clock, so you know when to come back</small></h2>
      <div class="xp-timers">
        ${rows.map((r) => timerCard(r.key, r.seg, true)).join('')}
        <div class="xp-timer reset"><div class="xp-timer-text"><b>Daily reset</b><small>time-gated crafts, daily vendor limits</small><span data-timer="reset|daily">…</span></div></div>
        <div class="xp-timer reset"><div class="xp-timer-text"><b>Weekly reset</b><small>weekly vendor limits and weekly achievements</small><span data-timer="reset|weekly">…</span></div></div>
      </div>
      ${rows.length ? '' : '<p class="xp-soon-none">None of these maps has an event on a fixed clock. Their events start on their own once the one before finishes.</p>'}`;
    tickTimers();
  }

  function decorateInsights() {
    // Aurora insights are text objectives; each one consumes a Xunlai Electrum Ingot, so show that item.
    $$('#aurora2 .insight [data-gw=""]').forEach((n) => { n.dataset.gw = 'items:46743'; n.classList.remove('gw-none'); });
  }

  function decorateWaypoints() {
    $$('.wp-copy').forEach((b) => {
      if (b.dataset.xpWp) return;
      b.dataset.xpWp = '1';
      b.title = 'Click to copy, then paste into game chat';
      const wrap = b.closest('.insight-wp');
      if (wrap) {
        const label = $('.wp-label', wrap);
        if (label) { b.innerHTML = `<span class="xp-wp-ico">⌖</span> ${esc(label.textContent.trim())}`; b.classList.add('xp-wp'); label.hidden = true; }
      } else if (b.classList.contains('wp-chip')) {
        let name = b.textContent.replace(/^[^A-Za-z0-9]+/, '').replace(/\s*\[&[^\]]*\]\s*$/, '').trim();
        if (name) {
          b.innerHTML = `<span class="xp-wp-ico">⌖</span> ${esc(name)}`;
          const key = VEND.npcs[name] ? name : Object.keys(VEND.npcs).find((k) => k.toLowerCase() === name.toLowerCase());
          const who = key && VEND.npcs[key];
          if (who) {
            // the button copies the waypoint; the small link beside it opens that person's or place's own page
            name = key; b.dataset.wiki = name; b.removeAttribute('title');
            b.insertAdjacentHTML('afterend', `<a class="xp-chip-info" data-wiki="${esc(name)}" href="${esc(wikiPage(who.title || name))}" target="_blank" rel="noreferrer" aria-label="Open ${esc(name)} on the wiki">${who.kind === 'place' ? 'place' : 'who'} ↗</a>`);
          }
        }
      } else if (b.closest('.vendor-wps')) {
        const prev = b.previousElementSibling;
        if (prev && prev.tagName === 'SPAN') { b.innerHTML = `<span class="xp-wp-ico">⌖</span> ${esc(prev.textContent.trim())}`; b.classList.add('xp-wp'); prev.hidden = true; }
      }
    });
  }

  function decorateJourney() {
    Object.keys(REALMS).forEach((key) => {
      const R = REALMS[key];
      if (R.custom) return;
      const panel = $(`details[data-section="${R.sections.journey}"]`);
      if (!panel) return;
      const d = readRealm(key);
      $$('.rm-step', panel).forEach((step, i) => {
        const sum = $('summary', step);
        if (!step.dataset.xp) {
          step.dataset.xp = '1';
          step.style.setProperty('--i', i);
          const id = R.stepItems[i];
          const num = $('.rm-num', sum);
          if (num) num.textContent = i === 0 ? 'Prep' : 'Step ' + i;
          if (num && id) num.insertAdjacentHTML('afterend', `<span class="gw-slot rm-icon" data-gw="items:${id}"></span>`);
          else if (num) num.insertAdjacentHTML('afterend', '<span class="rm-icon rm-icon-none" aria-hidden="true">✧</span>');
          sum.insertAdjacentHTML('beforeend', '<span class="rm-chev" aria-hidden="true">▾</span>');
        }
        if (i === 2 && d.loaded) {
          const done = d.pct >= 100;
          step.classList.toggle('xp-live-done', done);
          step.classList.toggle('xp-live-now', !done);
          let pill = $('.xp-live-pill', sum);
          if (!pill) { pill = el('<span class="xp-live-pill"></span>'); sum.insertBefore(pill, $('.rm-chev', sum)); }
          pill.innerHTML = done ? '✓ Complete' : `<i style="width:${d.pct}%"></i><b>${d.pct}% · live</b>`;
        }
      });
    });
  }

  // ------------------------------------------------------------------ codex: icons + hover cards
  let codex = store.get(CODEX_KEY, {});
  const failed = new Set();
  let fetching = false;

  function slotFill(node, d) {
    if (!d || d.x) { node.classList.add('gw-none'); return; }
    if (node.tagName !== 'IMG' && d.i && !node.firstElementChild) {
      node.innerHTML = `<img src="${esc(d.i)}" alt="" loading="lazy" />`;
      if (d.local) node.firstElementChild.addEventListener('error', () => { node.innerHTML = ''; node.classList.add('gw-none'); });
    }
    if (d.r) node.dataset.rarity = d.r.toLowerCase();
    node.classList.add('gw-ready');
  }

  function scanCodex() {
    const pending = new Set();
    $$('[data-gw]').forEach((node) => {
      if (node.classList.contains('gw-ready')) return;
      let ref = node.dataset.gw;
      if (!ref && node.dataset.gwName && NAME_IDS[node.dataset.gwName]) { ref = 'items:' + NAME_IDS[node.dataset.gwName]; node.dataset.gw = ref; }
      if (!ref) { node.classList.add('gw-none'); return; }
      if (codex[ref]) slotFill(node, codex[ref]);
      else if (!failed.has(ref)) pending.add(ref);
    });
    fillStepDescriptions();
    linkifyTerms();
    $$('[data-gw-text]').forEach((node) => {
      const d = codex[node.dataset.gwText];
      if (d && d.n && !node.dataset.done) { node.textContent = d.n; node.dataset.done = '1'; }
    });
    if (pending.size && !fetching) fetchCodex([...pending]);
  }

  // A few collection items are not in the public game API (it only lists items players have
  // "discovered"). Their names were looked up once on the official wiki; an icon is used if a
  // matching file exists in art/icons/<id>.png, otherwise the slot shows the diamond marker.
  const OFFLINE_ITEMS = {"81722": "Ancient Cipher", "81956": "Blighted Electrum", "81778": "Envenomed Electrum", "81633": "Graven Electrum", "81905": "Hidden Electrum", "81703": "Plundered Electrum", "81906": "Scavenged Electrum", "82019": "Seared Electrum", "81917": "Sonic Electrum", "81740": "Stony Electrum", "82017": "Supporter of the Gods", "81725": "Volcanic Electrum", "81713": "Atmospheric Electrum", "81717": "Bloodstone-Infused Electrum", "81925": "Covert Electrum", "81774": "Frosted Electrum", "81793": "Goopy Electrum", "82059": "Luminous Electrum", "81987": "Misty Electrum", "81750": "Poisoned Electrum", "82049": "Pyroclastic Electrum", "82028": "Scorched Electrum", "81886": "Sulfuric Electrum"};
  function offlineLookup(ids) {
    ids.forEach((id) => {
      const name = OFFLINE_ITEMS[id];
      if (name) codex['items:' + id] = { n: name, t: 'Item', r: '', d: '', b: '', i: 'art/icons/' + id + '.png', local: 1 };
    });
  }

  async function fetchCodex(refs) {
    fetching = true;
    const byKind = {};
    refs.forEach((r) => { const [k, id] = r.split(':'); (byKind[k] = byKind[k] || []).push(id); });
    for (const kind of Object.keys(byKind)) {
      const ids = byKind[kind];
      for (let i = 0; i < ids.length; i += 150) {
        const chunk = ids.slice(i, i + 150);
        let got = [], answered = false;
        try {
          const res = await fetch(`${API}/${kind}?ids=${chunk.join(',')}`);
          const data = await res.json();
          if (Array.isArray(data) && (res.status === 200 || res.status === 206)) { got = data; answered = true; }
          else if (res.status === 404) answered = true; // the game really does not know these ids
        } catch (e) { /* offline or blocked: icons simply stay as they are */ }
        if (!answered) { chunk.forEach((id) => failed.add(kind + ':' + id)); continue; } // try again next visit
        const seen = new Set();
        got.forEach((it) => {
          if (!it || it.id == null) return;
          seen.add(String(it.id));
          codex[kind + ':' + it.id] = {
            n: it.name, i: it.icon, r: it.rarity || (kind === 'currencies' ? 'Currency' : ''), t: it.type || (kind === 'minis' ? 'Miniature' : kind === 'currencies' ? 'Wallet currency' : kind === 'skins' ? 'Skin' : ''),
            d: it.description || (it.details && it.details.description) || '', l: it.level || 0,
            b: (it.flags || []).indexOf('AccountBound') !== -1 ? 'Account Bound' : (it.flags || []).indexOf('SoulbindOnAcquire') !== -1 ? 'Soulbound' : '',
          };
        });
        const missing = chunk.filter((id) => !seen.has(String(id)));
        if (kind === 'items' && missing.length) offlineLookup(missing);
        missing.forEach((id) => { if (!codex[kind + ':' + id]) { failed.add(kind + ':' + id); codex[kind + ':' + id] = { x: 1 }; } });
      }
    }
    store.set(CODEX_KEY, codex);
    fetching = false;
    scanCodex();
  }

  const TIP_HOSTS = '.gw-host, li.step-item, .mat-leaf, .mat-kids > summary, .mat-head, .insight, .rm-step > summary, .xp-next h2, .xp-orb, .xp-realm';
  let tipHost = null;
  function cleanDesc(s) {
    return esc(String(s || '').replace(/<c=[^>]*>/g, '').replace(/<\/c>/g, '').replace(/<br\s*\/?>/g, '\n')).replace(/\n+/g, '<br>');
  }
  function showTip(host, x, y) {
    const node = host.matches('[data-gw]') ? host : $('[data-gw]', host);
    const d = node && codex[node.dataset.gw];
    if (!d || d.x) { hideTip(); return; }
    if (tipHost !== host) {
      tipHost = host;
      const qty = host.matches('.mat-leaf, .mat-kids > summary') ? $('.mat-qty', host) : null;
      const badge = host.matches('.mat-leaf, .mat-kids > summary, .mat-head') ? $('.mat-badge', host) : null;
      const rarity = (d.r || '').toLowerCase();
      tip.innerHTML = `
        <div class="xp-tip-head" data-rarity="${esc(rarity)}">
          ${d.i ? `<img src="${esc(d.i)}" alt="" onerror="this.remove()" />` : ''}
          <div><strong>${esc(d.n || '')}</strong><span>${esc([d.r, d.t].filter(Boolean).join(' · '))}</span></div>
        </div>
        ${d.d ? `<p>${cleanDesc(d.d)}</p>` : ''}
        ${qty ? `<div class="xp-tip-own"><span>In your account</span><b>${esc(qty.textContent.trim())}</b>${badge ? `<i class="${esc(badge.className)}">${esc(badge.textContent)}</i>` : ''}</div>` : ''}
        ${d.b ? `<div class="xp-tip-foot">${esc(d.b)}</div>` : ''}`;
      tip.hidden = false;
    }
    placeTip(x, y);
  }
  function placeTip(x, y) {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let left = x + 18, top = y + 18;
    if (left + w > innerWidth - 12) left = x - w - 18;
    if (top + h > innerHeight - 12) top = Math.max(12, innerHeight - h - 12);
    tip.style.transform = `translate(${Math.max(12, left)}px, ${top}px)`;
  }
  function hideTip() { if (tipHost) { tipHost = null; tip.hidden = true; } }

  // ------------------------------------------------------------------ ambience (weather per realm / map)
  const AMBIENT = {
    fire:      { cols: ['255,150,60', '255,96,40', '255,214,130'], kind: 'rise', sides: 'fire', glow: '#ff7a2e' },
    aurora:    { cols: ['190,170,255', '110,225,255', '150,255,210'], kind: 'float', glow: '#8f7dff' },
    mist:      { cols: ['150,240,228', '220,255,250', '255,220,170'], kind: 'float', glow: '#45d9c9' },
    snow:      { cols: ['235,246,255', '200,228,255', '255,255,255'], kind: 'fall', glow: '#9ed4ff' },
    sand:      { cols: ['240,206,140', '255,230,180', '214,170,110'], kind: 'drift', glow: '#e9c46a' },
    brand:     { cols: ['200,120,255', '255,110,220', '150,110,255'], kind: 'rise', glow: '#c77dff' },
    blood:     { cols: ['255,90,110', '255,150,120', '220,60,90'], kind: 'rise', glow: '#ff5d73' },
    fireflies: { cols: ['190,240,130', '240,255,170', '150,220,160'], kind: 'float', glow: '#9bd88f' },
    wind:      { cols: ['220,245,240', '170,230,225', '255,240,205'], kind: 'gust', glow: '#7fd6cf' },
    falls:     { cols: ['200,235,255', '235,250,255', '150,210,240'], kind: 'float', sides: 'falls', glow: '#8fd0ff' },
    rain:      { cols: ['170,205,230', '210,232,245', '140,180,215'], kind: 'rain', glow: '#7fb4d8' },
    petals:    { cols: ['255,190,215', '255,226,236', '236,160,200'], kind: 'petal', glow: '#f3a6c8' },
  };
  // Each view gets its own air, so the whole app is not one fire. Maps override this with their own weather.
  const VIEW_AMBIENT = {
    vision: { home: 'fire', journey: 'fire', maps: 'wind', insights: 'wind', materials: 'mist' },
    aurora: { home: 'aurora', journey: 'aurora', maps: 'fireflies', insights: 'aurora', materials: 'mist' },
  };
  const REALM_AMBIENT = { vision: 'fire', aurora: 'aurora' };
  const MAP_AMBIENT = {
    'istan': 'wind', 'sandswept-isles': 'sand', 'kourna': 'fire', 'jahai-bluffs': 'brand', 'thunderhead-peaks': 'snow', 'dragonfall': 'petals',
    'bloodstone-fen': 'blood', 'ember-bay': 'fire', 'bitterfrost-frontier': 'snow', 'lake-doric': 'fireflies', 'draconis-mons': 'falls', 'sirens-landing': 'rain',
  };
  const fx = { ctx: null, w: 0, h: 0, motes: [], flames: [], drops: [], sparks: [], raf: 0, last: 0, amb: 'fire', edgeL: 0, edgeR: 0 };

  function pickAmbient() {
    const RR = REALMS[state.realm];
    let name = (VIEW_AMBIENT[state.realm] || {})[state.view] || REALM_AMBIENT[state.realm] || 'mist';
    if (RR.custom) { name = (RR.ambient && RR.ambient()) || 'aurora'; }
    if (!RR.custom && state.view === 'maps') {
      const open = $(`#${REALMS[state.realm].ids.coll} .coll.xp-open`);
      if (open && MAP_AMBIENT[open.dataset.map]) name = MAP_AMBIENT[open.dataset.map];
    }
    if (name === fx.amb && fx.motes.length) return;
    fx.amb = name;
    document.body.dataset.ambient = name;
    document.body.style.setProperty('--amb', AMBIENT[name].glow);
    fxSeed();
    fxStart();
  }
  function fxResize() {
    const c = $('.xp-fx', scene);
    fx.w = c.width = Math.round(innerWidth / 2);
    fx.h = c.height = Math.round(innerHeight / 2);
    const main = $('main.container');
    const r = main ? main.getBoundingClientRect() : { left: 0, right: innerWidth };
    fx.edgeL = Math.max(0, r.left) / 2; fx.edgeR = Math.min(innerWidth, r.right) / 2;
    document.body.style.setProperty('--edge-l', Math.max(0, r.left) + 'px');
    document.body.style.setProperty('--edge-r', Math.max(0, innerWidth - r.right) + 'px');
  }
  function newMote(kind, fresh) {
    const m = { x: Math.random() * fx.w, y: Math.random() * fx.h, r: 0.6 + Math.random() * 1.6, sway: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.9, c: Math.floor(Math.random() * 3), a: 0.3 + Math.random() * 0.55, vx: 0, vy: 0 };
    if (kind === 'rise') { m.vy = -(10 + Math.random() * 26); if (!fresh) m.y = fx.h + 4; }
    else if (kind === 'fall') { m.vy = 9 + Math.random() * 16; m.r += 0.4; if (!fresh) m.y = -4; }
    else if (kind === 'drift') { m.vx = 22 + Math.random() * 46; m.vy = -2 + Math.random() * 5; m.r *= 0.8; if (!fresh) m.x = -4; }
    else if (kind === 'gust') { m.vx = 70 + Math.random() * 150; m.vy = -4 + Math.random() * 8; m.len = 10 + Math.random() * 34; m.a *= 0.45; m.sw *= 2; if (!fresh) { m.x = -m.len; } }
    else if (kind === 'rain') { m.vy = 240 + Math.random() * 160; m.vx = -26; m.len = 7 + Math.random() * 9; m.a *= 0.4; if (!fresh) m.y = -10; }
    else if (kind === 'petal') { m.vy = 12 + Math.random() * 18; m.vx = 8 + Math.random() * 16; m.r += 0.5; m.sw *= 1.6; if (!fresh) m.y = -4; }
    else { m.vy = -(2 + Math.random() * 6); if (!fresh) m.y = fx.h + 4; }
    return m;
  }
  // Soft round glows are painted once and then stamped, which is far cheaper than a new gradient per flame per frame.
  function glowSprite(stops) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g2 = c.getContext('2d'), g = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    stops.forEach((st) => g.addColorStop(st[0], st[1]));
    g2.fillStyle = g; g2.fillRect(0, 0, 64, 64);
    return c;
  }
  const SPRITE = {};
  function sprites() {
    if (!SPRITE.hot) {
      SPRITE.hot = glowSprite([[0, 'rgba(255,214,130,.3)'], [0.5, 'rgba(255,90,30,.15)'], [1, 'rgba(160,20,0,0)']]);
      SPRITE.warm = glowSprite([[0, 'rgba(255,140,50,.3)'], [0.5, 'rgba(255,90,30,.15)'], [1, 'rgba(160,20,0,0)']]);
      SPRITE.spray = glowSprite([[0, 'rgba(225,245,255,.22)'], [0.6, 'rgba(170,220,250,.08)'], [1, 'rgba(150,210,240,0)']]);
    }
    return SPRITE;
  }
  // Waterfall: thin bright streaks pouring down both sides of the page, with spray drifting up from the bottom.
  function newDrop(side, fresh) {
    const edge = side ? fx.edgeR : fx.edgeL, out = side ? 1 : -1;
    return { x: edge + out * (4 + Math.random() * 30), y: fresh ? Math.random() * fx.h : -20, vy: 150 + Math.random() * 150, len: 14 + Math.random() * 30, a: 0.1 + Math.random() * 0.22, side };
  }
  function newSpray(side) {
    const edge = side ? fx.edgeR : fx.edgeL, out = side ? 1 : -1;
    return { x: edge + out * (Math.random() * 44 - 6), y: fx.h + 6, r: 14 + Math.random() * 22, vy: -(8 + Math.random() * 20), life: 1, decay: 0.25 + Math.random() * 0.3, side, spray: true };
  }
  function newFlame(side) {
    const edge = side ? fx.edgeR : fx.edgeL;
    const out = side ? 1 : -1; // lean slightly away from the content
    return { x: edge + out * (6 + Math.random() * 34), y: fx.h + Math.random() * 24, r: 12 + Math.random() * 20, vy: -(34 + Math.random() * 62), life: 1, decay: 0.2 + Math.random() * 0.3, sway: Math.random() * 6.28, side };
  }
  function fxSeed() {
    const A = AMBIENT[fx.amb];
    const n = Math.round(Math.min(60, Math.round(innerWidth / 48)) * (A.kind === 'rain' ? 2 : A.kind === 'gust' ? 0.8 : 1));
    fx.motes = Array.from({ length: n }, () => newMote(A.kind, true));
    fx.flames = A.sides === 'fire' ? Array.from({ length: 64 }, (_, i) => { const f = newFlame(i % 2); f.life = Math.random(); f.y = fx.h - (1 - f.life) * fx.h * 0.55; return f; })
      : A.sides === 'falls' ? Array.from({ length: 22 }, (_, i) => { const f = newSpray(i % 2); f.life = Math.random(); f.y = fx.h - (1 - f.life) * 40; return f; }) : [];
    fx.drops = A.sides === 'falls' ? Array.from({ length: 70 }, (_, i) => newDrop(i % 2, true)) : [];
  }
  function burst(px, py, n) {
    if (state.calm || reduceMotion) return;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * 6.28, sp = 20 + Math.random() * 90;
      fx.sparks.push({ x: px / 2, y: py / 2, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30, life: 1, c: Math.floor(Math.random() * 3) });
    }
    fxStart();
  }
  function fxFrame(t) {
    fx.raf = 0;
    if (document.hidden || state.calm || reduceMotion) return;
    if (t - fx.last < 33) { fx.raf = requestAnimationFrame(fxFrame); return; } // ~30fps is plenty
    const dt = Math.min(0.1, (t - fx.last) / 1000 || 0.033);
    fx.last = t;
    const ctx = fx.ctx, A = AMBIENT[fx.amb], cols = A.cols, SP = sprites();
    ctx.clearRect(0, 0, fx.w, fx.h);
    ctx.globalCompositeOperation = 'lighter';
    // low flames up both sides of the main area
    for (let i = 0; i < fx.flames.length; i++) {
      const f = fx.flames[i];
      f.life -= f.decay * dt; f.y += f.vy * dt; f.sway += 3 * dt; f.x += Math.sin(f.sway) * 9 * dt;
      if (f.life <= 0) { fx.flames[i] = f.spray ? newSpray(f.side) : newFlame(f.side); continue; }
      const rad = f.r * (f.spray ? 1.6 - f.life * 0.6 : 0.45 + f.life * 0.75);
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 0.9));
      ctx.drawImage(f.spray ? SP.spray : f.life > 0.6 ? SP.hot : SP.warm, f.x - rad, f.y - rad, rad * 2, rad * 2);
    }
    ctx.globalAlpha = 1;
    if (fx.drops.length) {
      ctx.lineWidth = 1; ctx.lineCap = 'round';
      for (let i = 0; i < fx.drops.length; i++) {
        const d = fx.drops[i];
        d.y += d.vy * dt;
        if (d.y - d.len > fx.h) { fx.drops[i] = newDrop(d.side, false); continue; }
        ctx.strokeStyle = `rgba(${cols[i % 3]},${d.a})`;
        ctx.beginPath(); ctx.moveTo(d.x, d.y - d.len); ctx.lineTo(d.x, d.y); ctx.stroke();
      }
    }
    for (let i = 0; i < fx.motes.length; i++) {
      const m = fx.motes[i];
      m.sway += m.sw * dt; m.x += (m.vx + Math.sin(m.sway) * 6) * dt; m.y += m.vy * dt;
      if (m.y < -40 || m.y > fx.h + 12 || m.x > fx.w + 50 || m.x < -60) { fx.motes[i] = newMote(A.kind, false); continue; }
      const fade = A.kind === 'rise' ? Math.min(1, m.y / (fx.h * 0.55)) : 1;
      const alpha = m.a * fade * (0.6 + 0.4 * Math.sin(m.sway * 2.3));
      if (m.len) { // wind streaks and rain are short lines drawn along their direction of travel
        const sp = Math.hypot(m.vx, m.vy) || 1, wob = A.kind === 'gust' ? Math.sin(m.sway) * 3 : 0;
        ctx.strokeStyle = `rgba(${cols[m.c]},${alpha})`; ctx.lineWidth = A.kind === 'gust' ? 0.8 : 0.7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(m.x - (m.vx / sp) * m.len, m.y - (m.vy / sp) * m.len + wob); ctx.lineTo(m.x, m.y); ctx.stroke();
        continue;
      }
      ctx.fillStyle = `rgba(${cols[m.c]},${alpha})`;
      ctx.beginPath();
      if (A.kind === 'petal') ctx.ellipse(m.x, m.y, m.r * 1.5, m.r * 0.7, m.sway, 0, 6.28); else ctx.arc(m.x, m.y, m.r, 0, 6.28);
      ctx.fill();
    }
    fx.sparks = fx.sparks.filter((s) => s.life > 0);
    for (const s of fx.sparks) {
      s.life -= dt * 0.9; s.vy += 70 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      ctx.fillStyle = `rgba(${cols[s.c]},${Math.max(0, s.life)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, 1.4, 0, 6.28); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    fx.raf = requestAnimationFrame(fxFrame);
  }
  function fxStart() { if (!fx.raf && !state.calm && !reduceMotion) fx.raf = requestAnimationFrame(fxFrame); }
  function applyCalm() {
    document.body.classList.toggle('xp-calm', !!state.calm || reduceMotion);
    if (state.calm && fx.ctx) fx.ctx.clearRect(0, 0, fx.w, fx.h);
    fxStart();
  }

  // ------------------------------------------------------------------ wiring
  let decoTimer = 0;
  function decorateSoon() { clearTimeout(decoTimer); decoTimer = setTimeout(decorateAll, 60); }
  function decorateAll() {
    decorateCollections();
    decorateWaypoints();
    decorateInsights();
    decorateJourney();
    decorateMaterials();
    renderSoon();
    tickTimers();
    linkifyTerms();
    scanCodex();
    updateHome();
  }

  function syncStatus() {
    const st = $('#status'), chip = $('#xpSync');
    const text = st ? st.textContent.trim() : '';
    if (window.GW2_DEMO) { if (!chip.dataset.demo) { chip.dataset.demo = '1'; chip.innerHTML = 'Sample data · <a class="xp-demo-exit" href="' + esc(location.pathname) + '">use my account</a>'; } }
    else chip.textContent = text;
    chip.className = 'xp-sync' + (st && st.classList.contains('err') ? ' err' : st && st.classList.contains('ok') ? ' ok' : '');
    const rb = $('#refreshBtn'), mine = $('#xpRefresh');
    if (rb) { mine.disabled = !REALMS[state.realm].custom && rb.disabled; mine.title = (($('#refreshInfo') || {}).textContent || 'Refresh from the game API').trim(); }
  }

  function openDrawer(open) {
    drawer.hidden = !open;
    document.body.classList.toggle('xp-drawer-open', open);
    if (open) { const i = $('#apiKey'); if (i && !i.value) setTimeout(() => i.focus(), 50); }
  }

  function boot() {
    const main = $('main.container');
    if (!main) return;
    document.body.classList.add('xp');
    document.body.prepend(scene);
    document.body.appendChild(drawer);
    document.body.appendChild(tip);
    document.body.appendChild(toastBox);
    const app = $('.app');
    buildRealmButtons();
    app.insertBefore(nav, app.firstChild);
    Object.keys(REALMS).forEach((k) => { if (REALMS[k].root) { REALMS[k].root.hidden = true; main.appendChild(REALMS[k].root); } });
    main.insertBefore(home, main.firstChild);

    // API key + notes live in the settings drawer
    const body = $('#xpDrawerBody');
    [$('#apiPanel'), $('details[data-section="notes"]')].forEach((p) => { if (p) { body.appendChild(p); p.open = true; } });
    // views are always open; the tabs decide which one shows
    $$('main.container > details.panel').forEach((p) => {
      p.open = true;
      const s = $('summary', p);
      if (s) s.addEventListener('click', (e) => { if (!e.target.closest('a')) e.preventDefault(); });
    });

    fx.ctx = $('.xp-fx', scene).getContext('2d');
    fxResize();
    addEventListener('resize', () => { fxResize(); fxSeed(); });
    document.addEventListener('visibilitychange', fxStart);
    $('#xpCalm').checked = !!state.calm;
    $('#xpCalm').addEventListener('change', (e) => { state.calm = e.target.checked; store.set(STATE_KEY, { realm: state.realm, view: state.view, calm: state.calm }); applyCalm(); });
    applyCalm();

    setInterval(tickTimers, 1000);
    if (window.GW2_DEMO) {
      const main = $('main.container');
      if (main) main.prepend(el(`<div class="xp-demo-banner"><b>This is made-up sample data, not your account.</b> The ticks and counts here are examples only.<a href="${esc(location.pathname)}">Show my real progress →</a></div>`));
    }
    let ticking = false, lastScroll = '', wasStuck = false;
    addEventListener('scroll', () => {
      hideTip();
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const v = Math.min(1, scrollY / 420).toFixed(2);
        if (v !== lastScroll) { lastScroll = v; scene.style.setProperty('--scroll', v); }
        const stuck = scrollY > 8;
        if (stuck !== wasStuck) { wasStuck = stuck; nav.classList.toggle('stuck', stuck); }
      });
    }, { passive: true });

    document.addEventListener('click', (e) => {
      const t = e.target;
      const realmBtn = t.closest('.xp-realm'); if (realmBtn) return go(realmBtn.dataset.realm, null);
      const tab = t.closest('.xp-tab'); if (tab) return go(null, tab.dataset.view);
      const brand = t.closest('.xp-brand'); if (brand) { e.preventDefault(); return go(null, 'home'); }
      const gv = t.closest('[data-go-view]'); if (gv) return go(null, gv.dataset.goView);
      if (t.closest('[data-open-settings]') || t.closest('#xpSettings')) return openDrawer(true);
      if (t.closest('[data-close]')) return openDrawer(false);
      if (t.closest('#xpRefresh')) { const rb = $('#refreshBtn'); if (rb && !rb.disabled) rb.click(); return; }
      const show = t.closest('[data-show-step]');
      if (show) return showStep(show.dataset.showStep, +show.dataset.stepIndex);
      if (t.closest('[data-maps-back]')) return go(null, 'maps');
      const mapStep = t.closest('[data-map-step]');
      if (mapStep) {
        const cards = $$(`#${REALMS[state.realm].ids.coll} .coll`);
        const i = cards.indexOf(mapStep.closest('.coll'));
        const nextCard = cards[(i + +mapStep.dataset.mapStep + cards.length) % cards.length];
        return go(null, 'maps', { sub: nextCard.dataset.map });
      }
      const jump = t.closest('[data-jump-step]'); if (jump) return flashStep(jump.closest('.coll').dataset.map, +jump.dataset.jumpStep);
      const banner = t.closest('.xp-map-banner');
      if (banner) { const c = banner.closest('.coll'); if (!c.classList.contains('xp-open')) go(null, 'maps', { sub: c.dataset.map }); return; }
      const wp = t.closest('.wp-copy');
      if (wp) {
        const r = wp.getBoundingClientRect();
        setTimeout(() => {
          if (wp.classList.contains('copied')) { toast(`<strong>Waypoint copied</strong> · paste it into game chat <kbd>Enter</kbd> <kbd>Ctrl</kbd>+<kbd>V</kbd>`, 'ok'); burst(r.left + r.width / 2, r.top + r.height / 2, 14); }
        }, 120);
      }
    });
    document.addEventListener('change', (e) => {
      const box = e.target.closest('.insight input[type="checkbox"]');
      if (box) { if (box.checked) { const r = box.getBoundingClientRect(); burst(r.left, r.top, 18); } decorateSoon(); }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { openDrawer(false); hideTip(); } });

    document.addEventListener('mousemove', (e) => {
      if (!e.target.closest) return;
      const named = e.target.closest('[data-wiki]');
      if (named && wikiTipHtml(named.dataset.wiki)) return showWikiTip(named, e.clientX, e.clientY);
      const host = e.target.closest(TIP_HOSTS);
      const ctl = e.target.closest('button, a');
      if (ctl && host && ctl !== host && host.contains(ctl)) return hideTip(); // a button or link inside a step: do not show the step's card over it
      if (host && !e.target.closest('.media-pop')) showTip(host, e.clientX, e.clientY); else hideTip();
    }, { passive: true });
    document.addEventListener('mouseleave', hideTip);

    const mo = new MutationObserver(decorateSoon);
    ['vision1', 'vision2', 'aurora1', 'aurora2', 'materials', 'auroraMaterials'].forEach((id) => { const n = $('#' + id); if (n) mo.observe(n, { childList: true }); });
    const so = new MutationObserver(() => { syncStatus(); renderNext(); });
    ['status', 'refreshBtn', 'refreshInfo'].forEach((id) => { const n = $('#' + id); if (n) so.observe(n, { childList: true, subtree: true, characterData: true, attributes: true }); });

    const m = location.hash.match(/^#(\w+)\/(\w+)(?:\/([\w-]+))?/);
    let startSub = '';
    if (m && Object.hasOwn(REALMS, m[1]) && viewsOf(m[1]).some((v) => v[0] === m[2])) { state.realm = m[1]; state.view = m[2]; startSub = m[3] || ''; }
    if (!REALMS[state.realm]) state.realm = 'vision';
    addEventListener('hashchange', () => {
      const h = location.hash.match(/^#(\w+)\/(\w+)(?:\/([\w-]+))?/);
      if (h && Object.hasOwn(REALMS, h[1]) && viewsOf(h[1]).some((v) => v[0] === h[2]) && (h[1] !== state.realm || h[2] !== state.view || (h[3] || '') !== state.sub)) go(h[1], h[2], { sub: h[3] || '', replace: true });
    });
    go(state.realm, state.view, { sub: startSub, replace: true });
    pickAmbient();
    syncStatus();
    decorateAll();
    fxStart();
  }

  // Small API so other files (chronicle.js) can add their own realm.
  window.GW2XP = { linkifyTerms, wikiUrl, videoUrl,
    API, $, $$, el, esc, store, state, MAP_HUES,
    addRealm(key, def) { REALMS[key] = Object.assign({ custom: true }, def); },
    go, toast, burst, scanCodex, setArt, openSettings: () => openDrawer(true),
    refreshAmbient: () => { if (fx.ctx) pickAmbient(); }, refreshBadges: updateRealmBadges,
    codex: (ref) => codex[ref],
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
