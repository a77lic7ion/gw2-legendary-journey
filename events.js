/*
 * Events — every meta and world boss in the game that runs on a fixed clock.
 *
 *   Now & next    what is on right now and what starts next, as art cards with live countdowns
 *   Timeline      the whole day as a moving timeline, grouped by expansion
 *   My watchlist  the events you starred
 *
 * Schedules come from timers.js (the official wiki's event timer, fixed UTC times that repeat daily).
 * Clicking an event opens a panel with its next start times, waypoint, the mastery tracks you have
 * not finished in that region (game API, needs the saved key) and unfinished achievements that may
 * be related (from chronicle.js when it offers window.GW2CHR). Nothing here writes to the account.
 */
(() => {
  'use strict';
  const XP = window.GW2XP;
  const T = window.GW2_TIMERS;
  if (!XP || !T) return;
  const { API, $, $$, el, esc, store } = XP;

  const KEY_STORE = 'gw2_vision_tracker_api_key';
  const PREF_KEY = 'gw2_evt_prefs';
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const VIEWS = [['now', 'Now & next'], ['timeline', 'Timeline'], ['mine', 'My watchlist']];

  // ------------------------------------------------------------------ what the timer data means
  const DN_CAT = 'Day & night';
  const GROUPS = [
    { cat: 'Core Tyria',              hue: '#e6b566', region: 'Tyria',   ambient: 'wind' },
    { cat: 'Living World Season 2',   hue: '#d9a05b', region: 'Tyria',   ambient: 'sand' },
    { cat: 'Heart of Thorns',         hue: '#8fd46a', region: 'Maguuma', ambient: 'fireflies' },
    { cat: 'Living World Season 3',   hue: '#6fd6a8', region: 'Maguuma', ambient: 'fireflies' },
    { cat: 'Path of Fire',            hue: '#ff9a4a', region: 'Desert',  ambient: 'sand' },
    { cat: 'Living World Season 4',   hue: '#c98bff', region: 'Desert',  ambient: 'brand' },
    { cat: 'The Icebrood Saga',       hue: '#8fd0ff', region: 'Tundra',  ambient: 'snow' },
    { cat: 'End of Dragons',          hue: '#4fe0c0', region: 'Jade',    ambient: 'petals' },
    { cat: 'Secrets of the Obscure',  hue: '#9fa8ff', region: 'Sky',     ambient: 'aurora' },
    { cat: 'Janthir Wilds',           hue: '#7fd6cf', region: 'Wild',    ambient: 'mist' },
    { cat: 'Visions of Eternity',     hue: '#ff8fc0', region: 'Magic',   ambient: 'falls' },
    { cat: 'Public Instances',        hue: '#ffd27a', region: null,      ambient: 'aurora' },
    { cat: 'Special Events',          hue: '#ff7f7f', region: null,      ambient: 'petals', quiet: true, closed: true, label: 'Festivals', note: 'only while that festival is running' },
    { cat: DN_CAT,                    hue: '#b9c4e6', region: null,      ambient: 'mist',   quiet: true, closed: true, note: 'the in-game sun, not an event' },
  ];
  const GROUP = {};
  GROUPS.forEach((g) => { GROUP[g.cat] = g; });
  // Region names as the game API spells them (/v2/masteries), with the name players know them by.
  const REGION_LABEL = {
    Tyria: 'Central Tyria', Maguuma: 'Heart of Maguuma', Desert: 'Crystal Desert', Tundra: 'Icebrood Saga',
    Jade: 'Cantha', Sky: 'Secrets of the Obscure', Wild: 'Janthir Wilds', Magic: 'Castora (Visions of Eternity)',
  };
  const SKIP = { 'core-ateu': 1, 'core-atna': 1 };                    // PvP tournaments: not map events
  const DN = { 'core-dn': 1, 'eod-dn': 1, 'voe-dn': 1 };
  const CONTINUES = { 'hot-ds': { 0: '1' } };                        // "(continued)" is the same run of the map, after midnight UTC
  const MINOR = { 'pof-co|2': 1, 'eod-de|1': 1 };                     // set-up or clean-up phases: on the timeline, not in the headline lists
  const ROW_ART = {
    'lws2-dt': 'events/dry-top', 'hot-vb': 'events/verdant-brink', 'hot-ab': 'events/auric-basin', 'hot-td': 'events/tangled-depths', 'hot-ds': 'events/dragons-stand',
    'lws3-ld': 'lake-doric', 'pof-co': 'events/crystal-oasis', 'pof-dh': 'events/desert-highlands', 'pof-er': 'events/elon-riverlands', 'pof-td': 'events/the-desolation', 'pof-dv': 'events/domain-of-vabbi',
    'lws4-di': 'istan', 'lws4-jb': 'jahai-bluffs', 'lws4-tp': 'thunderhead-peaks', 'lws5-gv': 'events/grothmar-valley', 'lws5-bm': 'events/bjora-marches',
    'eod-sp': 'events/seitung-province', 'eod-nkc': 'events/new-kaineng-city', 'eod-ew': 'events/the-echovald-wilds', 'eod-de': 'events/dragons-end',
    'soto-sa': 'events/skywatch-archipelago', 'soto-wt': 'events/wizards-tower', 'soto-am': 'events/amnytas', 'jw-js': 'events/janthir-syntri', 'jw-bn': 'events/bava-nisos',
    'voe-ss': 'events/shipwreck-strand', 'voe-sw': 'events/starlit-weald', 'voe-eg': 'events/eternitys-garden', 'voe-lh': 'events/leyspring-hollows',
    'festival-lc': 'events/labyrinthine-cliffs', 'festival-ha': 'events/mad-kings-labyrinth', 'core-dn': 'events/queensdale', 'eod-dn': 'events/seitung-province', 'voe-dn': 'events/starlit-weald',
  };
  // Rows that are not one map: where each entry happens, its artwork, and extra words to look for in achievements.
  const SEG = {
    'core-wb|1': { map: 'Bloodtide Coast', art: 'events/bloodtide-coast', terms: ['Taidha Covington'] },
    'core-wb|2': { map: 'Wayfarer Foothills', art: 'events/wayfarer-foothills', terms: ['Svanir Shaman'] },
    'core-wb|3': { map: 'Mount Maelstrom', art: 'events/mount-maelstrom' },
    'core-wb|4': { map: 'Metrica Province', art: 'events/metrica-province' },
    'core-wb|5': { map: 'Blazeridge Steppes', art: 'events/blazeridge-steppes', terms: ['Shatterer'] },
    'core-wb|6': { map: 'Caledon Forest', art: 'events/caledon-forest', terms: ['Jungle Wurm'] },
    'core-wb|7': { map: 'Harathi Hinterlands', art: 'events/harathi-hinterlands', terms: ['Ulgoth'] },
    'core-wb|8': { map: 'Queensdale', art: 'events/queensdale' },
    'core-wb|9': { map: 'Frostgorge Sound', art: 'events/frostgorge-sound' },
    'core-wb|10': { map: 'Mount Maelstrom', art: 'events/mount-maelstrom', terms: ['Mark II'] },
    'core-hwb|1': { map: 'Bloodtide Coast', art: 'events/bloodtide-coast', terms: ['Triple Trouble', 'Evolved Jungle Wurm'] },
    'core-hwb|2': { map: 'Southsun Cove', art: 'events/southsun-cove' },
    'core-hwb|3': { map: 'Sparkfly Fen', art: 'events/sparkfly-fen', terms: ['Tequatl'] },
    'core-la|1': { name: 'Ley-Line Anomaly', map: 'Timberline Falls', art: 'events/timberline-falls' },
    'core-la|2': { name: 'Ley-Line Anomaly', map: 'Iron Marches', art: 'events/iron-marches' },
    'core-la|3': { name: 'Ley-Line Anomaly', map: 'Gendarran Fields', art: 'events/gendarran-fields' },
    'core-in|1': { map: 'The map changes each time', noMapTerm: true },
    'core-in|2': { name: 'Scarlet\'s Invasion', map: 'The map changes each time', noMapTerm: true, terms: ['Scarlet\'s minions', 'Scarlet\'s Invasion'] },
    'core-fi|1': { name: 'Fractal Incursion', map: 'Diessa Plateau', art: 'events/diessa-plateau' },
    'core-fi|2': { name: 'Fractal Incursion', map: 'Brisban Wildlands', art: 'events/brisban-wildlands' },
    'core-fi|3': { name: 'Fractal Incursion', map: 'Snowden Drifts', art: 'events/snowden-drifts' },
    'core-fi|4': { name: 'Fractal Incursion', map: 'Kessex Hills', art: 'events/kessex-hills' },
    'public-eotn|1': { map: 'Eye of the North', art: 'events/twisted-marionette' },
    'public-eotn|2': { map: 'Eye of the North', art: 'events/battle-for-lions-arch' },
    'public-eotn|3': { map: 'Eye of the North', art: 'events/dragonstorm' },
    'public-eotn|4': { map: 'Eye of the North', art: 'events/tower-of-nightmares' },
    'public-con|1': { name: 'Convergence: Mount Balrior', map: 'Lowland Shore', art: 'events/mount-balrior', region: 'Wild', noMapTerm: true },
    'public-con|2': { name: 'Convergence: Outer Nayos', map: 'The Wizard\'s Tower', art: 'events/convergences', region: 'Sky', noMapTerm: true },
    'public-con|3': { name: 'Convergence: Nexus of Eternity', map: 'Castora', art: 'events/nexus-of-eternity', region: 'Magic', noMapTerm: true },
    'festival-db|1': { name: 'Hologram Stampede', map: 'Wayfarer Foothills', art: 'events/wayfarer-foothills' },
    'festival-db|2': { name: 'Hologram Stampede', map: 'Dredgehaunt Cliffs', art: 'events/dredgehaunt-cliffs' },
    'festival-db|3': { name: 'Hologram Stampede', map: 'Lornar\'s Pass', art: 'events/lornars-pass' },
    'festival-db|4': { name: 'Hologram Stampede', map: 'Snowden Drifts', art: 'events/snowden-drifts' },
  };
  const ROW_MAP = { 'festival-lc': 'Labyrinthine Cliffs', 'festival-ha': 'Mad King\'s Labyrinth', 'core-dn': 'Tyria', 'eod-dn': 'Cantha', 'voe-dn': 'Castora' };
  const MULTI = { 'core-wb': 1, 'core-hwb': 1, 'core-la': 1, 'core-in': 1, 'core-fi': 1, 'public-eotn': 1, 'public-con': 1, 'festival-db': 1 };
  // Words too ordinary to look for in achievement text.
  const WEAK_TERM = /^(day|dusk|night|dawn|reset|prep|escorts|challenges|preparations|effigy|fishing|sandstorm|crash site|rounds 1 to 3|pinata\/reset|treasure hunt|\(continued\)|tyria|cantha|castora)$/i;

  const artUrl = (slug) => (slug ? 'art/' + slug + '.jpg' : '');
  const EVENTS = {};   // id ("row|segment") -> event
  const ROWS = [];     // one per timer row, in the wiki's order
  Object.keys(T).forEach((key) => {
    if (SKIP[key]) return;
    const row = T[key];
    const cat = DN[key] ? DN_CAT : row.cat;
    const g = GROUP[cat];
    if (!g) return;
    const ids = [];
    Object.keys(row.segs).forEach((seg) => {
      const s = row.segs[seg];
      if (!s || !s.name) return;
      if (CONTINUES[key] && CONTINUES[key][seg] != null) return;
      const id = key + '|' + seg, x = SEG[id] || {};
      const wp = String(s.chatlink || '').trim().replace(/^\[&/, '').replace(/\]$/, '');
      const map = x.map || ROW_MAP[key] || row.name;
      EVENTS[id] = {
        id, key, seg, cat, group: g,
        name: x.name || s.name.replace(/^Start advancing/, 'Advancing'),
        rawName: s.name,
        map, rowName: row.name,
        wp, link: String(s.link || '').split('#')[0] || (x.name || s.name),
        art: artUrl(x.art || ROW_ART[key]),
        region: x.region !== undefined ? x.region : g.region,
        minor: !!MINOR[id] || (!wp && !DN[key]),
        quiet: !!g.quiet,
        terms: (x.terms || []).slice(), noMapTerm: !!x.noMapTerm || !!DN[key],
      };
      ids.push(id);
    });
    if (ids.length) ROWS.push({ key, name: DN[key] ? row.name.replace(/: Day and night$/, '') + (key === 'core-dn' ? ' (Tyria)' : '') : row.name, cat, group: g, ids });
  });
  const ALL = Object.keys(EVENTS);

  // ------------------------------------------------------------------ schedule
  // A row's day in minutes from 00:00 UTC: play "partial" once, then repeat "pattern" until 24:00.
  // The last entry is cut at 24:00; "cut" remembers that, so it can be joined to its other half after midnight.
  const planCache = {};
  function dayPlan(key) {
    if (planCache[key]) return planCache[key];
    const row = T[key], out = [];
    const canon = (r) => { const c = CONTINUES[key]; r = String(r); return c && c[r] != null ? c[r] : r; };
    let t = 0, guard = 0;
    const push = (seq) => {
      for (const x of seq) {
        const d = Number(x.d) || 0;
        if (t >= 1440) return;
        if (d <= 0) continue;
        out.push({ seg: canon(x.r), start: t, dur: Math.min(d, 1440 - t), cut: t + d > 1440 });
        t += d;
      }
    };
    push(row.partial || []);
    const pat = row.pattern || [];
    const patLen = pat.reduce((a, x) => a + (Number(x.d) || 0), 0);
    while (t < 1440 && patLen > 0 && guard++ < 1500) push(pat);
    return (planCache[key] = out);
  }
  // Every occurrence in a row from yesterday to three days ahead, as real times. An entry cut by midnight
  // is joined to the same entry opening the next day (Palawadan 23:45–00:15 is one event, not two).
  let occDay = -1, occCache = {};
  function rowOccs(key) {
    const d0 = Math.floor(Date.now() / DAY);
    if (d0 !== occDay) { occDay = d0; occCache = {}; }
    if (occCache[key]) return occCache[key];
    const plan = dayPlan(key), out = [];
    for (let d = d0 - 1; d <= d0 + 3; d++) {
      const base = d * DAY;
      plan.forEach((p, i) => {
        const s = base + p.start * MIN, e = s + p.dur * MIN, last = out[out.length - 1];
        if (i === 0 && last && last.cut && last.seg === p.seg && last.e === s) { last.e = e; last.cut = p.cut; return; }
        out.push({ seg: p.seg, s, e, cut: p.cut });
      });
    }
    return (occCache[key] = out);
  }
  const named = (key, seg) => !!EVENTS[key + '|' + seg];
  /** The occurrences of one event that have not ended at `now`, soonest first (the first may be running). */
  function upcoming(id, now, n) {
    const ev = EVENTS[id];
    if (!ev) return [];
    const out = [];
    for (const o of rowOccs(ev.key)) {
      if (o.seg !== ev.seg || o.e <= now) continue;
      out.push(o);
      if (out.length >= (n || 1)) break;
    }
    return out;
  }
  const nextOf = (id, now) => upcoming(id, now, 1)[0] || null;

  // ------------------------------------------------------------------ words and times
  const span = (ms) => {
    const sec = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : m >= 10 ? `${m}m` : `${m}m ${String(ss).padStart(2, '0')}s`;
  };
  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dayWord = (ms, now) => {
    const a = new Date(ms), b = new Date(now);
    const diff = Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / DAY);
    return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : a.toLocaleDateString([], { weekday: 'long' });
  };
  function statusText(o, now) {
    if (!o) return { text: 'No time listed', on: false };
    if (o.s <= now) return { text: 'On now · ' + span(o.e - now) + ' left', on: true };
    return { text: 'Starts in ' + span(o.s - now) + ' · ' + clock(o.s) + ' your time', on: false };
  }

  // ------------------------------------------------------------------ saved choices
  const prefs = Object.assign({ stars: [], hidden: [], closed: null, zoom: 4, more: 0 }, store.get(PREF_KEY, {}) || {});
  if (!Array.isArray(prefs.stars)) prefs.stars = [];
  if (!Array.isArray(prefs.hidden)) prefs.hidden = [];
  if (!Array.isArray(prefs.closed)) prefs.closed = GROUPS.filter((g) => g.closed).map((g) => g.cat);
  prefs.stars = prefs.stars.filter((id) => EVENTS[id]);
  const savePrefs = () => store.set(PREF_KEY, { stars: prefs.stars, hidden: prefs.hidden, closed: prefs.closed, zoom: prefs.zoom });
  const starred = (id) => prefs.stars.indexOf(id) !== -1;
  const catShown = (cat) => prefs.hidden.indexOf(cat) === -1;

  // ------------------------------------------------------------------ page
  const root = el(`
    <section class="evt" id="events">
      <header class="evt-head">
        <div>
          <p class="xp-kicker" id="evtKicker">All of Tyria · live</p>
          <h1 class="evt-title" id="evtTitle">World Events</h1>
          <div class="xp-brush"></div>
          <p class="evt-sub" id="evtSub"></p>
        </div>
        <div class="evt-clock" aria-live="off">
          <b id="evtClock">--:--</b>
          <span>your time</span>
          <small id="evtReset"></small>
        </div>
      </header>
      <div class="evt-filters" id="evtFilters"></div>
      <div class="evt-body" id="evtBody"></div>
    </section>`);
  const panel = el(`
    <div class="evt-panel-wrap" id="evtPanel" hidden>
      <div class="evt-panel-back" data-evt-close></div>
      <aside class="evt-panel" role="dialog" aria-modal="true" aria-label="Event details" tabindex="-1"></aside>
    </div>`);

  let view = 'now';
  let featured = null;      // the event the hero and the backdrop follow
  let nextChange = 0;       // when the set of running / upcoming events next changes
  let timer = 0;
  let panelId = null;
  let lastTl = 0;
  const alerted = {};

  const SUBS = {
    now: 'Every meta and world boss that runs on a clock. Pick one, copy its waypoint, go.',
    timeline: 'The whole day, moving. Click any block for its waypoint, schedule and what you still need there.',
    mine: 'Only the events you starred, on a timeline grouped by map. Click any block for its waypoint, schedule and what you still need there.',
  };

  function eligible(id) { const e = EVENTS[id]; return starred(id) || (!e.quiet && !e.minor && catShown(e.cat)); }

  // ---- cards
  function starBtn(id) {
    const on = starred(id);
    return `<button type="button" class="evt-star${on ? ' on' : ''}" data-evt-star="${esc(id)}" aria-pressed="${on}" title="${on ? 'On your watchlist. Click to remove' : 'Add to your watchlist'}">★</button>`;
  }
  const wpBtn = (ev, primary) => (ev.wp
    ? `<button type="button" class="wp-copy xp-wp${primary ? ' evt-wp-big' : ''}" data-code="${esc(ev.wp)}" title="Click to copy, then paste into game chat"><span class="xp-wp-ico">⌖</span> Copy waypoint</button>`
    : '');
  const artImg = (ev) => (ev.art ? `<img class="evt-art" src="${esc(ev.art)}" alt="" loading="lazy" decoding="async" draggable="false" />` : '');
  const whereLine = (ev) => (ev.map === ev.name ? ev.cat : ev.map + ' · ' + (ev.group.label || ev.cat));

  function card(id, i) {
    const ev = EVENTS[id];
    return `
      <article class="evt-card" data-evt-card="${esc(id)}" style="--hue:${ev.group.hue};--i:${i || 0}">
        <div class="evt-card-art">${artImg(ev)}<span class="evt-glyph">${esc(ev.name.charAt(0))}</span></div>
        ${starBtn(id)}
        <button type="button" class="evt-card-main" data-evt-open="${esc(id)}" title="Open details">
          <span class="evt-tag">${esc(ev.group.label || ev.cat)}</span>
          <strong>${esc(ev.name)}</strong>
          <small>${esc(ev.map === ev.name ? ev.rowName : ev.map)}</small>
          <span class="evt-cd" data-evt-cd="${esc(id)}">…</span>
          <span class="evt-bar"><i data-evt-bar="${esc(id)}"></i></span>
        </button>
        <div class="evt-actions">
          ${wpBtn(ev)}
          <a class="evt-link" href="${esc(XP.wikiUrl(ev.link))}" target="_blank" rel="noreferrer">Wiki ↗</a>
          <button type="button" class="evt-link" data-evt-open="${esc(id)}">Details</button>
        </div>
      </article>`;
  }

  function hero(id, onNow) {
    const ev = EVENTS[id];
    return `
      <article class="evt-hero" data-evt-card="${esc(id)}" style="--hue:${ev.group.hue}">
        <div class="evt-hero-art">${artImg(ev)}</div>
        ${starBtn(id)}
        <div class="evt-hero-text">
          <p class="evt-live"><i></i>${onNow ? 'On right now' : 'Up next'}</p>
          <h2><button type="button" data-evt-open="${esc(id)}" title="Open details">${esc(ev.name)}</button></h2>
          <p class="evt-hero-where">${esc(whereLine(ev))}</p>
          <p class="evt-cd evt-hero-cd" data-evt-cd="${esc(id)}">…</p>
          <span class="evt-bar"><i data-evt-bar="${esc(id)}"></i></span>
          <div class="evt-hero-actions">
            ${wpBtn(ev, true)}
            <button type="button" class="xp-btn" data-evt-open="${esc(id)}">What do I need here?</button>
            <a class="xp-btn" href="${esc(XP.wikiUrl(ev.link))}" target="_blank" rel="noreferrer">Wiki ↗</a>
            <a class="xp-btn" href="${esc(XP.videoUrl(ev.name + ' ' + (ev.map === ev.name ? '' : ev.map) + ' guide'))}" target="_blank" rel="noreferrer">Videos ↗</a>
          </div>
        </div>
      </article>`;
  }

  // ---- what is on, what is next
  function survey(now) {
    const on = [], soon = [];
    let change = now + HOUR;
    ALL.forEach((id) => {
      const o = nextOf(id, now);
      if (!o) return;
      change = Math.min(change, o.s <= now ? o.e : o.s);
      if (!eligible(id)) return;
      (o.s <= now ? on : soon).push({ id, o });
    });
    const rank = (x) => (starred(x.id) ? 0 : 1);
    on.sort((a, b) => rank(a) - rank(b) || b.o.s - a.o.s || a.o.e - b.o.e);
    soon.sort((a, b) => a.o.s - b.o.s || rank(a) - rank(b));
    return { on, soon, change };
  }
  function setFeatured(id) {
    if (id === featured) return;
    featured = id;
    const ev = EVENTS[id];
    if (ev && ev.art && !root.hidden) XP.setArt(ev.art);
    XP.refreshAmbient();
  }

  function renderFilters() {
    const box = $('#evtFilters', root);
    if (view === 'mine') { box.innerHTML = ''; return; }
    const groups = GROUPS.filter((g) => (view === 'timeline' ? true : !g.quiet));
    box.innerHTML = `<span class="evt-filters-label">Show</span>
      <button type="button" class="evt-chip${prefs.hidden.length ? '' : ' on'}" data-evt-filter="*">Everything</button>
      ${groups.map((g) => `<button type="button" class="evt-chip${catShown(g.cat) ? ' on' : ''}" data-evt-filter="${esc(g.cat)}" style="--hue:${g.hue}" aria-pressed="${catShown(g.cat)}"><i></i>${esc(g.label || g.cat)}</button>`).join('')}`;
  }

  function renderNow(now) {
    const S = survey(now);
    nextChange = S.change;
    const lead = S.on[0] || S.soon[0];
    const body = $('#evtBody', root);
    if (!lead) {
      body.innerHTML = `<p class="evt-empty">Nothing to show with these filters. <button type="button" class="xp-btn" data-evt-filter="*">Show everything</button></p>`;
      return;
    }
    setFeatured(lead.id);
    const alsoOn = S.on.slice(1);
    const limit = 12 + prefs.more;
    const soon = S.soon.slice(0, limit);
    body.innerHTML = `
      <section class="evt-top${alsoOn.length ? '' : ' solo'}">
        ${hero(lead.id, lead.o.s <= now)}
        ${alsoOn.length ? `<div class="evt-also">
          <h3 class="evt-h">Also on right now <small>${alsoOn.length}</small></h3>
          <div class="evt-also-list">
            ${alsoOn.map((x) => { const ev = EVENTS[x.id]; return `
              <div class="evt-row" data-evt-card="${esc(x.id)}" style="--hue:${ev.group.hue}">
                <button type="button" class="evt-row-main" data-evt-open="${esc(x.id)}" title="Open details">
                  <span class="evt-row-art">${artImg(ev)}</span>
                  <span class="evt-row-text"><strong>${esc(ev.name)}</strong><small>${esc(whereLine(ev))}</small><span class="evt-cd" data-evt-cd="${esc(x.id)}">…</span></span>
                </button>
                ${wpBtn(ev)}
                ${starBtn(x.id)}
              </div>`; }).join('')}
          </div>
        </div>` : ''}
      </section>
      <h3 class="evt-h evt-h-wide">Coming up <small>soonest first · times are in your own time zone</small></h3>
      <div class="evt-grid">${soon.map((x, i) => card(x.id, i)).join('')}</div>
      ${S.soon.length > limit ? `<p class="evt-more"><button type="button" class="xp-btn" data-evt-more>Show 12 more</button></p>` : ''}`;
  }

  function renderMine(now) {
    const body = $('#evtBody', root);
    const S = survey(now);
    nextChange = S.change;
    // One section per map, holding a lane for each starred event on that map.
    const maps = new Map();
    prefs.stars.forEach((id) => {
      const ev = EVENTS[id];
      const o = nextOf(id, now);
      if (!ev || !o) return;
      const rank = o.s <= now ? 0 : o.s;
      let g = maps.get(ev.map);
      if (!g) { g = { map: ev.map, hue: ev.group.hue, items: [], rank }; maps.set(ev.map, g); }
      g.items.push({ id, ev, o, rank });
      if (rank < g.rank) g.rank = rank;
    });
    const groups = Array.from(maps.values());
    groups.forEach((g) => g.items.sort((a, b) => a.rank - b.rank || a.ev.name.localeCompare(b.ev.name)));
    groups.sort((a, b) => a.rank - b.rank || a.map.localeCompare(b.map));
    if (!groups.length) {
      const lead = S.on[0] || S.soon[0];
      if (lead) setFeatured(lead.id);
      TL.blocks = [];
      lastTl = now;
      body.innerHTML = `
        <div class="evt-empty">
          <p class="evt-empty-star">★</p>
          <h3>Your watchlist is empty</h3>
          <p>Press the star on any event and it will appear here on a timeline grouped by map. You will also get a note on this page five minutes before a starred event starts.</p>
          <p><button type="button" class="xp-btn primary" data-evt-go="now">See what is on now</button> <button type="button" class="xp-btn" data-evt-go="timeline">Open the timeline</button></p>
        </div>`;
      return;
    }
    setFeatured(groups[0].items[0].id);
    const h = new Date(now); h.setMinutes(0, 0, 0);
    TL.t0 = h.getTime() - 2 * HOUR;
    const t1 = TL.t0 + TL.span;
    const m = (ms) => ((ms - TL.t0) / MIN).toFixed(2);

    let labels = '', lanes = '';
    groups.forEach((g) => {
      const n = g.items.length;
      labels += `<div class="evt-glabel evt-mlabel" style="--hue:${g.hue}" title="${esc(g.map)}"><span>${esc(g.map)}</span><small>${n} starred</small></div>`;
      lanes += `<div class="evt-gband" style="--hue:${g.hue}"></div>`;
      g.items.forEach(({ id, ev }) => {
        labels += `<button type="button" class="evt-rlabel" data-evt-open="${esc(id)}" style="--hue:${ev.group.hue}" title="Open details"><b>${esc(ev.name)}</b><small data-evt-lanecd="${esc(id)}"></small></button>`;
        let blocks = '';
        rowOccs(ev.key).forEach((o) => {
          if (o.seg !== ev.seg || o.e <= TL.t0 || o.s >= t1) return;
          const s = Math.max(o.s, TL.t0), e = Math.min(o.e, t1);
          blocks += `<button type="button" class="evt-blk${ev.minor ? ' minor' : ''}${starred(id) ? ' star' : ''}" data-evt-open="${esc(id)}" data-s="${o.s}" data-e="${o.e}" style="--s:${m(s)};--d:${((e - s) / MIN).toFixed(2)}" title="${esc(ev.name + (ev.map !== ev.name ? ' · ' + ev.map : '') + ' · ' + clock(o.s) + ' to ' + clock(o.e))}"><span>${esc(ev.name)}</span><small>${esc(clock(o.s))}</small></button>`;
        });
        lanes += `<div class="evt-lane" style="--hue:${ev.group.hue}">${blocks}</div>`;
      });
    });

    const nStars = groups.reduce((a, g) => a + g.items.length, 0);
    body.innerHTML = `
      <h3 class="evt-h evt-h-wide">Your watchlist <small>${nStars} starred · grouped by map</small></h3>
      ${tlToolsHtml('Only starred events, grouped by map. Drag the timeline sideways, or use the buttons.')}
      <div class="evt-tl">
        <div class="evt-tl-axis">
          <div class="evt-tl-corner">Your time</div>
          <div class="evt-tl-axclip"><div class="evt-tl-strip evt-tl-ticks">${tlTicksHtml(now)}</div></div>
        </div>
        <div class="evt-tl-main">
          <div class="evt-tl-labels">${labels}</div>
          <div class="evt-tl-clip">
            <div class="evt-tl-strip evt-tl-lanes">${lanes}<div class="evt-nowline"><b>Now</b></div></div>
          </div>
        </div>
      </div>`;

    TL.blocks = $$('.evt-blk', body).map((n) => ({ n, s: +n.dataset.s, e: +n.dataset.e, st: null }));
    tlMeasure();
    tlApply(now, false);
    tlStates(now);
    lastTl = now;
  }

  // ------------------------------------------------------------------ timeline
  const ZOOMS = [2, 4, 8, 12];
  const TL = { t0: 0, span: 28 * HOUR, ppm: 6, viewStart: 0, follow: true, blocks: [], width: 0, drag: null };

  function tlTicksHtml(now) {
    const t1 = TL.t0 + TL.span;
    const m = (ms) => ((ms - TL.t0) / MIN).toFixed(2);
    let ticks = '';
    for (let t = TL.t0; t < t1; t += 30 * MIN) {
      const d = new Date(t), whole = d.getMinutes() === 0;
      const midnight = whole && d.getHours() === 0;
      ticks += `<span class="evt-tick${whole ? '' : ' half'}${midnight ? ' day' : ''}" style="--s:${m(t)}">${whole ? esc(clock(t)) : ''}${midnight ? `<em>${esc(dayWord(t, now))}</em>` : ''}</span>`;
    }
    return ticks;
  }
  function tlToolsHtml(hint) {
    return `<div class="evt-tl-tools">
        <button type="button" class="xp-btn" data-evt-pan="-1" title="Move the timeline earlier">◀ Earlier</button>
        <button type="button" class="xp-btn" data-evt-pan="now" title="Jump back to the current time and follow it">● Now</button>
        <button type="button" class="xp-btn" data-evt-pan="1" title="Move the timeline later">Later ▶</button>
        <span class="evt-zoom"><span class="evt-filters-label">Hours across</span>${ZOOMS.map((z) => `<button type="button" class="evt-chip${prefs.zoom === z ? ' on' : ''}" data-evt-zoom="${z}">${z}h</button>`).join('')}</span>
        <span class="evt-tl-hint">${esc(hint)}</span>
      </div>`;
  }

  function tlMeasure() {
    const clip = $('.evt-tl-clip', root);
    if (!clip) return;
    TL.width = Math.max(320, clip.clientWidth);
    TL.ppm = TL.width / (prefs.zoom * 60);
    const tl = $('.evt-tl', root);
    tl.style.setProperty('--ppm', TL.ppm.toFixed(4));
    tl.style.setProperty('--strip', Math.round((TL.span / MIN) * TL.ppm) + 'px');
  }
  function tlApply(now, animate) {
    const tl = $('.evt-tl', root);
    if (!tl) return;
    const visible = prefs.zoom * HOUR;
    if (TL.follow) TL.viewStart = now - visible * 0.16;
    TL.viewStart = Math.max(TL.t0, Math.min(TL.t0 + TL.span - visible, TL.viewStart));
    tl.classList.toggle('gliding', !!animate);
    tl.style.setProperty('--tx', (-(TL.viewStart - TL.t0) / MIN * TL.ppm).toFixed(1) + 'px');
    const line = $('.evt-nowline', tl);
    if (line) {
      line.style.transform = `translate3d(${((now - TL.t0) / MIN * TL.ppm).toFixed(1)}px,0,0)`;
      const lab = $('.evt-nowline b', tl); const txt = 'Now ' + clock(now);
      if (lab.textContent !== txt) lab.textContent = txt;
    }
    const back = $('[data-evt-pan="now"]', root);
    if (back) back.classList.toggle('primary', !TL.follow);
  }
  function tlStates(now) {
    TL.blocks.forEach((b) => {
      const st = b.e <= now ? 'past' : b.s <= now ? 'on' : '';
      if (st !== b.st) { b.st = st; b.n.classList.toggle('past', st === 'past'); b.n.classList.toggle('on', st === 'on'); }
    });
    $$('[data-evt-rowcd]', root).forEach((n) => {
      const row = ROWS.find((r) => r.key === n.dataset.evtRowcd);
      let best = null;
      row.ids.forEach((id) => { const o = nextOf(id, now); if (o && (!best || (o.s <= now ? 0 : o.s) < (best.o.s <= now ? 0 : best.o.s))) best = { id, o }; });
      const ev = best && EVENTS[best.id];
      const what = !ev ? '' : (SEG[ev.id] || {}).name && ev.map !== ev.name ? ev.map : ev.name;   // "Ley-Line Anomaly" rows: say which map
      const txt = !best ? '' : best.o.s <= now ? 'Now: ' + what : 'Next ' + clock(best.o.s) + ': ' + what;
      if (n.textContent !== txt) n.textContent = txt;
      const live = !!best && best.o.s <= now;
      if (n.classList.contains('on') !== live) n.classList.toggle('on', live);
      n.closest('[data-evt-open]').dataset.evtOpen = best ? best.id : row.ids[0];
    });
    $$('[data-evt-gcount]', root).forEach((n) => {
      let c = 0;
      ROWS.forEach((r) => { if (r.cat === n.dataset.evtGcount) r.ids.forEach((id) => { const o = nextOf(id, now); if (o && o.s <= now && !EVENTS[id].minor) c++; }); });
      const txt = c ? c + ' on now' : '';
      if (n.textContent !== txt) n.textContent = txt;
    });
    $$('[data-evt-lanecd]', root).forEach((n) => {
      const o = nextOf(n.dataset.evtLanecd, now);
      const txt = !o ? '' : o.s <= now ? 'On now · ' + span(o.e - now).replace(/ \d\ds$/, '') + ' left' : 'Next ' + clock(o.s) + ' · in ' + span(o.s - now).replace(/ \d\ds$/, '');
      if (n.textContent !== txt) n.textContent = txt;
      const live = !!o && o.s <= now;
      if (n.classList.contains('on') !== live) n.classList.toggle('on', live);
    });
  }

  function renderTimeline(now) {
    const body = $('#evtBody', root);
    const S = survey(now);
    nextChange = S.change;
    const lead = S.on[0] || S.soon[0];
    if (lead) setFeatured(lead.id);
    const h = new Date(now); h.setMinutes(0, 0, 0);
    TL.t0 = h.getTime() - 2 * HOUR;
    const t1 = TL.t0 + TL.span;
    const groups = GROUPS.filter((g) => catShown(g.cat) && ROWS.some((r) => r.cat === g.cat));
    const m = (ms) => ((ms - TL.t0) / MIN).toFixed(2);
    const ticks = tlTicksHtml(now);

    let labels = '', lanes = '';
    groups.forEach((g) => {
      const closed = prefs.closed.indexOf(g.cat) !== -1;
      const rows = ROWS.filter((r) => r.cat === g.cat);
      labels += `<button type="button" class="evt-glabel${closed ? ' closed' : ''}" data-evt-group="${esc(g.cat)}" style="--hue:${g.hue}" aria-expanded="${!closed}" title="${closed ? 'Open this group' : 'Close this group'}">
          <i class="evt-caret">▾</i><span>${esc(g.label || g.cat)}</span>${g.note ? `<small>${esc(g.note)}</small>` : ''}<em data-evt-gcount="${esc(g.cat)}"></em></button>`;
      lanes += `<div class="evt-gband" style="--hue:${g.hue}"></div>`;
      if (closed) return;
      rows.forEach((r) => {
        labels += `<button type="button" class="evt-rlabel" data-evt-open="${esc(r.ids[0])}" style="--hue:${g.hue}" title="Open details"><b>${esc(r.name)}</b><small data-evt-rowcd="${esc(r.key)}"></small></button>`;
        let blocks = '';
        rowOccs(r.key).forEach((o) => {
          if (!named(r.key, o.seg) || o.e <= TL.t0 || o.s >= t1) return;
          const id = r.key + '|' + o.seg, ev = EVENTS[id];
          const s = Math.max(o.s, TL.t0), e = Math.min(o.e, t1);
          blocks += `<button type="button" class="evt-blk${ev.minor ? ' minor' : ''}${starred(id) ? ' star' : ''}" data-evt-open="${esc(id)}" data-s="${o.s}" data-e="${o.e}" style="--s:${m(s)};--d:${((e - s) / MIN).toFixed(2)}" title="${esc(ev.name + (ev.map !== ev.name && MULTI[r.key] ? ' · ' + ev.map : '') + ' · ' + clock(o.s) + ' to ' + clock(o.e))}"><span>${esc(ev.name)}</span><small>${esc(clock(o.s))}${MULTI[r.key] && ev.map !== ev.name ? ' · ' + esc(ev.map) : ''}</small></button>`;
        });
        lanes += `<div class="evt-lane" style="--hue:${g.hue}">${blocks}</div>`;
      });
    });

    body.innerHTML = `
      ${tlToolsHtml('Drag the timeline sideways, or use the buttons. Starred events have a gold edge.')}
      ${groups.length ? `<div class="evt-tl">
        <div class="evt-tl-axis">
          <div class="evt-tl-corner">Your time</div>
          <div class="evt-tl-axclip"><div class="evt-tl-strip evt-tl-ticks">${ticks}</div></div>
        </div>
        <div class="evt-tl-main">
          <div class="evt-tl-labels">${labels}</div>
          <div class="evt-tl-clip">
            <div class="evt-tl-strip evt-tl-lanes">${lanes}<div class="evt-nowline"><b>Now</b></div></div>
          </div>
        </div>
      </div>` : `<p class="evt-empty">Every group is switched off. <button type="button" class="xp-btn" data-evt-filter="*">Show everything</button></p>`}`;

    TL.blocks = $$('.evt-blk', body).map((n) => ({ n, s: +n.dataset.s, e: +n.dataset.e, st: null }));
    tlMeasure();
    tlApply(now, false);
    tlStates(now);
    lastTl = now;
  }

  function pan(dir) {
    const now = Date.now();
    if (dir === 'now') TL.follow = true;
    else { TL.follow = false; TL.viewStart += dir * prefs.zoom * HOUR * 0.5; }
    tlApply(now, true);
  }

  // ------------------------------------------------------------------ live updates
  function updateCountdowns(now) {
    $$('[data-evt-cd]').forEach((n) => {
      const st = statusText(nextOf(n.dataset.evtCd, now), now);
      if (n.textContent !== st.text) n.textContent = st.text;
      const host = n.closest('[data-evt-card]');
      if (host && host.classList.contains('on') !== st.on) host.classList.toggle('on', st.on);
    });
    $$('[data-evt-bar]').forEach((n) => {
      const o = nextOf(n.dataset.evtBar, now);
      if (!o) return;
      // running: drains as time runs out. waiting: fills over the last hour before it starts.
      const f = o.s <= now ? (o.e - now) / (o.e - o.s) : 1 - Math.min(1, (o.s - now) / HOUR);
      n.style.transform = `scaleX(${Math.max(0, Math.min(1, f)).toFixed(4)})`;
    });
    const c = $('#evtClock', root), txt = clock(now);
    if (c.textContent !== txt) {
      c.textContent = txt;
      $('#evtReset', root).textContent = 'Daily reset in ' + span((Math.floor(now / DAY) + 1) * DAY - now).replace(/ \d\ds$/, '');
    }
  }
  function alerts(now) {
    prefs.stars.forEach((id) => {
      const o = nextOf(id, now);
      if (!o || o.s <= now || o.s - now > 5 * MIN) return;
      const k = id + '@' + o.s;
      if (alerted[k]) return;
      alerted[k] = 1;
      XP.toast(`<strong>${esc(EVENTS[id].name)}</strong> starts in ${esc(span(o.s - now))}`, 'ok');
    });
  }
  // Rebuilding a view replaces its buttons; put keyboard focus back on the button that had it.
  const FOCUS_ATTRS = ['evtOpen', 'evtStar', 'evtFilter', 'evtZoom', 'evtPan', 'evtGroup', 'evtGo', 'evtMore'];
  const attrName = (k) => 'data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  function keepFocus(fn) {
    const a = document.activeElement;
    const inside = !!a && a !== document.body && root.contains(a);
    let find = null;
    if (inside) {
      const sel = a.tagName.toLowerCase() + (a.classList.length ? '.' + a.classList[0] : '');
      const host = a.closest('[data-evt-card]');
      const k = FOCUS_ATTRS.find((x) => a.dataset[x] != null);
      const q = k ? '[' + attrName(k) + '="' + String(a.dataset[k]).replace(/["\\]/g, '\\$&') + '"]' : '';
      const inBody = !!a.closest('#evtBody');
      find = () => {
        if (host) {
          const h = $('[data-evt-card="' + host.dataset.evtCard + '"]', root);
          const n = h && (h.matches(sel) ? h : $(sel + q, h) || $(sel, h));
          if (n) return n;
        } else if (q) {
          const n = $(sel + q, root) || $(q, root);
          if (n) return n;
        }
        return inBody ? $('#evtBody button, #evtBody a[href]', root) : null;
      };
    }
    fn();
    if (!find || root.contains(document.activeElement)) return;
    const n = find();
    if (n) { try { n.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } }
  }
  function render() { keepFocus(renderView); }
  function renderView() {
    const now = Date.now();
    $('#evtSub', root).textContent = SUBS[view];
    root.dataset.view = view;
    const nav = $('.xp-nav');
    if (nav) root.style.setProperty('--evt-navh', nav.offsetHeight + 'px');
    renderFilters();
    if (view === 'timeline') renderTimeline(now); else if (view === 'mine') renderMine(now); else renderNow(now);
    updateCountdowns(now);
    XP.scanCodex();
    XP.refreshBadges();
  }
  const isTimelineView = () => view === 'timeline' || view === 'mine';
  function tick() {
    if (root.hidden) { stop(); closePanel(); return; }
    if (document.hidden) return;
    const now = Date.now();
    if (now >= nextChange) {
      if (isTimelineView()) {
        const S = survey(now);
        nextChange = S.change;
        if (view === 'mine') {
          const rows = prefs.stars.map((id) => ({ id, o: nextOf(id, now) })).filter((x) => x.o).sort((a, b) => (a.o.s <= now ? 0 : a.o.s) - (b.o.s <= now ? 0 : b.o.s));
          if (rows.length) setFeatured(rows[0].id);
        } else {
          const lead = S.on[0] || S.soon[0];
          if (lead) setFeatured(lead.id);
        }
        XP.refreshBadges();
      } else render();
    }
    updateCountdowns(now);
    updateSched(now);
    if (isTimelineView() && $('.evt-tl', root) && now - lastTl >= 15000 && !TL.drag) {
      lastTl = now;
      if (now - TL.t0 > (TL.follow ? 5 : 8) * HOUR) keepFocus(() => (view === 'mine' ? renderMine(now) : renderTimeline(now)));   // the strip only holds 28 hours: rebuild it as the day moves on
      else { tlApply(now, true); tlStates(now); }
    }
    alerts(now);
  }
  function start() { if (!timer) timer = setInterval(tick, 1000); }
  function stop() { clearInterval(timer); timer = 0; }

  // ------------------------------------------------------------------ detail panel
  const account = { masteries: null, chr: null };
  async function getJson(url) {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok && res.status !== 206) throw new Error((data && data.text) || ('HTTP ' + res.status));
    return data;
  }
  const apiKey = () => { try { return (localStorage.getItem(KEY_STORE) || '').trim(); } catch (e) { return ''; } };

  /** Mastery tracks by region with how many levels the account has trained. Resolves to { regions } or { error }. */
  function loadMasteries() {
    const key = apiKey();
    if (!key) return Promise.resolve({ noKey: true });
    if (account.masteries && account.masteries.key === key) return account.masteries.promise;
    const promise = (async () => {
      try {
        const [defs, mine, points] = await Promise.all([
          getJson(API + '/masteries?ids=all'),
          getJson(API + '/account/masteries?access_token=' + encodeURIComponent(key)),
          getJson(API + '/account/mastery/points?access_token=' + encodeURIComponent(key)).catch(() => null),
        ]);
        if (!Array.isArray(defs) || !Array.isArray(mine)) throw new Error('unexpected answer');
        const level = {};
        mine.forEach((m) => { if (m && typeof m.level === 'number') level[m.id] = m.level; });
        // The API documents "level" as the 0-based index of the highest trained level. Check that reading against
        // the points the account has spent per region, and fall back to "number of levels" if only that one adds up.
        const spentBy = {};
        ((points && points.totals) || []).forEach((t) => { spentBy[t.region] = t.spent; });
        const cost = (d, n) => d.levels.slice(0, n).reduce((a, l) => a + (l.point_cost || 0), 0);
        const trainedA = (d) => (level[d.id] == null ? 0 : Math.min(d.levels.length, level[d.id] + 1));
        const trainedB = (d) => (level[d.id] == null ? 0 : Math.min(d.levels.length, level[d.id]));
        let okA = 0, okB = 0, checked = 0;
        Object.keys(spentBy).forEach((r) => {
          const ds = defs.filter((d) => d.region === r);
          if (!ds.length) return;
          checked++;
          if (ds.reduce((a, d) => a + cost(d, trainedA(d)), 0) === spentBy[r]) okA++;
          if (ds.reduce((a, d) => a + cost(d, trainedB(d)), 0) === spentBy[r]) okB++;
        });
        const trained = okB > okA ? trainedB : trainedA;
        const regions = {};
        defs.slice().sort((a, b) => (a.order || 0) - (b.order || 0)).forEach((d) => {
          const n = trained(d);
          (regions[d.region] = regions[d.region] || []).push({ id: d.id, name: d.name, total: d.levels.length, trained: n, next: d.levels[n] || null, requirement: d.requirement || '' });
        });
        return { regions, sure: checked > 0 && Math.max(okA, okB) === checked };
      } catch (e) {
        account.masteries = null;   // let the next open try again
        return { error: true };
      }
    })();
    account.masteries = { key, promise };
    return promise;
  }

  function masteryHtml(ev, M) {
    const head = (extra) => `<h4 class="evt-ph">Masteries you have not finished${ev.region ? ' in ' + esc(REGION_LABEL[ev.region] || ev.region) : ''}${extra || ''}</h4>`;
    if (!ev.region) return head() + `<p class="evt-quiet">This event is not tied to one mastery region.</p>`;
    if (M.noKey) return head() + `<p class="evt-quiet">Add your API key to see this.</p><p><button type="button" class="xp-btn" data-evt-settings>Open settings</button></p>`;
    if (M.error) return head() + `<p class="evt-quiet">Your masteries could not be read just now. The key needs the "progression" permission. <button type="button" class="evt-link" data-evt-retry="${esc(ev.id)}">Try again</button></p>`;
    const all = M.regions[ev.region] || [];
    if (!all.length) return head() + `<p class="evt-quiet">The game API lists no mastery tracks for this region.</p>`;
    const open = all.filter((t) => t.trained < t.total);
    const demo = window.GW2_DEMO ? `<p class="evt-quiet">Sample data: the demo account has trained nothing.</p>` : '';
    if (!open.length) return head() + `<p class="evt-done">✓ All ${all.length} tracks in this region are finished.</p>`;
    return head(` <small>${open.length} of ${all.length} tracks</small>`) + demo + `
      <ul class="evt-mast">
        ${open.map((t) => `<li>
          <a href="${esc(XP.wikiUrl(t.name))}" target="_blank" rel="noreferrer" title="Open on the wiki"><b>${esc(t.name)}</b>
          <span class="evt-mast-n">${t.trained} / ${t.total}</span>
          <span class="xp-meter"><i style="width:${Math.round(t.trained / t.total * 100)}%"></i></span>
          ${t.next ? `<small>Next: ${esc(t.next.name)}${t.next.point_cost ? ' · ' + t.next.point_cost + ' mastery point' + (t.next.point_cost === 1 ? '' : 's') : ''}</small>` : ''}</a>
        </li>`).join('')}
      </ul>
      ${M.sure ? '' : `<p class="evt-quiet">Levels are shown as the game API reports them; if a track looks one level off, trust the game.</p>`}`;
  }

  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function termsFor(ev) {
    const strong = [], weak = [];
    const add = (list, t) => { t = String(t || '').replace(/\s*\(.*?\)\s*/g, ' ').trim(); if (t.length >= 5 && !WEAK_TERM.test(t) && list.indexOf(t) === -1) list.push(t); };
    add(strong, ev.name.replace(/^The /, ''));
    add(strong, ev.rawName);
    ev.terms.forEach((t) => add(strong, t));
    if (ev.link && !/^(Defeat|Kill|Destroy|Slay|Use|Participate|Launch|Your) /.test(ev.link)) add(strong, ev.link.replace(/^The /, ''));
    if (!ev.noMapTerm) add(weak, ev.map.replace(/^(The|Domain of) /, ''));
    return { strong: strong.filter((t) => weak.indexOf(t) === -1 && t !== ev.map), weak };
  }
  async function loadRelated(ev) {
    const C = window.GW2CHR;
    if (!C || typeof C.unfinished !== 'function') return null;
    try {
      if (typeof C.ready === 'function' && (await C.ready()) === false) return { failed: true };
      const list = await C.unfinished();
      if (!Array.isArray(list)) return null;
      const { strong, weak } = termsFor(ev);
      const mk = (ts) => (ts.length ? new RegExp('(^|[^A-Za-z])(' + ts.map(reEsc).join('|') + ')(?![A-Za-z])', 'i') : null);
      const rs = mk(strong), rw = mk(weak);
      const out = [];
      list.forEach((a) => {
        if (!a) return;
        const text = [a.name, a.description, a.requirement].join(' \n ');
        const s = rs && rs.test(text), w = rw && (rw.test(text) || rw.test(String(a.category || '')));
        if (s || w) out.push({ a, score: s ? 0 : 1 });
      });
      out.sort((x, y) => x.score - y.score || ((y.a.max ? y.a.cur / y.a.max : 0) - (x.a.max ? x.a.cur / x.a.max : 0)));
      return { list: out, strongCount: out.filter((x) => !x.score).length };
    } catch (e) { return null; }
  }
  function relatedHtml(ev, R, all) {
    if (!R) return '';
    if (R.failed) return `<h4 class="evt-ph">Unfinished achievements, possibly related</h4><p class="evt-quiet">Your achievements could not be read${apiKey() ? ' just now' : ': add your API key in Settings'}.</p>`;
    const head = `<h4 class="evt-ph">Unfinished achievements, possibly related <small>${R.list.length}</small></h4>`;
    if (!R.list.length) return head + `<p class="evt-quiet">None of your unfinished achievements mention this event or its map by name.</p>`;
    const shown = all ? R.list : R.list.slice(0, 8);
    return head + `<p class="evt-quiet">Matched only by name: "${esc(ev.name)}"${ev.noMapTerm ? '' : ' or "' + esc(ev.map) + '"'} appears in the achievement's text or category. Check each one before you travel.</p>
      <ul class="evt-ach">
        ${shown.map((x) => { const a = x.a; const pct = a.max ? Math.round(a.cur / a.max * 100) : 0; return `<li>
          <button type="button" data-evt-ach="${esc(a.id)}" title="Open in Chronicle">
            <b>${esc(a.name)}</b><span class="evt-mast-n">${a.max ? esc(a.cur + ' / ' + a.max) : ''}</span>
            ${a.max ? `<span class="xp-meter"><i style="width:${pct}%"></i></span>` : ''}
            <small>${esc(x.score ? 'Same map' : 'Names this event')}${a.category ? ' · ' + esc(a.category) : ''}</small>
            ${a.requirement ? `<small class="evt-ach-req">${esc(a.requirement)}</small>` : ''}
          </button></li>`; }).join('')}
      </ul>
      ${R.list.length > shown.length ? `<p><button type="button" class="xp-btn" data-evt-achall>Show all ${R.list.length}</button></p>` : ''}`;
  }

  let lastRelated = null;
  let opener = null;        // what had keyboard focus when the panel opened, to hand it back on close
  let schedKey = '';
  function schedHtml(id, now) {
    return upcoming(id, now, 6).map((o) => `<li class="${o.s <= now ? 'on' : ''}"><b>${esc(clock(o.s))}</b><span>${esc(dayWord(o.s, now))} · until ${esc(clock(o.e))} · ${Math.round((o.e - o.s) / MIN)} min</span><em>${o.s <= now ? 'on now' : 'in ' + esc(span(o.s - now).replace(/ \d\ds$/, ''))}</em></li>`).join('') || '<li>No time listed.</li>';
  }
  /** Keeps the open panel's list of times current (once a minute is enough: it shows no seconds). */
  function updateSched(now) {
    if (panel.hidden || !panelId) return;
    const k = panelId + '@' + Math.floor(now / MIN);
    if (k === schedKey) return;
    schedKey = k;
    const ol = $('#evtSched', panel);
    if (ol) ol.innerHTML = schedHtml(panelId, now);
  }
  function openPanel(id) {
    const ev = EVENTS[id];
    if (!ev) return;
    if (panel.hidden) { const a = document.activeElement; opener = a && a !== document.body ? a : null; }
    panelId = id;
    schedKey = id + '@' + Math.floor(Date.now() / MIN);
    lastRelated = null;
    const now = Date.now();
    const row = ROWS.find((r) => r.key === ev.key);
    const sibs = row.ids.filter((x) => x !== id);
    const box = $('.evt-panel', panel);
    box.style.setProperty('--hue', ev.group.hue);
    box.innerHTML = `
      <div class="evt-panel-art" data-evt-card="${esc(id)}">${artImg(ev)}
        <button type="button" class="evt-close" data-evt-close aria-label="Close">✕ <span>Close</span></button>
        <div class="evt-panel-title">
          <span class="evt-tag">${esc(ev.group.label || ev.cat)}</span>
          <h3>${esc(ev.name)}</h3>
          <p>${esc(ev.map === ev.name ? ev.rowName : ev.map)}</p>
          <p class="evt-cd" data-evt-cd="${esc(id)}">…</p>
          <span class="evt-bar"><i data-evt-bar="${esc(id)}"></i></span>
        </div>
      </div>
      <div class="evt-panel-body">
        <div class="evt-panel-actions">
          ${wpBtn(ev, true)}
          <button type="button" class="xp-btn evt-star-wide${starred(id) ? ' on' : ''}" data-evt-star="${esc(id)}" aria-pressed="${starred(id)}">★ <span>${starred(id) ? 'On your watchlist' : 'Add to watchlist'}</span></button>
          <a class="xp-btn" href="${esc(XP.wikiUrl(ev.link))}" target="_blank" rel="noreferrer">Wiki ↗</a>
          <a class="xp-btn" href="${esc(XP.videoUrl(ev.name + ' ' + (ev.map === ev.name ? '' : ev.map) + ' guide'))}" target="_blank" rel="noreferrer">Videos ↗</a>
        </div>
        ${ev.wp ? '' : `<p class="evt-quiet">The wiki's timer lists no waypoint for this one.</p>`}
        ${ev.group.note ? `<p class="evt-quiet">Note: ${esc(ev.group.note)}.</p>` : ''}
        <h4 class="evt-ph">Next times <small>in your time zone</small></h4>
        <ol class="evt-sched" id="evtSched">${schedHtml(id, now)}</ol>
        ${sibs.length ? `<h4 class="evt-ph">${MULTI[ev.key] ? 'Also in ' + esc(row.name.toLowerCase()) : 'Other parts of ' + esc(row.name)}</h4>
          <div class="evt-sibs">${sibs.map((x) => `<button type="button" class="evt-sib" data-evt-open="${esc(x)}" data-evt-card="${esc(x)}"><b>${esc(EVENTS[x].name)}${MULTI[ev.key] && EVENTS[x].map !== EVENTS[x].name ? ' · ' + esc(EVENTS[x].map) : ''}</b><span class="evt-cd" data-evt-cd="${esc(x)}">…</span></button>`).join('')}</div>` : ''}
        <div class="evt-async" id="evtMast"><h4 class="evt-ph">Masteries</h4><p class="evt-quiet">Reading…</p></div>
        <div class="evt-async" id="evtAch">${window.GW2CHR ? '<h4 class="evt-ph">Unfinished achievements, possibly related</h4><p class="evt-quiet">Reading your achievements… the first time can take a little while.</p>' : ''}</div>
      </div>`;
    panel.hidden = false;
    document.body.classList.add('evt-panel-open');
    box.scrollTop = 0;
    updateCountdowns(now);
    try { box.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
    loadMasteries().then((M) => { if (panelId === id && !panel.hidden) $('#evtMast', panel).innerHTML = masteryHtml(ev, M); });
    loadRelated(ev).then((R) => { if (panelId === id && !panel.hidden) { lastRelated = R; $('#evtAch', panel).innerHTML = relatedHtml(ev, R, false); } });
  }
  function closePanel() {
    if (panel.hidden) return;
    const id = panelId;
    panel.hidden = true;
    panelId = null;
    document.body.classList.remove('evt-panel-open');
    // Hand keyboard focus back to where it came from (or to the same event's button if the view was rebuilt meanwhile).
    let back = opener && document.contains(opener) && !opener.closest('[hidden]') ? opener : null;
    if (!back && opener && !root.hidden && id) back = $('[data-evt-open="' + id + '"]', root);
    opener = null;
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } }
  }
  // Tab stays inside the open panel.
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const box = $('.evt-panel', panel);
    const f = $$('button, a[href]', box).filter((n) => !n.disabled && n.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || a === box)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  });

  // ------------------------------------------------------------------ clicks
  function toggleStar(id) {
    const i = prefs.stars.indexOf(id);
    if (i === -1) prefs.stars.push(id); else prefs.stars.splice(i, 1);
    savePrefs();
    const on = i === -1;
    $$('[data-evt-star]').forEach((b) => {
      if (b.dataset.evtStar !== id) return;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      const s = $('span', b); if (s) s.textContent = on ? 'On your watchlist' : 'Add to watchlist';
      else b.title = on ? 'On your watchlist. Click to remove' : 'Add to your watchlist';
    });
    $$('.evt-blk', root).forEach((b) => { if (b.dataset.evtOpen === id) b.classList.toggle('star', on); });
    XP.toast(on ? `<strong>${esc(EVENTS[id].name)}</strong> added to your watchlist` : `<strong>${esc(EVENTS[id].name)}</strong> removed from your watchlist`, on ? 'ok' : '');
    if (view === 'mine') render();
    XP.refreshBadges();
  }

  function onClick(e) {
    const t = e.target;
    if (!t.closest) return;
    const star = t.closest('[data-evt-star]');
    if (star) { if (!star.classList.contains('on')) { const r = star.getBoundingClientRect(); XP.burst(r.left + r.width / 2, r.top + r.height / 2, 12); } return toggleStar(star.dataset.evtStar); }
    if (t.closest('.wp-copy')) return;                       // app.js copies it, experience.js says so
    if (t.closest('[data-evt-close]')) return closePanel();
    const ach = t.closest('[data-evt-ach]');
    if (ach) { const C = window.GW2CHR; if (C && typeof C.open === 'function') { closePanel(); const raw = ach.dataset.evtAch; C.open(/^\d+$/.test(raw) ? +raw : raw); } return; }
    if (t.closest('[data-evt-achall]')) { const ev = EVENTS[panelId]; if (ev && lastRelated) $('#evtAch', panel).innerHTML = relatedHtml(ev, lastRelated, true); return; }
    if (t.closest('[data-evt-settings]')) { closePanel(); return XP.openSettings(); }
    const retry = t.closest('[data-evt-retry]');
    if (retry) { const id = retry.dataset.evtRetry; $('#evtMast', panel).innerHTML = '<h4 class="evt-ph">Masteries</h4><p class="evt-quiet">Reading…</p>'; loadMasteries().then((M) => { if (panelId === id) $('#evtMast', panel).innerHTML = masteryHtml(EVENTS[id], M); }); return; }
    const open = t.closest('[data-evt-open]');
    if (open) return openPanel(open.dataset.evtOpen);
    const f = t.closest('[data-evt-filter]');
    if (f) {
      const cat = f.dataset.evtFilter;
      if (cat === '*') prefs.hidden = [];
      else { const i = prefs.hidden.indexOf(cat); if (i === -1) prefs.hidden.push(cat); else prefs.hidden.splice(i, 1); }
      savePrefs(); prefs.more = 0;
      return render();
    }
    const g = t.closest('[data-evt-group]');
    if (g) { const cat = g.dataset.evtGroup, i = prefs.closed.indexOf(cat); if (i === -1) prefs.closed.push(cat); else prefs.closed.splice(i, 1); savePrefs(); const keep = { vs: TL.viewStart, f: TL.follow }; keepFocus(() => renderTimeline(Date.now())); TL.viewStart = keep.vs; TL.follow = keep.f; tlApply(Date.now(), false); return; }
    const p = t.closest('[data-evt-pan]');
    if (p) return pan(p.dataset.evtPan === 'now' ? 'now' : +p.dataset.evtPan);
    const z = t.closest('[data-evt-zoom]');
    if (z) {
      const now = Date.now(), centre = TL.viewStart + prefs.zoom * HOUR / 2;
      prefs.zoom = +z.dataset.evtZoom; savePrefs();
      $$('[data-evt-zoom]', root).forEach((b) => b.classList.toggle('on', b === z));
      TL.viewStart = centre - prefs.zoom * HOUR / 2;
      tlMeasure(); tlApply(now, false);
      return;
    }
    if (t.closest('[data-evt-more]')) { prefs.more += 12; return render(); }
    const go = t.closest('[data-evt-go]');
    if (go) return XP.go('events', go.dataset.evtGo);
  }
  root.addEventListener('click', onClick);
  panel.addEventListener('click', onClick);
  // A picture that is missing simply leaves the painted gradient behind it.
  const dropImg = (e) => { if (e.target && e.target.tagName === 'IMG' && e.target.classList.contains('evt-art')) e.target.remove(); };
  root.addEventListener('error', dropImg, true);
  panel.addEventListener('error', dropImg, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });
  addEventListener('hashchange', () => { if (!/^#events\b/.test(location.hash)) closePanel(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !root.hidden && timer) { nextChange = 0; lastTl = 0; tick(); } });
  let resizeT = 0;
  addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (!root.hidden && isTimelineView()) { tlMeasure(); tlApply(Date.now(), false); } }, 150); });

  // Dragging the timeline sideways (mouse, pen or finger). A drag never counts as a click on a block.
  root.addEventListener('pointerdown', (e) => {
    const clip = e.target.closest && e.target.closest('.evt-tl-clip, .evt-tl-axclip');
    if (!clip || e.button > 0) return;
    TL.drag = { x: e.clientX, start: TL.viewStart, moved: false, id: e.pointerId };
  });
  addEventListener('pointermove', (e) => {
    const d = TL.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < 6) return;
    d.moved = true;
    TL.follow = false;
    TL.viewStart = d.start - (dx / TL.ppm) * MIN;
    tlApply(Date.now(), false);
  }, { passive: true });
  const endDrag = (e) => {
    const d = TL.drag;
    if (!d || (e.pointerId != null && e.pointerId !== d.id)) return;
    TL.drag = null;
    if (d.moved) { TL.swallow = true; setTimeout(() => { TL.swallow = false; }, 0); }
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);
  root.addEventListener('click', (e) => { if (TL.swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
  root.addEventListener('wheel', (e) => {
    if (!e.target.closest || !e.target.closest('.evt-tl-clip, .evt-tl-axclip')) return;
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!dx) return;                                         // plain up/down scrolling still scrolls the page
    e.preventDefault();
    TL.follow = false;
    TL.viewStart += (dx / TL.ppm) * MIN;
    tlApply(Date.now(), false);
  }, { passive: false });

  document.body.appendChild(panel);

  // ------------------------------------------------------------------ realm
  function liveStarred() {
    const now = Date.now();
    return prefs.stars.filter((id) => { const o = nextOf(id, now); return o && o.s <= now; }).length;
  }
  XP.addRealm('events', {
    name: 'Events', glyph: '◷', views: VIEWS, root, art: 'art/events/queensdale.jpg',
    show(v) { const changed = v !== view; view = v; if (changed) prefs.more = 0; if (changed && (v === 'timeline' || v === 'mine')) TL.follow = true; render(); start(); },
    ambient: () => (featured && EVENTS[featured] ? EVENTS[featured].group.ambient : 'wind'),
    artFor: () => (featured && EVENTS[featured] && EVENTS[featured].art) || 'art/events/queensdale.jpg',
    badge: () => { const n = liveStarred(); return n ? '★' + n : ''; },
  });

  window.GW2EVT = { open: openPanel, events: EVENTS, next: (id) => nextOf(id, Date.now()), upcoming, dayPlan, rowOccs };
})();
