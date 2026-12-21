/* Flip Out — daily TP flips, crafts your materials can cover, a watchlist and a flip session. */
(() => {
  'use strict';
  const XP = window.GW2XP;
  if (!XP) return;

  const API = 'https://api.guildwars2.com/v2';
  const WIKI = 'https://wiki.guildwars2.com/api.php';
  const KEY_STORE = 'gw2_vision_tracker_api_key';
  const WATCH_KEY = 'flipout_watch_v1';
  const WATCH_META_KEY = 'flipout_watchmeta_v1';
  const HISTORY_KEY = 'flipout_history_v1';
  const PRICES_TTL = 6 * 3600 * 1000;
  const RECIPES_TTL = 12 * 3600 * 1000;
  const TAX = 0.15;
  const DB_NAME = 'flipout';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString('en-GB');
  const signed = (n) => (n > 0 ? '+' : '') + num(n);
  const dur = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
  };
  const stamp = (ms) => new Date(ms).toLocaleString('en-GB');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

  let dbPromise = null;
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('prices')) db.createObjectStore('prices');
        if (!db.objectStoreNames.contains('recipes')) db.createObjectStore('recipes');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function db() { if (!dbPromise) dbPromise = openDB(); return dbPromise; }
  async function idbGet(store, key) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const rq = d.transaction(store, 'readonly').objectStore(store).get(key);
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => reject(rq.error);
    });
  }
  async function idbSet(store, key, val) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(store, 'readwrite');
      tx.objectStore(store).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  const state = {
    prices: null, recipes: null, priceMeta: null, recipeMeta: null,
    flips: [], crafts: [], account: null,
    names: new Map(), wikiIcons: new Map(),
    watch: [], watchMeta: {},
    running: false, startAt: 0, start: null, current: null, lastReport: null,
    history: [], ticker: null, poll: null, scanBusy: false,
  };

  try { state.watch = JSON.parse(localStorage.getItem(WATCH_KEY) || '[]'); } catch (e) { state.watch = []; }
  try { state.watchMeta = JSON.parse(localStorage.getItem(WATCH_META_KEY) || '{}'); } catch (e) { state.watchMeta = {}; }
  try { state.history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { state.history = []; }
  if (!Array.isArray(state.watch)) state.watch = [];
  if (!Array.isArray(state.history)) state.history = [];

  function saveWatch() { try { localStorage.setItem(WATCH_KEY, JSON.stringify(state.watch.slice(0, 200))); } catch (e) { /* storage unavailable */ } }
  function saveWatchMeta() { try { localStorage.setItem(WATCH_META_KEY, JSON.stringify(state.watchMeta)); } catch (e) { /* storage unavailable */ } }
  function saveHistory() { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0, 20))); } catch (e) { /* storage unavailable */ } }

  async function getJSON(path, params) {
    const url = API + path + (params ? '?' + new URLSearchParams(params).toString() : '');
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const r = await fetch(url);
        if (r.status === 429 || r.status >= 500) { await sleep(900 * (attempt + 1)); continue; }
        if (!r.ok) throw new Error(path + ' HTTP ' + r.status);
        return await r.json();
      } catch (e) {
        lastErr = e;
        if (e.message && e.message.includes(' HTTP 4')) throw e;
        await sleep(500);
      }
    }
    throw lastErr || new Error('Request failed');
  }

  async function fetchAccount() {
    const key = localStorage.getItem(KEY_STORE) || '';
    if (!key) throw new Error('No API key saved. Add one in Settings.');
    const q = '?access_token=' + encodeURIComponent(key);
    const get = async (p) => {
      const r = await fetch(API + p + q);
      if (!r.ok) throw new Error(p + ' HTTP ' + r.status);
      return r.json();
    };
    const [wallet, materials, inventory, bank] = await Promise.all([
      get('/account/wallet'), get('/account/materials'), get('/account/inventory'), get('/account/bank'),
    ]);
    const counts = {};
    const add = (list) => (list || []).forEach((s) => {
      if (!s || s.id == null) return;
      counts[s.id] = (counts[s.id] || 0) + (s.count || 1);
    });
    add(materials); add(inventory); add(bank);
    const gold = (wallet || []).filter((w) => w && w.id === 1).reduce((s, w) => s + (+w.value || 0), 0);
    return { gold, counts, at: Date.now() };
  }

  const materialTotal = (counts) => Object.keys(counts || {}).reduce((s, k) => s + (counts[k] || 0), 0);

  async function fetchItems(ids) {
    const out = new Map();
    const unique = [...new Set(ids.map(String))].filter((id) => !state.names.has(id));
    for (const batch of chunk(unique, 200)) {
      let data = [];
      try { data = await getJSON('/items', { ids: batch.join(',') }); } catch (e) { data = []; }
      (data || []).forEach((it) => {
        if (it && it.id != null) out.set(String(it.id), { name: it.name, icon: it.icon, rarity: it.rarity || '' });
      });
      batch.forEach((id) => { if (!out.has(id)) out.set(id, { name: 'Item ' + id, icon: '', rarity: '' }); });
      await sleep(60);
    }
    out.forEach((v, k) => state.names.set(k, v));
    return out;
  }

  async function fetchWikiIcons(names) {
    const out = new Map();
    const unique = [...new Set(names.filter(Boolean))];
    for (const batch of chunk(unique, 40)) {
      try {
        const r = await fetch('/api/wiki-icons?names=' + encodeURIComponent(batch.join('|')));
        if (r.ok) {
          const d = await r.json();
          Object.entries(d.icons || {}).forEach(([k, v]) => out.set(k, v));
        }
      } catch (e) { /* the proxy is unavailable: fall back to the game icon */ }
      await sleep(100);
    }
    return out;
  }

  async function prepareIcons(ids) {
    const list = [...new Set(ids.map(String))];
    await fetchItems(list);
    const names = list.map((id) => state.names.get(id) && state.names.get(id).name).filter(Boolean);
    const wiki = await fetchWikiIcons(names);
    wiki.forEach((url, name) => {
      for (const [id, item] of state.names) if (item.name === name) state.wikiIcons.set(id, url);
    });
  }

  const iconFor = (id) => {
    const wiki = state.wikiIcons.get(String(id));
    if (wiki) return wiki;
    const item = state.names.get(String(id));
    return item && item.icon ? item.icon : '';
  };
  const nameFor = (id) => (state.names.get(String(id)) || {}).name || ('Item ' + id);

  function flipMetrics(p) {
    const buy = p.buys && p.buys.unit_price ? p.buys.unit_price : 0;
    const sell = p.sells && p.sells.unit_price ? p.sells.unit_price : 0;
    const bq = p.buys && p.buys.quantity ? p.buys.quantity : 0;
    const sq = p.sells && p.sells.quantity ? p.sells.quantity : 0;
    if (!buy || !sell || buy >= sell) return null;
    if (sell / buy > 10) return null;
    const profit = Math.floor(sell * (1 - TAX)) - buy;
    if (profit <= 0) return null;
    const units = Math.min(bq, sq);
    if (units <= 0) return null;
    return { buy, sell, profit, margin: profit / sell, roi: profit / buy, volume: bq + sq, units, potential: profit * units };
  }

  function computeFlips() {
    if (!state.prices) return [];
    const rows = state.prices.map((p) => ({ id: p.id, m: flipMetrics(p) })).filter((x) => x.m).map((x) => ({ id: x.id, ...x.m }));
    rows.sort((a, b) => b.potential - a.potential || b.profit - a.profit);
    state.flips = rows.slice(0, 300);
    return state.flips;
  }

  function computeCrafts() {
    if (!state.recipes || !state.account) return [];
    const prices = new Map(state.prices.map((p) => [String(p.id), p]));
    const rows = [];
    for (const r of state.recipes) {
      if (!r.ingredients || !r.ingredients.length || r.output_item_id == null) continue;
      const out = prices.get(String(r.output_item_id));
      if (!out || !out.sells || !out.sells.unit_price) continue;
      const outCount = r.output_item_count || 1;
      let cost = 0, covered = 0, ok = true;
      for (const ing of r.ingredients) {
        const p = prices.get(String(ing.item_id));
        if (!p || !p.buys || !p.buys.unit_price) { ok = false; break; }
        const price = p.buys.unit_price;
        const need = ing.count * outCount;
        cost += need * price;
        const have = state.account.counts[String(ing.item_id)] || 0;
        covered += Math.min(have, need) * price;
      }
      if (!ok) continue;
      if (covered <= 0) continue; // only recipes the account can partly cover
      const gross = out.sells.unit_price * (1 - TAX) * outCount;
      const profit = gross - cost;
      if (profit <= 0) continue;
      const netCost = cost - covered;
      const cashProfit = gross - netCost;
      const coverage = cost ? covered / cost : 0;
      rows.push({ id: r.id, outputId: r.output_item_id, outCount, cost, covered, netCost, gross, profit, cashProfit, coverage, ingredients: r.ingredients, flags: r.flags || [] });
    }
    rows.sort((a, b) => b.cashProfit - a.cashProfit || b.coverage - a.coverage);
    state.crafts = rows.slice(0, 200);
    return state.crafts;
  }

  function renderSummary() {
    const el = $('#flipSummary');
    if (!el) return;
    const top = state.flips.slice(0, 25);
    const potential = top.reduce((s, f) => s + f.potential, 0);
    const scanMeta = state.priceMeta;
    const scanText = scanMeta ? 'Updated ' + new Date(scanMeta.at).toLocaleTimeString('en-GB') : 'Not scanned yet';
    el.innerHTML = `
      <div class="summary-card">
        <div class="summary-label-row"><div class="summary-label">Scan</div><span class="summary-pct">${state.prices ? 'ready' : 'idle'}</span></div>
        <div class="summary-value">${state.prices ? num(state.prices.length) : '—'}</div>
        <div class="summary-note">${scanText}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label-row"><div class="summary-label">Potential profit today</div><span class="summary-pct">top 25</span></div>
        <div class="summary-value">${state.prices ? num(potential) : '—'}</div>
        <div class="summary-note">Liquidity-limited flips</div>
      </div>
      <div class="summary-card">
        <div class="summary-label-row"><div class="summary-label">Crafts with your materials</div><span class="summary-pct">${state.crafts.length || '—'}</span></div>
        <div class="summary-value">${state.crafts.length ? num(state.crafts.length) : '—'}</div>
        <div class="summary-note">${state.account ? 'Account loaded' : 'Scan account'}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label-row"><div class="summary-label">Watched items</div><span class="summary-pct">${state.watch.length}</span></div>
        <div class="summary-value">${num(state.watch.length)}</div>
        <div class="summary-note">Bookmarked prices</div>
      </div>`;
  }

  function refreshFlipIcons() {
    prepareIcons(state.flips.slice(0, 150).map((f) => f.id))
      .then(() => { renderFlips(); renderCrafts(); })
      .catch(() => {});
  }

  function renderFlips() {
    const host = $('#flipFlips');
    if (!host) return;
    if (!state.prices) { host.innerHTML = '<p class="t-empty">No price scan yet. Press “Scan TP” to pull the current market.</p>'; return; }
    if (!state.flips.length) { host.innerHTML = '<p class="t-empty">No positive flips at the current prices.</p>'; return; }
    const rows = state.flips.slice(0, 120);
    host.innerHTML = `<table class="t-table">
      <thead><tr><th>Item</th><th class="num">Buy</th><th class="num">Sell</th><th class="num">Profit/u</th><th class="num">Margin</th><th class="num">ROI</th><th class="num">Volume</th><th class="num">Potential</th><th></th></tr></thead>
      <tbody>${rows.map((f) => {
        const watched = state.watch.includes(f.id);
        return `<tr data-id="${f.id}">
          <td><span class="icon-slot">${iconFor(f.id) ? `<img src="${esc(iconFor(f.id))}" alt="" loading="lazy" />` : '◆'}</span><span class="item-cell">${esc(nameFor(f.id))}</span></td>
          <td class="num">${num(f.buy)}</td><td class="num">${num(f.sell)}</td>
          <td class="num pos">${num(f.profit)}</td><td class="num">${Math.round(f.margin * 100)}%</td>
          <td class="num">${Math.round(f.roi * 100)}%</td><td class="num">${num(f.volume)}</td>
          <td class="num pos">${num(f.potential)}</td>
          <td><button class="star ${watched ? 'on' : ''}" data-watch="${f.id}" title="${watched ? 'Remove from watchlist' : 'Watch this item'}">${watched ? '★' : '☆'}</button></td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <p class="t-note">Profit = sell price × 0.85 − buy price. Margin and ROI follow FlipOut's definitions. Potential = profit × the smaller of buy/sell quantity. Showing the top ${rows.length} of ${state.flips.length}.</p>`;
  }

  function renderCrafts() {
    const host = $('#flipCraftsHost');
    if (!host) return;
    if (!state.recipes || !state.account) {
      host.innerHTML = '<p class="t-empty">Scan your recipes and account to see crafts your materials can mostly cover.</p>';
      return;
    }
    if (!state.crafts.length) { host.innerHTML = '<p class="t-empty">No profitable craft found with your current materials.</p>'; return; }
    const rows = state.crafts.slice(0, 120);
    host.innerHTML = `<table class="t-table">
      <thead><tr><th>Recipe / output</th><th class="num">Ingredient cost</th><th class="num">Your materials cover</th><th class="num">Net cost</th><th class="num">Profit/craft</th><th class="num">Cash profit</th><th class="num">Coverage</th><th></th></tr></thead>
      <tbody>${rows.map((c) => {
        const watched = state.watch.includes(c.outputId);
        return `<tr data-id="${c.outputId}">
          <td><span class="icon-slot">${iconFor(c.outputId) ? `<img src="${esc(iconFor(c.outputId))}" alt="" loading="lazy" />` : '◆'}</span><span class="item-cell">${esc(nameFor(c.outputId))} <span class="muted-cell">· recipe ${num(c.id)}</span></span></td>
          <td class="num">${num(c.cost)}</td><td class="num">${num(c.covered)}</td><td class="num">${num(c.netCost)}</td>
          <td class="num pos">${num(c.profit)}</td><td class="num pos">${num(c.cashProfit)}</td>
          <td class="num">${Math.round(c.coverage * 100)}%</td>
          <td><button class="star ${watched ? 'on' : ''}" data-watch="${c.outputId}" title="${watched ? 'Remove from watchlist' : 'Watch this item'}">${watched ? '★' : '☆'}</button></td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <p class="t-note">Ingredient cost uses buy-order prices. “Your materials cover” values what you already own at those prices. Cash profit assumes you craft and sell the output; it nets off ingredients you already have.</p>`;
  }

  function renderWatch() {
    const host = $('#flipWatch');
    if (!host) return;
    if (!state.prices) { host.innerHTML = '<p class="t-empty">Scan prices before the watchlist can show values.</p>'; return; }
    const map = new Map(state.prices.map((p) => [String(p.id), p]));
    const rows = state.watch.map((id) => ({ id, p: map.get(String(id)) })).filter((x) => x.p);
    if (!rows.length) { host.innerHTML = '<p class="t-empty">No watched items yet. Press the star on any flip or craft.</p>'; return; }
    host.innerHTML = `<table class="t-table">
      <thead><tr><th>Item</th><th class="num">Sell price</th><th class="num">Since watching</th><th class="num">Buy quantity</th><th class="num">Sell quantity</th><th></th></tr></thead>
      <tbody>${rows.map(({ id, p }) => {
        const meta = state.watchMeta[id];
        const base = meta && meta.price ? meta.price : null;
        const change = base == null ? null : p.sells.unit_price - base;
        return `<tr data-id="${id}">
          <td><span class="icon-slot">${iconFor(id) ? `<img src="${esc(iconFor(id))}" alt="" loading="lazy" />` : '◆'}</span><span class="item-cell">${esc(nameFor(id))}</span></td>
          <td class="num">${num(p.sells.unit_price)}</td>
          <td class="num ${change && change > 0 ? 'pos' : change && change < 0 ? 'neg' : ''}">${change == null ? '—' : signed(change)}</td>
          <td class="num">${num(p.buys.quantity)}</td><td class="num">${num(p.sells.quantity)}</td>
          <td><button class="btn ghost" data-unwatch="${id}">Remove</button></td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <p class="t-note">Watchlist is stored in this browser. “Since watching” compares the current sell price with the price when you bookmarked the item.</p>`;
  }

  function renderHistory() {
    const host = $('#flipHistory');
    if (!host) return;
    if (!state.history.length) { host.innerHTML = '<p class="t-empty">No finished flip sessions yet.</p>'; return; }
    host.innerHTML = '<ul class="t-history">' + state.history.slice(0, 10).map((r) => `<li>
      <div><div class="t-htitle">${dur(r.endAt - r.startAt)} · ${signed(r.goldDelta)} gold</div>
      <div class="t-hsub">${stamp(r.startAt)} · ${r.lines} material lines · ${r.gained >= 0 ? '+' : ''}${num(r.gained)} gained / ${num(r.lost)} lost</div></div>
      <div class="t-hvals">${num(r.startGold)} → ${num(r.endGold)}</div>
    </li>`).join('') + '</ul>';
  }

  function renderReport(r) {
    const host = $('#flipReport');
    if (!host) return;
    if (!r) { host.innerHTML = '<p class="t-empty">Finish a session to see the report.</p>'; return; }
    const moves = r.moves.slice(0, 30);
    host.innerHTML = `<div class="t-report-grid">
      <div class="summary-card"><div class="summary-label">Duration</div><div class="summary-value">${dur(r.endAt - r.startAt)}</div><div class="summary-note">${stamp(r.startAt)} → ${stamp(r.endAt)}</div></div>
      <div class="summary-card"><div class="summary-label">Gold</div><div class="summary-value">${signed(r.goldDelta)}</div><div class="summary-note">${num(r.startGold)} → ${num(r.endGold)} · ${num(r.goldPerHour)}/hour</div></div>
      <div class="summary-card"><div class="summary-label">Materials</div><div class="summary-value">${r.lines}</div><div class="summary-note">${num(r.gained)} gained / ${num(r.lost)} lost</div></div>
      <div class="summary-card"><div class="summary-label">Changed lines</div><div class="summary-value">${num(r.lines)}</div><div class="summary-note">${num(r.startMaterials)} → ${num(r.endMaterials)} total</div></div>
    </div>
    <div class="t-actions"><button class="btn ghost" data-csv-report="${r.id}">Export CSV</button></div>
    <table class="t-table" style="margin-top:14px"><thead><tr><th>Item ID</th><th class="num">Start</th><th class="num">Now</th><th class="num">Change</th></tr></thead>
      <tbody>${moves.map((m) => `<tr><td>${esc(nameFor(m.id))}</td><td class="num">${num(m.start)}</td><td class="num">${num(m.now)}</td><td class="num ${m.delta > 0 ? 'pos' : m.delta < 0 ? 'neg' : ''}">${signed(m.delta)}</td></tr>`).join('')}</tbody>
    </table>`;
  }

  function buildReport(start, end) {
    const goldDelta = end.gold - start.gold;
    const hours = Math.max(0, (end.at - start.at) / 3600000);
    const moves = Object.keys(end.counts).map((k) => ({ id: k, start: start.counts[k] || 0, now: end.counts[k] || 0, delta: (end.counts[k] || 0) - (start.counts[k] || 0) }))
      .filter((m) => m.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const gained = moves.filter((m) => m.delta > 0).reduce((s, m) => s + m.delta, 0);
    const lost = moves.filter((m) => m.delta < 0).reduce((s, m) => s + m.delta, 0);
    return {
      id: 'flip_' + start.at, startAt: start.at, endAt: end.at,
      startGold: start.gold, endGold: end.gold, goldDelta, hours,
      goldPerHour: hours > 0 ? Math.round(goldDelta / hours) : 0,
      startMaterials: materialTotal(start.counts), endMaterials: materialTotal(end.counts),
      moves, gained, lost, lines: moves.length,
    };
  }

  function csvReport(r) {
    const rows = [
      ['Flip Out session report'], ['Started', stamp(r.startAt)], ['Finished', stamp(r.endAt)],
      ['Duration', dur(r.endAt - r.startAt)], ['Gold start', r.startGold], ['Gold end', r.endGold],
      ['Gold change', r.goldDelta], ['Gold per hour', r.goldPerHour],
      ['Material lines changed', r.lines], ['Items gained', r.gained], ['Items lost', r.lost],
      [], ['Item ID', 'Start', 'Now', 'Change'],
    ];
    r.moves.forEach((m) => rows.push([m.id, m.start, m.now, m.delta]));
    const text = rows.map((row) => row.map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([text], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'flip-out-' + new Date(r.startAt).toISOString().slice(0, 10) + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function setScan(text, busy) {
    const status = $('#flipScanStatus');
    if (status) { status.textContent = text; status.className = 'scan-copy ' + (busy ? 'warn' : ''); }
    const btn = $('#flipScan');
    if (btn) btn.disabled = !!busy;
  }

  async function scanPrices(onProgress) {
    setScan('Scanning the Trading Post…', true);
    const ids = await getJSON('/commerce/prices');
    const out = [];
    let done = 0;
    for (const batch of chunk(ids, 200)) {
      const data = await getJSON('/commerce/prices', { ids: batch.join(',') });
      out.push(...data);
      done += batch.length;
      if (onProgress) onProgress(done, ids.length);
      setScan(`Scanning the Trading Post… ${done}/${ids.length}`, true);
      await sleep(80);
    }
    await idbSet('prices', 'all', out);
    await idbSet('kv', 'pricesMeta', { at: Date.now(), count: out.length });
    state.prices = out;
    state.priceMeta = { at: Date.now(), count: out.length };
    computeFlips();
    renderSummary(); renderFlips(); renderWatch();
    setScan('Prices ready · ' + num(out.length) + ' items', false);
  }

  async function scanRecipes(onProgress) {
    setScan('Scanning recipes…', true);
    const ids = await getJSON('/recipes');
    const out = [];
    let done = 0;
    for (const batch of chunk(ids, 200)) {
      const data = await getJSON('/recipes', { ids: batch.join(',') });
      out.push(...data);
      done += batch.length;
      if (onProgress) onProgress(done, ids.length);
      setScan(`Scanning recipes… ${done}/${ids.length}`, true);
      await sleep(80);
    }
    await idbSet('recipes', 'all', out);
    await idbSet('kv', 'recipeMeta', { at: Date.now(), count: out.length });
    state.recipes = out;
    state.recipeMeta = { at: Date.now(), count: out.length };
    setScan('Recipes ready · ' + num(out.length), false);
  }

  async function ensurePrices() {
    if (state.prices) return;
    const meta = await idbGet('kv', 'pricesMeta');
    if (meta && Date.now() - meta.at < PRICES_TTL) {
      state.priceMeta = meta;
      state.prices = await idbGet('prices', 'all');
      computeFlips(); renderSummary(); renderFlips(); renderWatch();
      refreshFlipIcons();
      setScan('Prices ready · ' + num(state.prices.length) + ' items', false);
      return;
    }
    const ids = await getJSON('/commerce/prices');
    const out = [];
    let done = 0;
    for (const batch of chunk(ids, 200)) {
      const data = await getJSON('/commerce/prices', { ids: batch.join(',') });
      out.push(...data);
      done += batch.length;
      setScan(`Scanning the Trading Post… ${done}/${ids.length}`, true);
      await sleep(80);
    }
    await idbSet('prices', 'all', out);
    await idbSet('kv', 'pricesMeta', { at: Date.now(), count: out.length });
    state.prices = out;
    state.priceMeta = { at: Date.now(), count: out.length };
    computeFlips(); renderSummary(); renderFlips(); renderWatch();
    refreshFlipIcons();
    setScan('Prices ready · ' + num(out.length) + ' items', false);
  }

  let craftsBusy = false;

  async function prepareRecipeNames() {
    const ids = new Set();
    state.recipes.forEach((r) => {
      if (r.output_item_id != null) ids.add(String(r.output_item_id));
      (r.ingredients || []).forEach((i) => ids.add(String(i.item_id)));
    });
    await fetchItems([...ids]);
  }

  async function ensureCrafts() {
    if (craftsBusy) return;
    craftsBusy = true;
    try {
      if (!state.prices) await ensurePrices();
      if (!state.account) {
        setScan('Loading your account…', true);
        state.account = await fetchAccount();
      }
      if (!state.recipes) {
        const meta = await idbGet('kv', 'recipeMeta');
        if (meta && Date.now() - meta.at < RECIPES_TTL) {
          state.recipeMeta = meta;
          state.recipes = await idbGet('recipes', 'all');
        } else {
          setScan('Scanning recipes…', true);
          const ids = await getJSON('/recipes');
          const out = [];
          let done = 0;
          for (const batch of chunk(ids, 200)) {
            const data = await getJSON('/recipes', { ids: batch.join(',') });
            out.push(...data);
            done += batch.length;
            state.recipes = out;
                      if (done % 1000 < 200) {
                        prepareRecipeNames().then(() => { computeCrafts(); renderCrafts(); renderSummary(); }).catch(() => {});
                      }
            setScan(`Scanning recipes… ${done}/${ids.length}`, true);
            await sleep(40);
          }
          await idbSet('recipes', 'all', out);
          await idbSet('kv', 'recipeMeta', { at: Date.now(), count: out.length });
          state.recipeMeta = { at: Date.now(), count: out.length };
        }
      }
      await prepareRecipeNames().catch(() => {});
      computeCrafts(); renderSummary(); renderCrafts();
      const ids = [...new Set([
        ...state.crafts.slice(0, 150).map((c) => c.outputId),
        ...state.crafts.slice(0, 150).flatMap((c) => c.ingredients.map((i) => i.item_id)),
      ])];
      prepareIcons(ids).then(() => renderCrafts()).catch(() => {});
      setScan('Account loaded · ' + num(state.account.counts && Object.keys(state.account.counts).length) + ' lines', false);
    } catch (e) {
      setScan('Account/recipe error: ' + e.message, false);
    } finally { craftsBusy = false; }
  }

  function startTicker() {
    stopTicker();
    state.ticker = setInterval(() => {
      const t = $('#flipTimer');
      if (t && state.running) t.textContent = dur(Date.now() - state.startAt);
    }, 1000);
  }
  function stopTicker() { if (state.ticker) clearInterval(state.ticker); state.ticker = null; }
  function startPolling() {
    stopPolling();
    state.poll = setInterval(() => { if (state.running) refreshSession(); }, 60000);
  }
  function stopPolling() { if (state.poll) clearInterval(state.poll); state.poll = null; }

  async function refreshSession() {
    if (!state.running) return;
    try {
      state.current = await fetchAccount();
      const t = $('#flipTimer');
      if (t) t.textContent = dur(Date.now() - state.startAt);
      const s = $('#flipStatus');
      if (s) s.textContent = 'Running · gold ' + num(state.current.gold);
    } catch (e) {
      const s = $('#flipStatus');
      if (s) s.textContent = 'Refresh error: ' + e.message;
    }
  }

  async function startSession() {
    const btn = $('#flipStart');
    if (btn) btn.disabled = true;
    try {
      if (!state.account) state.account = await fetchAccount();
      state.start = state.account;
      state.startAt = Date.now();
      state.running = true;
      const t = $('#flipTimer'); if (t) t.textContent = '00:00:00';
      const s = $('#flipStatus'); if (s) s.textContent = 'Session running · gold ' + num(state.account.gold);
      const f = $('#flipFinish'); if (f) f.disabled = false;
      startTicker(); startPolling();
    } catch (e) {
      const s = $('#flipStatus'); if (s) s.textContent = e.message;
    } finally { if (btn) btn.disabled = false; }
  }

  async function finishSession() {
    const btn = $('#flipFinish');
    if (btn) btn.disabled = true;
    try {
      if (!state.start) throw new Error('No session running.');
      state.current = await fetchAccount();
      const report = buildReport(state.start, state.current);
      state.lastReport = report;
      state.history.unshift(report);
      saveHistory();
      renderReport(report); renderHistory();
      const s = $('#flipStatus'); if (s) s.textContent = 'Session finished · report below';
      const t = $('#flipTimer'); if (t) t.textContent = dur(report.endAt - report.startAt);
      stopTicker(); stopPolling(); state.running = false;
      const f = $('#flipFinish'); if (f) f.disabled = true;
      const st = $('#flipStart'); if (st) st.textContent = 'Start session';
    } catch (e) {
      const s = $('#flipStatus'); if (s) s.textContent = e.message;
    } finally { if (btn) btn.disabled = false; }
  }

  function toggleWatch(id) {
    const i = state.watch.indexOf(id);
    if (i >= 0) {
      state.watch.splice(i, 1);
      delete state.watchMeta[id];
    } else {
      const p = (state.prices || []).find((x) => x.id === id);
      if (!p) return;
      state.watch.push(id);
      state.watchMeta[id] = { price: p.sells ? p.sells.unit_price : 0, at: Date.now() };
    }
    saveWatch(); saveWatchMeta(); renderWatch(); renderSummary(); renderFlips(); renderCrafts();
  }

  function shell() {
    return `
      <div class="crumbs">Flip Out · Dashboard</div>
      <h1>Flip Out<span class="underline"></span></h1>
      <p class="sub">Daily flips, crafts your materials can cover, and a watchlist — every row aimed at turning gold.</p>

      <section class="summary" id="flipSummary"></section>

      <details class="panel" open>
        <summary class="panel-head"><h2>Daily flips</h2><p class="muted">Buy orders · sell listings · 15% TP tax</p></summary>
        <div class="panel-body">
          <div class="t-row">
            <button type="button" class="btn primary" id="flipScan">Scan TP</button>
            <span class="t-meta" id="flipScanStatus">Press “Scan TP” to pull the current market.</span>
          </div>
          <div class="scanbar"><i id="flipScanBar"></i></div>
          <div id="flipFlips"></div>
        </div>
      </details>

      <details class="panel" open>
        <summary class="panel-head"><h2>Profits with your materials</h2><p class="muted">Recipes your inventory can mostly cover</p></summary>
        <div class="panel-body">
          <div class="t-row">
            <button type="button" class="btn ghost" id="flipCrafts">Scan recipes &amp; account</button>
            <span class="t-meta">Uses the API key in Settings and the current market.</span>
          </div>
          <div id="flipCraftsHost"></div>
        </div>
      </details>

      <details class="panel">
        <summary class="panel-head"><h2>Watchlist</h2><p class="muted">Items you are bookmarking to watch</p></summary>
        <div class="panel-body"><div id="flipWatch"></div></div>
      </details>

      <details class="panel">
        <summary class="panel-head"><h2>Flip session</h2><p class="muted">Log a flipping run and finish with a report</p></summary>
        <div class="panel-body">
          <div class="t-row">
            <button type="button" class="btn primary" id="flipStart">Start session</button>
            <button type="button" class="btn ghost" id="flipFinish" disabled>Finish session</button>
            <span class="t-timer" id="flipTimer">00:00:00</span>
            <span class="t-meta" id="flipStatus">Ready</span>
          </div>
          <div id="flipReport"></div>
          <div id="flipHistory" style="margin-top:16px"></div>
        </div>
      </details>

      <details class="panel">
        <summary class="panel-head"><h2>Data &amp; privacy</h2><p class="muted">How this page works</p></summary>
        <div class="panel-body">
          <p class="t-note">Prices come from the public GW2 commerce API; recipes from the public recipe API. Material and account data use your API key, stored only in this browser and sent only to api.guildwars2.com. The price scan is cached for six hours; recipes for twelve. Icons are pulled from the GW2 Wiki where a file exists, with the game icon as a fallback.</p>
          <p class="t-note">The scan requests the catalog in batches; the first scan can take a minute or two. The page never posts your key anywhere else.</p>
        </div>
      </details>

      <p class="t-note">Mock-up logic ported from FlipOut · Data from api.guildwars2.com and the GW2 Wiki. Not affiliated with ArenaNet.</p>
     `;
  }

  function bind() {
    const root = $('#flipRoot');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = '1';

    root.addEventListener('click', async (e) => {
      const watch = e.target.closest('[data-watch]');
      if (watch) { toggleWatch(Number(watch.dataset.watch)); return; }
      const unwatch = e.target.closest('[data-unwatch]');
      if (unwatch) { toggleWatch(Number(unwatch.dataset.unwatch)); return; }
      if (e.target.closest('#flipScan')) { try { await scanPrices(); } catch (err) { setScan('Scan failed: ' + err.message, false); } return; }
      if (e.target.closest('#flipCrafts')) { try { await ensureCrafts(); } catch (err) { setScan('Account/recipe error: ' + err.message, false); } return; }
      if (e.target.closest('#flipStart')) { await startSession(); return; }
      if (e.target.closest('#flipFinish')) { await finishSession(); return; }
      const csv = e.target.closest('[data-csv-report]');
      if (csv) { const r = state.history.find((x) => x.id === csv.dataset.csvReport) || state.lastReport; if (r) csvReport(r); return; }
    });
  }

  async function show() {
    const root = $('#flipRoot');
    if (!root) return;
    if (!root.dataset.ready) { root.innerHTML = shell(); bind(); root.dataset.ready = '1'; }
    root.hidden = false;
    renderSummary(); renderFlips(); renderCrafts(); renderWatch(); renderHistory();
    if (state.running) { startTicker(); startPolling(); } else { stopTicker(); stopPolling(); }
    if (!state.prices && !state.scanBusy) {
      state.scanBusy = true;
      ensurePrices().catch((err) => setScan('Scan failed: ' + err.message, false)).finally(() => { state.scanBusy = false; });
    }
    window.scrollTo(0, 0);
  }

  XP.addRealm('flip', {
    name: 'Flip Out', glyph: '⚔', views: [['dashboard', 'Dashboard']],
    root: (() => { const r = document.createElement('section'); r.className = 'flip-page'; r.id = 'flipRoot'; r.hidden = true; return r; })(),
    art: 'art/istan.jpg',
    badge: () => (state.running ? '●' : ''),
    show,
  });
})();