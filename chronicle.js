/*
 * Chronicle — everything else on the account.
 *
 * Reads every achievement and collection the game API reports for the saved key and shows:
 *   Legendaries   every legendary weapon / armor / backpack / trinket collection, in-progress first
 *   Nearly there  whatever is closest to finishing across the whole account
 *   Pinned        anything you starred
 *   Browse        any expansion or category, themed to match (fire for Path of Fire, snow for Icebrood…)
 *
 * Uses the same API key app.js saved. Nothing here writes to the account.
 */
(() => {
  'use strict';
  const XP = window.GW2XP;
  if (!XP) return;
  const { API, $, $$, el, esc, store } = XP;

  const KEY_STORE = 'gw2_vision_tracker_api_key';
  const PREF_KEY = 'gw2_chr_prefs';
  const META_KEY = 'gw2_chr_meta_v1';
  const LEGI_KEY = 'gw2_chr_legitems_v1';
  const NAMES_KEY = 'gw2_chr_names_v1';
  const VIEWS = [['legend', 'Legendaries'], ['find', 'Find'], ['near', 'Nearly there'], ['pinned', 'Pinned'], ['browse', 'Browse']];
  const SKIP_GROUPS = /^(Daily|Historical|Bonus Events)$/;
  const SKIP_FLAGS = ['Repeatable', 'Daily', 'Weekly', 'Monthly'];

  const THEMES = {
    arcane:  { ambient: 'aurora',    art: 'art/grove.jpg',  label: 'Legendary' },
    fire:    { ambient: 'fire',      art: 'art/kourna.jpg', label: 'Crystal Desert' },
    jungle:  { ambient: 'fireflies', art: 'art/grove.jpg',  label: 'Maguuma' },
    frost:   { ambient: 'snow',      art: 'art/grove.jpg',  label: 'Shiverpeaks' },
    jade:    { ambient: 'mist',      art: 'art/istan.jpg',  label: 'Cantha' },
    astral:  { ambient: 'aurora',    art: 'art/grove.jpg',  label: 'The Wizard\'s Tower' },
    castora: { ambient: 'brand',     art: 'art/kourna.jpg', label: 'Castora' },
    war:     { ambient: 'blood',     art: 'art/kourna.jpg', label: 'The Mists' },
    sea:     { ambient: 'mist',      art: 'art/istan.jpg',  label: 'Tyria' },
  };
  const THEME_RULES = [
    ['castora', /Visions of Eternity|Castora|Shipwreck Strand|Starlit Weald|Eternity's Garden|Leyspring|Nexus of Eternity/i],
    ['fire', /Path of Fire|Crystal (Oasis|Desert)|Desert Highlands|Vabbi|Desolation|Elon Riverlands|Daybreak|A Bug in the System|Long Live the Lich|A Star to Guide Us|All or Nothing|War Eternal|Season 4|Istan|Kourna|Jahai|Thunderhead|Dragonfall|Sandswept|Ember Bay|Rising Flames|Flashpoint|Draconis/i],
    ['frost', /Icebrood|Bjora|Drizzlewood|Grothmar|Bitterfrost|A Crack in the Ice|Wintersday|Whisper in the Dark|Shadow in the Ice|Steel and Fire|No Quarter|Jormag|Champions|Drakkar/i],
    ['jade', /End of Dragons|Cantha|Seitung|Kaineng|Echovald|Dragon's End|Arborstone|Facets of Aurene|Fishing|Gyala/i],
    ['astral', /Secrets of the Obscure|Wizard's Tower|Skywatch|Amnytas|Nayos|Rift Hunting|Fractal/i],
    ['jungle', /Heart of Thorns|Maguuma|Verdant Brink|Auric Basin|Tangled Depths|Dragon's Stand|Season 3|Out of the Shadows|Bloodstone|Head of the Snake|Lake Doric|One Path Ends|Siren|Janthir|Lowland Shore|Syntri|Bava Nisos|Mistburned|Dry Top|Silverwastes/i],
    ['war', /World vs|Player vs|PvP|Raid|Strike|Spirit Vale|Salvation Pass|Stronghold of the Faithful|Bastion of the Penitent|Hall of Chains|Mythwright|Ahdashim|Mount Balrior|Guardian's Glade|Edge of the Mists/i],
    ['arcane', /Legendary|Collections/i],
  ];
  const themeFor = (text) => { for (const [name, re] of THEME_RULES) if (re.test(text)) return name; return 'sea'; };

  const prefs = Object.assign({ pins: [], group: null, cat: null, wish: [], work: [], hide: [], recent: [] }, store.get(PREF_KEY, {}));
  ['pins', 'wish', 'work', 'hide', 'recent'].forEach((k) => { if (!Array.isArray(prefs[k])) prefs[k] = []; });
  const savePrefs = () => store.set(PREF_KEY, prefs);
  const D = { status: 'idle', error: '', groups: [], cats: {}, catOf: {}, groupOfCat: {}, prog: {}, defs: {}, owned: [], allLegendary: [], legItems: {}, ents: [], entBy: {}, entAch: {}, armoryNote: '', armoryRetry: false, legNote: '', loadedAt: 0,
    key: null, seq: 0, defsFailed: false };
  let view = 'legend';
  let sub = '';                  // page inside a view: i<item id> / s-<set> (a legendary), a<id> (an achievement), c<id> (a category)
  let pendingSub = null;         // set by a deep link or GW2CHR.open(); used by the next show()
  let legQ = '', legType = 'all', legHideOwned = true, workLimit = 8;
  let findQ = '';
  let theme = 'arcane';
  const openCards = new Set();
  const expanded = {}; // section toggles
  const NEAR_STEP = 60;
  let nearLimit = NEAR_STEP;
  let enter = true;              // play the entrance animations on the next render only
  const failedCats = new Set();  // Browse categories whose achievements could not be fetched
  const loadingCats = new Set(); // Browse categories being fetched right now

  const root = el(`
    <section class="chr" id="chronicle">
      <header class="chr-head">
        <p class="xp-kicker" id="chrKicker"></p>
        <h1 class="chr-title" id="chrTitle"></h1>
        <div class="xp-brush"></div>
        <p class="chr-sub" id="chrSub"></p>
        <div class="chr-stats" id="chrStats"></div>
      </header>
      <div class="chr-body" id="chrBody" tabindex="-1"></div>
    </section>`);

  // ------------------------------------------------------------------ data
  async function getJson(url) {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok && !(res.status === 206)) {
      const err = new Error((data && data.text) || ('HTTP ' + res.status));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function loadMeta(force) {
    const cached = store.get(META_KEY, null);
    // An explicit refresh looks for new categories, but not more than about once an hour.
    const maxAge = (force ? 1 : 24) * 3600e3;
    if (cached && Date.now() - cached.t < maxAge) return cached;
    let groups, cats;
    try {
      [groups, cats] = await Promise.all([
        getJson(`${API}/achievements/groups?ids=all`),
        getJson(`${API}/achievements/categories?ids=all`),
      ]);
      if (!Array.isArray(groups) || !Array.isArray(cats)) throw new Error('Could not read the achievement categories');
    } catch (e) {
      if (cached) return cached; // an older list is better than none
      throw e;
    }
    const meta = {
      t: Date.now(),
      groups: groups.sort((a, b) => a.order - b.order).map((g) => ({ id: g.id, n: g.name, c: g.categories })),
      cats: cats.map((c) => ({ id: c.id, n: c.name.replace(/\s*\n\s*/g, ' '), i: c.icon, o: c.order, a: c.achievements })),
    };
    store.set(META_KEY, meta);
    return meta;
  }

  async function loadDefs(ids) {
    const need = ids.filter((id) => !D.defs[id]);
    let ok = true;
    for (let i = 0; i < need.length; i += 200) {
      const chunk = need.slice(i, i + 200);
      // Only a real answer from the API may mark an id as retired; a failed request leaves it unset to retry.
      const markMissing = () => chunk.forEach((id) => { if (!D.defs[id]) D.defs[id] = { id, missing: true }; });
      try {
        const data = await getJson(`${API}/achievements?ids=${chunk.join(',')}`);
        if (Array.isArray(data)) { data.forEach((d) => { if (d && d.id != null) D.defs[d.id] = d; }); markMissing(); }
        else ok = false;
      } catch (e) {
        if (e && e.status === 404 && /all ids provided are invalid/i.test(e.message || '')) markMissing();
        else ok = false;
      }
    }
    return ok;
  }

  const maxOf = (def, p) => (def && def.tiers && def.tiers.length ? def.tiers[def.tiers.length - 1].count : (p && p.max) || (def && def.bits ? def.bits.length : 1)) || 1;
  const legendCats = () => Object.values(D.cats).filter((c) => /Legendary/i.test(c.n)).sort((a, b) => a.n.localeCompare(b.n));

  function demoProgress() {
    // deterministic made-up progress so the demo has something to show
    Object.values(D.defs).forEach((def) => {
      if (def.missing || D.prog[def.id]) return;
      const h = (def.id * 2654435761 >>> 0) % 100;
      if (h < 38) return;
      const max = maxOf(def);
      const done = h > 93;
      const bits = (def.bits || []).map((_, i) => i).filter((i) => ((def.id + i * 7) % 100) < h);
      const current = done ? max : def.bits && def.bits.length ? Math.min(max, bits.length) : Math.max(1, Math.round(max * h / 100));
      if (!done && current <= 0) return;
      D.prog[def.id] = { id: def.id, current, max, done: done || current >= max, bits: done ? undefined : bits };
    });
  }

  async function load(force) {
    const key = (localStorage.getItem(KEY_STORE) || '').trim();
    const changed = key !== D.key; // a new, changed or cleared key always reloads
    if (D.status === 'loading' && !changed) return;
    if (!force && !changed && D.status === 'ready' && Date.now() - D.loadedAt < 5 * 60e3) return;
    const my = ++D.seq; // a newer load() makes this one stale
    D.key = key;
    if (changed) { D.prog = {}; D.owned = []; D.armoryNote = ''; D.armoryRetry = false; D.legNote = ''; }
    enter = true;
    if (!key) { D.status = 'nokey'; render(); settleReady(); return; }
    D.status = 'loading'; render();
    try {
      const meta = await loadMeta(force);
      if (my !== D.seq) return;
      D.groups = meta.groups; D.cats = {}; D.catOf = {}; D.groupOfCat = {};
      meta.cats.forEach((c) => { D.cats[c.id] = c; c.a.forEach((id) => { D.catOf[id] = c.id; }); });
      meta.groups.forEach((g) => g.c.forEach((cid) => { D.groupOfCat[cid] = g; }));

      const prog = await getJson(`${API}/account/achievements?access_token=${encodeURIComponent(key)}`);
      if (my !== D.seq) return;
      if (!Array.isArray(prog)) throw new Error((prog && prog.text) || 'Could not read account achievements');

      // Legendary armory: what is already bound to the account, and the full list the game offers.
      const [ownedR, allR] = await Promise.allSettled([
        getJson(`${API}/account/legendaryarmory?access_token=${encodeURIComponent(key)}`),
        getJson(`${API}/legendaryarmory`),
      ]);
      if (my !== D.seq) return;

      const allIds = allR.status === 'fulfilled' && Array.isArray(allR.value) ? allR.value : [];
      const ownedIds = ownedR.status === 'fulfilled' && Array.isArray(ownedR.value) ? ownedR.value.filter((o) => o && o.id != null).map((o) => o.id) : [];
      const legLoad = await loadLegItems([...new Set(allIds.concat(ownedIds))]);
      const legItems = legLoad.map;
      if (my !== D.seq) return;

      const ids = new Set(prefs.pins);
      legendCats().forEach((c) => c.a.forEach((id) => ids.add(id)));
      const openId = /^a\d+$/.test(sub) ? +sub.slice(1) : 0;
      if (openId) ids.add(openId);
      if (window.GW2_DEMO) {
        ['Crystal Oasis', 'Desert Highlands', 'Verdant Brink', 'Seitung Province', 'Jumping Puzzles', 'Skywatch Archipelago', 'Bjora Marches'].forEach((n) => {
          const c = Object.values(D.cats).find((x) => x.n === n); if (c) c.a.forEach((id) => ids.add(id));
        });
      }
      prog.forEach((p) => { if (p && !p.done && p.current > 0 && D.catOf[p.id]) ids.add(p.id); });
      const defsOk = await loadDefs([...ids]);
      if (my !== D.seq) return;

      // Everything arrived for this key and nothing newer has started: only now replace what is shown.
      D.prog = {};
      prog.forEach((p) => { if (p && p.id != null) D.prog[p.id] = p; });
      const ownedOk = ownedR.status === 'fulfilled' && Array.isArray(ownedR.value);
      D.owned = ownedOk ? ownedR.value.filter((o) => o && o.id != null) : [];
      D.allLegendary = allIds;
      D.legItems = legItems;
      buildEntities();
      // Say so when the list of legendaries is short because a request failed, instead of quietly showing fewer.
      D.legNote = !(allR.status === 'fulfilled' && Array.isArray(allR.value)) ? 'The full list of legendaries could not be loaded from the game right now, so only the ones in your armory are shown.'
        : legLoad.failed ? 'Some legendaries could not be loaded from the game right now, so this list is incomplete.' : '';
      D.armoryNote = ''; D.armoryRetry = false;
      if (!ownedOk) {
        const msg = ownedR.status === 'rejected' ? String((ownedR.reason && ownedR.reason.message) || '') : String((ownedR.value && ownedR.value.text) || '');
        if (/requires scope|permission/i.test(msg)) D.armoryNote = 'The armory could not be read (the key needs the "unlocks" and "inventories" permissions).';
        else { D.armoryNote = 'The armory could not be read right now.'; D.armoryRetry = true; }
      }
      D.defsFailed = !defsOk;
      failedCats.clear(); failedDefs.clear();
      if (window.GW2_DEMO) demoProgress();
      D.status = 'ready'; D.loadedAt = Date.now();
    } catch (e) {
      if (my !== D.seq) return;
      D.status = 'error'; D.error = (e && e.message) || String(e);
    }
    enter = true;
    render();
    XP.refreshBadges();
    settleReady();
  }

  // ------------------------------------------------------------------ derived
  function info(id) {
    const def = D.defs[id]; const p = D.prog[id];
    if (!def || def.missing) return null;
    const max = maxOf(def, p);
    const done = !!(p && p.done);
    const cur = done ? max : Math.min(max, (p && p.current) || 0);
    const cat = D.cats[D.catOf[id]]; const grp = cat ? D.groupOfCat[cat.id] : null;
    return { id, def, p, max, cur, done, pct: Math.round((cur / max) * 100), state: done ? 'done' : cur > 0 ? 'partial' : 'todo', cat, grp,
      theme: themeFor(((grp && grp.n) || '') + ' ' + ((cat && cat.n) || '') + ' ' + def.name) };
  }
  const byProgress = (a, b) => (b.pct - a.pct) || ((a.max - a.cur) - (b.max - b.cur)) || a.def.name.localeCompare(b.def.name);

  function nearList() {
    return Object.keys(D.prog).map((id) => info(+id)).filter((x) => x && x.state === 'partial' && x.max > 1
      && x.grp && !SKIP_GROUPS.test(x.grp.n) && !/^(Daily|Weekly)/.test(x.cat.n)
      && !(x.def.flags || []).some((f) => SKIP_FLAGS.includes(f))).sort(byProgress);
  }

  // ------------------------------------------------------------------ rendering
  const clean = (s) => esc(String(s || '').replace(/<c=[^>]*>/g, '').replace(/<\/c>/g, '').replace(/<br\s*\/?>/g, ' '));

  function card(x) {
    const open = openCards.has(x.id);
    const pinned = prefs.pins.includes(x.id);
    const icon = x.def.icon || (x.cat && x.cat.i) || '';
    return `
      <article class="chr-card${open ? ' open' : ''}" data-id="${x.id}" data-state="${x.state}" data-theme="${x.theme}">
        <button type="button" class="chr-card-head" aria-expanded="${open}">
          ${icon ? `<img class="chr-icon" src="${esc(icon)}" alt="" loading="lazy" />` : '<span class="chr-icon chr-icon-none">◆</span>'}
          <span class="chr-card-text">
            <strong>${esc(x.def.name)}</strong>
            <span class="chr-req">${clean(x.def.requirement || x.def.description)}</span>
            <span class="chr-chips">${x.grp ? `<i>${esc(x.grp.n)}</i>` : ''}${x.cat ? `<i>${esc(x.cat.n)}</i>` : ''}</span>
          </span>
          <span class="chr-prog">
            <b>${x.done ? '✓' : x.cur.toLocaleString('en-GB')}<small>${x.done ? ' Done' : ' / ' + x.max.toLocaleString('en-GB')}</small></b>
            <span class="xp-meter"><i style="width:${x.pct}%"></i></span>
          </span>
        </button>
        <button type="button" class="chr-pin${pinned ? ' on' : ''}" aria-pressed="${pinned}" title="${pinned ? 'Unpin' : 'Pin to your list'}">${pinned ? '★' : '☆'}</button>
        ${open ? detail(x) : ''}
      </article>`;
  }

  function bitRow(bit, isDone) {
    const kind = bit.type === 'Item' ? 'items' : bit.type === 'Skin' ? 'skins' : bit.type === 'Minipet' ? 'minis' : '';
    const ref = kind && bit.id ? kind + ':' + bit.id : '';
    const name = bit.text || (ref ? bit.type + ' ' + bit.id : 'Objective');
    return `<li class="chr-bit gw-host${isDone ? ' done' : ''}">
      <span class="gw-slot${ref ? '' : ' gw-none'}" data-gw="${ref}"></span>
      <span class="chr-bit-name" ${ref ? `data-gw-text="${ref}"` : ''}>${clean(name)}</span>
      <span class="check ${isDone ? 'on' : ''}">${isDone ? '✓' : ''}</span></li>`;
  }

  function detail(x) {
    const d = x.def;
    const doneBits = new Set((x.p && x.p.bits) || []);
    const bits = (d.bits || []).map((b, i) => bitRow(b, x.done || doneBits.has(i))).join('');
    const rewards = (d.rewards || []).map((r) => {
      if (r.type === 'Item') return `<span class="chr-reward gw-host"><span class="gw-slot" data-gw="items:${r.id}"></span><span data-gw-text="items:${r.id}">Item</span>${r.count > 1 ? ` ×${r.count}` : ''}</span>`;
      if (r.type === 'Mastery') return `<span class="chr-reward">◈ Mastery point · ${esc(r.region || '')}</span>`;
      if (r.type === 'Title') return '<span class="chr-reward">❝ Title</span>';
      if (r.type === 'Coins') return `<span class="chr-reward">● ${(r.count / 10000).toLocaleString('en-GB')} gold</span>`;
      return '';
    }).join('');
    const tier = d.tiers && d.tiers.length > 1 ? `Tier ${d.tiers.filter((t) => x.cur >= t.count).length} of ${d.tiers.length}` : '';
    return `
      <div class="chr-detail">
        ${d.description ? `<p class="chr-desc">${clean(d.description)}</p>` : ''}
        ${d.requirement && d.description ? `<p class="chr-need"><strong>To do:</strong> ${clean(d.requirement)}</p>` : ''}
        ${!x.p && d.locked_text ? `<p class="chr-need"><strong>Locked:</strong> ${clean(d.locked_text)}</p>` : ''}
        ${bits ? `<ul class="chr-bits">${bits}</ul>` : ''}
        <div class="chr-foot">
          ${rewards ? `<span class="chr-rewards"><em>Rewards</em>${rewards}</span>` : ''}
          ${tier ? `<span class="chr-tier">${tier}</span>` : ''}
          <button type="button" class="xp-btn" data-open-ach="${x.id}">Only what is left →</button>
          ${bigLinks(d.name, d.name)}
        </div>
      </div>`;
  }

  const grid = (list) => `<div class="chr-grid">${list.map(card).join('')}</div>`;
  const empty = (title, body) => `<div class="chr-empty"><h2>${title}</h2><p>${body}</p></div>`;

  function sectionFor(cat) {
    const all = cat.a.map(info).filter(Boolean);
    if (!all.length) return '';
    const partial = all.filter((x) => x.state === 'partial').sort(byProgress);
    const todo = all.filter((x) => x.state === 'todo').sort((a, b) => a.def.name.localeCompare(b.def.name));
    const done = all.filter((x) => x.state === 'done');
    const showTodo = expanded['t' + cat.id], showDone = expanded['d' + cat.id];
    return `
      <details class="chr-section" open>
        <summary class="chr-section-title">${cat.i ? `<img src="${esc(cat.i)}" alt="" />` : ''}<span>${esc(cat.n)}</span>
          <small>${partial.length} underway · ${done.length} of ${all.length} complete</small><span class="chr-chev" aria-hidden="true">▾</span></summary>
        <div class="chr-section-body">
        ${partial.length ? grid(partial) : '<p class="chr-quiet">Nothing underway here yet.</p>'}
        <div class="chr-toggles">
          ${todo.length ? `<button type="button" class="xp-btn" data-toggle="t${cat.id}">${showTodo ? 'Hide' : 'Show'} ${todo.length} not started</button>` : ''}
          ${done.length ? `<button type="button" class="xp-btn" data-toggle="d${cat.id}">${showDone ? 'Hide' : 'Show'} ${done.length} complete</button>` : ''}
        </div>
        ${showTodo ? grid(todo) : ''}${showDone ? grid(done) : ''}
        </div>
      </details>`;
  }

  function armory() {
    if (D.armoryNote) return `<section class="chr-section"><p class="chr-quiet">${esc(D.armoryNote)}</p>${D.armoryRetry ? '<div class="chr-toggles"><button type="button" class="xp-btn" data-retry>Try again</button></div>' : ''}</section>`;
    if (!D.allLegendary.length && !D.owned.length) return '';
    const ownedIds = new Set(D.owned.map((o) => o.id));
    const slot = (id, count, dim) => `<li class="chr-leg gw-host${dim ? ' dim' : ''}"><span class="gw-slot" data-gw="items:${id}"></span><span class="chr-leg-name" data-gw-text="items:${id}">Legendary</span>${count > 1 ? `<b>×${count}</b>` : ''}</li>`;
    const missing = D.allLegendary.filter((id) => !ownedIds.has(id));
    const show = expanded.armory;
    return `
      <section class="chr-section chr-armory">
        <h2 class="chr-section-title"><span>Your armory</span><small>${D.owned.length} of ${D.allLegendary.length || '?'} legendaries bound to your account</small></h2>
        ${D.owned.length ? `<ul class="chr-legs">${D.owned.map((o) => slot(o.id, o.count, false)).join('')}</ul>` : '<p class="chr-quiet">No legendaries in the armory yet. The first one is the hardest.</p>'}
        ${missing.length ? `<div class="chr-toggles"><button type="button" class="xp-btn" data-toggle="armory">${show ? 'Hide' : 'Show'} the ${missing.length} still to earn</button></div>` : ''}
        ${show ? `<ul class="chr-legs">${missing.map((id) => slot(id, 1, true)).join('')}</ul>` : ''}
      </section>`;
  }

  // ------------------------------------------------------------------ legendaries: every item in the armory
  const GROUPS = [['weapon', 'Weapons'], ['armor', 'Armour'], ['trinket', 'Trinkets'], ['back', 'Back items'], ['upgrade', 'Runes, sigils & relics']];
  const TYPE_GROUP = { Weapon: 'weapon', Armor: 'armor', Trinket: 'trinket', Back: 'back', UpgradeComponent: 'upgrade', Relic: 'upgrade' };
  const NICE = { LongBow: 'Longbow', ShortBow: 'Short bow', Harpoon: 'Spear', Speargun: 'Harpoon gun', HelmAquatic: 'Aquabreather', Coat: 'Chest', Helm: 'Helm' };
  // Armour comes as one item per piece and weight; these names fold the pieces into one set each (longest first).
  const ARMOR_SETS = ["Sublime Mistforged Triumphant Hero's", "Mistforged Triumphant Hero's", "Triumphant Hero's", "Mistforged Glorious Hero's", "Glorious Hero's", 'Ardent Glorious', 'Perfected Envoy', 'Obsidian'];
  const REALM_OF = { Vision: 'vision', Aurora: 'aurora' };
  // Collections whose names do not contain the legendary's own name. [legendary, achievement name, why, counts as its journey]
  const ALIASES = [
    [/^Aurora$/, /^(Lake Doric|Siren's Landing|Bitterfrost Frontier|Bloodstone Fen|Ember Bay|Draconis Mons) Master$/, 'Map collection for Aurora', true],
    [/^Vision$/, /^Visions of /, 'Map collection for Vision', true],
    [/^Perfected Envoy$/, /^Envoy Armor /, 'Envoy armor journey', true],
    [/^Obsidian$/, /^(Astral |A Legendary Path|Tier 2 Legendary Armor)/, 'Obsidian armor journey', true],
    [/^Legendary Rune$/, /Legendary Rune/, 'Rune achievement', false],
    [/^Legendary Sigil$/, /Legendary Sigil/, 'Sigil achievement', false],
    [/^Legendary Relic$/, /Legendary Relic/, 'Relic achievement', false],
  ];
  const MAP_ART = [
    [/Jahai|A Star to Guide Us/i, 'art/jahai-bluffs.jpg'], [/Istan|Daybreak/i, 'art/istan.jpg'], [/Kourna|A Bug in the System/i, 'art/kourna.jpg'],
    [/Sandswept|Long Live the Lich/i, 'art/sandswept-isles.jpg'], [/Thunderhead|All or Nothing/i, 'art/thunderhead-peaks.jpg'], [/Dragonfall|War Eternal/i, 'art/dragonfall.jpg'],
    [/Bitterfrost|A Crack in the Ice/i, 'art/bitterfrost-frontier.jpg'], [/Bloodstone Fen|Out of the Shadows/i, 'art/bloodstone-fen.jpg'], [/Draconis|Flashpoint/i, 'art/draconis-mons.jpg'],
    [/Ember Bay|Rising Flames/i, 'art/ember-bay.jpg'], [/Lake Doric|Head of the Snake/i, 'art/lake-doric.jpg'], [/Siren's Landing|One Path Ends/i, 'art/sirens-landing.jpg'],
  ];
  const guideUrl = (q) => 'https://www.google.com/search?q=' + encodeURIComponent('Guild Wars 2 ' + q + ' guide');
  const norm = (s) => String(s || '').toLowerCase().replace(/[\u2019']s\b/g, '').replace(/\s+/g, ' ').trim();
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const num = (n) => Number(n || 0).toLocaleString('en-GB');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));

  async function loadLegItems(ids) {
    const cached = store.get(LEGI_KEY, null);
    const map = (cached && cached.m) || {};
    const need = ids.filter((id) => !map[id]);
    let changed = false, failed = false;
    for (let i = 0; i < need.length; i += 200) {
      try {
        const data = await getJson(`${API}/items?ids=${need.slice(i, i + 200).join(',')}`);
        if (Array.isArray(data)) data.forEach((it) => {
          if (!it || it.id == null) return;
          const dt = it.details || {};
          map[it.id] = { id: it.id, n: it.name, i: it.icon, t: it.type, s: dt.type || '', w: dt.weight_class || '' };
          changed = true;
        });
        else failed = true;
      } catch (e) { failed = true; /* the page says plainly when the list is short */ }
    }
    if (changed) store.set(LEGI_KEY, { t: Date.now(), m: map });
    return { map, failed };
  }

  function buildEntities() {
    const ownedCount = {};
    D.owned.forEach((o) => { ownedCount[o.id] = o.count || 1; });
    const by = {};
    [...new Set(D.allLegendary.concat(D.owned.map((o) => o.id)))].forEach((id) => {
      const it = D.legItems[id];
      const g = it && TYPE_GROUP[it.t];
      if (!g || /Unlocked!$/.test(it.n)) return; // the armory's own tutorial trinket is not a legendary to make
      let key = 'i' + id, name = it.n, title = it.n, set = false;
      if (g === 'armor') {
        const pre = ARMOR_SETS.find((p) => it.n.startsWith(p + ' '));
        name = pre || it.n; title = pre ? pre + ' armour' : it.n; key = 's-' + slug(name); set = true;
      }
      const e = by[key] || (by[key] = { key, name, title, group: g, set, ids: [], sub: it.s });
      e.ids.push(id);
    });
    const order = GROUPS.map((x) => x[0]);
    const W = { Light: 0, Medium: 1, Heavy: 2 };
    D.ents = Object.values(by).map((e) => {
      if (e.set) e.ids.sort((a, b) => ((W[D.legItems[a].w] || 0) - (W[D.legItems[b].w] || 0)) || D.legItems[a].n.localeCompare(D.legItems[b].n));
      e.icon = e.ids[0];
      e.total = e.ids.length;
      e.ownedN = e.ids.filter((id) => ownedCount[id]).length;
      e.count = e.ids.reduce((n, id) => n + (ownedCount[id] || 0), 0);
      const sameName = e.ids.every((id) => D.legItems[id].n === e.name);
      e.kind = e.group === 'armor' ? (sameName ? (NICE[e.sub] || e.sub) + ' · light, medium and heavy' : 'Armour set · ' + e.total + ' pieces')
        : e.group === 'back' ? 'Back item' : e.group === 'upgrade' ? (e.sub === 'Default' || !e.sub ? 'Relic' : e.sub) : (NICE[e.sub] || e.sub || 'Legendary');
      e.realm = e.group === 'trinket' ? REALM_OF[e.name] || '' : '';
      e.search = (e.title + ' ' + e.kind + ' ' + GROUPS[order.indexOf(e.group)][1]).toLowerCase();
      return e;
    }).sort((a, b) => (order.indexOf(a.group) - order.indexOf(b.group)) || (a.group === 'weapon' ? a.kind.localeCompare(b.kind) : 0) || a.title.localeCompare(b.title));
    D.entBy = {};
    D.ents.forEach((e) => { D.entBy[e.key] = e; });
    D.entAch = {};
  }

  // Which achievements belong to a legendary. Only what can be shown to match is listed; nothing is guessed.
  function entAchs(ent) {
    if (D.entAch[ent.key]) return D.entAch[ent.key];
    const N = norm(ent.name);
    const out = new Map();
    const add = (id, why, core) => { if (!out.has(id)) out.set(id, { id, why, core }); };
    const recipe = (window.GW2_LEG_RECIPES || {})[ent.icon] || [];
    const precursors = new Set(ent.set ? [] : recipe.map((r) => r[0]).filter(Boolean));
    const mine = new Set(ent.ids);
    legendCats().forEach((c) => {
      const ownCat = /:/.test(c.n) && norm(c.n.split(':').pop()) === N;
      c.a.forEach((id) => {
        const d = D.defs[id];
        if (!d || d.missing) return;
        if (ownCat) return add(id, 'Listed under “' + c.n + '”', true);
        const al = ALIASES.find((a) => a[0].test(ent.name) && a[1].test(d.name));
        if (al) return add(id, al[2], al[3]);
        const owner = d.name.match(/^Legendary [^:]+:\s*(.+)$/);
        if (owner) {
          const hit = owner[1].split(/,\s*/).map(norm).some((t) => t === N || N.startsWith(t + ' ') || t.startsWith(N + ' ') || N.endsWith(' ' + t));
          if (hit) add(id, 'Crafting or binding it', false);
          return;
        }
        const j = d.name.match(/^(.+?)(?: [IVX]+)?:/);
        if (j && norm(j[1]) === N) return add(id, 'Its collection', true);
        const rewardIds = (d.rewards || []).filter((r) => r.type === 'Item').map((r) => r.id);
        if (rewardIds.some((r) => mine.has(r) || precursors.has(r))) return add(id, 'Rewards a part of its recipe', true);
        if ((d.bits || []).some((b) => b.type === 'Item' && mine.has(b.id))) add(id, 'Needs this legendary', false);
      });
    });
    if (/^Aurene's /.test(ent.name)) {
      const facets = legendCats().find((c) => /Facets of Aurene/i.test(c.n));
      if (facets) facets.a.forEach((id) => { if (D.defs[id] && !D.defs[id].missing) add(id, 'Variant skins for every Aurene weapon', false); });
    }
    return (D.entAch[ent.key] = [...out.values()]);
  }

  function entStat(ent) {
    const list = entAchs(ent).map((m) => ({ m, x: info(m.id) })).filter((r) => r.x);
    const core = list.filter((r) => r.m.core);
    const cur = core.reduce((n, r) => n + r.x.cur, 0), max = core.reduce((n, r) => n + r.x.max, 0);
    const undone = core.filter((r) => !r.x.done).length;
    const started = core.some((r) => r.x.cur > 0);
    const auto = started && (ent.ownedN === 0 || (ent.set && ent.ownedN < ent.total && undone > 0));
    return { list, core, pct: max ? Math.round((cur / max) * 100) : 0, undone, started, auto };
  }
  const isWish = (e) => prefs.wish.includes(e.key);
  const isWorking = (e) => prefs.work.includes(e.key) || (!prefs.hide.includes(e.key) && entStat(e).auto);
  const ownedLabel = (e) => (e.set ? (e.ownedN ? `${e.ownedN} of ${e.total} pieces owned` : '') : e.ownedN ? (e.count > 1 ? `Owned ×${e.count}` : 'Owned') : '');

  function legActs(e, labelled) {
    const w = isWish(e), k = isWorking(e);
    return `<span class="lg-acts${labelled ? ' labelled' : ''}">
      <button type="button" class="lg-act lg-star${w ? ' on' : ''}" data-star="${esc(e.key)}" aria-pressed="${w}" title="${w ? 'Remove from Someday' : 'Add to your Someday list'}">${w ? '★' : '☆'}${labelled ? `<span>${w ? 'On your Someday list' : 'Add to Someday'}</span>` : ''}</button>
      <button type="button" class="lg-act lg-work${k ? ' on' : ''}" data-work="${esc(e.key)}" aria-pressed="${k}" title="${k ? 'Stop showing under Working on' : 'I am working on this'}">⚑${labelled ? `<span>${k ? 'Working on this' : 'I’m working on this'}</span>` : ''}</button>
    </span>`;
  }

  function legCard(e, big) {
    const st = entStat(e);
    const own = ownedLabel(e);
    const prog = !big ? '' : st.core.length
      ? `<span class="lg-prog"><span class="xp-meter"><i style="width:${st.pct}%"></i></span><em><b>${st.pct}%</b> ${st.undone ? '· ' + plural(st.undone, 'collection') + ' still to finish' : '· collections complete' + (e.ownedN ? '' : ', ready to craft')}</em></span>`
      : '<span class="lg-prog"><em>No collection in the game data. Open it for the recipe and guides.</em></span>';
    return `<article class="lg-card gw-host${big ? ' big' : ''}${e.ownedN ? ' owned' : ''}" data-ent="${esc(e.key)}" data-name="${esc(e.search)}">
      <button type="button" class="lg-open" data-open-ent="${esc(e.key)}"${big && e.realm ? ` data-realm="${e.realm}"` : ''}>
        <span class="gw-slot lg-ico" data-gw="items:${e.icon}"></span>
        <span class="lg-card-text"><strong>${esc(e.title)}</strong><small>${esc(e.kind)}${own ? ` · <b class="lg-own">✓ ${esc(own)}</b>` : ''}</small>${prog}
          ${big && e.realm ? `<span class="lg-jump">Opens the full ${esc(e.title)} tracker →</span>` : ''}</span>
      </button>${legActs(e)}
    </article>`;
  }

  function legendHome() {
    const failNote = D.armoryNote ? `<div class="chr-toggles chr-failnote"><p class="chr-quiet">${esc(D.armoryNote)}</p>${D.armoryRetry ? '<button type="button" class="xp-btn" data-retry>Try again</button>' : ''}</div>` : '';
    if (!D.ents.length) {
      return failNote + `<div class="chr-toggles chr-failnote"><p class="chr-quiet">The list of legendaries could not be loaded from the game right now.</p><button type="button" class="xp-btn" data-retry>Try again</button></div>`
        + legendCats().map(sectionFor).join('');
    }
    const working = D.ents.filter(isWorking).sort((a, b) => (prefs.work.includes(b.key) - prefs.work.includes(a.key)) || (!!b.realm - !!a.realm) || (entStat(b).pct - entStat(a).pct) || a.title.localeCompare(b.title));
    const shownWork = working.slice(0, workLimit);
    const wish = D.ents.filter((e) => isWish(e));
    const owned = D.ents.filter((e) => e.ownedN > 0);
    const types = [['all', 'All']].concat(GROUPS);
    const pool = D.ents.filter((e) => (legType === 'all' || e.group === legType) && !(legHideOwned && e.ownedN > 0));
    const groups = GROUPS.map(([g, label]) => {
      const list = pool.filter((e) => e.group === g);
      return list.length ? `<div class="lg-group"><h3 class="lg-group-title">${label}<small>${list.length}</small></h3><div class="lg-tiles">${list.map((e) => legCard(e, false)).join('')}</div></div>` : '';
    }).join('');
    const showCats = expanded.legcats;
    return `
      <details class="chr-section" data-sec="work" open>
        <summary class="chr-section-title"><span>Working on</span><small>found from your progress, plus anything you flag with ⚑</small><span class="chr-chev" aria-hidden="true">▾</span></summary>
        <div class="chr-section-body">
        ${shownWork.length ? `<div class="lg-cards">${shownWork.map((e) => legCard(e, true)).join('')}</div>` : '<p class="chr-quiet">Nothing underway yet. Flag any legendary below with ⚑ and it stays here.</p>'}
        ${working.length > shownWork.length ? `<div class="chr-toggles"><button type="button" class="xp-btn" data-workmore>Show ${working.length - shownWork.length} more</button></div>` : ''}
        </div>
      </details>
      <details class="chr-section" data-sec="wish" open>
        <summary class="chr-section-title"><span>Someday</span><small>your wishlist · tap ☆ on any legendary</small><span class="chr-chev" aria-hidden="true">▾</span></summary>
        <div class="chr-section-body">
        ${wish.length ? `<div class="lg-cards">${wish.map((e) => legCard(e, true)).join('')}</div>` : '<p class="chr-quiet">Nothing here yet. Star the ones you would like to make one day, such as Orrax Manifested.</p>'}
        </div>
      </details>
      <details class="chr-section" data-sec="owned" open>
        <summary class="chr-section-title"><span>Owned</span><small>${D.armoryNote ? 'not available' : `${D.owned.length} of ${D.allLegendary.length || '?'} armory items bound to your account`}</small><span class="chr-chev" aria-hidden="true">▾</span></summary>
        <div class="chr-section-body">
        ${failNote || (owned.length ? `<div class="lg-tiles">${owned.map((e) => legCard(e, false)).join('')}</div>` : '<p class="chr-quiet">No legendaries in the armory yet. The first one is the hardest.</p>')}
        </div>
      </details>
      <details class="chr-section lg-all" data-sec="all" open>
        <summary class="chr-section-title"><span>All legendaries</span><small>${D.ents.length} ${D.legNote ? 'shown' : 'in the game'} · open one for its collections, recipe and guides</small><span class="chr-chev" aria-hidden="true">▾</span></summary>
        <div class="chr-section-body">
        <div class="lg-searchrow">
          <label class="lg-findbox small"><span aria-hidden="true">⌕</span><input type="search" id="lgSearch" class="lg-input" placeholder="Search legendaries" value="${esc(legQ)}" autocomplete="off" aria-label="Search legendaries" /></label>
          <div class="chr-chiprow">${types.map(([k, label]) => `<button type="button" class="chr-chip${k === legType ? ' on' : ''}" data-legtype="${k}">${label}</button>`).join('')}
            <button type="button" class="chr-chip${legHideOwned ? ' on' : ''}" data-hideowned aria-pressed="${legHideOwned}">${legHideOwned ? 'Show owned' : 'Hide owned'}</button></div>
        </div>
        ${D.legNote ? `<div class="chr-toggles chr-failnote"><p class="chr-quiet">${esc(D.legNote)}</p><button type="button" class="xp-btn" data-retry>Try again</button></div>` : ''}
        ${groups || '<p class="chr-quiet">Nothing matches.</p>'}
        <p class="chr-quiet lg-nomatch" hidden>No legendary matches that search.</p>
        </div>
      </details>
      <details class="chr-section" data-sec="cats" open>
        <summary class="chr-section-title"><span>Every legendary collection</span><small>the game's own categories</small><span class="chr-chev" aria-hidden="true">▾</span></summary>
        <div class="chr-section-body">
        <div class="chr-toggles"><button type="button" class="xp-btn" data-toggle="legcats">${showCats ? 'Hide' : 'Show'} the collections by category</button></div>
        </div>
      </details>
      ${showCats ? legendCats().map(sectionFor).join('') : ''}`;
  }

  function applyLegFilter() {
    const q = legQ.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const all = $('.lg-all', root);
    if (!all) return;
    let any = false;
    $$('.lg-group', all).forEach((g) => {
      let n = 0;
      $$('.lg-card', g).forEach((c) => { const ok = q.every((t) => c.dataset.name.includes(t)); c.hidden = !ok; if (ok) n++; });
      g.hidden = !n; if (n) any = true;
    });
    const none = $('.lg-nomatch', all); if (none) none.hidden = any || !q.length;
  }

  const linkSet = (wikiQ, searchQ) => `<a class="lg-link" data-l="w" href="${esc(XP.wikiUrl(wikiQ))}" target="_blank" rel="noreferrer">Wiki ↗</a><a class="lg-link" data-l="g" href="${esc(guideUrl(searchQ))}" target="_blank" rel="noreferrer">Guide ↗</a><a class="lg-link" data-l="v" href="${esc(XP.videoUrl(searchQ))}" target="_blank" rel="noreferrer">Videos ↗</a>`;
  const bigLinks = (wikiQ, searchQ) => `<a class="xp-btn" href="${esc(XP.wikiUrl(wikiQ))}" target="_blank" rel="noreferrer">Wiki ↗</a><a class="xp-btn" href="${esc(guideUrl(searchQ))}" target="_blank" rel="noreferrer">Guide ↗</a><a class="xp-btn" href="${esc(XP.videoUrl(searchQ))}" target="_blank" rel="noreferrer">Videos ↗</a>`;

  function legendPage(key) {
    const back = '<div class="lg-pagebar"><button type="button" class="xp-btn lg-back" data-back>← All legendaries</button></div>';
    const e = D.entBy[key];
    if (!e) {
      if (D.legNote || !D.ents.length) return back + empty('Could not load this legendary', 'The list of legendaries did not arrive from the game.') + '<div class="chr-center"><button type="button" class="xp-btn primary" data-retry>Try again</button></div>';
      return back + empty('Legendary not found', 'The game does not list this one in the armory.');
    }
    const st = entStat(e);
    const own = ownedLabel(e);
    const wikiName = e.set ? e.name + ' armor' : e.name;
    const W = { Light: 'Light', Medium: 'Medium', Heavy: 'Heavy' };
    const ownedIds = new Set(D.owned.map((o) => o.id));
    const pieces = !e.set ? '' : `
      <section class="chr-section"><h2 class="chr-section-title"><span>Pieces</span><small>${e.ownedN} of ${e.total} in your armory</small></h2>
        ${['Light', 'Medium', 'Heavy'].map((w) => {
    const ids = e.ids.filter((id) => D.legItems[id].w === w);
    return ids.length ? `<h3 class="lg-group-title">${W[w]}<small>${ids.filter((id) => ownedIds.has(id)).length} of ${ids.length}</small></h3><ul class="chr-legs">${ids.map((id) => `<li class="chr-leg gw-host${ownedIds.has(id) ? '' : ' dim'}"><span class="gw-slot" data-gw="items:${id}"></span><span class="chr-leg-name">${esc(D.legItems[id].n)}</span>${ownedIds.has(id) ? '<b>✓</b>' : ''}</li>`).join('')}</ul>` : '';
  }).join('')}
      </section>`;
    const needHtml = needSection(e);
    const open = st.list.filter((r) => !r.x.done && r.m.core).sort((a, b) => a.x.def.name.localeCompare(b.x.def.name)); // I, II, III… in the order they are done
    const other = st.list.filter((r) => !r.x.done && !r.m.core).sort((a, b) => byProgress(a.x, b.x));
    const done = st.list.filter((r) => r.x.done);
    const showDone = expanded['ed' + e.key], showOther = expanded['eo' + e.key];
    const matched = st.list.length ? `
      <section class="chr-section"><h2 class="chr-section-title"><span>Its collections</span><small>${st.list.length} matched in the game data · ${done.length} complete</small></h2>
        ${open.length ? open.map((r) => achPanel(r.x, r.m.why)).join('') : `<p class="chr-quiet">${st.core.length ? 'Every collection for this legendary is complete.' : 'No collection of its own was found, only the achievements below.'}</p>`}
        <div class="chr-toggles">
          ${other.length ? `<button type="button" class="xp-btn" data-toggle="eo${esc(e.key)}">${showOther ? 'Hide' : 'Show'} ${other.length} related ${other.length === 1 ? 'achievement' : 'achievements'}</button>` : ''}
          ${done.length ? `<button type="button" class="xp-btn" data-toggle="ed${esc(e.key)}">${showDone ? 'Hide' : 'Show'} ${done.length} complete</button>` : ''}
        </div>
        ${showOther ? grid(other.map((r) => r.x)) : ''}${showDone ? grid(done.map((r) => r.x)) : ''}
      </section>` : `
      <section class="chr-section"><h2 class="chr-section-title"><span>Its collections</span><small>none found</small></h2>
        <p class="chr-quiet">The game data has no collection or achievement that could be matched to ${esc(e.title)}. It may simply be crafted from its recipe.</p>
        <div class="chr-toggles"><button type="button" class="xp-btn" data-findq="${esc(e.name)}">Search all achievements for “${esc(e.name)}”</button></div>
      </section>`;
    return `${back}
      <section class="lg-hero gw-host" data-ent="${esc(e.key)}" data-sec="hero">
        <span class="gw-slot lg-hero-ico" data-gw="items:${e.icon}"></span>
        <div class="lg-hero-text">
          <p class="xp-kicker">Legendary · ${esc(e.kind)}</p>
          <h1 class="lg-hero-title">${esc(e.title)}</h1>
          <div class="lg-hero-chips"><span class="lg-chip${e.ownedN ? ' yes' : ''}">${e.ownedN ? '✓ ' + esc(own || 'Owned') : 'Not in your armory yet'}</span>${st.core.length ? `<span class="lg-chip">${st.pct}% of its collections</span>` : ''}${isWish(e) ? '<span class="lg-chip">★ Someday</span>' : ''}</div>
          <p class="lg-hero-desc" data-lg-desc="items:${e.icon}"></p>
          <div class="lg-hero-acts">
            ${e.realm ? `<button type="button" class="xp-btn primary" data-realm-go="${e.realm}">Open the full ${esc(e.title)} tracker →</button>` : ''}
            ${legActs(e, true)}${bigLinks(wikiName, e.set ? e.name + ' legendary armor' : e.name + ' legendary')}
          </div>
        </div>
      </section>
      ${needHtml}${matched}${pieces}`;
  }

  // ------------------------------------------------------------------ what you need: the whole recipe tree against what the account holds
  // Tree data: legendary-recipes.js (window.GW2_LEG_TREES), built from the wiki and the game API. Nothing here is guessed:
  // a part whose recipe could not be confirmed is shown as "not confirmed", and things earned in game never get a made-up count.
  const T = window.GW2_LEG_TREES || { items: {}, legs: [] };
  const VEND = window.GW2_VENDORS || { items: {}, npcs: {} };
  const SOURCES = [['materials', 'material storage'], ['bank', 'bank'], ['inventory', 'shared inventory slots'], ['wallet', 'wallet']];
  const INV = { status: 'idle', owned: null, failed: [], scope: false, key: null, at: 0, seq: 0 };
  const ltOpen = {};   // rows opened or closed by hand, by path
  let ltAll = '';      // 'open' / 'close' after one of the two big buttons
  let ltFor = '';      // the legendary those two belong to
  const coinText = (v) => { const g = Math.floor(v / 10000), sv = Math.floor((v % 10000) / 100), c = v % 100; return [g ? num(g) + 'g' : '', sv ? sv + 's' : '', c ? c + 'c' : ''].filter(Boolean).join(' ') || '0'; };
  const amt = (n, v) => (n.k === 'cur' && n.x === 1 ? coinText(v) : num(v));
  const wikiPage = (title) => 'https://wiki.guildwars2.com/wiki/' + encodeURIComponent(String(title).replace(/ /g, '_'));
  const leafMemo = {};
  const leafCount = (key) => {
    if (leafMemo[key] != null) return leafMemo[key];
    const n = T.items[key];
    return (leafMemo[key] = n && n.c && n.c.length ? n.c.reduce((t, c) => t + leafCount(c[0]), 0) : 1);
  };

  function aggregateOwned(got) {
    if (window.GW2Materials && window.GW2Materials.aggregate) return window.GW2Materials.aggregate(got.materials, got.inventory, got.bank, got.wallet);
    const owned = {};
    const add = (k, q) => { const v = Number(q) || 0; if (v > 0) owned[k] = (owned[k] || 0) + v; };
    [got.materials, got.inventory, got.bank].forEach((list) => (list || []).forEach((s) => { if (s && s.id != null) add(s.id, s.count || 1); }));
    (got.wallet || []).forEach((w) => { if (w && w.id != null) add('cur:' + w.id, w.value); });
    return owned;
  }

  async function loadInv() {
    const key = D.key;
    if (!key) return;
    const my = ++INV.seq;
    if (INV.key !== key) INV.owned = null;
    INV.key = key; INV.status = 'loading';
    const q = '?access_token=' + encodeURIComponent(key);
    const res = await Promise.allSettled(SOURCES.map((s) => getJson(`${API}/account/${s[0]}${q}`)));
    if (my !== INV.seq) return;
    const got = {}; const failed = []; let scope = false;
    res.forEach((r, i) => {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) { got[SOURCES[i][0]] = r.value; return; }
      failed.push(SOURCES[i][1]);
      const msg = r.status === 'rejected' ? String((r.reason && r.reason.message) || '') : String((r.value && r.value.text) || '');
      if (/requires scope|permission/i.test(msg)) scope = true;
    });
    INV.failed = failed; INV.scope = scope;
    if (failed.length === SOURCES.length) { INV.status = 'error'; INV.owned = null; } else { INV.status = 'ready'; INV.owned = aggregateOwned(got); }
    INV.at = Date.now();
    if (XP.state.realm === 'chronicle' && view === 'legend' && sub && D.status === 'ready') render();
  }
  // Called after a legendary's page is drawn. A failed read is not retried by itself (that would loop); the page has a button.
  function ensureInv() {
    if (!D.key || INV.status === 'loading' && INV.key === D.key) return;
    if (INV.key !== D.key || INV.status === 'idle' || (INV.status === 'ready' && Date.now() - INV.at > 5 * 60e3)) loadInv();
  }

  // Hand what the account holds down the tree, once: a finished gift covers everything under it,
  // and a material that several gifts need is only counted against one of them.
  function treeCalc(rootKey) {
    const known = INV.status === 'ready' && !!INV.owned;
    const pool = Object.assign(Object.create(null), known ? INV.owned : {});
    const short = new Map();
    const walk = (key, need, path, isRoot) => {
      const n = T.items[key];
      const pk = n.k === 'cur' ? 'cur:' + n.x : n.i || null;
      const have = !isRoot && pk != null ? Math.max(0, Math.min(need, pool[pk] || 0)) : 0;
      if (have) pool[pk] -= have;
      const rem = need - have;
      const r = { key, n, need, have, rem, path, kids: [], L: leafCount(key), S: 0, ok: 0 };
      if (n.c && n.c.length) {
        if (rem > 0) {
          const times = Math.ceil(rem / (n.q || 1));
          r.kids = n.c.map((c, i) => walk(c[0], times * c[1], path + '/' + i + '.' + c[0], false));
          const h = need ? have / need : 1;
          r.S = h * r.L + (1 - h) * r.kids.reduce((t, k) => t + k.S, 0);
          r.ok = r.kids.reduce((t, k) => t + k.ok, 0);
        } else { r.S = r.L; r.ok = r.L; }
      } else {
        r.S = need ? have / need : 1;
        r.ok = r.S >= 1 ? 1 : 0;
        if (r.S < 1) {
          const sh = short.get(key) || { key, n, need: 0, have: 0 };
          sh.need += need; sh.have += have; short.set(key, sh);
        }
      }
      r.pct = r.L ? Math.min(100, Math.floor((r.S / r.L) * 100 + 1e-9)) : 0;
      return r;
    };
    const top = walk(rootKey, 1, rootKey, true);
    const unknown = [];
    const seen = new Set();
    (function find(key) { if (seen.has(key)) return; seen.add(key); const n = T.items[key]; if (!n) return; if (n.k === 'unknown') unknown.push(n.n); (n.c || []).forEach((c) => find(c[0])); })(rootKey);
    return { top, known, short: [...short.values()], unknown };
  }

  function ltHow(n) {
    const many = n.q > 1 ? ` · makes ${num(n.q)} at a time` : '';
    if (n.k === 'forge') return 'Mystic Forge' + many;
    if (n.k === 'craft') return 'Crafted' + (n.d && n.d.length ? ' · ' + (n.d.length > 3 ? 'any of ' + n.d.length + ' crafts' : n.d.join(' / ')) + (n.r ? ' ' + n.r : '') : '') + many;
    if (n.k === 'buy') return 'Bought from a vendor' + (n.q > 1 ? ` · sold ${num(n.q)} at a time` : '');
    if (n.k === 'earn') return 'Earned in game';
    if (n.k === 'raw') return 'Material · can be bought on the Trading Post';
    if (n.k === 'cur') return 'Wallet currency';
    return 'Recipe not confirmed';
  }
  const achDone = (n) => (n.a || []).find((a) => D.prog[a[0]] && D.prog[a[0]].done);
  const ltSlot = (n) => `<span class="gw-slot${n.k === 'cur' || n.i ? '' : ' gw-none'}" data-gw="${n.k === 'cur' ? 'currencies:' + n.x : n.i ? 'items:' + n.i : ''}"></span>`;
  const ltLink = (n) => `<a class="xp-mat-link lt-name" href="${esc(n.w ? wikiPage(n.w) : XP.wikiUrl(n.n))}" target="_blank" rel="noreferrer" title="Open ${esc(n.n)} on the wiki">${esc(n.n)}</a>`;

  // Same markup as the Vision materials page (experience.js), so the same styles and hover cards apply.
  function ltVendors(n, rem) {
    const title = VEND.items[n.n] ? n.n : n.w && VEND.items[n.w] ? n.w : '';
    let offers = title ? VEND.items[title] : (n.o || []).map((o) => ({ v: o[0], q: o[1], c: o[2] }));
    // Vendors the wiki files under "historical" no longer sell this, so they are left out rather than sending anyone to them.
    offers = offers.filter((o) => o && o.v && !/historical/i.test(o.v));
    if (!offers.length) return '';
    const seen = new Set();
    offers = offers.filter((o) => { const k = o.v + '|' + JSON.stringify(o.c); if (seen.has(k)) return false; seen.add(k); return true; });
    const rank = (o) => ((o.c || []).length === 1 && o.c[0][1] === 'Coin' ? 0 : 2) + ((VEND.npcs[o.v] || {}).img ? 0 : 1);
    offers = offers.slice().sort((a, b) => rank(a) - rank(b));
    const cost = (o, times) => (o.c || []).map((c) => (c[1] === 'Coin' ? coinText(c[0] * (times || 1)) : c[1] === 'Gold' ? coinText(c[0] * 10000 * (times || 1)) : num(c[0] * (times || 1)) + ' ' + c[1])).join(' + ') || 'see the wiki';
    const chip = (o) => {
      const v = VEND.npcs[o.v] || null;
      const times = rem ? Math.ceil(rem / (o.q || 1)) : 0;
      const wp = v && v.wp && v.wp.c ? String(v.wp.c).replace(/^\[&/, '').replace(/\]$/, '') : '';
      const where = v ? (v.loc || []).join(', ') : '';
      return `<div class="xp-vendor"${v ? ` data-wiki="${esc(o.v)}"` : ''}>
          ${v && v.img ? `<img src="${esc(v.img)}" alt="" loading="lazy" />` : '<i></i>'}
          <span><b>${esc(o.v)}</b><small>${esc(where || (v ? 'location not listed' : 'where they stand is on the wiki'))}</small></span>
          <em>${esc(cost(o))}${o.q > 1 ? ' for ' + o.q : ' each'}${times > 1 ? `<small>${esc(cost(o, times))} for the ${num(rem)} you still need</small>` : ''}</em>
          <span class="xp-vendor-go">
            ${wp ? `<button type="button" class="wp-copy xp-wp" data-code="${esc(wp)}" title="Click to copy, then paste into game chat"><span class="xp-wp-ico">⌖</span> ${esc(v.wp.n)}</button>` : '<span class="xp-vendor-nowp">no waypoint on file</span>'}
            <a href="${esc(wikiPage((v && v.title) || o.v))}" target="_blank" rel="noreferrer">who ↗</a>
          </span>
        </div>`;
    };
    const total = title ? offers.length : Math.max(n.v || 0, offers.length);
    const first = offers.slice(0, 24), rest = offers.slice(24);
    return `<details class="xp-buy-drop lt-buy">
        <summary><span class="xp-buy-caret">▸</span><b>Where to buy</b><span class="xp-buy-count">${total} vendor${total === 1 ? '' : 's'}</span><span class="xp-buy-first">${esc(offers[0].v)}${total > 1 ? ' and ' + (total - 1) + ' more' : ''}</span></summary>
        <div class="xp-buy">
          ${first.map(chip).join('')}
          ${rest.length ? `<details class="xp-buy-all"><summary>Show the other ${rest.length} vendors</summary><div class="xp-buy-rest">${rest.map(chip).join('')}</div></details>` : ''}
          ${!title && total > offers.length ? `<a class="xp-buy-more" href="${esc(n.w ? wikiPage(n.w) : XP.wikiUrl(n.n))}" target="_blank" rel="noreferrer">All ${total} offers are on the wiki ↗</a>` : ''}
        </div>
      </details>`;
  }

  function ltRow(r, depth, known, order) {
    const n = r.n;
    const inner = r.kids.length > 0;
    const hasRecipe = !!(n.c && n.c.length);
    const done = r.rem <= 0;
    const st = !known ? '' : done || r.pct >= 100 ? 'ok' : r.S > 0 ? 'part' : 'none';
    let text;
    const ach = !done && n.k === 'earn' && r.need === 1 ? achDone(n) : null;
    if (!known) text = `Need <b>${amt(n, r.need)}</b>`;
    else if (hasRecipe) {
      text = done ? (r.need > 1 ? `Have <b>${num(r.have)}</b> of <b>${num(r.need)}</b> ✓` : '✓ You have this')
        : r.have > 0 ? `Have <b>${num(r.have)}</b> of <b>${num(r.need)}</b> · <b>${num(r.rem)}</b> to ${n.k === 'buy' ? 'buy' : 'make'}`
        : r.pct >= 100 ? `${r.need > 1 ? `<b>${num(r.need)}</b> to ${n.k === 'buy' ? 'buy' : 'make'} · ` : ''}${n.k === 'buy' ? (r.need > 1 ? 'you' : 'You') + ' have what it costs' : (r.need > 1 ? 'you' : 'You') + ' have everything for it'}`
        : r.need > 1 ? `<b>${num(r.need)}</b> to ${n.k === 'buy' ? 'buy' : 'make'}` : n.k === 'buy' ? 'Not bought yet' : 'Not made yet';
    } else if (n.k === 'unknown') text = done ? '✓ You have this' : 'Not in your bank · recipe not confirmed';
    else if (n.k === 'earn' && r.need === 1) text = done ? '✓ You have this' : ach ? 'Achievement done · not in your bank' : 'Not earned yet';
    else text = `Have <b>${amt(n, r.have)}</b> of <b>${amt(n, r.need)}</b>${done ? ' ✓' : ` · need <b>${amt(n, r.rem)}</b> more`}`;
    const note = [];
    if (n.t) note.push(n.t);
    if (ach) note.push(`“${ach[1]}” is complete, but the item is not in your bank, material storage or shared slots. It may be on a character, or already used.`);
    const achBtns = n.k === 'earn' && !done && r.need === 1 ? (n.a || []).slice(0, 2).filter((a) => D.defs[a[0]] || D.catOf[a[0]]).map((a) => `<button type="button" class="lg-link" data-open-ach="${a[0]}">Open “${esc(a[1])}” →</button>`).join('') : '';
    const head = `
      ${inner ? '<span class="lt-caret" aria-hidden="true">▸</span>' : '<span class="lt-caret none" aria-hidden="true"></span>'}
      ${ltSlot(n)}
      <span class="lt-main">${ltLink(n)}<small class="lt-how">${esc(ltHow(n))}</small>${note.map((t) => `<small class="lt-note">${esc(t)}</small>`).join('')}</span>
      ${r.need > 1 || n.k === 'cur' ? `<span class="lt-count">× ${amt(n, r.need)}</span>` : ''}
      <span class="mat-qty xp-hn lt-hn" data-xp="1" data-st="${st}"><span class="xp-hn-text">${text}</span>${known ? `<span class="xp-hn-bar"><i style="width:${r.pct}%"></i></span>` : ''}</span>
      ${known ? `<span class="mat-badge xp-pct ${st === 'ok' ? 'ready' : st === 'part' ? 'partial' : 'missing'}" data-xp-pct="1" style="--pct:${r.pct}%" title="${hasRecipe ? `${r.ok} of ${r.L} materials complete` : ''}">${r.pct}%</span>` : ''}`;
    const buy = !n.h && (n.k === 'buy' || n.o || VEND.items[n.n]) ? ltVendors(n, known ? r.rem : 0) : '';
    const extra = achBtns ? `<div class="lt-extra">${achBtns}</div>` : '';
    const cls = `lt-row gw-host${depth === 0 ? ' top' : ''}`;
    const ord = order != null ? ` style="order:${order}"` : '';
    if (!inner) return `<div class="lt-leaf" data-k="${n.k}"${ord}><div class="${cls}" data-st="${st}">${head}</div>${extra}${buy}</div>`;
    const open = r.path in ltOpen ? ltOpen[r.path] : ltAll ? ltAll === 'open' : depth === 0;
    const bar = depth === 0 && known ? `<div class="xp-card-bar" data-st="${r.pct >= 100 ? 'ok' : ''}" style="--pct:${r.pct}%"><i style="width:${r.pct}%"></i><u class="xp-bar-spark" aria-hidden="true"></u><span>${r.pct}% of the materials for this · ${r.ok} of ${r.L} complete</span></div>` : '';
    return `<details class="lt-node${depth === 0 ? ' top' : ''}" data-k="${n.k}" data-lt="${esc(r.path)}"${ord}${open ? ' open' : ''}>
      <summary class="${cls}" data-st="${st}">${head}</summary>
      <div class="lt-kids">${bar}${extra}${buy}${r.kids.map((k) => ltRow(k, depth + 1, known)).join('')}</div>
    </details>`;
  }

  function needSection(e) {
    const title = (small) => `<h2 class="chr-section-title"><span>What you need</span><small>${small}</small></h2>`;
    const wikiBtn = (name) => `<a class="xp-btn" href="${esc(XP.wikiUrl(name))}" target="_blank" rel="noreferrer">See it on the wiki ↗</a>`;
    if (e.set) {
      return `<section class="chr-section lt" data-sec="need">${title('not available for armour sets yet')}
        <p class="lt-plain">There is no material list here for armour sets. Each of the ${e.total} pieces has its own recipe and those are not on file yet, so nothing can be counted against your bank. The wiki lists every piece.</p>
        <div class="chr-toggles">${wikiBtn(e.name + ' armor')}</div></section>`;
    }
    if (!T.items[e.icon] || !(T.items[e.icon].c || []).length) {
      return `<section class="chr-section lt" data-sec="need">${title('no recipe on file for this one')}
        <p class="lt-plain">No recipe is on file for ${esc(e.title)}, so its materials cannot be listed or counted here yet.${e.realm ? ' It has its own full tracker, with every material.' : ' Some legendaries are bought or earned rather than forged. The wiki says how this one is obtained.'}</p>
        <div class="chr-toggles">${e.realm ? `<button type="button" class="xp-btn primary" data-realm-go="${e.realm}">Open the full ${esc(e.title)} tracker →</button>` : ''}${wikiBtn(e.name)}</div></section>`;
    }
    if (ltFor !== e.key) { ltFor = e.key; ltAll = ''; }
    const calc = treeCalc(String(e.icon));
    const top = calc.top, known = calc.known;
    const retry = '<button type="button" class="xp-btn" data-inv-retry>Try again</button>';
    let state = '';
    if (INV.status === 'error') state = `<div class="chr-toggles chr-failnote"><p class="chr-quiet">${INV.scope ? 'Your bank, materials and wallet could not be read: the API key needs the “inventories” and “wallet” permissions.' : 'Your bank, materials and wallet could not be read from the game right now, so only what is needed is shown.'}</p>${retry}</div>`;
    else if (INV.status !== 'ready') state = '<div class="chr-toggles"><p class="chr-quiet">Counting what you already have…</p></div><div class="xp-shimmer"></div>';
    else if (INV.failed.length) state = `<div class="chr-toggles chr-failnote"><p class="chr-quiet">Your ${esc(INV.failed.join(' and '))} could not be read${INV.scope ? ' (the API key may be missing a permission)' : ' right now'}, so anything kept there is not counted.</p>${retry}</div>`;

    const buyable = calc.short.filter((s) => s.n.k !== 'earn').map((s) => Object.assign(s, { gap: s.need - s.have, rank: (s.need - s.have) / (s.n.k === 'cur' && s.n.x === 1 ? 10000 : 1) })).sort((a, b) => b.rank - a.rank);
    const earn = calc.short.filter((s) => s.n.k === 'earn').map((s) => Object.assign(s, { gap: s.need - s.have }));
    const li = (s) => {
      const p = s.need ? Math.floor((s.have / s.need) * 100) : 0;
      return `<li class="lt-want gw-host">${ltSlot(s.n)}<span class="lt-want-main">${ltLink(s.n)}<small>${s.n.k === 'earn' && s.need === 1 ? 'earned in game' : `have ${amt(s.n, s.have)} of ${amt(s.n, s.need)}`}</small><span class="xp-hn-bar"><i style="width:${p}%"></i></span></span><b>${s.n.k === 'earn' && s.need === 1 ? 'to earn' : amt(s.n, s.gap) + ' more'}</b></li>`;
    };
    const FIRST = 12;
    const list = (arr) => `<ul class="lt-wants">${arr.slice(0, FIRST).map(li).join('')}</ul>${arr.length > FIRST ? `<details class="lg-done lt-more"><summary>Show the other <b>${arr.length - FIRST}</b></summary><ul class="lt-wants">${arr.slice(FIRST).map(li).join('')}</ul></details>` : ''}`;
    const summary = !known ? '' : `
      <div class="lt-sum">
        <div class="lt-panel lt-overall">
          <p class="lt-big"><b>${top.pct}%</b><span>of everything for ${esc(e.title)}</span></p>
          <div class="xp-card-bar" data-st="${top.pct >= 100 ? 'ok' : ''}" style="--pct:${top.pct}%"><i style="width:${top.pct}%"></i><u class="xp-bar-spark" aria-hidden="true"></u><span>${top.pct}% gathered</span></div>
          <p class="lt-facts"><b>${top.ok}</b> of <b>${top.L}</b> materials complete${e.ownedN ? '<br />You already own this one. The list shows what another copy would take.' : ''}</p>
          <ul class="lt-parts">${top.kids.map((k) => `<li><span>${esc(k.n.n)}</span><span class="xp-hn-bar"><i style="width:${k.pct}%"></i></span><b>${k.pct}%</b></li>`).join('')}</ul>
        </div>
        <div class="lt-panel lt-short">
          <h3 class="lt-h">Still to get <small>${buyable.length ? plural(buyable.length, 'material or currency', 'materials and currencies') + ' short · largest shortfall first' : ''}</small></h3>
          ${buyable.length ? list(buyable) : '<p class="lg-alldone">Nothing left to gather or buy. ✓</p>'}
          ${earn.length ? `<h3 class="lt-h">Still to earn in game <small>${plural(earn.length, 'reward')} · these cannot be bought as materials</small></h3>${list(earn)}` : ''}
        </div>
      </div>`;
    const warn = calc.unknown.length ? `<p class="lt-plain warn">${plural(calc.unknown.length, 'part')} of this recipe could not be confirmed from the wiki or the game data, so ${calc.unknown.length === 1 ? 'it is' : 'they are'} marked “recipe not confirmed” below rather than guessed: ${esc(calc.unknown.join(', '))}.</p>` : '';
    return `<section class="chr-section lt" data-sec="need">
      ${title(known ? 'every gift, down to the raw materials · counted against your bank, material storage, shared slots and wallet' : 'every gift, down to the raw materials')}
      ${state}${summary}${warn}
      <div class="chr-toggles lt-tools"><button type="button" class="xp-btn" data-lt-all="open">Open every row</button><button type="button" class="xp-btn" data-lt-all="close">Close every row</button></div>
      <div class="lt-tree">${[0, 1].map((col) => `<div class="lt-col">${top.kids.map((k, i) => (i % 2 === col ? ltRow(k, 0, known, i) : '')).join('')}</div>`).join('')}</div>
      <p class="chr-quiet lt-foot">Click any name for its wiki page. Items sitting in a character’s own bags are not counted: the game only reports the bank, material storage, shared slots and wallet here. Recipes come from the official wiki and the game’s own data${T.built ? ', gathered on ' + esc(T.built) : ''}.</p>
    </section>`;
  }

  // ------------------------------------------------------------------ one achievement, missing parts first
  function siblingByName(text, x) {
    const t = String(text || '').trim().toLowerCase();
    if (!t) return 0;
    const inCat = x.cat ? x.cat.a.find((id) => id !== x.id && D.defs[id] && !D.defs[id].missing && D.defs[id].name.toLowerCase() === t) : 0;
    return inCat || (IDX.byName && IDX.byName.get(t)) || 0;
  }

  function stepRow(r, x) {
    const b = r.b;
    const kind = b.type === 'Item' ? 'items' : b.type === 'Skin' ? 'skins' : b.type === 'Minipet' ? 'minis' : '';
    const ref = kind && b.id != null ? kind + ':' + b.id : '';
    const cd = ref ? XP.codex(ref) : null;
    const known = !!(cd && cd.n);
    const text = b.text || '';
    const ach = x.def.name;
    const name = known ? cd.n : (text || (ref ? b.type + ' ' + b.id : 'Objective ' + (r.i + 1)));
    const sib = !ref ? siblingByName(text, x) : 0;
    const links = ref ? linkSet(known ? cd.n : ach, known ? cd.n : ach) : sib ? linkSet(text, text) : linkSet(ach, ach + ' ' + text);
    return `<li class="lg-step gw-host${r.done ? ' done' : ''}"${ref ? ` data-ref="${ref}"` : ''}${known ? ' data-h="1"' : ''} data-hint="${clean(text)}">
      <span class="gw-slot${ref ? '' : ' gw-none'}" data-gw="${ref}"></span>
      <span class="lg-step-main"><strong${ref ? ` data-gw-text="${ref}"` : ''}>${clean(name)}</strong>
        <span class="lg-hint">${known && text ? clean(text) : ''}</span><span class="lg-desc">${known && cd.d ? clean(cd.d) : ''}</span></span>
      <span class="lg-links">${sib ? `<button type="button" class="lg-link go" data-open-ach="${sib}">Open →</button>` : ''}${links}</span>
      ${r.done ? '<span class="check on">✓</span>' : ''}</li>`;
  }

  function resRow(id) {
    const x = info(id); const p = D.prog[id];
    const name = x ? x.def.name : IDX.names[id];
    if (!name) return '';
    const cat = D.cats[D.catOf[id]]; const grp = cat ? D.groupOfCat[cat.id] : null;
    const done = !!(p && p.done);
    const max = x ? x.max : (p && p.max) || 0;
    const cur = x ? x.cur : done ? max : (p && p.current) || 0;
    const state = done ? 'done' : cur > 0 ? 'partial' : 'todo';
    const icon = (x && x.def.icon) || (cat && cat.i) || '';
    const req = x ? (x.def.requirement || x.def.description) : '';
    return `<button type="button" class="lg-res" data-open-ach="${id}" data-state="${state}">
      ${icon ? `<img class="chr-icon" src="${esc(icon)}" alt="" loading="lazy" />` : '<span class="chr-icon chr-icon-none">◆</span>'}
      <span class="lg-res-text"><strong>${esc(name)}</strong>${req ? `<span class="chr-req">${clean(req)}</span>` : ''}<small>${esc([grp && grp.n, cat && cat.n].filter(Boolean).join(' · '))}</small></span>
      <span class="lg-res-prog">${done ? '<b class="ok">✓ Done</b>' : cur > 0 && max ? `<b>${num(cur)}</b> / ${num(max)}` : '<i>Not started</i>'}</span></button>`;
  }

  function catCount(cat) {
    let done = 0, started = 0;
    cat.a.forEach((id) => { const p = D.prog[id]; if (p && p.done) done++; else if (p && p.current > 0) started++; });
    return { done, started, total: cat.a.length };
  }
  function catRow(cat) {
    const n = catCount(cat); const grp = D.groupOfCat[cat.id];
    return `<button type="button" class="lg-res cat" data-open-cat="${cat.id}" data-state="${n.done >= n.total ? 'done' : 'partial'}">
      ${cat.i ? `<img class="chr-icon" src="${esc(cat.i)}" alt="" loading="lazy" />` : '<span class="chr-icon chr-icon-none">◆</span>'}
      <span class="lg-res-text"><strong>${esc(cat.n)}</strong><small>Whole category${grp ? ' · ' + esc(grp.n) : ''} · shows only what you have not done</small></span>
      <span class="lg-res-prog"><b>${n.done}</b> / ${n.total}</span></button>`;
  }

  function ensureCat(cat) {
    if (!cat || cat.a.every((id) => D.defs[id]) || failedCats.has(cat.id) || loadingCats.has(cat.id)) return;
    loadingCats.add(cat.id);
    loadDefs(cat.a).then((ok) => {
      loadingCats.delete(cat.id);
      if (!ok) failedCats.add(cat.id);
      if (window.GW2_DEMO) demoProgress();
      if (D.status === 'ready') render();
    });
  }
  const loadingDefs = new Set(), failedDefs = new Set();
  function ensureDef(id) {
    if (D.defs[id] || loadingDefs.has(id) || failedDefs.has(id)) return;
    loadingDefs.add(id);
    loadDefs([id]).then((ok) => {
      loadingDefs.delete(id);
      if (!ok && !D.defs[id]) failedDefs.add(id);
      if (window.GW2_DEMO) demoProgress();
      if (D.status === 'ready') render();
    });
  }

  // "Complete N achievements in this category": the parts are the category's other achievements.
  function metaParts(x) {
    const cat = x.cat;
    if (!cat) return '';
    if (!cat.a.every((id) => D.defs[id])) {
      ensureCat(cat);
      if (failedCats.has(cat.id)) return '<p class="chr-quiet">The rest of this category could not be loaded.</p>';
      return '<p class="chr-quiet">Looking up the achievements this one counts…</p><div class="xp-shimmer"></div>';
    }
    const others = cat.a.filter((id) => id !== x.id).map(info).filter(Boolean);
    const todo = others.filter((o) => !o.done).sort(byProgress);
    const left = x.max - x.cur;
    return `<h4 class="lg-sub">Still to do <b>${left > 0 && left < todo.length ? 'any ' + left + ' of ' + todo.length : todo.length}</b><small>the achievements in ${esc(cat.n)} you have not finished</small></h4>
      <div class="lg-reslist">${todo.map((o) => resRow(o.id)).join('')}</div>`;
  }

  function achPanel(x, why) {
    const d = x.def;
    const doneBits = new Set((x.p && x.p.bits) || []);
    const bits = (d.bits || []).map((b, i) => ({ b, i, done: x.done || doneBits.has(i) }));
    const todo = bits.filter((r) => !r.done), done = bits.filter((r) => r.done);
    const pinned = prefs.pins.includes(x.id);
    const icon = d.icon || (x.cat && x.cat.i) || '';
    const left = x.max - x.cur;
    const isMeta = !bits.length && (d.flags || []).includes('CategoryDisplay');
    let steps;
    if (x.done) steps = '<p class="lg-alldone">✓ Complete. Nothing left to do here.</p>';
    else if (bits.length) steps = `<h4 class="lg-sub">Still to do <b>${left > 0 && left < todo.length ? 'any ' + left + ' of these ' + todo.length : todo.length}</b></h4><ul class="lg-steps">${todo.map((r) => stepRow(r, x)).join('')}</ul>`;
    else if (isMeta) steps = metaParts(x);
    else steps = `<p class="lg-count"><b>${num(left)}</b> more to go<small>${num(x.cur)} of ${num(x.max)} so far. The game does not list separate parts for this one.</small></p>`;
    const doneHtml = done.length && bits.length ? `<details class="lg-done"${x.done ? '' : ''}><summary>Done already <b>${done.length}</b></summary><ul class="lg-steps">${done.map((r) => stepRow(r, x)).join('')}</ul></details>` : '';
    const rewards = (d.rewards || []).map((r) => {
      if (r.type === 'Item') return `<span class="chr-reward gw-host"><span class="gw-slot" data-gw="items:${r.id}"></span><span data-gw-text="items:${r.id}">Item</span>${r.count > 1 ? ` ×${r.count}` : ''}</span>`;
      if (r.type === 'Mastery') return `<span class="chr-reward">◈ Mastery point · ${esc(r.region || '')}</span>`;
      if (r.type === 'Title') return '<span class="chr-reward">❝ Title</span>';
      if (r.type === 'Coins') return `<span class="chr-reward">● ${(r.count / 10000).toLocaleString('en-GB')} gold</span>`;
      return '';
    }).join('');
    return `
      <article class="lg-ach" data-id="${x.id}" data-state="${x.state}" data-theme="${x.theme}">
        <header class="lg-ach-head">
          ${icon ? `<img class="chr-icon" src="${esc(icon)}" alt="" loading="lazy" />` : '<span class="chr-icon chr-icon-none">◆</span>'}
          <div class="lg-ach-title"><h3>${esc(d.name)}</h3>
            <span class="chr-chips">${why ? `<i class="why">${esc(why)}</i>` : ''}${x.grp ? `<i>${esc(x.grp.n)}</i>` : ''}${x.cat ? `<i>${esc(x.cat.n)}</i>` : ''}</span></div>
          <div class="lg-ach-prog"><b>${x.done ? '✓ Done' : num(x.cur) + '<small> of ' + num(x.max) + '</small>'}</b><span class="xp-meter"><i style="width:${x.pct}%"></i></span></div>
        </header>
        ${d.description ? `<p class="chr-desc">${clean(d.description)}</p>` : ''}
        ${d.requirement ? `<p class="chr-need"><strong>To do:</strong> ${clean(d.requirement)}</p>` : ''}
        ${!x.p && d.locked_text ? `<p class="chr-need"><strong>Locked:</strong> ${clean(d.locked_text)}</p>` : ''}
        <div class="lg-ach-acts">
          <button type="button" class="xp-btn lg-pinbtn${pinned ? ' on' : ''}" data-pin="${x.id}" aria-pressed="${pinned}">${pinned ? '★ Pinned' : '☆ Pin this'}</button>
          ${bigLinks(d.name, d.name)}
          ${rewards ? `<span class="chr-rewards"><em>Rewards</em>${rewards}</span>` : ''}
        </div>
        ${steps}${doneHtml}
      </article>`;
  }

  // Item names and descriptions arrive after the icons do; fill them into the step rows when they land.
  function hydrate() {
    $$('.lg-step[data-ref]:not([data-h])', root).forEach((li) => {
      const d = XP.codex(li.dataset.ref);
      if (!d) return;
      li.dataset.h = '1';
      if (!d.n) return;
      const hint = $('.lg-hint', li), desc = $('.lg-desc', li);
      if (hint && li.dataset.hint && li.dataset.hint !== d.n) hint.textContent = li.dataset.hint;
      if (desc && d.d) desc.innerHTML = clean(d.d);
      const set = (l, url) => { const a = $(`a[data-l="${l}"]`, li); if (a) a.href = url; };
      set('w', XP.wikiUrl(d.n)); set('g', guideUrl(d.n)); set('v', XP.videoUrl(d.n));
    });
    $$('[data-lg-desc]:not([data-h])', root).forEach((n) => {
      const d = XP.codex(n.dataset.lgDesc);
      if (!d) return;
      n.dataset.h = '1';
      if (d.d) n.innerHTML = clean(d.d);
    });
  }
  let hydrateQueued = false;
  if (window.MutationObserver) {
    new MutationObserver(() => {
      if (hydrateQueued || !sub) return;
      hydrateQueued = true;
      requestAnimationFrame(() => { hydrateQueued = false; hydrate(); });
    }).observe($('#chrBody', root), { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  // ------------------------------------------------------------------ find: every achievement in the game by name
  const IDX = { names: {}, byName: null, state: 'idle', done: 0, total: 0, failed: 0, primed: false };
  function indexNames() {
    const m = new Map();
    Object.keys(IDX.names).forEach((id) => { const n = IDX.names[id]; if (n) { const k = n.toLowerCase(); if (!m.has(k)) m.set(k, +id); } });
    IDX.byName = m;
  }
  function startIndex() {
    if (IDX.state === 'loading' || IDX.state === 'ready' || D.status !== 'ready') return;
    if (!IDX.primed) {
      const cached = store.get(NAMES_KEY, null);
      if (cached && cached.v === 1 && cached.n) IDX.names = cached.n;
      IDX.primed = true;
    }
    Object.values(D.defs).forEach((d) => { if (!d.missing && d.name) IDX.names[d.id] = d.name; });
    const need = Object.keys(D.catOf).map(Number).filter((id) => IDX.names[id] == null && !(D.defs[id] && D.defs[id].missing));
    indexNames();
    if (!need.length) { IDX.state = 'ready'; return; }
    IDX.state = 'loading'; IDX.total = need.length; IDX.done = 0; IDX.failed = 0;
    const chunks = [];
    for (let i = 0; i < need.length; i += 200) chunks.push(need.slice(i, i + 200));
    let last = 0;
    const worker = async () => {
      while (chunks.length) {
        const chunk = chunks.shift();
        const retire = () => chunk.forEach((id) => { if (IDX.names[id] == null) IDX.names[id] = ''; });
        try {
          const data = await getJson(`${API}/achievements?ids=${chunk.join(',')}`);
          if (Array.isArray(data)) { data.forEach((d) => { if (d && d.id != null) IDX.names[d.id] = d.name || ''; }); retire(); }
          else IDX.failed += chunk.length;
        } catch (e) {
          if (e && e.status === 404 && /all ids provided are invalid/i.test(e.message || '')) retire();
          else IDX.failed += chunk.length;
        }
        IDX.done += chunk.length;
        if (Date.now() - last > 700) { last = Date.now(); indexNames(); refreshFind(); } else idxNote();
      }
    };
    Promise.all([worker(), worker(), worker()]).then(() => {
      IDX.state = IDX.failed ? 'partial' : 'ready';
      indexNames();
      store.set(NAMES_KEY, { v: 1, t: Date.now(), n: IDX.names });
      refreshFind();
    });
  }
  function idxNote() {
    const n = $('#lgIdx', root);
    if (!n) return;
    const count = Object.keys(IDX.names).filter((id) => IDX.names[id]).length;
    if (IDX.state === 'loading') n.innerHTML = `<span class="lg-idxbar"><i style="transform:scaleX(${IDX.total ? IDX.done / IDX.total : 0})"></i></span>Learning the name of every achievement in the game… ${Math.round((IDX.done / (IDX.total || 1)) * 100)}% <small>only needed once</small>`;
    else if (IDX.state === 'partial') n.innerHTML = `Some names could not be loaded, so the search covers ${num(count)} achievements for now. <button type="button" class="xp-btn" data-idx-retry>Try again</button>`;
    else n.textContent = count ? `Searching ${num(count)} achievements and ${num(Object.keys(D.cats).length)} categories.` : '';
  }

  function findResults() {
    const q = findQ.trim().toLowerCase();
    const chip = (attrs, label, extra) => `<button type="button" class="lg-sug" ${attrs}><span>${esc(label)}</span>${extra ? `<b>${extra}</b>` : ''}</button>`;
    if (!q) {
      const near = nearList().slice(0, 16);
      const cats = Object.values(D.cats).map((c) => ({ c, n: catCount(c), g: D.groupOfCat[c.id] }))
        .filter((r) => r.g && !SKIP_GROUPS.test(r.g.n) && !/^(Daily|Weekly)/.test(r.c.n) && r.n.total >= 4 && r.n.done < r.n.total && (r.n.done + r.n.started) / r.n.total >= 0.34)
        .sort((a, b) => (b.n.done / b.n.total) - (a.n.done / a.n.total)).slice(0, 18);
      const recent = prefs.recent.map((s) => {
        const id = +s.slice(1);
        if (s[0] === 'c') return D.cats[id] ? chip(`data-open-cat="${id}"`, D.cats[id].n, 'category') : '';
        const name = (D.defs[id] && D.defs[id].name) || IDX.names[id];
        return name ? chip(`data-open-ach="${id}"`, name) : '';
      }).join('');
      const pins = prefs.pins.map(info).filter(Boolean).map((x) => chip(`data-open-ach="${x.id}"`, x.def.name, x.done ? '✓' : `${num(x.cur)}/${num(x.max)}`)).join('');
      return `
        ${recent ? `<h3 class="lg-group-title">Opened lately</h3><div class="lg-sugs">${recent}</div>` : ''}
        ${near.length ? `<h3 class="lg-group-title">Nearly finished<small>one tap opens what is left</small></h3><div class="lg-sugs">${near.map((x) => chip(`data-open-ach="${x.id}"`, x.def.name, `${num(x.cur)}/${num(x.max)}`)).join('')}</div>` : ''}
        ${cats.length ? `<h3 class="lg-group-title">Categories you are part-way through<small>opens only what you have not done</small></h3><div class="lg-sugs">${cats.map((r) => chip(`data-open-cat="${r.c.id}"`, r.c.n, `${r.n.done}/${r.n.total}`)).join('')}</div>` : ''}
        ${pins ? `<h3 class="lg-group-title">Pinned</h3><div class="lg-sugs">${pins}</div>` : ''}
        ${!recent && !near.length && !cats.length && !pins ? '<p class="chr-quiet">Type or dictate part of a name above, for example “star to guide”.</p>' : ''}`;
    }
    const toks = q.split(/\s+/).filter(Boolean);
    const score = (name) => { const n = name.toLowerCase(); if (!toks.every((t) => n.includes(t))) return -1; return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3; };
    const cats = Object.values(D.cats).map((c) => ({ c, s: score(c.n) })).filter((r) => r.s >= 0 && r.c.a.length).sort((a, b) => (a.s - b.s) || a.c.n.localeCompare(b.c.n)).slice(0, 8);
    const hits = [];
    Object.keys(IDX.names).forEach((id) => {
      const name = IDX.names[id];
      if (!name || !D.catOf[id]) return;
      const s = score(name);
      if (s < 0) return;
      const p = D.prog[id];
      hits.push({ id: +id, name, s, r: p ? (p.done ? 2 : 0) : 1 });
    });
    hits.sort((a, b) => (a.s - b.s) || (a.r - b.r) || a.name.localeCompare(b.name));
    const shown = hits.slice(0, 60);
    if (!cats.length && !hits.length) return `<p class="chr-quiet">Nothing is called that${IDX.state === 'loading' ? ' so far. The list is still loading.' : '. Try fewer or different words.'}</p>`;
    return `
      ${cats.length ? `<h3 class="lg-group-title">Categories<small>${cats.length}</small></h3><div class="lg-reslist">${cats.map((r) => catRow(r.c)).join('')}</div>` : ''}
      ${shown.length ? `<h3 class="lg-group-title">Achievements<small>${hits.length > shown.length ? 'first ' + shown.length + ' of ' + num(hits.length) + ' · add a word to narrow it' : hits.length}</small></h3><div class="lg-reslist">${shown.map((h) => resRow(h.id)).join('')}</div>` : ''}`;
  }
  function refreshFind() {
    idxNote();
    const box = $('#lgResults', root);
    if (box && view === 'find' && !sub) box.innerHTML = findResults();
  }

  function findHome() {
    return `
      <div class="lg-find">
        <label class="lg-findbox"><span aria-hidden="true">⌕</span><input type="search" id="lgFind" class="lg-input" placeholder="Search every achievement and collection, e.g. A Star to Guide Us" value="${esc(findQ)}" autocomplete="off" aria-label="Search achievements" />
          <button type="button" class="lg-clear" data-findclear title="Clear the search" aria-label="Clear the search">✕</button></label>
        <p class="lg-idx" id="lgIdx" aria-live="polite"></p>
        <div id="lgResults">${findResults()}</div>
      </div>`;
  }

  function achPage(id) {
    const cat = D.cats[D.catOf[id]];
    const bar = `<div class="lg-pagebar"><button type="button" class="xp-btn lg-back" data-back>← Back to search</button>${cat ? `<button type="button" class="xp-btn" data-open-cat="${cat.id}">Everything in ${esc(cat.n)} →</button>` : ''}</div>`;
    if (!D.defs[id]) {
      ensureDef(id);
      if (failedDefs.has(id)) return bar + empty('Could not load this achievement', 'The game API did not answer.') + '<div class="chr-center"><button type="button" class="xp-btn primary" data-retry>Try again</button></div>';
      return bar + '<div class="chr-empty"><h2>Loading…</h2><div class="xp-shimmer"></div></div>';
    }
    const x = info(id);
    if (!x) return bar + empty('Not available', 'The game no longer lists this achievement.');
    return bar + achPanel(x, '');
  }

  function catPage(id) {
    const bar = '<div class="lg-pagebar"><button type="button" class="xp-btn lg-back" data-back>← Back to search</button></div>';
    const cat = D.cats[id];
    if (!cat) return bar + empty('Category not found', 'The game does not list this category.');
    const grp = D.groupOfCat[cat.id];
    const n = catCount(cat);
    const loaded = cat.a.every((a) => D.defs[a]);
    if (!loaded) ensureCat(cat);
    const all = cat.a.map(info).filter(Boolean);
    const partial = all.filter((x) => x.state === 'partial').sort(byProgress);
    const todo = all.filter((x) => x.state === 'todo').sort((a, b) => a.def.name.localeCompare(b.def.name));
    const done = all.filter((x) => x.state === 'done');
    const showDone = expanded['cd' + cat.id];
    const wait = loaded ? '' : failedCats.has(cat.id) ? '<div class="chr-toggles chr-failnote"><p class="chr-quiet">This category could not be loaded completely.</p><button type="button" class="xp-btn" data-retry>Try again</button></div>' : '<div class="chr-empty"><h2>Loading…</h2><div class="xp-shimmer"></div></div>';
    return `${bar}
      <section class="lg-hero cat">
        ${cat.i ? `<img class="lg-hero-ico" src="${esc(cat.i)}" alt="" />` : ''}
        <div class="lg-hero-text">
          <p class="xp-kicker">Category${grp ? ' · ' + esc(grp.n) : ''}</p>
          <h1 class="lg-hero-title">${esc(cat.n)}</h1>
          <div class="lg-hero-chips"><span class="lg-chip yes">${n.done} of ${n.total} complete</span><span class="lg-chip">${n.total - n.done} still to do</span></div>
          <span class="xp-meter lg-hero-meter"><i style="width:${Math.round((n.done / (n.total || 1)) * 100)}%"></i></span>
          <div class="lg-hero-acts">${bigLinks(cat.n, cat.n + ' achievements')}</div>
        </div>
      </section>
      ${wait}
      ${partial.length ? `<section class="chr-section"><h2 class="chr-section-title"><span>Started, not finished</span><small>${partial.length}</small></h2><div class="lg-reslist">${partial.map((x) => resRow(x.id)).join('')}</div></section>` : ''}
      ${todo.length ? `<section class="chr-section"><h2 class="chr-section-title"><span>Not started</span><small>${todo.length}</small></h2><div class="lg-reslist">${todo.map((x) => resRow(x.id)).join('')}</div></section>` : ''}
      ${loaded && !partial.length && !todo.length ? '<p class="lg-alldone">✓ Everything in this category is complete.</p>' : ''}
      ${done.length ? `<div class="chr-toggles"><button type="button" class="xp-btn" data-toggle="cd${cat.id}">${showDone ? 'Hide' : 'Show'} ${done.length} complete</button></div>${showDone ? `<div class="lg-reslist">${done.map((x) => resRow(x.id)).join('')}</div>` : ''}` : ''}`;
  }

  // ------------------------------------------------------------------ pages inside a view (deep-linkable)
  const validSub = (v, s) => (v === 'legend' ? /^(i\d+|s-[\w-]+)$/ : v === 'find' ? /^[ac]\d+$/ : /^$/).test(s || '');
  const homeScroll = {};
  function syncHash(push) {
    if (XP.state.realm !== 'chronicle') return;
    const hash = '#chronicle/' + view + (sub ? '/' + sub : '');
    if (location.hash !== hash) history[push ? 'pushState' : 'replaceState'](null, '', hash);
  }
  function openSub(s) {
    if (!sub) homeScroll[view] = window.scrollY;
    const toHome = !s;
    sub = s;
    if (/^[ac]\d+$/.test(s)) { prefs.recent = [s].concat(prefs.recent.filter((r) => r !== s)).slice(0, 10); savePrefs(); }
    openCards.clear();
    syncHash(true);
    enter = true;
    render();
    window.scrollTo(0, toHome ? homeScroll[view] || 0 : 0);
    const focus = toHome ? null : $('.lg-back', root);
    if (focus) focus.focus({ preventScroll: true });
  }
  function openAch(id) { if (view !== 'find') { pendingSub = 'a' + id; XP.go('chronicle', 'find'); } else openSub('a' + id); }
  function openCat(id) { if (view !== 'find') { pendingSub = 'c' + id; XP.go('chronicle', 'find'); } else openSub('c' + id); }
  const hashNow = () => { const m = location.hash.match(/^#chronicle\/(\w+)(?:\/([\w-]+))?/); return m ? { v: m[1], s: m[2] || '' } : null; };
  {
    const h = hashNow();
    if (h && h.s) pendingSub = h.s;
  }
  // Registered before the page's own router, so a page link is remembered before the router resets the address.
  addEventListener('hashchange', () => {
    const h = hashNow();
    if (!h) return;
    if (h.s) { pendingSub = h.s; setTimeout(() => { pendingSub = null; }, 0); return; }
    if (XP.state.realm === 'chronicle' && h.v === view && sub) { sub = ''; enter = true; render(); window.scrollTo(0, homeScroll[view] || 0); }
  });

  // ------------------------------------------------------------------ for other files (the Events tab)
  let readyWaiters = [];
  function settleReady() {
    if (D.status === 'loading') return;
    const w = readyWaiters; readyWaiters = [];
    w.forEach((f) => f());
  }
  window.GW2CHR = {
    // Resolves once the account's progress and the in-progress achievements are loaded (or straight away without a key).
    ready() {
      return new Promise((resolve) => {
        readyWaiters.push(() => resolve(D.status === 'ready'));
        load(false);
        settleReady();
      });
    },
    unfinished() {
      if (D.status !== 'ready') return [];
      return Object.keys(D.prog).map((id) => info(+id)).filter((x) => x && x.state === 'partial').map((x) => ({
        id: x.id, name: x.def.name, description: x.def.description || '', requirement: x.def.requirement || '',
        cur: x.cur, max: x.max, category: x.cat ? x.cat.n : '', group: x.grp ? x.grp.n : '',
      }));
    },
    open(id) { pendingSub = 'a' + (+id); XP.go('chronicle', 'find'); },
  };

  function renderBody() {
    if (D.status === 'nokey') return empty('Link your account first', 'Add your API key in Settings and the Chronicle fills itself in.') + '<div class="chr-center"><button type="button" class="xp-btn primary" data-settings>Add API key</button></div>';
    if (D.status === 'loading' || D.status === 'idle') return '<div class="chr-empty"><h2>Reading your whole account…</h2><p>Every achievement and collection, straight from the game.</p><div class="xp-shimmer"></div></div>';
    if (D.status === 'error') return empty('Could not read the account', esc(D.error)) + '<div class="chr-center"><button type="button" class="xp-btn primary" data-retry>Try again</button></div>';

    const failNote = (text) => `<div class="chr-toggles chr-failnote"><p class="chr-quiet">${text}</p><button type="button" class="xp-btn" data-retry>Try again</button></div>`;
    const note = D.defsFailed ? failNote('Some achievements could not be loaded.') : '';
    if (view === 'legend') return note + (sub ? legendPage(sub) : legendHome());
    if (view === 'find') return note + (!sub ? findHome() : sub[0] === 'c' ? catPage(+sub.slice(1)) : achPage(+sub.slice(1)));
    if (view === 'near') {
      const all = nearList();
      const list = all.slice(0, nearLimit);
      if (!list.length) return note + empty('Nothing in progress', 'Once you start an achievement it shows up here, closest to done first.');
      const rest = all.length - list.length;
      return note + grid(list) + (rest > 0 ? `<div class="chr-toggles chr-more"><p class="chr-quiet">Showing the ${list.length} closest of ${all.length}.</p><button type="button" class="xp-btn" data-more>Show ${Math.min(NEAR_STEP, rest)} more</button></div>` : '');
    }
    if (view === 'pinned') {
      const list = prefs.pins.map(info).filter(Boolean).sort(byProgress);
      return note + (list.length ? grid(list) : empty('Nothing pinned yet', 'Tap the ☆ on any achievement or collection to keep it here.'));
    }
    // browse
    const groups = D.groups.filter((g) => g.c.some((cid) => D.cats[cid]));
    const g = groups.find((x) => x.id === prefs.group) || groups.find((x) => x.n === 'Path of Fire') || groups[0];
    const cats = g.c.map((cid) => D.cats[cid]).filter(Boolean).sort((a, b) => a.o - b.o);
    const c = cats.find((x) => x.id === prefs.cat) || cats[0];
    const list = c.a.map(info).filter(Boolean);
    const loadedAll = c.a.every((id) => D.defs[id]);
    const order = { partial: 0, todo: 1, done: 2 };
    list.sort((a, b) => (order[a.state] - order[b.state]) || byProgress(a, b));
    return `
      <div class="chr-chiprow">${groups.map((x) => `<button type="button" class="chr-chip${x.id === g.id ? ' on' : ''}" data-group="${esc(x.id)}">${esc(x.n)}</button>`).join('')}</div>
      <div class="chr-chiprow sub">${cats.map((x) => `<button type="button" class="chr-chip${x.id === c.id ? ' on' : ''}" data-cat="${x.id}">${x.i ? `<img src="${esc(x.i)}" alt="" />` : ''}${esc(x.n)}</button>`).join('')}</div>
      ${loadedAll ? (list.length ? grid(list) : empty('Empty category', 'Nothing to show here.'))
    : failedCats.has(c.id) ? failNote('This category could not be loaded.') + (list.length ? grid(list) : '')
    : '<div class="chr-empty"><h2>Loading…</h2><div class="xp-shimmer"></div></div>'}`;
  }

  function currentTheme() {
    if (D.status !== 'ready') return 'arcane';
    if (view === 'browse') {
      const g = D.groups.find((x) => x.id === prefs.group) || D.groups.find((x) => x.n === 'Path of Fire');
      const c = D.cats[prefs.cat];
      return themeFor(((g && g.n) || '') + ' ' + ((c && g && g.c.includes(c.id) && c.n) || ''));
    }
    if (view === 'find' && sub) {
      if (sub[0] === 'a') { const a = info(+sub.slice(1)); return a ? a.theme : 'arcane'; }
      const c = D.cats[+sub.slice(1)]; const g = c && D.groupOfCat[c.id];
      return c ? themeFor(((g && g.n) || '') + ' ' + c.n) : 'arcane';
    }
    const lastOpen = [...openCards].pop();
    const x = lastOpen != null ? info(lastOpen) : null;
    if (x) return x.theme;
    return view === 'near' ? 'sea' : 'arcane';
  }

  // The backdrop follows the page: a map's own loading screen when the page is about that map.
  function currentArt(t) {
    let text = '';
    if (D.status === 'ready' && sub) {
      if (view === 'find') {
        const id = +sub.slice(1);
        const c = sub[0] === 'c' ? D.cats[id] : D.cats[D.catOf[id]];
        const g = c && D.groupOfCat[c.id];
        text = ((g && g.n) || '') + ' ' + ((c && c.n) || '') + ' ' + ((sub[0] === 'a' && D.defs[id] && D.defs[id].name) || '');
      } else if (view === 'legend') {
        const e = D.entBy[sub];
        if (e && e.realm === 'vision') return 'art/istan.jpg';
      }
    }
    const hit = text && MAP_ART.find((r) => r[0].test(text));
    return hit ? hit[1] : THEMES[t].art;
  }
  let shownArt = '';

  function applyTheme() {
    const t = currentTheme();
    if (XP.state.realm !== 'chronicle') return;
    const changed = t !== theme || document.body.dataset.theme !== t;
    theme = t;
    document.body.dataset.theme = t;
    const a = currentArt(t);
    if (changed) XP.refreshAmbient();
    if (changed || a !== shownArt) { shownArt = a; XP.setArt(a); }
  }

  function render() {
    const titles = {
      legend: ['Chronicle · Legendaries', 'Legendaries', 'The ones you are making, the ones you want one day, and every legendary in the game.'],
      find: ['Chronicle · Find', 'Find', 'Look up any achievement or collection and see only the parts you have not done yet.'],
      near: ['Chronicle · Account-wide', 'Nearly there', 'The achievements and collections you are closest to finishing, anywhere in the game.'],
      pinned: ['Chronicle · Your list', 'Pinned', 'The goals you chose to keep an eye on.'],
      browse: ['Chronicle · ' + THEMES[currentTheme()].label, 'Browse', 'Pick an expansion, then a category. The page takes on the mood of wherever you are.'],
    }[view];
    $('#chrKicker', root).textContent = titles[0];
    $('#chrTitle', root).textContent = titles[1];
    $('#chrSub', root).textContent = titles[2];
    let stats = '';
    if (D.status === 'ready') {
      const near = nearList();
      const leg = legendCats().reduce((n, c) => n + c.a.map(info).filter((x) => x && x.state === 'partial').length, 0);
      stats = `<span><b>${D.owned.length}</b> legendaries owned</span><span><b>${leg}</b> legendary collections underway</span><span><b>${near.length}</b> achievements in progress</span><span><b data-pins>${prefs.pins.length}</b> pinned</span>${window.GW2_DEMO ? '<span>Sample data</span>' : ''}`;
    }
    $('#chrStats', root).innerHTML = stats;
    const body = $('#chrBody', root);
    root.classList.toggle('lg-page', !!sub && D.status === 'ready');
    if (D.status === 'ready' && view === 'find') startIndex();
    body.innerHTML = renderBody();
    if (view === 'legend' && !sub) applyLegFilter();
    if (view === 'find' && !sub) idxNote();
    // Entrance animations belong to arriving on a view, not to every redraw of it.
    if (!enter) $$('.chr-section, .chr-card, .chr-detail, .lg-hero, .lg-ach, .lg-find', body).forEach((n) => { n.style.animation = 'none'; });
    enter = false;
    applyTheme();
    XP.scanCodex();
    hydrate();
    if (view === 'legend' && sub && D.status === 'ready') ensureInv();
    if (view === 'browse' && D.status === 'ready') {
      const c = D.cats[prefs.cat] || null;
      const onCat = $('.chr-chip[data-cat].on', body);
      const cat = c && onCat && +onCat.dataset.cat === c.id ? c : (onCat ? D.cats[+onCat.dataset.cat] : null);
      // One request per category at a time, and no automatic retry after a failure (that would loop on every render).
      if (cat && !cat.a.every((id) => D.defs[id]) && !failedCats.has(cat.id) && !loadingCats.has(cat.id)) {
        loadingCats.add(cat.id);
        loadDefs(cat.a).then((ok) => {
          loadingCats.delete(cat.id);
          if (!ok) failedCats.add(cat.id);
          if (window.GW2_DEMO) demoProgress();
          if (view === 'browse' && D.status === 'ready') { enter = true; render(); }
        });
      }
    }
  }

  // Redraw after a click and put keyboard focus back on the control that was used (or its nearest equivalent).
  function rerender(sel, from) {
    const idx = from ? $$(sel, root).indexOf(from) : 0;
    render();
    const found = $$(sel, root);
    const target = found[Math.max(0, idx)] || found[found.length - 1];
    if (target) target.focus({ preventScroll: true });
    else $('#chrBody', root).focus({ preventScroll: true });
  }
  const attr = (name, value) => `[${name}="${String(value).replace(/["\\]/g, '\\$&')}"]`;

  root.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-settings]')) return XP.openSettings();
    if (t.closest('[data-retry]')) {
      // the button is gone once the reload starts; hand focus to the list so it is not lost to the page
      $('#chrBody', root).focus({ preventScroll: true });
      return load(true);
    }
    if (t.closest('[data-more]')) { const first = nearLimit; nearLimit += NEAR_STEP; render(); const heads = $$('.chr-card-head', root); const h = heads[first] || heads[heads.length - 1]; if (h) h.focus({ preventScroll: true }); return; }
    const tog = t.closest('[data-toggle]'); if (tog) { expanded[tog.dataset.toggle] = !expanded[tog.dataset.toggle]; return rerender(attr('data-toggle', tog.dataset.toggle), tog); }
    const g = t.closest('[data-group]'); if (g) { prefs.group = g.dataset.group; prefs.cat = null; savePrefs(); openCards.clear(); enter = true; return rerender(attr('data-group', g.dataset.group), g); }
    const c = t.closest('[data-cat]'); if (c) { prefs.cat = +c.dataset.cat; savePrefs(); openCards.clear(); enter = true; return rerender(attr('data-cat', c.dataset.cat), c); }
    if (t.closest('[data-back]')) return openSub('');
    if (t.closest('[data-inv-retry]')) { $('#chrBody', root).focus({ preventScroll: true }); loadInv(); return render(); }
    const la = t.closest('[data-lt-all]'); if (la) { ltAll = la.dataset.ltAll; Object.keys(ltOpen).forEach((k) => { delete ltOpen[k]; }); return rerender(attr('data-lt-all', ltAll), la); }
    const rg = t.closest('[data-realm-go]'); if (rg) return XP.go(rg.dataset.realmGo, 'home');
    const st = t.closest('[data-star], [data-work]');
    if (st) {
      const key = st.dataset.star || st.dataset.work;
      const e = D.entBy[key];
      if (!e) return;
      const drop = (list) => { const i = list.indexOf(key); if (i !== -1) list.splice(i, 1); return i !== -1; };
      const r = st.getBoundingClientRect();
      if (st.dataset.star) {
        if (!drop(prefs.wish)) { prefs.wish.push(key); XP.burst(r.left + r.width / 2, r.top + r.height / 2, 16); XP.toast('<strong>Added to Someday</strong> · ' + esc(e.title), 'gold'); }
      } else if (isWorking(e)) { drop(prefs.work); if (entStat(e).auto) prefs.hide.push(key); }
      else { drop(prefs.hide); if (!entStat(e).auto) prefs.work.push(key); XP.burst(r.left + r.width / 2, r.top + r.height / 2, 16); XP.toast('<strong>Working on</strong> · ' + esc(e.title), 'gold'); }
      savePrefs();
      // Redraw, then keep the button that was pressed under the pointer even though sections above it grew or shrank.
      const sel = st.dataset.star ? attr('data-star', key) : attr('data-work', key);
      const sec = st.closest('[data-sec]');
      render();
      const scope = sec ? $(attr('data-sec', sec.dataset.sec), root) : null;
      const again = scope ? $(sel, scope) : null;
      if (again) { const d = again.getBoundingClientRect().top - r.top; if (d) window.scrollBy(0, d); again.focus({ preventScroll: true }); }
      else {
        // the card left this section: move on to the next one's button there, so the keyboard keeps its place
        const same = scope ? $$(st.dataset.star ? '[data-star]' : '[data-work]', scope) : [];
        const next = same.find((b) => b.getBoundingClientRect().top >= r.top - 4) || same[same.length - 1];
        if (next) next.focus({ preventScroll: true }); else $('#chrBody', root).focus({ preventScroll: true });
      }
      return;
    }
    const oe = t.closest('[data-open-ent]'); if (oe) return oe.dataset.realm ? XP.go(oe.dataset.realm, 'home') : openSub(oe.dataset.openEnt);
    const oa = t.closest('[data-open-ach]'); if (oa) return openAch(+oa.dataset.openAch);
    const oc = t.closest('[data-open-cat]'); if (oc) return openCat(+oc.dataset.openCat);
    if (t.closest('[data-workmore]')) { const first = workLimit; workLimit += 12; render(); const cards = $$('[data-sec="work"] .lg-open', root); const c0 = cards[first] || cards[cards.length - 1]; if (c0) c0.focus({ preventScroll: true }); return; }
    const lt = t.closest('[data-legtype]'); if (lt) { legType = lt.dataset.legtype; return rerender(attr('data-legtype', legType), lt); }
    const ho = t.closest('[data-hideowned]'); if (ho) { legHideOwned = !legHideOwned; return rerender('[data-hideowned]', ho); }
    const fq = t.closest('[data-findq]'); if (fq) { findQ = fq.dataset.findq; return XP.go('chronicle', 'find'); }
    if (t.closest('[data-findclear]')) { findQ = ''; render(); const i = $('#lgFind', root); if (i) i.focus({ preventScroll: true }); return; }
    if (t.closest('[data-idx-retry]')) { IDX.state = 'idle'; startIndex(); idxNote(); $('#chrBody', root).focus({ preventScroll: true }); return; }
    const pin = t.closest('.chr-pin, .lg-pinbtn');
    if (pin) {
      const id = +(pin.dataset.pin || pin.closest('.chr-card').dataset.id);
      const i = prefs.pins.indexOf(id);
      if (i === -1) { prefs.pins.push(id); const r = pin.getBoundingClientRect(); XP.burst(r.left + r.width / 2, r.top + r.height / 2, 16); XP.toast('<strong>Pinned</strong> · find it under Pinned', 'gold'); }
      else prefs.pins.splice(i, 1);
      savePrefs();
      // The Pinned list itself changes; keep focus on the pin that moved into this one's place.
      if (view === 'pinned') return rerender('.chr-pin', pin);
      // Everywhere else update in place, for every copy of the card (one achievement can sit in two sections).
      const on = i === -1;
      $$('.chr-card' + attr('data-id', id) + ' > .chr-pin', root).forEach((b) => {
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
        b.title = on ? 'Unpin' : 'Pin to your list';
        b.textContent = on ? '★' : '☆';
      });
      $$('.lg-pinbtn' + attr('data-pin', id), root).forEach((b) => {
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
        b.textContent = on ? '★ Pinned' : '☆ Pin this';
      });
      const count = $('[data-pins]', root); if (count) count.textContent = prefs.pins.length;
      return;
    }
    const head = t.closest('.chr-card-head');
    if (head) {
      const cardEl = head.closest('.chr-card'); const id = +cardEl.dataset.id;
      if (openCards.has(id)) openCards.delete(id); else { openCards.delete(id); openCards.add(id); }
      const x = info(id);
      if (!x) return;
      const parent = cardEl.parentNode; const at = Array.from(parent.children).indexOf(cardEl);
      cardEl.outerHTML = card(x);
      const fresh = parent.children[at];
      if (fresh) { fresh.style.animation = 'none'; const h = $('.chr-card-head', fresh); if (h) h.focus({ preventScroll: true }); }
      applyTheme();
      XP.scanCodex();
    }
  });

  // <details> does not bubble its toggle; remember which rows of the material tree were opened or closed.
  root.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d && d.matches && d.matches('details[data-lt]')) ltOpen[d.dataset.lt] = d.open;
  }, true);

  root.addEventListener('input', (e) => {
    if (e.target.id === 'lgSearch') { legQ = e.target.value; applyLegFilter(); }
    else if (e.target.id === 'lgFind') { findQ = e.target.value; refreshFind(); }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('#xpRefresh') && XP.state.realm === 'chronicle') { INV.at = 0; load(true); }
    // app.js has already removed the key by the time this runs; load() sees the change and drops the old account.
    if (e.target.closest('#clearKey')) load(false);
  });

  // app.js disables Save & Load while it works and re-enables it when it has finished (button and Enter key alike).
  // That is the moment a new key is really in storage; load() itself decides whether anything changed.
  const saveBtn = document.getElementById('saveKey');
  if (saveBtn && window.MutationObserver) {
    new MutationObserver(() => {
      if (!saveBtn.disabled && XP.state.realm === 'chronicle') load(false);
    }).observe(saveBtn, { attributes: true, attributeFilter: ['disabled'] });
  }

  XP.addRealm('chronicle', {
    name: 'Chronicle', glyph: '❖', views: VIEWS, root, art: 'art/grove.jpg',
    show(v) {
      if (v !== view) nearLimit = NEAR_STEP;
      view = v;
      const want = pendingSub; pendingSub = null;
      sub = want && validSub(v, want) ? want : '';
      if (/^[ac]\d+$/.test(sub)) { prefs.recent = [sub].concat(prefs.recent.filter((r) => r !== sub)).slice(0, 10); savePrefs(); }
      syncHash(false);
      enter = true; render(); load(false); window.scrollTo(0, 0);
    },
    ambient: () => THEMES[theme].ambient,
    artFor: () => (shownArt = currentArt(theme)),
    badge: () => '',
  });
})();
