/*
 * Vision recipe tree. Quantities are totals for the parent node, not per unit.
 * Item IDs are GW2 API item/currency IDs; currency nodes use the string "cur:<id>".
 */
(function (global) {
  'use strict';

  function C(name, id, qty, note) { return { name, id, qty, kind: 'item', note }; }
  function U(name, id, qty, note) { return { name, id: 'cur:' + id, qty, kind: 'currency', note }; }
  function LOCKED(name, qty, note) { return { name, id: 'locked:' + name, qty, kind: 'locked', note }; }
  function VENDOR(name, qty, note) { return { name, id: 'vendor:' + name, qty, kind: 'vendor', note }; }
  function CRAFT(name, qty, note) { return { name, id: 'craft:' + name, qty, kind: 'craft', note }; }

  const fangs = () => [C('Vicious Fang', 24357, 200), C('Large Fang', 24356, 500), C('Sharp Fang', 24355, 100), C('Fang', 24354, 100)];
  const scales = () => [C('Armored Scale', 24289, 200), C('Large Scale', 24288, 500), C('Smooth Scale', 24287, 100), C('Scale', 24286, 100)];
  const claws = () => [C('Vicious Claw', 24351, 200), C('Large Claw', 24350, 500), C('Sharp Claw', 24349, 100), C('Claw', 24348, 100)];
  const bones = () => [C('Ancient Bone', 24358, 200), C('Large Bone', 24341, 500), C('Heavy Bone', 24345, 100), C('Bone', 24344, 100)];
  const blood = () => [C('Vial of Powerful Blood', 24295, 200), C('Vial of Potent Blood', 24294, 500), C('Vial of Thick Blood', 24293, 100), C('Vial of Blood', 24292, 100)];
  const venom = () => [C('Powerful Venom Sac', 24283, 200), C('Potent Venom Sac', 24282, 500), C('Full Venom Sac', 24281, 100), C('Venom Sac', 24280, 100)];
  const totems = () => [C('Elaborate Totem', 24300, 200), C('Intricate Totem', 24299, 500), C('Engraved Totem', 24363, 100), C('Totem', 24298, 100)];
  const dust = () => [C('Pile of Crystalline Dust', 24277, 200), C('Pile of Incandescent Dust', 24276, 500), C('Pile of Luminous Dust', 24275, 100), C('Pile of Radiant Dust', 24274, 100)];

  const RECIPE = {
    name: 'Vision',
    components: [
      {
        name: 'Mystic Tribute', id: 71820, qty: 1, kind: 'item',
        kids: [
          { name: 'Gift of Condensed Might', id: 70867, qty: 2, kind: 'item', kids: [
            { name: 'Gift of Fangs', id: 75744, qty: 2, kind: 'item', kids: fangs() },
            { name: 'Gift of Scales', id: 75299, qty: 2, kind: 'item', kids: scales() },
            { name: 'Gift of Claws', id: 70801, qty: 2, kind: 'item', kids: claws() },
            { name: 'Gift of Bones', id: 71123, qty: 2, kind: 'item', kids: bones() },
            { name: 'Gift of Blood', id: 71655, qty: 2, kind: 'item', kids: blood() },
            { name: 'Gift of Venom', id: 71787, qty: 2, kind: 'item', kids: venom() },
            { name: 'Gift of Totems', id: 73236, qty: 2, kind: 'item', kids: totems() },
            { name: 'Gift of Dust', id: 73196, qty: 2, kind: 'item', kids: dust() }
          ]},
          { name: 'Mystic Clover', id: 19675, qty: 77, kind: 'item',
            note: 'Forge from 250 Mystic Coin + 250 Glob of Ectoplasm + 250 Obsidian Shard + 150 Spirit Shard, or buy from Lyhr/Ward Crafter Lucirae for 231 Mystic Coin + 385 Glob of Ectoplasm + 231 Obsidian Shard + 231 Spirit Shard.' },
          C('Mystic Coin', 19976, 250)
        ]
      },
      {
        name: 'Gift of Prescience', id: 90985, qty: 1, kind: 'item',
        kids: [
          { name: 'Gift of the Mists', id: 76427, qty: 1, kind: 'item', kids: [
            LOCKED('Gift of Battle', 1, 'Reward of the Gift of Battle Item Reward Track (WvW).')
          ]},
          C('Shard of Glory', 70820, 250)
        ]
      },
      {
        name: 'Gift of War', id: 71008, qty: 1, kind: 'item',
        kids: [C('Memory of Battle', 71581, 250)]
      },
      {
        name: 'Cube of Stabilized Dark Energy', id: 73137, qty: 1, kind: 'item',
        kids: [
          CRAFT('500 crafting', 1, '500 skill points in any one crafting discipline (level 500).'),
          C('Ball of Dark Energy', 71994, 1),
          C('Stabilizing Matrix', 73248, 75)
        ]
      },
      {
        name: 'Icy Runestone', id: 19676, qty: 100, kind: 'vendor',
        note: 'Buy from Rojan the Penitent for 100 gold total (northwest of Earthshake Waypoint).'
      },
      {
        name: 'Shattered Gift of Prescience', id: 91010, qty: 1, kind: 'locked',
        note: 'Reward of the Vision I: Awakening achievement.'
      },
      {
        name: 'Gift of Energy', id: 19623, qty: 1, kind: 'item',
        kids: [
          C('Pile of Crystalline Dust', 24277, 250),
          C('Pile of Incandescent Dust', 24276, 250),
          C('Pile of Luminous Dust', 24275, 250),
          C('Pile of Radiant Dust', 24274, 250)
        ]
      },
      {
        name: 'Gift of Arid Mastery', id: 91041, qty: 1, kind: 'item',
        kids: [
          { name: 'Gift of Crystalline Magic', id: 91124, qty: 1, kind: 'item', kids: [
            C('Kralkatite Ore', 86069, 100),
            C('Difluorite Crystal', 86977, 100),
            C('Inscribed Shard', 87645, 100),
            C('Bottle of Elonian Wine', 19663, 1)
          ]},
          { name: 'Gift of Ephemeral Magic', id: 91112, qty: 1, kind: 'item', kids: [
            C('Lump of Mistonium', 88955, 100),
            C('Branded Mass', 89537, 100),
            C('Mistborn Mote', 90783, 100),
            C('Bottle of Elonian Wine', 19663, 1)
          ]},
          { name: 'Bloodstone Shard', id: 20797, qty: 1, kind: 'item', kids: [
            U('Spirit Shard', 23, 200)
          ]},
          { name: 'Funerary Incense', id: 86093, qty: 100, kind: 'item',
            note: 'Buy with 300 Elegy Mosaic + 100 Obsidian Shard + 100 Glob of Ectoplasm + 100 Amalgamated Gemstone, or with 100 Crystalline Ingot (or trade contracts).' }
        ]
      },
      {
        name: 'Glimpse', id: 91035, qty: 1, kind: 'locked',
        note: 'Reward of the Vision II: Farsight achievement.'
      }
    ]
  };

  function flatten(node, out, path) {
    path = path || [];
    out.push({ node, path: path.concat(node.name) });
    (node.kids || []).forEach(function (kid) { flatten(kid, out, path.concat(node.name)); });
    return out;
  }

  global.GW2_RECIPE = {
    recipe: RECIPE,
    flatten: function () {
      const out = [];
      RECIPE.components.forEach(function (c) { flatten(c, out); });
      return out;
    }
  };
})(window);