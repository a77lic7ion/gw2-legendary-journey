/*
 * Materials tracking: aggregates account data against the Vision recipe and renders
 * the recipe tree. Pure data in / HTML out; no network calls, so it can be previewed
 * with fixtures and tested in Node.
 */
(function (global) {
  'use strict';


  const TUTORIALS = [
    {
      title: 'GuildJen — Legendary Accessory Vision Guide (full step-by-step)',
      meta: 'The complete ordered route: prerequisites, six collections, Farsight, Mystic Tribute, both gifts and the final forge',
      url: 'https://guildjen.com/legendary-accessory-vision-guide/'
    },
    {
      title: 'Wiki — Vision (recipe & materials)',
      meta: 'Official wiki: full Mystic Forge recipe, map currencies, Mystic Clover sources and time-gated materials',
      url: 'https://wiki.guildwars2.com/wiki/Vision'
    },
    {
      title: 'Wiki — Vision II: Farsight (20 LS4 insights)',
      meta: 'All 24 eligible mastery insights with nearest waypoints, plus the four you cannot kneel at',
      url: 'https://wiki.guildwars2.com/wiki/Vision_II:_Farsight'
    },
    {
      title: 'GuildJen — Legendary Accessory Aurora Guide',
      meta: 'The LWS3 route: Gleam of Sentience, Awakening, 21 Empowering infusions, both gifts and the final forge',
      url: 'https://guildjen.com/legendary-accessory-aurora-guide/'
    },
    {
      title: 'Wiki — Aurora (recipe & materials)',
      meta: 'Official wiki: Aurora Mystic Forge recipe, full material list and the 21 insight infusion items',
      url: 'https://wiki.guildwars2.com/wiki/Aurora'
    },
    {
      title: 'Vision Legendary Accessory Guide for Guild Wars 2',
      meta: 'YouTube · MuklukYoutube · full walkthrough: requirements, the six collections, Vision II and the final combine',
      url: 'https://www.youtube.com/watch?v=Yupb6EUq1E0'
    },
    {
      title: 'GW2 Vision, Making a Legendary Trinket',
      meta: 'YouTube · AyinMaiden · component-by-component: Mystic Tribute, Gift of Prescience, Gift of Arid Mastery, final craft',
      url: 'https://www.youtube.com/watch?v=6gfR8gSUd40'
    },
    {
      title: 'How To Complete Vision I & II Achievement In Efficient Way',
      meta: 'YouTube · achievement route: Skyscale, Brandstone Research, the six collections and the 20 /kneel insights',
      url: 'https://www.youtube.com/watch?v=fl1Lznlkiis'
    },
    {
      title: 'GW2 Craft Gift of Mastery',
      meta: 'YouTube · the Gift of Mastery parts: Bloodstone Shard, Spirit Shards, Gift of Battle and the map-currency gift',
      url: 'https://www.youtube.com/watch?v=C7BgVzRc2QE'
    },
    {
      title: 'How To Craft Legendaries CHEAP in Guild Wars 2',
      meta: 'YouTube · general legendary cost and component strategy, including the Gift of Mastery',
      url: 'https://www.youtube.com/watch?v=T4QRChyC8CA'
    }
  ];

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmt(n) {
    return Number(n || 0).toLocaleString('en-GB');
  }

  // item_id -> total owned, from material storage, shared inventory, bank and wallet.
  function aggregate(materials, inventory, bank, wallet) {
    const owned = {};
    function add(key, qty) {
      const n = Number(qty) || 0;
      if (n > 0) owned[key] = (owned[key] || 0) + n;
    }
    // The API returns flat item lists ({id, count}); empty slots may be null.
    // Some clients wrap them in slots with an .items array, so support both.
    function addList(list) {
      (list || []).forEach(function (slot) {
        if (!slot) return;
        if (Array.isArray(slot.items)) {
          slot.items.forEach(function (item) { if (item) add(item.id, item.count || 1); });
        } else if (slot.id != null) {
          add(slot.id, slot.count || 1);
        }
      });
    }
    addList(materials);
    addList(inventory);
    addList(bank);
    (wallet || []).forEach(function (row) {
      if (row && row.id != null) add('cur:' + row.id, row.value);
    });
    return owned;
  }

  function isTracked(node) {
    return (node.kind === 'item' || node.kind === 'currency') && !(node.kids || []).length;
  }

  function resolveStatus(node) {
    if (node._status) return node._status;
    if (node.kind === 'locked') return 'locked';
    if (node.kind === 'vendor') return 'vendor';
    if (node.kind === 'craft') return 'craft';
    const kids = node.kids || [];
    if (!kids.length) return 'missing';
    let anyLocked = false, anyPartial = false, anyMissing = false, tracked = 0;
    kids.forEach(function (kid) {
      const s = resolveStatus(kid);
      if (s === 'locked') anyLocked = true;
      else if (s === 'partial') anyPartial = true;
      else if (s === 'missing') anyMissing = true;
      if (s === 'ready' || s === 'partial' || s === 'missing') tracked++;
    });
    if (anyLocked) return 'locked';
    if (tracked === 0) return 'craft';
    if (anyPartial) return 'partial';
    if (anyMissing) return 'missing';
    return 'ready';
  }

  // Allocate one inventory pool across the tree so shared materials are not double-counted.
  function compute(recipe, owned) {
    const nodes = [];
    function walk(node, depth, path) {
      nodes.push({ node, depth, path });
      (node.kids || []).forEach(function (kid) { walk(kid, depth + 1, path.concat(node.name)); });
    }
    (recipe.components || []).forEach(function (c) { walk(c, 0, []); });

    const remaining = Object.create(null);
    Object.keys(owned).forEach(function (k) { remaining[k] = owned[k]; });

    nodes.forEach(function (entry) {
      const node = entry.node;
      if (isTracked(node)) {
        const key = node.id;
        const need = Number(node.qty) || 0;
        const have = Math.max(0, Math.min(need, remaining[key] || 0));
        entry.need = need;
        entry.have = have;
        entry.status = have >= need ? 'ready' : have > 0 ? 'partial' : 'missing';
        remaining[key] = (remaining[key] || 0) - have;
      } else if (node.kind === 'locked' || node.kind === 'vendor' || node.kind === 'craft') {
        entry.need = Number(node.qty) || 0;
        entry.have = 0;
        entry.status = node.kind;
      } else {
        // Crafted component: its status comes from its children, not from inventory.
        entry.need = Number(node.qty) || 0;
        entry.have = 0;
        entry.status = null;
      }
    });

    nodes.forEach(function (entry) {
      entry.node._have = entry.have || 0;
      entry.node._need = entry.need || 0;
      entry.node._status = entry.status || null;
    });

    const components = (recipe.components || []).map(function (node) {
      return { node: node, status: resolveStatus(node), kids: node.kids || [] };
    });

    const leaves = nodes.filter(function (e) { return isTracked(e.node); });
    const nextSteps = leaves
      .filter(function (e) { return e.status === 'missing' || e.status === 'partial'; })
      .map(function (e) {
        return {
          name: e.node.name,
          need: e.need,
          have: e.have,
          short: Math.max(0, e.need - e.have),
          path: e.path
        };
      })
      .sort(function (a, b) { return b.short - a.short; });

    return { components: components, nextSteps: nextSteps, nodes: nodes };
  }

  function badge(status) {
    const labels = {
      ready: 'READY', partial: 'PARTIAL', missing: 'MISSING',
      locked: 'LOCKED', vendor: 'BUY', craft: 'CRAFT'
    };
    return `<span class="mat-badge ${status}">${labels[status] || status.toUpperCase()}</span>`;
  }

  function labelFor(node) {
    if (isTracked(node)) return `need ${fmt(node._need || node.qty)} · have ${fmt(node._have || 0)}`;
    if (node.kind === 'locked') return 'not trackable';
    if (node.kind === 'vendor') return 'buy from vendor';
    if (node.kind === 'craft') return 'crafting requirement';
    return 'craft';
  }

  function iconHtml(node, icons) {
    if (!node) return '';
    const id = node.id;
    const src = id != null ? icons[id] : null;
    // data-gw lets experience.js add the hover card and fill in any missing icon.
    let ref = '';
    if (typeof id === 'number') ref = 'items:' + id;
    else if (/^cur:/.test(String(id))) ref = 'currencies:' + String(id).slice(4);
    const attrs = ` data-gw="${ref}" data-gw-name="${escapeHtml(node.name)}"`;
    if (!src) return `<span class="mat-icon gw-slot"${attrs} aria-hidden="true"></span>`;
    return `<img class="mat-icon"${attrs} src="${escapeHtml(src)}" alt="" loading="lazy" width="24" height="24" />`;
  }

  function row(entry, isRoot, icons) {
    const node = entry.node;
    const status = resolveStatus(node);
    const detail = labelFor(node);
    const kids = node.kids && node.kids.length
      ? `<details class="mat-kids"${isRoot ? ' open' : ''}><summary><span class="mat-caret">▸</span> ${iconHtml(node, icons)} ${escapeHtml(node.name)} <span class="mat-qty">${detail}</span>${badge(status)}</summary><div class="mat-tree">${node.kids.map(function (kid) {
          return row({ node: kid, depth: (entry.depth || 0) + 1, path: (entry.path || []).concat(node.name) }, false, icons);
        }).join('')}</div></details>`
      : `<div class="mat-leaf">${iconHtml(node, icons)} ${escapeHtml(node.name)} <span class="mat-qty">${detail}</span>${badge(status)}</div>`;
    return `<div class="mat-row depth-${entry.depth || 0}">${kids}</div>`;
  }

  function render(component, options) {
    options = options || {};
    const node = component.node;
    const icons = options.icons || {};
    const blocked = (function count(n) {
      return (n.kids || []).reduce(function (sum, kid) {
        return sum + (kid.kind === 'locked' ? 1 : 0) + count(kid);
      }, 0);
    })(node);

    const head = `
      <div class="mat-head">
        <div class="mat-head-left">${iconHtml(node, icons)}
          <div>
            <h3>${escapeHtml(node.name)}</h3>
            <div class="mat-sub">Need ${fmt(node.qty)} · ${blocked ? `${blocked} locked item${blocked === 1 ? '' : 's'}` : 'recipe'}</div>
          </div>
        </div>
        ${badge(component.status)}
      </div>`;

    const body = (node.kids && node.kids.length)
      ? `<details class="mat-kids"${options.open ? ' open' : ''}><summary class="mat-break">Recipe breakdown</summary><div class="mat-tree">${node.kids.map(function (kid) {
          return row({ node: kid, depth: 1, path: [node.name] }, false, icons);
        }).join('')}</div></details>`
      : `<div class="mat-tree">${row({ node: node, depth: 0, path: [] }, true, icons)}</div>`;

    const note = node.note
      ? `<div class="mat-note">${(global.GW2_ENRICH && global.GW2_ENRICH.enrichText(node.note)) || escapeHtml(node.note)}</div>`
      : '';
    return `<article class="mat-card">${head}${body}${note}</article>`;
  }

  function renderAll(container, recipe, owned, options) {
    const icons = (options && options.icons) || {};
    const result = compute(recipe, owned);
    const counts = { ready: 0, partial: 0, missing: 0, locked: 0, vendor: 0, craft: 0 };
    result.components.forEach(function (c) { counts[c.status] = (counts[c.status] || 0) + 1; });

    const ready = counts.ready;
    const summary = `
      <div class="mat-summary">
        <div class="mat-summary-card">
          <div class="mat-summary-label">Components clear</div>
          <div class="mat-summary-value">${ready} <span class="small">/ ${result.components.length}</span></div>
          <div class="mat-summary-note">${counts.vendor} buyable · ${counts.partial} partial · ${counts.missing} missing · ${counts.locked} locked by achievement/reward track</div>
        </div>
        <div class="mat-summary-card">
          <div class="mat-summary-label">Shortfalls</div>
          <div class="mat-summary-value">${result.nextSteps.length} <span class="small">items short</span></div>
          <div class="mat-summary-note">Largest shortfalls first, shared materials allocated once.</div>
        </div>
      </div>`;

    const cards = result.components.map(function (c, i) {
      return render(c, { open: i === 0, icons });
    }).join('');

    const steps = result.nextSteps.length
      ? `<ol class="mat-steps">${result.nextSteps.slice(0, 6).map(function (s) {
          return `<li><strong>${escapeHtml(s.name)}</strong> — need ${fmt(s.need)}, have ${fmt(s.have)} <span class="muted">(short ${fmt(s.short)})</span> <span class="mat-path">${escapeHtml(s.path.join(' > '))}</span></li>`;
        }).join('')}</ol>`
      : `<p class="mat-empty">Nothing short in the tracked recipe.</p>`;

    const tutorials = `<div class="mat-next"><h4>Guides &amp; tutorials</h4><div class="mat-tuts">${TUTORIALS.map(function (t) {
      return `<a class="mat-tut" href="${escapeHtml(t.url)}" target="_blank" rel="noreferrer"><span><span class="mat-tut-title">${escapeHtml(t.title)}</span><span class="mat-tut-meta">${escapeHtml(t.meta)}</span></span><svg class="mat-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a>`;
    }).join('')}</div></div>`;

    container.innerHTML = `${summary}<div class="mat-grid">${cards}</div><div class="mat-next"><h4>Next steps</h4>${steps}</div>${tutorials}`;
    return result;
  }

  global.GW2Materials = { aggregate, compute, renderAll, resolveStatus, escapeHtml };
})(window);