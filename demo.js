/*
 * Demo mode — open the page with ?demo on the end of the address.
 * Shows the tracker with made-up account progress so the design can be
 * previewed without an API key. It keeps everything in memory, so it never
 * reads or overwrites a real saved key or checklist.
 */
(function () {
  'use strict';
  if (!/[?&]demo\b/.test(location.search)) return;

  var mem = {
    gw2_vision_tracker_api_key: 'DEMO-0000-DEMO-0000-DEMO-0000-DEMO',
    gw2_vision_tracker_insights: JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7, 8])
  };
  var P = Storage.prototype;
  P.getItem = function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; };
  P.setItem = function (k, v) { mem[k] = String(v); };
  P.removeItem = function (k) { delete mem[k]; };

  var achievements = [
    { id: 4762, current: 2, max: 6, done: false },
    { id: 4771, current: 9, max: 20, done: false },
    { id: 4765, current: 7, max: 7, done: true },
    { id: 4774, current: 7, max: 7, done: true },
    { id: 4760, current: 4, max: 7, done: false, bits: [0, 1, 2, 4] },
    { id: 4770, current: 1, max: 7, done: false, bits: [0] },
    { id: 3522, current: 3, max: 6, done: false },
    { id: 3489, current: 8, max: 21, done: false, bits: [0, 1, 2, 3, 4, 5, 6, 15] },
    { id: 3500, done: true, current: 1 },
    { id: 3529, done: true, current: 1 },
    { id: 3499, done: true, current: 1 },
    { id: 3491, done: false, current: 3, bits: [0, 1, 3] }
  ];

  var materials = [];
  for (var id = 24274; id <= 24363; id++) {
    materials.push({ id: id, category: 5, count: (id % 3 === 0) ? 250 : (id % 3 === 1 ? 120 : 40) });
  }
  var wallet = [];
  for (var c = 1; c <= 70; c++) wallet.push({ id: c, value: c === 1 ? 4200000 : 180 });

  var realFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    var u = String(url);
    if (u.indexOf('/v2/account/') === -1) return realFetch(url, opts);
    var body = [];
    if (u.indexOf('/account/achievements') !== -1) body = achievements;
    else if (u.indexOf('/account/materials') !== -1) body = materials;
    else if (u.indexOf('/account/wallet') !== -1) body = wallet;
    else if (u.indexOf('/account/legendaryarmory') !== -1) body = [{ id: 30698, count: 1 }, { id: 30687, count: 1 }, { id: 30691, count: 1 }, { id: 81908, count: 1 }, { id: 30684, count: 2 }];
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }, 250);
    });
  };
  window.GW2_DEMO = true;
})();
