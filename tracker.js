/* Session Tracker: start a session, watch wallet/materials, finish for a report. */
(() => {
  'use strict';
  const XP = window.GW2XP;
  if (!XP) return;

  const API = 'https://api.guildwars2.com/v2';
  const KEY_STORE = 'gw2_vision_tracker_api_key';
  const HIST_KEY = 'gw2_tracker_history_v1';
  const POLL_MS = 60000;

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

  const state = {
    running: false,
    startAt: 0,
    start: null,
    current: null,
    lastReport: null,
    history: [],
    ticker: null,
    poll: null,
  };

  try { state.history = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch (e) { state.history = []; }
  if (!Array.isArray(state.history)) state.history = [];

  function saveHistory() {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(state.history.slice(0, 20))); } catch (e) { /* storage unavailable */ }
  }

  function aggregate(materials, inventory, bank, wallet) {
    if (window.GW2Materials && GW2Materials.aggregate) {
      return GW2Materials.aggregate(materials, inventory, bank, wallet);
    }
    const out = {};
    const add = (list) => (list || []).forEach((s) => {
      if (!s) return;
      if (Array.isArray(s.items)) s.items.forEach((i) => { if (i && i.id != null) out[i.id] = (out[i.id] || 0) + (i.count || 1); });
      else if (s.id != null) out[s.id] = (out[s.id] || 0) + (s.count || 1);
    });
    add(materials); add(inventory); add(bank);
    (wallet || []).forEach((w) => { if (w && w.id != null) out['cur:' + w.id] = (out['cur:' + w.id] || 0) + (+w.value || 0); });
    return out;
  }

  async function fetchState() {
    const key = localStorage.getItem(KEY_STORE) || '';
    if (!key) throw new Error('No API key saved.');
    const q = '?access_token=' + encodeURIComponent(key);
    const get = async (path) => {
      const r = await fetch(API + path + q);
      if (!r.ok) throw new Error(path + ' → HTTP ' + r.status);
      return r.json();
    };
    const [wallet, materials, inventory, bank] = await Promise.all([
      get('/account/wallet'), get('/account/materials'), get('/account/inventory'), get('/account/bank'),
    ]);
    const counts = aggregate(materials, inventory, bank, wallet);
    const gold = (wallet || []).filter((w) => w && w.id === 1).reduce((s, w) => s + (+w.value || 0), 0);
    return { gold, materials: counts, at: Date.now() };
  }

  const materialTotal = (counts) => Object.keys(counts || {}).filter((k) => k.indexOf('cur:') !== 0)
    .reduce((s, k) => s + (counts[k] || 0), 0);

  function buildReport(start, end) {
    const hours = Math.max(0, (end.at - start.at) / 3600000);
    const goldDelta = end.gold - start.gold;
    const moves = Object.keys(end.materials || {})
      .filter((k) => k.indexOf('cur:') !== 0)
      .map((k) => ({ id: k, start: start.materials[k] || 0, now: end.materials[k] || 0, delta: (end.materials[k] || 0) - (start.materials[k] || 0) }))
      .filter((m) => m.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const gained = moves.filter((m) => m.delta > 0).reduce((s, m) => s + m.delta, 0);
    const lost = moves.filter((m) => m.delta < 0).reduce((s, m) => s + m.delta, 0);
    return {
      id: 'tr_' + start.at,
      startAt: start.at,
      endAt: end.at,
      startGold: start.gold,
      endGold: end.gold,
      startMaterials: materialTotal(start.materials),
      endMaterials: materialTotal(end.materials),
      goldDelta,
      hours,
      goldPerHour: hours > 0 ? Math.round(goldDelta / hours) : 0,
      moves,
      gained,
      lost,
      lines: moves.length,
    };
  }

  function csvReport(r) {
    const rows = [
      ['Session tracker report'],
      ['Started', stamp(r.startAt)],
      ['Finished', stamp(r.endAt)],
      ['Duration', dur(r.endAt - r.startAt)],
      ['Gold start', r.startGold],
      ['Gold end', r.endGold],
      ['Gold change', r.goldDelta],
      ['Gold per hour', r.goldPerHour],
      ['Material lines changed', r.lines],
      ['Items gained', r.gained],
      ['Items lost', r.lost],
      [],
      ['Item ID', 'Start', 'Now', 'Change'],
    ];
    r.moves.forEach((m) => rows.push([m.id, m.start, m.now, m.delta]));
    return rows.map((r2) => r2.map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
  }

  function downloadCsv() {
    const r = state.lastReport;
    if (!r) return;
    const blob = new Blob([csvReport(r)], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tracker-session-' + new Date(r.startAt).toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function shell() {
    return `
      <div class="tracker-head">
        <p class="crumbs">Tracker · Session</p>
        <h1>Session Tracker<span class="underline"></span></h1>
        <p class="sub">Start a session when you begin farming or crafting. The tracker watches your wallet, materials and inventory while you play, then writes a report when you finish.</p>
      </div>

      <details class="panel" open>
        <summary class="panel-head"><h2>Start / finish a session</h2><p class="muted" id="trStatus">Ready to start</p></summary>
        <div class="panel-body">
          <div class="t-row">
            <button type="button" class="btn btn-primary" id="trStart">Start session</button>
            <span class="t-timer" id="trTimer">00:00:00</span>
            <span class="t-meta" id="trMeta">No session running</span>
          </div>
          <p class="t-note" id="trNote">The snapshot is taken when you press Start. Gold and material changes are compared against it when you press Finish.</p>
          <div class="t-actions"><button type="button" class="btn ghost" id="trClear" hidden>Clear report</button></div>
        </div>
      </details>

      <section class="summary">
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Session time</div><span class="summary-pct" id="trTimePct">—</span></div>
          <div class="summary-value" id="trTime">00:00:00</div>
          <div class="summary-note" id="trTimeNote">Idle</div>
        </div>
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Wallet gold</div><span class="summary-pct" id="trGoldPct">—</span></div>
          <div class="summary-value" id="trGold">0</div>
          <div class="summary-note" id="trGoldNote">Snapshot taken at start</div>
        </div>
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Materials</div><span class="summary-pct" id="trMatPct">—</span></div>
          <div class="summary-value" id="trMat">0</div>
          <div class="summary-note" id="trMatNote">Account + inventory + bank</div>
        </div>
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Gold per hour</div><span class="summary-pct" id="trGphPct">—</span></div>
          <div class="summary-value" id="trGph">0</div>
          <div class="summary-note" id="trGphNote">Calculated on finish</div>
        </div>
      </section>

      <details class="panel">
        <summary class="panel-head"><h2>Live monitor</h2><p class="muted" id="trLiveMeta">Waiting for a session to start.</p></summary>
        <div class="panel-body">
          <table class="t-table">
            <thead><tr><th>Item</th><th class="num">Start</th><th class="num">Now</th><th class="num">Change</th></tr></thead>
            <tbody id="trLiveBody"><tr><td colspan="4" class="t-empty">Waiting for a session to start.</td></tr></tbody>
          </table>
          <p class="t-note">Gold comes from the wallet; materials from account materials, inventory and bank. The monitor refreshes every minute while a session runs.</p>
        </div>
      </details>

      <details class="panel">
        <summary class="panel-head"><h2>Report</h2><p class="muted" id="trReportMeta">Finish a session to generate a report.</p></summary>
        <div class="panel-body" id="trReport"><p class="t-empty">No report yet.</p></div>
      </details>

      <details class="panel">
        <summary class="panel-head"><h2>History</h2><p class="muted" id="trHistoryMeta">No sessions yet.</p></summary>
        <div class="panel-body"><ul class="t-history" id="trHistory"></ul></div>
      </details>
    `;
  }

  function renderReport(r) {
    const host = $('#trReport');
    if (!host) return;
    if (!r) { host.innerHTML = '<p class="t-empty">No report yet.</p>'; $('#trReportMeta').textContent = 'Finish a session to generate a report.'; return; }
    $('#trReportMeta').textContent = stamp(r.startAt) + ' → ' + stamp(r.endAt);
    host.innerHTML = `
      <div class="t-report-grid">
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Duration</div><span class="summary-pct">${dur(r.endAt - r.startAt)}</span></div>
          <div class="summary-value">${num(r.goldDelta)}</div>
          <div class="summary-note">Gold change</div>
        </div>
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Gold per hour</div><span class="summary-pct">${r.hours > 0 ? num(Math.round(r.hours)) + 'h' : '—'}</span></div>
          <div class="summary-value">${num(r.goldPerHour)}</div>
          <div class="summary-note">Average while tracking</div>
        </div>
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Materials gained</div><span class="summary-pct">${r.lines} lines</span></div>
          <div class="summary-value">${num(r.gained)}</div>
          <div class="summary-note">${num(Math.abs(r.lost))} lost across ${r.lines} line${r.lines === 1 ? '' : 's'}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label-row"><div class="summary-label">Gold</div><span class="summary-pct">${num(r.startGold)} → ${num(r.endGold)}</span></div>
          <div class="summary-value">${num(r.startGold)}</div>
          <div class="summary-note">Started at ${num(r.startGold)}</div>
        </div>
      </div>
      <div class="t-actions"><button type="button" class="btn ghost t-csv" id="trCsv">Export CSV</button></div>
      <table class="t-table" style="margin-top:16px">
        <thead><tr><th>Item ID</th><th class="num">Start</th><th class="num">Now</th><th class="num">Change</th></tr></thead>
        <tbody>${r.moves.slice(0, 40).map((m) => `<tr><td>${esc(m.id)}</td><td class="num">${num(m.start)}</td><td class="num">${num(m.now)}</td><td class="num ${m.delta > 0 ? 'pos' : m.delta < 0 ? 'neg' : ''}">${signed(m.delta)}</td></tr>`).join('') || '<tr><td colspan="4" class="t-empty">No material changes.</td></tr>'}</tbody>
      </table>
      <p class="t-note">Item IDs are Guild Wars 2 item IDs. Gold is the wallet's gold currency (id 1).</p>
    `;
    const csv = $('#trCsv'); if (csv) csv.addEventListener('click', downloadCsv);
  }

  function renderLive() {
    const body = $('#trLiveBody');
    if (!body) return;
    if (!state.running || !state.start || !state.current) {
      body.innerHTML = '<tr><td colspan="4" class="t-empty">Waiting for a session to start.</td></tr>';
      $('#trLiveMeta').textContent = 'Waiting for a session to start.';
      return;
    }
    const moves = Object.keys(state.current.materials || {})
      .filter((k) => k.indexOf('cur:') !== 0)
      .map((k) => ({ id: k, start: state.start.materials[k] || 0, now: state.current.materials[k] || 0, delta: (state.current.materials[k] || 0) - (state.start.materials[k] || 0) }))
      .filter((m) => m.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 40);
    const goldDelta = state.current.gold - state.start.gold;
    const rows = [`<tr><td>Wallet gold</td><td class="num">${num(state.start.gold)}</td><td class="num">${num(state.current.gold)}</td><td class="num ${goldDelta > 0 ? 'pos' : goldDelta < 0 ? 'neg' : ''}">${signed(goldDelta)}</td></tr>`]
      .concat(moves.map((m) => `<tr><td>${esc(m.id)}</td><td class="num">${num(m.start)}</td><td class="num">${num(m.now)}</td><td class="num ${m.delta > 0 ? 'pos' : 'neg'}">${signed(m.delta)}</td></tr>`));
    body.innerHTML = rows.length ? rows.join('') : '<tr><td colspan="4" class="t-empty">No changes since start yet.</td></tr>';
    $('#trLiveMeta').textContent = 'Running · updated ' + new Date(state.current.at).toLocaleTimeString('en-GB');
  }

  function renderHistory() {
    const list = $('#trHistory');
    if (!list) return;
    $('#trHistoryMeta').textContent = state.history.length ? `${state.history.length} saved session${state.history.length === 1 ? '' : 's'}` : 'No sessions yet.';
    if (!state.history.length) { list.innerHTML = '<li class="t-empty">No sessions yet. Finished sessions are stored in this browser.</li>'; return; }
    list.innerHTML = state.history.map((r) => `
      <li>
        <div><div class="t-htitle">${stamp(r.startAt)}</div><div class="t-hsub">${dur(r.endAt - r.startAt)} · ${num(r.lines)} material line${r.lines === 1 ? '' : 's'}</div></div>
        <div class="t-hvals">Gold ${signed(r.goldDelta)} · ${num(r.goldPerHour)}/h</div>
        <button type="button" class="btn ghost" data-load="${r.id}">View</button>
      </li>`).join('');
    $$('[data-load]', list).forEach((b) => b.addEventListener('click', () => {
      const r = state.history.find((x) => String(x.id) === b.dataset.load);
      if (!r) return;
      state.lastReport = r;
      renderReport(r);
      const rep = $('#trReport'); if (rep) rep.open = true;
      window.scrollTo({ top: rep ? rep.offsetTop - 20 : 0, behavior: 'smooth' });
    }));
  }

  function updateUI() {
    const running = state.running;
    const startEl = $('#trStart');
    if (startEl) startEl.textContent = running ? 'Finish session' : 'Start session';
    if (startEl) startEl.disabled = false;
    const timer = $('#trTimer');
    if (timer) timer.textContent = dur(running ? Date.now() - state.startAt : (state.lastReport ? state.lastReport.endAt - state.lastReport.startAt : 0));
    const meta = $('#trMeta');
    if (meta) meta.textContent = running ? 'Tracking since ' + stamp(state.startAt) : (state.lastReport ? 'Last finish ' + stamp(state.lastReport.endAt) : 'No session running');
    const status = $('#trStatus');
    if (status) status.textContent = running ? 'Session running' : (state.lastReport ? 'Last session finished' : 'Ready to start');

    const snap = running ? state.current : (state.lastReport ? { gold: state.lastReport.endGold } : null);
    const goldEl = $('#trGold'); if (goldEl) goldEl.textContent = num(snap ? snap.gold : 0);
    const goldNote = $('#trGoldNote');
    if (goldNote) goldNote.textContent = running ? 'Live now' : (state.lastReport ? 'Finished at ' + num(state.lastReport.endGold) : 'Snapshot taken at start');
    const matTotal = state.lastReport ? state.lastReport.endMaterials : (running && state.current ? materialTotal(state.current.materials) : 0);
    const matEl = $('#trMat'); if (matEl) matEl.textContent = num(matTotal);
    const matNote = $('#trMatNote');
    if (matNote) matNote.textContent = running ? 'Live now' : (state.lastReport ? 'Finished total' : 'Account + inventory + bank');
    const gphEl = $('#trGph'); if (gphEl) gphEl.textContent = num(state.lastReport ? state.lastReport.goldPerHour : 0);
    const gphNote = $('#trGphNote'); if (gphNote) gphNote.textContent = state.lastReport ? 'Last session' : 'Calculated on finish';

    const t = $('#trTime');
    if (t) t.textContent = dur(running ? Date.now() - state.startAt : (state.lastReport ? state.lastReport.endAt - state.lastReport.startAt : 0));
    const tn = $('#trTimeNote');
    if (tn) tn.textContent = running ? 'Tracking' : (state.lastReport ? 'Last session' : 'Idle');

    renderLive();
    renderReport(state.lastReport);
    renderHistory();
  }

  function startTicker() {
    stopTicker();
    state.ticker = setInterval(() => {
      const timer = $('#trTimer');
      if (timer) timer.textContent = dur(Date.now() - state.startAt);
    }, 1000);
  }
  function stopTicker() { if (state.ticker) clearInterval(state.ticker); state.ticker = null; }

  async function poll() {
    if (!state.running) return;
    try { state.current = await fetchState(); updateUI(); }
    catch (e) { /* keep the last good reading; the next tick retries */ }
  }
  function startPolling() { stopPolling(); state.poll = setInterval(poll, POLL_MS); }
  function stopPolling() { if (state.poll) clearInterval(state.poll); state.poll = null; }

  function setBusy(busy) {
    const b = $('#trStart');
    if (b) b.disabled = busy;
  }

  async function startSession() {
    if (state.running) return finishSession();
    const key = localStorage.getItem(KEY_STORE) || '';
    if (!key) { XP.openSettings(); const n = $('#trNote'); if (n) n.textContent = 'Add your API key in Settings first, then come back and press Start.'; return; }
    setBusy(true);
    const n = $('#trNote');
    if (n) n.textContent = 'Reading your wallet, materials, inventory and bank…';
    try {
      const snap = await fetchState();
      state.start = snap;
      state.current = snap;
      state.startAt = snap.at;
      state.lastReport = null;
      state.running = true;
      startTicker();
      startPolling();
      updateUI();
      if (n) n.textContent = 'Snapshot taken. Tracking while you play.';
    } catch (e) {
      state.running = false;
      if (n) n.textContent = 'Could not read your account: ' + e.message;
    } finally { setBusy(false); }
  }

  async function finishSession() {
    if (!state.running) return;
    state.running = false;
    stopTicker();
    stopPolling();
    const n = $('#trNote');
    if (n) n.textContent = 'Reading your final balances…';
    let end = state.current;
    try { end = await fetchState(); } catch (e) { /* keep the last reading */ }
    if (!end) end = { gold: state.start ? state.start.gold : 0, materials: state.start ? state.start.materials : {}, at: Date.now() };
    const report = buildReport(state.start, end);
    state.lastReport = report;
    state.history.unshift(report);
    saveHistory();
    updateUI();
    const rep = $('#trReport'); if (rep) rep.open = true;
    if (n) n.textContent = 'Session finished. Your report is below.';
  }

  function bind() {
    const start = $('#trStart');
    if (start) start.addEventListener('click', startSession);
    const clear = $('#trClear');
    if (clear) clear.addEventListener('click', () => {
      state.lastReport = null;
      updateUI();
      const rep = $('#trReport'); if (rep) rep.open = false;
      const n = $('#trNote'); if (n) n.textContent = 'Report cleared. Start a new session when you are ready.';
    });
  }

  const root = document.createElement('section');
  root.className = 'tracker-page';
  root.id = 'trackerRoot';
  root.hidden = true;

  XP.addRealm('tracker', {
    name: 'Tracker',
    glyph: '◷',
    views: [['session', 'Session']],
    root,
    art: 'art/istan.jpg',
    badge: () => (state.running ? '●' : ''),
    show(v) {
      if (!root.dataset.ready) { root.innerHTML = shell(); bind(); root.dataset.ready = '1'; }
      root.hidden = false;
      if (state.running) { startTicker(); startPolling(); } else { stopTicker(); stopPolling(); }
      updateUI();
      window.scrollTo(0, 0);
    },
  });
})();