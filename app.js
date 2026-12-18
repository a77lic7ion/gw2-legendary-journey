(() => {
  'use strict';

  // --- Config ---
  const STORAGE_KEY = 'gw2_vision_tracker_api_key';
  const REFRESH_KEY = 'gw2_vision_tracker_last_refresh';
  const INSIGHTS_KEY = 'gw2_vision_tracker_insights';
  const AUTO_KEY = 'gw2_vision_tracker_auto_refresh';
  const AUTO_NEXT_KEY = 'gw2_vision_tracker_auto_next';
  const SECTIONS_KEY = 'gw2_vision_tracker_sections';
  const REFRESH_MS = 15 * 60 * 1000;
  const API = 'https://api.guildwars2.com/v2';
  const WIKI = 'https://wiki.guildwars2.com/wiki/';

  const VISION_I_ID = 4762;
  const VISION_II_ID = 4771;
  const AURORA_I_ID = 3522;
  const AURORA_II_ID = 3489;

  // The 6 Vision I sub-collections in display order
  const COLLECTIONS = [
    { id: 4765, name: 'Visions of Istan',             map: 'Domain of Istan',     wiki: WIKI + 'Visions_of_Istan',             guide: 'https://guildjen.com/visions-of-istan-guide/' },
    { id: 4774, name: 'Visions of Sandswept Isles',   map: 'Sandswept Isles',     wiki: WIKI + 'Visions_of_Sandswept_Isles',   guide: 'https://guildjen.com/visions-of-sandswept-isles-guide/' },
    { id: 4760, name: 'Visions of Kourna',            map: 'Domain of Kourna',    wiki: WIKI + 'Visions_of_Kourna',            guide: 'https://guildjen.com/visions-of-kourna-guide/' },
    { id: 4770, name: 'Visions of Jahai',             map: 'Jahai Bluffs',        wiki: WIKI + 'Visions_of_Jahai',             guide: 'https://guildjen.com/visions-of-jahai-guide/' },
    { id: 4764, name: 'Visions of Thunderhead Peaks', map: 'Thunderhead Peaks',   wiki: WIKI + 'Visions_of_Thunderhead_Peaks', guide: 'https://guildjen.com/visions-of-thunderhead-peaks-guide/' },
    { id: 4757, name: 'Visions of Dragonfall',        map: 'Dragonfall',          wiki: WIKI + 'Visions_of_Dragonfall',        guide: 'https://guildjen.com/visions-of-dragonfall-guide/' },
  ];

  // The 24 kneelable LS4 mastery insights (only 20 needed) from the wiki list,
  // with closest waypoint and route tips from the GuildJen guide.
  const INSIGHTS = [
    { map: 'Domain of Istan', name: 'Istan Insight: Colossus of Palawadan', wp: 'Champion’s Dawn', code: 'BBoLAAA=', tip: 'Head to Churrhir Cliffs, Springer onto the cliff up north, then glide to the point.' },
    { map: 'Domain of Istan', name: 'Istan Insight: Pillar of the Faithless', wp: 'Champion’s Dawn', code: 'BBoLAAA=', tip: 'Follow the river south and climb the rock spire in the middle of town.' },
    { map: 'Domain of Istan', name: 'Istan Insight: The Wobbling Skies', wp: 'The Astralarium', code: 'BPoKAAA=', tip: 'Fly to the Corsair Flotilla; the mastery is inside the Alehounds’ airship.' },
    { map: 'Sandswept Isles', name: 'Sandswept Isles Insight: Atholma', wp: 'Atholma', code: 'BEMLAAA=', tip: 'Climb to the peak and channel the insight on the western side of Atholma.' },
    { map: 'Sandswept Isles', name: 'Sandswept Isles Insight: The Hunting Grounds', wp: 'Atholma', code: 'BEMLAAA=', tip: 'Springer to the top of the statue at Olma’s Legacy (code BD0LAAA=).' },
    { map: 'Sandswept Isles', name: 'Sandswept Isles Insight: Invariant Enclave', wp: 'Anniogel Encampment', code: 'BCULAAA=', tip: 'South of the Magnetics Lab (code BC0LAAA=). Jackal onto the floating platform from the pyramid to the west.' },
    { map: 'Domain of Kourna', name: 'Domain of Kourna Insight: Allied Encampment', wp: 'Allied Encampment', code: 'BFcLAAA=', tip: 'Head southwest, Springer up the external scaffolding; insight is on top of the tower under the canopy.' },
    { map: 'Domain of Kourna', name: 'Domain of Kourna Insight: Bokoss Prison Ruins', wp: 'Allied Encampment', code: 'BFcLAAA=', tip: 'Take the portal to Bokoss Prison Ruins (code BFYLAAA=), then Roller Beetle Barrier Smash through the wall.' },
    { map: 'Domain of Kourna', name: 'Domain of Kourna Insight: Dabiji Hollows', wp: 'Allied Encampment', code: 'BFcLAAA=', tip: 'East over the bridge, then under the second bridge into the cave. Springer or Griffon works.' },
    { map: 'Jahai Bluffs', name: 'Jahai Insight: Harpy Rock', wp: 'Reclaimed Chantry', code: 'BJkLAAA=', tip: 'Springer up the building west of the insight.' },
    { map: 'Jahai Bluffs', name: 'Jahai Insight: Crescent’s Prosperity', wp: 'Reclaimed Chantry', code: 'BJkLAAA=', tip: 'Springer up the northern edge of the building.' },
    { map: 'Jahai Bluffs', name: 'Jahai Insight: Fang of the Dragon', wp: 'Soul’s Vendetta', code: 'BIMLAAA=', tip: 'On top of a branded stalagmite. Springer into a notch on the south side, then jump again.' },
    { map: 'Jahai Bluffs', name: 'Jahai Insight: Talon of the Dragon', wp: 'Yatendi Village', code: 'BH4LAAA=', tip: 'Griffon to the archway from the east, or Springer up the archway opposite the insight.' },
    { map: 'Jahai Bluffs', name: 'Jahai Insight: Scar Overlook', wp: 'Venta Pass', code: 'BJMLAAA=', tip: 'Jackal at Crystal Cavern (code BJQLAAA=) through the Sand Portal, then Griffon/Raptor and Springer to the top.' },
    { map: 'Thunderhead Peaks', name: 'Niles – Honored Ritual', wikiTitle: 'Niles', wp: 'Revolution’s Heart', code: 'BKYLAAA=', tip: 'Talk to Niles about the ritual, then play the notes 325 – 324.' },
    { map: 'Thunderhead Peaks', name: 'Thunderhead Peaks Insight: Brechnar’s Gauntlet', wp: 'History’s End', code: 'BLsLAAA=', tip: 'Through the Dwarven Catacombs, up the stairs and follow the tunnel (code BKALAAA=).' },
    { map: 'Thunderhead Peaks', name: 'Thunderhead Peaks Insight: Ironhammer Crossing', wp: 'Observation Deck', code: 'BLkLAAA=', tip: 'From Path of the Exalted (code BLYLAAA=) head west to three stone pillars; Raptor + Springer up.' },
    { map: 'Thunderhead Peaks', name: 'Thunderhead Peaks Insight: Sorrow’s Cave', wp: 'Moorage', code: 'BLoLAAA=', tip: 'West to Hundar Pike, north to the cave; follow the volatile magic and Springer up.' },
    { map: 'Thunderhead Peaks', name: 'Thunderhead Peaks Insight: Shattered Bay', wp: 'Revolution’s Heart', code: 'BKYLAAA=', tip: 'At the western edge of the ice shelf below the doorway, Springer-jump straight into it.' },
    { map: 'Dragonfall', name: 'Dragonfall Insight: Dragon’s Snare', wp: 'Pact Command', code: 'BN4LAAA=', tip: 'Follow the water in the canyon beside Kralkatorrik into the crevice — only open after the map meta’s final assault.' },
    { map: 'Dragonfall', name: 'Dragonfall Insight: Gnarlgrove Overlook', wp: 'Pact Command', code: 'BN4LAAA=', tip: 'Climb the mountains in the northwest of the Melandru region.' },
    { map: 'Dragonfall', name: 'Dragonfall Insight: Grenth’s Teeth Coastline', wp: 'The Underworld', code: 'BNELAAA=', tip: 'Southwestern corner of Grenth’s Underworld region.' },
    { map: 'Dragonfall', name: 'Dragonfall Insight: Scorched Cliffs Treetop', wp: 'Burning Forest', code: 'BOYLAAA=', tip: 'Climb the cliffs west of the Crystal Bloom camp in Balthazar’s Burning Forest.' },
    { map: 'Dragonfall', name: 'Dragonfall Insight: Skyscale Eyrie', wp: 'The Underworld', code: 'BNELAAA=', tip: 'On a plateau on the southern coast of the Grenth’s Underworld region.' },
  ];

  // GuildJen route screenshots for each insight (same order as INSIGHTS above).
  // First image of each set is the minimap / overview where one exists.
  const INSIGHT_IMAGES = [
    ['2021/08/db70.jpg', '2021/08/db71.jpg', '2021/08/db72.jpg'],           // Colossus of Palawadan
    ['2021/08/db73.jpg', '2021/08/db74.jpg', '2021/08/db75.jpg'],           // Pillar of the Faithless
    ['2021/08/db76.jpg', '2021/08/db77.jpg', '2021/08/db78.jpg'],           // The Wobbling Skies
    ['2021/08/atholma-insight-map.png', '2021/08/atholma-insight.png'],     // Atholma
    ['2021/08/hunting-grounds-insight-map.png', '2021/08/hunting-grounds-insight.png'], // Hunting Grounds
    ['2021/08/invariant-enclave-map.png', '2021/08/invariant-enclave-mastery.png'],     // Invariant Enclave
    ['2021/09/ll45.jpg', '2021/09/ll46.jpg'],                               // Allied Encampment
    ['2021/09/ll48.jpg', '2021/09/ll49.jpg', '2021/09/ll50.jpg'],           // Bokoss Prison Ruins
    ['2021/09/ll51.jpg', '2021/09/ll52.jpg', '2021/09/ll53.jpg', '2021/09/ll54.jpg'], // Dabiji Hollows
    ['2021/09/as55.jpg', '2021/09/as56.jpg', '2021/09/as57.jpg', '2021/09/as58.jpg', '2021/09/as59.jpg', '2021/09/as60.jpg'], // Harpy Rock
    ['2021/09/as46.jpg', '2021/09/as47.jpg', '2021/09/as48.jpg', '2021/09/as49.jpg'], // Crescent's Prosperity
    ['2021/09/as50.jpg', '2021/09/as51.jpg', '2021/09/as52.jpg', '2021/09/as53.jpg', '2021/09/as54.jpg'], // Fang of the Dragon
    ['2021/09/as69.jpg', '2021/09/as70.jpg', '2021/09/as71.jpg', '2021/09/as72.jpg', '2021/09/as73.jpg'], // Talon of the Dragon
    ['2021/09/as61.jpg', '2021/09/as62.jpg', '2021/09/as63.jpg', '2021/09/as64.jpg', '2021/09/as65.jpg', '2021/09/as66.jpg'], // Scar Overlook
    ['2021/09/an60.jpg', '2021/09/an61.jpg'],                               // Niles
    ['2021/09/an112.jpg', '2021/09/an113.jpg', '2021/09/an114.jpg', '2021/09/an115.jpg'], // Brechnar's Gauntlet
    ['2021/09/an68.jpg', '2021/09/an69.jpg', '2021/09/an70.jpg', '2021/09/an71.jpg'], // Ironhammer Crossing
    ['2021/09/an75.jpg', '2021/09/an76.jpg', '2021/09/an77.jpg', '2021/09/an78.jpg', '2021/09/an79.jpg'], // Sorrow's Cave
    ['2021/09/an72.jpg', '2021/09/an73.jpg', '2021/09/an74.jpg'],           // Shattered Bay
    ['2021/09/we47.jpg', '2021/09/we48.jpg'],                               // Dragon's Snare
    ['2021/09/we49.jpg', '2021/09/we50.jpg'],                               // Gnarlgrove Overlook
    ['2021/09/we51.jpg', '2021/09/we52.jpg'],                               // Grenth's Teeth Coastline
    ['2021/09/we53.jpg', '2021/09/we54.jpg'],                               // Scorched Cliffs Treetop
    ['2021/09/we55.jpg', '2021/09/we56.jpg'],                               // Skyscale Eyrie
  ];

  const GJ_IMG = 'https://i0.wp.com/guildjen.com/wp-content/uploads/';
  const GJ_GUIDE = 'https://guildjen.com/legendary-accessory-vision-guide/';
  function gjImg(path) { return GJ_IMG + path + '?ssl=1'; }
  function thumb(url) { return url + '&w=360'; }

  // Aurora: Awakening — the six LWS3 map-master collections (GuildJen order)
  const AURORA_COLLECTIONS = [
    { id: 3500, name: 'Bloodstone Fen Master',      map: 'Bloodstone Fen',      wiki: WIKI + 'Bloodstone_Fen_Master',      guide: 'https://guildjen.com/bloodstone-fen-master-guide/' },
    { id: 3529, name: 'Ember Bay Master',           map: 'Ember Bay',           wiki: WIKI + 'Ember_Bay_Master',           guide: 'https://guildjen.com/ember-bay-master-guide/' },
    { id: 3499, name: 'Bitterfrost Frontier Master',map: 'Bitterfrost Frontier',wiki: WIKI + 'Bitterfrost_Frontier_Master',guide: 'https://guildjen.com/bitterfrost-frontier-master-guide/' },
    { id: 3491, name: 'Lake Doric Master',          map: 'Lake Doric',          wiki: WIKI + 'Lake_Doric_Master',          guide: 'https://guildjen.com/lake-doric-master-guide/' },
    { id: 3547, name: 'Draconis Mons Master',       map: 'Draconis Mons',       wiki: WIKI + 'Draconis_Mons_Master',       guide: 'https://guildjen.com/draconis-mons-master-guide/' },
    { id: 3495, name: "Siren's Landing Master",     map: "Siren's Landing",     wiki: WIKI + "Siren's_Landing_Master",     guide: 'https://guildjen.com/sirens-landing-master-guide/' },
  ];

  // Aurora II: Empowering — 21 insight infusions (API order = GuildJen order)
  const AURORA_INSIGHTS = [
    { name: 'Hidden Electrum',           map: 'Harathi Hinterlands', wp: 'Barricade Camp',        code: 'BK0AAAA=', tip: 'Run northeast to the cave at the Hidden Ourobon and infuse an ingot at the mastery point.', imgs: ['2024/06/A_1emp.jpg', '2024/06/Aurora_Empowering_1a.jpg', '2024/06/Aurora_Empowering_1.jpg'] },
    { name: 'Plundered Electrum',        map: 'Bloodtide Coast',     wp: 'Remanda',               code: 'BKcBAAA=', tip: 'North of the waypoint at Bloody Bill’s Base.', imgs: ['2024/06/A_2xemp.jpg', '2024/07/Aurora_Empowering_2.jpg'] },
    { name: 'Sonic Electrum',            map: 'Timberline Falls',    wp: 'White Paper Hill',      code: 'BE8CAAA=', tip: 'East then north into Copperhammer Mines; insight is at the top-left entrance.', imgs: ['2024/06/A_3emp.jpg', '2024/06/Aurora_Empowering_3a.jpg', '2024/07/Aurora_Empowering_3.jpg'] },
    { name: 'Stony Electrum',            map: 'Dredgehaunt Cliffs',  wp: 'The Grey Road',         code: 'BFoCAAA=', tip: 'Mine north of the waypoint: enter, turn left then right, insight on top of the platforms.', imgs: ['2024/06/A_4emp.jpg', '2024/06/Aurora_Empowering_4a.jpg', '2024/06/Aurora_Empowering_4.jpg'] },
    { name: 'Seared Electrum',           map: 'Fireheart Rise',      wp: 'Pig Iron Mine',         code: 'BBcCAAA=', tip: 'Run north from the waypoint; insight is in Cozen Desolation.', imgs: ['2024/06/A_5emp.jpg', '2024/06/Aurora_Empowering_5.jpg'] },
    { name: 'Graven Electrum',           map: 'Iron Marches',        wp: 'Bloodfin Lake',         code: 'BOMBAAA=', tip: 'Cross the lake to the underwater entrance of the Sunken Halls of Clarent.', imgs: ['2024/06/Aurora_Empowering_6c.jpg', '2024/06/Aurora_Empowering_6a.jpg', '2024/06/A_6emp.jpg', '2024/06/Aurora_Empowering_6b.jpg'] },
    { name: 'Volcanic Electrum',         map: 'Mount Maelstrom',     wp: 'Magmatic',              code: 'BNYCAAA=', tip: 'Climb the volcano to the north, then drop down to the mastery point on the Volcanic Rim.', imgs: ['2024/06/A_7emp.jpg', '2024/06/Aurora_Empowering_7.jpg'] },
    { name: 'Envenomed Electrum',        map: 'Sparkfly Fen',        wp: 'Caer Brier',            code: 'BLMDAAA=', tip: 'South then west from the waypoint; insight is in a spider-filled cave at Shattercleft Hills.', imgs: ['2024/06/A_8emp.jpg', '2024/06/Aurora_Empowering_8.jpg'] },
    { name: 'Scavenged Electrum',        map: "Malchor's Leap",      wp: "Pagga's",               code: 'BKYCAAA=', tip: 'Finish the Scavenger’s Chasm jumping puzzle and exit through the tunnel on the left — or fly straight there.', imgs: ['2025/02/scjp.jpg', '2025/02/scjp2.jpg', '2024/06/Aurora_Empowering_9a.jpg', '2024/06/A_9emp.jpg', '2024/06/Aurora_Empowering_9.jpg'] },
    { name: 'Blighted Electrum',         map: 'Verdant Brink',       wp: "Mellaggan's Valor",     code: 'BNUHAAA=', tip: 'North from the waypoint, glide down around Corpse Grove. Needs Updraft Use or a flying mount.', imgs: ['2024/06/A_10emp.jpg', '2024/06/Aurora_Empowering_10.jpg'] },
    { name: 'Atmospheric Electrum',      map: 'Verdant Brink',       wp: 'Pact Encampment (night)',code: 'BAgIAAA=', tip: 'Take the Pact Chopper at night, glide from Matriarch’s Perch and ride the updrafts to Holdfast Hollow.', imgs: ['2024/06/A_11emp.jpg', '2024/07/Aurora_Empowering_11a.jpg', '2024/07/Aurora_Empowering_11b.jpg', '2024/06/Aurora_Empowering_11.jpg'] },
    { name: 'Luminous Electrum',         map: 'Auric Basin',         wp: 'Westwatch',             code: 'BAYIAAA=', tip: 'Through the Westgate, turn right, then bounce on the mushrooms up to Luminate’s Throne.', imgs: ['2024/06/A_12emp.jpg', '2024/07/Aurora_Empowering_12.jpg', '2024/07/Aurora_Empowering_12a.jpg', '2024/07/Aurora_Empowering_12b.jpg', '2024/07/Aurora_Empowering_12c.jpg', '2024/06/Aurora_Empowering_12d.jpg'] },
    { name: 'Poisoned Electrum',         map: 'Auric Basin',         wp: 'Northwatch',            code: 'BN0HAAA=', tip: 'Burnisher Quarry: follow the road, through the tunnels and jump down. Needs Itzel Poison Lore mastery.', imgs: ['2024/06/A_13empx.jpg', '2024/07/Aurora_Empowering_13a.jpg', '2024/07/Aurora_Empowering_13b.jpg', '2024/07/Aurora_Empowering_13c.jpg', '2024/06/Aurora_Empowering_13.jpg'] },
    { name: 'Goopy Electrum',            map: 'Tangled Depths',      wp: 'Ley-Line Confluence',   code: 'BPUHAAA=', tip: 'Nuhoch Lane. Needs Ley Line Gliding mastery, or use a flying mount.', imgs: ['2024/06/A_14emp.jpg', '2024/06/Aurora_Empowering_14a.jpg', '2024/06/Aurora_Empowering_14.jpg'] },
    { name: 'Covert Electrum',           map: 'Tangled Depths',      wp: 'Order of Whispers Camp', code: 'BA4IAAA=', tip: 'Go left from the camp, jump down the waterfall opening and glide to the Order of Whispers Outpost.', imgs: ['2024/06/A_15xemp.jpg', '2024/07/Aurora_Empowering_15a.jpg', '2024/07/Aurora_Empowering_15b.jpg', '2024/07/Aurora_Empowering_15c.jpg', '2024/07/Aurora_Empowering_15d.jpg', '2024/06/Aurora_Empowering_15.jpg'] },
    { name: 'Bloodstone-Infused Electrum', map: 'Bloodstone Fen',    wp: 'Depths of the Maw',     code: 'BD8JAAA=', tip: 'Drop down and glide toward the Cavern, staying high — the insight is at the Temple of Renewal.', imgs: ['2024/06/A_16emp.jpg', '2021/06/oos25.jpg', '2021/06/oos26.jpg', '2021/06/oos27.jpg', '2021/06/oos28.jpg', '2024/06/Aurora_Empowering_16.jpg'] },
    { name: 'Pyroclastic Electrum',      map: 'Ember Bay',           wp: 'Castaway Circus',       code: 'BHgJAAA=', tip: 'Northwest to Caliph’s Steps. Kill the pyroclastic jade construct, throwing lava rocks to break its shields at 75% and 25%.', imgs: ['2024/06/A_17emp.jpg', '2021/07/eb19.jpg', '2021/07/eb22.jpg', '2024/06/Aurora_Empowering_17.jpg'] },
    { name: 'Frosted Electrum',          map: 'Bitterfrost Frontier',wp: "Sorrow's Eclipse",      code: 'BH0JAAA=', tip: 'In the Bitter Cold — bring a Thaw Elixir, take the thermal tube and glide to the cave above Lockflow Ice Fall.', imgs: ['2024/06/A_18emp.jpg', '2021/07/ac9.jpg', '2021/07/ac10.jpg', '2021/07/ac11.jpg', '2021/07/ac12.jpg', '2024/06/Aurora_Empowering_18-1.jpg'] },
    { name: 'Misty Electrum',            map: 'Lake Doric',          wp: 'Lakeside Bazaar',       code: 'BLQJAAA=', tip: 'Temple of the Six: foliage-covered opening east of the temple, right at each stair branch, then updrafts to Melandru’s Flourish.', imgs: ['2024/06/Aurora_Empowering_19a.jpg', '2021/07/master-01.png', '2021/07/master-02.png', '2021/07/master-03-1.png', '2021/07/master-point.png', '2024/06/A_19emp.jpg', '2024/06/Aurora_Empowering_19.jpg'] },
    { name: 'Sulfuric Electrum',         map: 'Draconis Mons',       wp: 'Ancient Hollow',        code: 'BNUJAAA=', tip: 'Run to the centre, jump off the ledge and glide back to the outer edge at the Western Boiling Sea.', imgs: ['2021/07/ancient-hollo-1.png', '2021/07/hollo-3.png', '2021/07/hollo-2.png', '2021/07/hollo-4.png', '2024/06/A_20emp.jpg', '2024/06/Aurora_Empowering_20.jpg'] },
    { name: 'Scorched Electrum',         map: "Siren's Landing",     wp: 'Camp Reclamation',      code: 'BO8JAAA=', tip: 'Use the shrine near Balthazar’s Heart, climb the rock at Balthazar’s Reliquary, then leap to the insight at Lava Leap.', imgs: ['2024/06/A_21emp.jpg', '2024/06/Aurora_Empowering_21a.jpg', '2021/07/lava-leap.png', '2024/06/Aurora_Empowering_21.jpg'] },
  ];

  const ALL_IDS = [VISION_I_ID, VISION_II_ID, ...COLLECTIONS.map(c => c.id), AURORA_I_ID, AURORA_II_ID, ...AURORA_COLLECTIONS.map(c => c.id)];

  // --- Elements ---
  const el = {
    apiKey: document.getElementById('apiKey'),
    toggleKey: document.getElementById('toggleKey'),
    saveKey: document.getElementById('saveKey'),
    clearKey: document.getElementById('clearKey'),
    refresh: document.getElementById('refreshBtn'),
    autoRefresh: document.getElementById('autoRefresh'),
    refreshInfo: document.getElementById('refreshInfo'),
    status: document.getElementById('status'),
    overallValue: document.getElementById('overallValue'),
    overallBar: document.getElementById('overallBar'),
    overallNote: document.getElementById('overallNote'),
    overallPct: document.getElementById('overallPct'),
    v1Pct: document.getElementById('v1Pct'),
    v2Pct: document.getElementById('v2Pct'),
    v1Value: document.getElementById('v1Value'),
    v1Bar: document.getElementById('v1Bar'),
    v1Note: document.getElementById('v1Note'),
    v2Value: document.getElementById('v2Value'),
    v2Bar: document.getElementById('v2Bar'),
    v2Note: document.getElementById('v2Note'),
    v1Meta: document.getElementById('v1Meta'),
    v2Meta: document.getElementById('v2Meta'),
    vision1: document.getElementById('vision1'),
    vision2: document.getElementById('vision2'),
    materials: document.getElementById('materials'),
    materialsMeta: document.getElementById('materialsMeta'),
    a1Pct: document.getElementById('a1Pct'),
    a2Pct: document.getElementById('a2Pct'),
    auroraPct: document.getElementById('auroraPct'),
    a1Value: document.getElementById('a1Value'),
    a1Bar: document.getElementById('a1Bar'),
    a1Note: document.getElementById('a1Note'),
    a2Value: document.getElementById('a2Value'),
    a2Bar: document.getElementById('a2Bar'),
    a2Note: document.getElementById('a2Note'),
    auroraValue: document.getElementById('auroraValue'),
    auroraBar: document.getElementById('auroraBar'),
    auroraNote: document.getElementById('auroraNote'),
    a1Meta: document.getElementById('a1Meta'),
    a2Meta: document.getElementById('a2Meta'),
    aurora1: document.getElementById('aurora1'),
    aurora2: document.getElementById('aurora2'),
    auroraMaterials: document.getElementById('auroraMaterials'),
    auroraMaterialsMeta: document.getElementById('auroraMaterialsMeta'),
  };

  // --- State ---
  let nameCache = { items: {}, skins: {} }; // id -> name
  let iconCache = { items: {}, skins: {} }; // id -> icon
  let checkedInsights = readInsights();
  let loading = false;
  let autoTimer = null;

  // --- Helpers ---
  function setStatus(msg, type) {
    el.status.className = 'status ' + (type || '');
    el.status.innerHTML = msg ? `<span class="dot"></span>${escapeHtml(msg)}` : '';
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function wikiUrl(title) {
    return WIKI + encodeURIComponent(String(title).replace(/ /g, '_'));
  }

  function pct(current, max) {
    if (!max) return 0;
    return Math.max(0, Math.min(100, (current / max) * 100));
  }

  function fmtNum(n) { return typeof n === 'number' ? n : '—'; }

  // navigator.clipboard is unavailable on plain HTTP (non-localhost), which is
  // how this tracker is served. Fall back to a hidden textarea + execCommand,
  // synchronously inside the click so the user gesture is still active.
  function legacyCopy(text) {
    // Strategy 1: hidden readonly textarea (works on plain HTTP in most browsers)
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.left = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (ok) return true;

    // Strategy 2: contenteditable range selection
    const div = document.createElement('div');
    div.contentEditable = 'true';
    div.textContent = text;
    div.style.position = 'fixed';
    div.style.top = '-1000px';
    div.style.left = '-1000px';
    div.style.opacity = '0';
    document.body.appendChild(div);
    const range = document.createRange();
    range.selectNodeContents(div);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    sel.removeAllRanges();
    document.body.removeChild(div);
    return ok;
  }

  function showCopyFallback(text) {
    document.querySelectorAll('.copy-fallback').forEach((n) => n.remove());
    const box = document.createElement('div');
    box.className = 'copy-fallback';
    box.innerHTML = `<div>Clipboard access is blocked here. Press <strong>Ctrl+C</strong> (⌘C on Mac) to copy:</div>
      <input type="text" readonly value="${escapeHtml(text)}" aria-label="Waypoint code" />
      <button type="button">Close</button>`;
    document.body.appendChild(box);
    const input = box.querySelector('input');
    input.focus();
    input.select();
    box.querySelector('button').addEventListener('click', () => box.remove());
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text)
        .then(() => true)
        .catch(() => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }

  function setPct(target, current, max, complete) {
    const value = complete ? 100 : Math.round(pct(current, max));
    target.textContent = value + '%';
    target.classList.toggle('full', value === 100);
  }

  async function fetchJson(url, opts) {
    const res = await fetch(url, opts);
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error(`Unexpected response (${res.status})`); }
    if (!res.ok) {
      const msg = (data && (data.text || data.error || data.message)) || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  // --- Refresh cooldown (15 minutes) ---
  function lastRefresh() {
    const v = Number(localStorage.getItem(REFRESH_KEY));
    return Number.isFinite(v) ? v : 0;
  }

  function refreshRemaining() {
    return Math.max(0, lastRefresh() + REFRESH_MS - Date.now());
  }

  function countdown(ms) {
    const total = Math.ceil(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function clockTime(ts) {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function autoEnabled() { return localStorage.getItem(AUTO_KEY) === '1'; }

  function nextAuto() {
    const v = Number(localStorage.getItem(AUTO_NEXT_KEY));
    return Number.isFinite(v) && v ? v : Date.now() + REFRESH_MS;
  }

  function autoNote() {
    if (!autoEnabled()) return '';
    const left = Math.max(0, nextAuto() - Date.now());
    return ` · <span class="auto-tag">AUTO</span> next auto-refresh in <strong>${countdown(left)}</strong>`;
  }

  function updateRefreshUI() {
    const last = lastRefresh();
    const remaining = refreshRemaining();
    if (remaining > 0) {
      el.refresh.disabled = true;
      el.refresh.textContent = `Refresh in ${countdown(remaining)}`;
      el.refresh.title = 'Available again after a 15-minute cooldown';
      el.refreshInfo.innerHTML = `<span class="dot wait"></span> Last refreshed ${clockTime(last)} · next refresh in <strong>${countdown(remaining)}</strong>${autoNote()}`;
      el.refreshInfo.className = 'refresh-info locked';
    } else {
      el.refresh.disabled = false;
      el.refresh.textContent = '↻ Refresh API';
      el.refresh.title = 'Fetch fresh achievement progress and materials';
      el.refreshInfo.innerHTML = (last
        ? `<span class="dot ok"></span> Last refreshed ${clockTime(last)} · ready to refresh`
        : `<span class="dot"></span> Fetch achievements and materials whenever you like`) + autoNote();
      el.refreshInfo.className = 'refresh-info';
    }
  }

  function markRefresh() {
    const now = Date.now();
    localStorage.setItem(REFRESH_KEY, String(now));
    if (autoEnabled()) {
      // Any successful refresh restarts the auto timer so manual and auto never stack up.
      localStorage.setItem(AUTO_NEXT_KEY, String(now + REFRESH_MS));
      scheduleAuto();
    }
    updateRefreshUI();
  }

  function scheduleAuto() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    if (!autoEnabled()) return;
    autoTimer = setInterval(() => {
      if (loading || !(el.apiKey.value || '').trim()) return;
      localStorage.setItem(AUTO_NEXT_KEY, String(Date.now() + REFRESH_MS));
      load({ explicit: true, refresh: true, auto: true });
    }, REFRESH_MS);
  }

  // --- Section open/closed state (first visit = everything collapsed) ---
  let restoringSections = false;

  function sectionEls() {
    document.querySelectorAll('.rm-step').forEach((d, i) => {
      if (!d.dataset.section) d.dataset.section = 'rm-' + i;
    });
    return Array.from(document.querySelectorAll('details[data-section]'));
  }

  function readSections() {
    try { return JSON.parse(localStorage.getItem(SECTIONS_KEY) || 'null') || {}; }
    catch (e) { return {}; }
  }

  function saveSections() {
    if (restoringSections) return;
    const state = {};
    sectionEls().forEach((d) => { state[d.dataset.section] = !!d.open; });
    try { localStorage.setItem(SECTIONS_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }

  function restoreSections() {
    const saved = readSections();
    const hasSaved = Object.keys(saved).length > 0;
    restoringSections = true;
    sectionEls().forEach((d) => { d.open = hasSaved ? !!saved[d.dataset.section] : false; });
    restoringSections = false;
    sectionEls().forEach((d) => d.addEventListener('toggle', saveSections));
  }

  // --- Personal insight checklist ---
  function readInsights() {
    try {
      const raw = JSON.parse(localStorage.getItem(INSIGHTS_KEY) || '[]');
      return new Set(Array.isArray(raw) ? raw.filter(n => Number.isInteger(n) && n >= 0 && n < INSIGHTS.length) : []);
    } catch (e) {
      return new Set();
    }
  }

  function saveInsights() {
    localStorage.setItem(INSIGHTS_KEY, JSON.stringify([...checkedInsights].sort((a, b) => a - b)));
  }

  // --- Network ---
  async function fetchDefinitions() {
    const ids = ALL_IDS.join(',');
    return fetchJson(`${API}/achievements?ids=${ids}`);
  }

  async function fetchAccountProgress(key) {
    const ids = ALL_IDS.join(',');
    // The API rejects preflighted CORS requests, and an Authorization header
    // forces one. Browsers must pass the key as ?access_token= instead.
    return fetchJson(`${API}/account/achievements?ids=${ids}&access_token=${encodeURIComponent(key)}`);
  }

  async function fetchAccountLists(key) {
    const q = '?access_token=' + encodeURIComponent(key);
    const [materials, inventory, bank, wallet] = await Promise.all([
      fetchJson(`${API}/account/materials${q}`),
      fetchJson(`${API}/account/inventory${q}`),
      fetchJson(`${API}/account/bank${q}`),
      fetchJson(`${API}/account/wallet${q}`),
    ]);
    return { materials, inventory, bank, wallet };
  }

  async function fetchItemIcons(recipe) {
    const ids = new Set();
    const walk = (node) => {
      if (!node) return;
      if (node.id != null) ids.add(node.id);
      (node.kids || []).forEach(walk);
    };
    (recipe.components || []).forEach(walk);
    const icons = {};
    const list = [...ids];
    for (let i = 0; i < list.length; i += 200) {
      const chunk = list.slice(i, i + 200);
      try {
        const data = await fetchJson(`${API}/items?ids=${chunk.join(',')}`);
        data.forEach((item) => { if (item && item.icon) icons[item.id] = item.icon; });
      } catch (err) {
        console.warn('Icon lookup failed', err);
      }
    }
    return icons;
  }

  async function loadMaterials(key) {
    try {
      const lists = await fetchAccountLists(key);
      const owned = GW2Materials.aggregate(lists.materials, lists.inventory, lists.bank, lists.wallet);
      const icons = Object.assign(
        {},
        await fetchItemIcons(window.GW2_RECIPE.recipe),
        window.GW2_AURORA_RECIPE ? await fetchItemIcons(window.GW2_AURORA_RECIPE.recipe) : {}
      );
      GW2Materials.renderAll(el.materials, window.GW2_RECIPE.recipe, owned, { open: true, icons });
      el.materialsMeta.textContent = 'LIVE';
      el.materialsMeta.className = 'meta-pill done';
      if (window.GW2_AURORA_RECIPE) {
        GW2Materials.renderAll(el.auroraMaterials, window.GW2_AURORA_RECIPE.recipe, owned, { open: true, icons });
        el.auroraMaterialsMeta.textContent = 'LIVE';
        el.auroraMaterialsMeta.className = 'meta-pill done';
      }
      setStatus('Loaded account progress and material inventory.', 'ok');
    } catch (err) {
      console.error(err);
      const fail = `<div class="placeholder">Material inventory could not be loaded: ${escapeHtml(err.message)}</div>`;
      el.materials.innerHTML = fail;
      el.auroraMaterials.innerHTML = fail;
      el.materialsMeta.textContent = 'UNAVAILABLE';
      el.materialsMeta.className = 'meta-pill';
      el.auroraMaterialsMeta.textContent = 'UNAVAILABLE';
      el.auroraMaterialsMeta.className = 'meta-pill';
      setStatus(`Achievements loaded, but materials could not be read: ${err.message}`, 'err');
    }
  }

  async function resolveNames(defs) {
    const itemIds = new Set();
    const skinIds = new Set();
    for (const def of defs) {
      for (const bit of (def.bits || [])) {
        if (bit.type === 'Item' && bit.id) itemIds.add(bit.id);
        if (bit.type === 'Skin' && bit.id) skinIds.add(bit.id);
      }
    }
    await Promise.all([
      fetchNames('items', [...itemIds], nameCache.items),
      fetchNames('skins', [...skinIds], nameCache.skins),
      fetchIcons('items', [...itemIds], iconCache.items),
      fetchIcons('skins', [...skinIds], iconCache.skins),
    ]);
  }

  async function fetchNames(endpoint, ids, target) {
    const missing = ids.filter(id => !target[id]);
    // fetch in chunks of 100
    for (let i = 0; i < missing.length; i += 100) {
      const chunk = missing.slice(i, i + 100);
      if (chunk.length === 0) continue;
      const url = `${API}/${endpoint}?ids=${chunk.join(',')}`;
      try {
        const data = await fetchJson(url);
        for (const entry of data) {
          if (entry && entry.id) target[entry.id] = entry.name || `#${entry.id}`;
        }
      } catch (e) {
        // Non-fatal: fall back to IDs
        console.warn('Name lookup failed for', endpoint, e);
      }
    }
  }

  async function fetchIcons(endpoint, ids, target) {
    const missing = ids.filter(id => !target[id]);
    for (let i = 0; i < missing.length; i += 100) {
      const chunk = missing.slice(i, i + 100);
      if (chunk.length === 0) continue;
      try {
        const data = await fetchJson(`${API}/${endpoint}?ids=${chunk.join(',')}`);
        for (const entry of data) {
          if (entry && entry.id && entry.icon) target[entry.id] = entry.icon;
        }
      } catch (e) {
        console.warn('Icon lookup failed for', endpoint, e);
      }
    }
  }

  function getBitIcon(bit) {
    if (!bit) return '';
    const kind = bit.type === 'Item' ? 'items' : bit.type === 'Skin' ? 'skins' : bit.type === 'Minipet' ? 'minis' : '';
    const ref = kind && bit.id ? `${kind}:${bit.id}` : '';
    const src = bit.type === 'Item' ? iconCache.items[bit.id] : bit.type === 'Skin' ? iconCache.skins[bit.id] : null;
    // data-gw lets experience.js add the hover card and fill in any missing icon.
    if (!src) return `<span class="bit-icon gw-slot" data-gw="${ref}" aria-hidden="true"></span>`;
    return `<img class="bit-icon" data-gw="${ref}" src="${escapeHtml(src)}" alt="" loading="lazy" width="20" height="20" />`;
  }

  function getBitName(bit) {
    if (!bit) return 'Unknown';
    if (bit.type === 'Item') return nameCache.items[bit.id] || bit.text || `Item ${bit.id}`;
    if (bit.type === 'Skin') return nameCache.skins[bit.id] || bit.text || `Skin ${bit.id}`;
    if (bit.type === 'Text') return bit.text || 'Step';
    if (bit.type === 'Minipet') return bit.text || `Minipet ${bit.id}`;
    return bit.text || bit.type || 'Step';
  }

  function getBitTypeLabel(bit) {
    if (!bit) return '';
    if (bit.type === 'Skin') return 'skin';
    if (bit.type === 'Item') return 'item';
    return '';
  }

  function normalizeProgress(raw, def) {
    // raw may be missing or an error-like shape; def gives max fallback
    const max = (def && def.tiers && def.tiers.length) ? def.tiers[def.tiers.length - 1].count : (def && def.bits ? def.bits.length : 0);
    if (!raw || typeof raw !== 'object' || raw.text) {
      return { id: def ? def.id : null, done: false, current: 0, max: max, bits: [], unlocked: false, missing: true };
    }
    return {
      id: raw.id,
      done: !!raw.done,
      current: typeof raw.current === 'number' ? raw.current : 0,
      max: typeof raw.max === 'number' ? raw.max : max,
      bits: Array.isArray(raw.bits) ? raw.bits : [],
      unlocked: raw.unlocked !== false, // default true if not present
      missing: false,
      repeated: raw.repeated || 0,
    };
  }

  // --- Rendering ---
  function renderSummary(v1Def, v1Prog, v2Def, v2Prog, collectionDefs, collectionProgs, a1Def, a1Prog, a2Def, a2Prog, auroraCollectionProgs) {
    // Vision I summary: how many sub-collections done
    const totalCollections = COLLECTIONS.length;
    let doneCollections = 0;
    for (const c of COLLECTIONS) {
      const p = collectionProgs[c.id];
      if (p && p.done) doneCollections++;
    }
    const v1Percent = pct(doneCollections, totalCollections);
    el.v1Value.innerHTML = `${doneCollections} <span class="small">/ ${totalCollections} collections</span>`;
    el.v1Bar.style.width = v1Percent + '%';
    el.v1Bar.className = 'progress-bar' + (doneCollections === totalCollections ? ' green' : '');
    setPct(el.v1Pct, doneCollections, totalCollections, doneCollections === totalCollections);
    el.v1Note.textContent = doneCollections === totalCollections
      ? 'All map collections complete. Reward: Shattered Gift of Prescience.'
      : `${totalCollections - doneCollections} collection${(totalCollections - doneCollections) === 1 ? '' : 's'} remaining.`;

    // Vision II
    const v2Current = v2Prog.current || 0;
    const v2Max = v2Prog.max || (v2Def && v2Def.tiers && v2Def.tiers[0] ? v2Def.tiers[0].count : 20);
    const v2Percent = pct(v2Current, v2Max);
    el.v2Value.innerHTML = `${v2Current} <span class="small">/ ${v2Max} insights</span>`;
    el.v2Bar.style.width = v2Percent + '%';
    el.v2Bar.className = 'progress-bar' + (v2Prog.done ? ' green' : '');
    setPct(el.v2Pct, v2Current, v2Max, v2Prog.done);
    el.v2Note.textContent = v2Prog.done
      ? 'Complete. Reward: Glimpse (Vision precursor component).'
      : `${Math.max(0, v2Max - v2Current)} mastery insight${(v2Max - v2Current) === 1 ? '' : 's'} left to /kneel at.`;

    // Overall: 7 milestones (6 collections + Vision II)
    const milestonesDone = doneCollections + (v2Prog.done ? 1 : 0);
    const milestonesTotal = totalCollections + 1;
    const overallPercent = pct(milestonesDone, milestonesTotal);
    el.overallValue.innerHTML = `${milestonesDone} <span class="small">/ ${milestonesTotal} steps</span>`;
    el.overallBar.style.width = overallPercent + '%';
    el.overallBar.className = 'progress-bar' + (milestonesDone === milestonesTotal ? ' green' : '');
    setPct(el.overallPct, milestonesDone, milestonesTotal, milestonesDone === milestonesTotal);
    const remaining = milestonesTotal - milestonesDone;
    if (remaining === 0) {
      el.overallNote.textContent = 'Vision I & II achievement steps complete.';
    } else {
      el.overallNote.textContent = `${remaining} major step${remaining === 1 ? '' : 's'} remaining across Vision I & II.`;
    }

    // Meta pills
    el.v1Meta.textContent = v1Prog.done ? `COMPLETE · ${doneCollections}/${totalCollections}` : `${doneCollections}/${totalCollections} collections`;
    el.v1Meta.className = 'meta-pill' + (v1Prog.done ? ' done' : '');
    el.v2Meta.textContent = v2Prog.done ? `COMPLETE · ${v2Current}/${v2Max}` : `IN PROGRESS · ${v2Current}/${v2Max}`;
    el.v2Meta.className = 'meta-pill' + (v2Prog.done ? ' done' : '');

    // --- Aurora ---
    const doneAurora = AURORA_COLLECTIONS.filter(c => auroraCollectionProgs[c.id] && auroraCollectionProgs[c.id].done).length;
    const a1Percent = pct(doneAurora, AURORA_COLLECTIONS.length);
    el.a1Value.innerHTML = `${doneAurora} <span class="small">/ ${AURORA_COLLECTIONS.length} collections</span>`;
    el.a1Bar.style.width = a1Percent + '%';
    el.a1Bar.className = 'progress-bar aqua' + (doneAurora === AURORA_COLLECTIONS.length ? ' green' : '');
    setPct(el.a1Pct, doneAurora, AURORA_COLLECTIONS.length, doneAurora === AURORA_COLLECTIONS.length);
    el.a1Note.textContent = doneAurora === AURORA_COLLECTIONS.length
      ? 'All map masters complete. Reward: Gift of Valor.'
      : `${AURORA_COLLECTIONS.length - doneAurora} collection${(AURORA_COLLECTIONS.length - doneAurora) === 1 ? '' : 's'} remaining.`;

    const a2Current = a2Prog.current || 0;
    const a2Max = a2Prog.max || (a2Def && a2Def.tiers && a2Def.tiers[0] ? a2Def.tiers[0].count : 21);
    el.a2Value.innerHTML = `${a2Current} <span class="small">/ ${a2Max} insights</span>`;
    el.a2Bar.style.width = pct(a2Current, a2Max) + '%';
    el.a2Bar.className = 'progress-bar aqua' + (a2Prog.done ? ' green' : '');
    setPct(el.a2Pct, a2Current, a2Max, a2Prog.done);
    el.a2Note.textContent = a2Prog.done
      ? 'Complete. Reward: Spark of Sentience.'
      : `${Math.max(0, a2Max - a2Current)} electrum infusion${(a2Max - a2Current) === 1 ? '' : 's'} left.`;

    const aDone = doneAurora + (a2Prog.done ? 1 : 0);
    const aTotal = AURORA_COLLECTIONS.length + 1;
    el.auroraValue.innerHTML = `${aDone} <span class="small">/ ${aTotal} steps</span>`;
    el.auroraBar.style.width = pct(aDone, aTotal) + '%';
    el.auroraBar.className = 'progress-bar aqua' + (aDone === aTotal ? ' green' : '');
    setPct(el.auroraPct, aDone, aTotal, aDone === aTotal);
    el.auroraNote.textContent = aDone === aTotal
      ? 'Aurora achievements complete — time for the Mystic Forge.'
      : `${aTotal - aDone} major step${aTotal - aDone === 1 ? '' : 's'} remaining across Aurora I & II.`;

    el.a1Meta.textContent = a1Prog.done ? `COMPLETE · ${doneAurora}/${AURORA_COLLECTIONS.length}` : `${doneAurora}/${AURORA_COLLECTIONS.length} collections`;
    el.a1Meta.className = 'meta-pill' + (a1Prog.done ? ' done' : '');
    el.a2Meta.textContent = a2Prog.done ? `COMPLETE · ${a2Current}/${a2Max}` : `IN PROGRESS · ${a2Current}/${a2Max}`;
    el.a2Meta.className = 'meta-pill' + (a2Prog.done ? ' done' : '');
  }

  function renderCollectionSet(container, metas, collectionDefs, collectionProgs) {
    container.innerHTML = '';
    for (const meta of metas) {
      const def = collectionDefs[meta.id];
      const prog = collectionProgs[meta.id] || normalizeProgress(null, def);
      const bits = (def && def.bits) || [];
      const doneBits = new Set(prog.bits || []);
      const current = prog.done ? bits.length : (prog.current || doneBits.size || 0);
      const max = bits.length || prog.max || 7;
      const percent = pct(current, max);

      let badgeClass = 'todo';
      let badgeText = `NOT STARTED 0/${max}`;
      if (prog.done || current >= max) {
        badgeClass = 'done';
        badgeText = `DONE ${max}/${max}`;
      } else if (current > 0) {
        badgeClass = 'partial';
        badgeText = `IN PROGRESS ${current}/${max}`;
      } else if (prog.missing) {
        // could be locked / no progress
        badgeClass = 'todo';
        badgeText = `0/${max}`;
      }

      const card = document.createElement('article');
      card.className = 'coll';

      const E = window.GW2_ENRICH;
      const itemsHtml = bits.map((bit, idx) => {
        const isDone = prog.done ? true : doneBits.has(idx);
        const name = getBitName(bit);
        const typeLabel = getBitTypeLabel(bit);
        const icon = getBitIcon(bit);
        const info = E && E.infoFor(name);
        const rawNote = (info && info.note) || (bit && bit.text) || '';
        const noteHtml = rawNote
          ? `<span class="step-note">${E ? E.enrichText(rawNote) : escapeHtml(rawNote)}</span>` : '';
        const tags = rawNote && E ? E.tagsFor(rawNote) : '';
        const recipe = E && E.recipeFor(name);
        const recipeHtml = recipe
          ? `<span class="recipe-note">${E.enrichText(recipe.text)} <a href="https://wiki.guildwars2.com/wiki/${escapeHtml(recipe.wiki)}" target="_blank" rel="noreferrer">Recipe ↗</a></span>` : '';
        const cleanName = name.replace(/ \(skin\)$/i, '');
        return `<li class="${isDone ? 'done-item' : ''} step-item">
          <span class="check ${isDone ? 'on' : ''}">${isDone ? '✓' : ''}</span>
          ${icon}
          <span class="step-main">
            <span class="txt">${escapeHtml(name)}${typeLabel ? `<span class="bit-type">${escapeHtml(typeLabel)}</span>` : ''}
              <a class="item-wiki" href="${escapeHtml(wikiUrl(cleanName))}" target="_blank" rel="noreferrer" title="Wiki: ${escapeHtml(name)}">wiki ↗</a>
            </span>
            ${tags ? `<span class="step-tags">${tags}</span>` : ''}
            ${noteHtml}${recipeHtml}
          </span>
        </li>`;
      }).join('');

      card.innerHTML = `
        <div class="coll-head">
          <div>
            <h3><a href="${escapeHtml(meta.wiki)}" target="_blank" rel="noreferrer">${escapeHtml(meta.name)}</a></h3>
            <div class="coll-meta">${escapeHtml(meta.map)} · ${max} steps</div>
          </div>
          <span class="badge ${badgeClass}">${escapeHtml(badgeText)}</span>
        </div>
        <div class="progress"><div class="progress-bar ${ (prog.done || current >= max) ? 'green' : '' }" style="width:${percent}%"></div></div>
        <ul class="items">${itemsHtml || '<li><span class="txt muted">No bit data available.</span></li>'}</ul>
        <div class="coll-links">
          <a href="${escapeHtml(meta.wiki)}" target="_blank" rel="noreferrer">Wiki ↗</a>
          <a href="${escapeHtml(meta.guide)}" target="_blank" rel="noreferrer">GuildJen walkthrough ↗</a>
        </div>
      `;
      container.appendChild(card);
    }
  }

  function renderCollections(defs, progs) { renderCollectionSet(el.vision1, COLLECTIONS, defs, progs); }
  function renderAuroraCollections(defs, progs) { renderCollectionSet(el.aurora1, AURORA_COLLECTIONS, defs, progs); }

  // Compact hover/click thumbnail popup. Full images always open in a new tab.
  function mediaButton(paths, label, name) {
    if (!paths || !paths.length) return '';
    const urls = paths.map(gjImg);
    const imgs = urls.map((url, i) => `
      <a href="${escapeHtml(url)}" target="_blank" rel="noreferrer" title="Open full image ${i + 1}/${urls.length} in a new tab">
        <img src="${escapeHtml(thumb(url))}" loading="lazy" alt="${escapeHtml(name)} — ${i === 0 ? 'map' : 'step ' + i}" />
      </a>`).join('');
    return `
      <div class="insight-media">
        <button type="button" class="media-btn" aria-expanded="false" aria-label="Show ${escapeHtml(label.toLowerCase())} images for ${escapeHtml(name)}">▧ ${escapeHtml(label)}</button>
        <div class="media-pop" role="tooltip">
          <div class="media-pop-head"><strong>GuildJen images</strong><a href="${GJ_GUIDE}#Vision_II_Farsight" target="_blank" rel="noreferrer">Full walkthrough ↗</a></div>
          <div class="media-strip">${imgs}</div>
          <div class="media-hint">Hover to preview · click any thumbnail for the full image in a new tab.</div>
        </div>
      </div>`;
  }

  function renderInsights() {
    let html = '';
    let lastMap = null;
    INSIGHTS.forEach((ins, idx) => {
      if (ins.map !== lastMap) {
        html += `<div class="insight-map">${escapeHtml(ins.map)}</div>`;
        lastMap = ins.map;
      }
      const on = checkedInsights.has(idx);
      const url = ins.wikiTitle ? wikiUrl(ins.wikiTitle) : wikiUrl(ins.name);
      html += `
        <div class="insight${on ? ' checked' : ''}">
          <input type="checkbox" id="insight-${idx}" data-i="${idx}" ${on ? 'checked' : ''} aria-label="Mark ${escapeHtml(ins.name)} as done" />
          <label class="insight-main" for="insight-${idx}">
            <a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(ins.name)}</a>
            <span class="insight-tip">${escapeHtml(ins.tip)}</span>
          </label>
          <div class="insight-wp">
            <span class="wp-label">${escapeHtml(ins.wp)}</span>
            <button type="button" class="wp-copy" data-code="${escapeHtml(ins.code)}" title="Copy waypoint code">[&amp;${escapeHtml(ins.code)}]</button>
            ${mediaButton(INSIGHT_IMAGES[idx], 'Map', ins.name)}
          </div>
        </div>`;
    });
    return html;
  }

  function renderVision2(v2Def, v2Prog) {
    const current = v2Prog.current || 0;
    const max = v2Prog.max || (v2Def && v2Def.tiers && v2Def.tiers[0] ? v2Def.tiers[0].count : 20);
    const percent = pct(current, max);
    const remaining = Math.max(0, max - current);
    const checked = Math.min(checkedInsights.size, 20);

    el.vision2.innerHTML = `
      <div class="v2-big">
        <div class="v2-num">${current} <small>/ ${max}</small></div>
        <div class="v2-bar-wrap">
          <div class="progress"><div class="progress-bar ${v2Prog.done ? 'green' : ''}" style="width:${percent}%"></div></div>
          <div class="v2-note">
            ${v2Prog.done
              ? 'Complete. Reward: <strong>Glimpse</strong> (Vision precursor component).'
              : `<strong>${remaining}</strong> mastery insight${remaining === 1 ? '' : 's'} remaining. Kneel (<code>/kneel</code>) at LS4 mastery insights until "Meditative Rest" expires.`}
          </div>
        </div>
      </div>
      <div class="tip-callout">
        <strong>How it works:</strong> use <code>/kneel</code> at an insight and stay kneeling ~15s until the <em>Meditative Rest</em> effect expires. Only Living World Season 4 insights count. There are 24 you can kneel at — you need 20. See the
        <a href="https://wiki.guildwars2.com/wiki/Vision_II:_Farsight" target="_blank" rel="noreferrer">wiki list ↗</a> and the
        <a href="https://guildjen.com/legendary-accessory-vision-guide/#Vision_II_Farsight" target="_blank" rel="noreferrer">GuildJen step-by-step route ↗</a>.
        <span class="tip-media">${mediaButton(['2024/08/kneel.jpg'], 'Example', 'Kneeling at a mastery insight')}</span>
      </div>
      <div class="checklist">
        <div class="checklist-head">
          <div><strong>Personal insight checklist</strong><span class="muted">The API gives a count, not which insights. Tick these as you go — saved in this browser only.</span></div>
          <span class="check-count" id="checkCount">${checked} / 20 checked</span>
        </div>
        <div class="insight-groups">${renderInsights()}</div>
      </div>
    `;
  }

  function renderAuroraII(a2Def, a2Prog) {
    const bits = (a2Def && a2Def.bits) || [];
    const doneBits = new Set(a2Prog.bits || []);
    const max = a2Prog.max || (a2Def && a2Def.tiers && a2Def.tiers[0] ? a2Def.tiers[0].count : 21);
    const current = a2Prog.done ? max : (a2Prog.current || doneBits.size || 0);
    const remaining = Math.max(0, max - current);

    const groups = AURORA_INSIGHTS.map((ins, idx) => {
      const bit = bits[idx];
      const isDone = a2Prog.done || doneBits.has(idx);
      const icon = getBitIcon(bit);
      return `
        <div class="insight api-insight${isDone ? ' checked' : ''}">
          <span class="check ${isDone ? 'on' : ''}" aria-hidden="true">${isDone ? '✓' : ''}</span>
          <span class="insight-main">
            <a href="${escapeHtml(wikiUrl(ins.name))}" target="_blank" rel="noreferrer">${icon}${escapeHtml(ins.name)}</a>
            <span class="insight-tip">${escapeHtml(ins.tip)}${bit && bit.text && bit.text !== ins.tip ? ` <span class="muted">(${escapeHtml(bit.text)})</span>` : ''}</span>
          </span>
          <div class="insight-wp">
            <span class="wp-label">${escapeHtml(ins.map)} · ${escapeHtml(ins.wp)}</span>
            <button type="button" class="wp-copy" data-code="${escapeHtml(ins.code)}" title="Copy waypoint code">[&amp;${escapeHtml(ins.code)}]</button>
            ${mediaButton(ins.imgs, 'Map', ins.name)}
          </div>
        </div>`;
    }).join('');

    el.aurora2.innerHTML = `
      <div class="v2-big">
        <div class="v2-num aqua-num">${current} <small>/ ${max}</small></div>
        <div class="v2-bar-wrap">
          <div class="progress"><div class="progress-bar aqua ${a2Prog.done ? 'green' : ''}" style="width:${pct(current, max)}%"></div></div>
          <div class="v2-note">
            ${a2Prog.done
              ? 'Complete. Reward: <strong>Spark of Sentience</strong> (Aurora precursor).'
              : `<strong>${remaining}</strong> insight${remaining === 1 ? '' : 's'} left. Infuse a <strong>Xunlai Electrum Ingot</strong> at each mastery point.`}
          </div>
        </div>
      </div>
      <div class="tip-callout aqua-callout">
        <strong>How it works:</strong> carry a Xunlai Electrum Ingot and interact with the mastery insight — no emote needed. You need <strong>21 ingots</strong> (craft 1/day = 21 days minimum, or buy from the Trading Post). See the
        <a href="https://wiki.guildwars2.com/wiki/Aurora_II:_Empowering" target="_blank" rel="noreferrer">wiki list ↗</a> and
        <a href="https://guildjen.com/legendary-accessory-aurora-guide/#Aurora_II_Empowering" target="_blank" rel="noreferrer">GuildJen step-by-step route ↗</a>.
      </div>
      <div class="checklist">
        <div class="checklist-head">
          <div><strong>Insight checklist</strong><span class="muted">Live from the API — ticks reflect your account, no manual tracking needed.</span></div>
          <span class="check-count">${current} / ${max} done</span>
        </div>
        <div class="insight-groups">${groups}</div>
      </div>
    `;
  }

  function renderAll(defsById, progById) {
    const v1Def = defsById[VISION_I_ID];
    const v1Prog = normalizeProgress(progById[VISION_I_ID], v1Def);
    const v2Def = defsById[VISION_II_ID];
    const v2Prog = normalizeProgress(progById[VISION_II_ID], v2Def);

    const collectionDefs = {};
    const collectionProgs = {};
    for (const c of COLLECTIONS) {
      collectionDefs[c.id] = defsById[c.id];
      collectionProgs[c.id] = normalizeProgress(progById[c.id], defsById[c.id]);
    }

    const a1Def = defsById[AURORA_I_ID];
    const a1Prog = normalizeProgress(progById[AURORA_I_ID], a1Def);
    const a2Def = defsById[AURORA_II_ID];
    const a2Prog = normalizeProgress(progById[AURORA_II_ID], a2Def);
    const auroraDefs = {};
    const auroraProgs = {};
    for (const c of AURORA_COLLECTIONS) {
      auroraDefs[c.id] = defsById[c.id];
      auroraProgs[c.id] = normalizeProgress(progById[c.id], defsById[c.id]);
    }

    renderSummary(v1Def, v1Prog, v2Def, v2Prog, collectionDefs, collectionProgs, a1Def, a1Prog, a2Def, a2Prog, auroraProgs);
    renderCollections(collectionDefs, collectionProgs);
    renderVision2(v2Def, v2Prog);
    renderAuroraCollections(auroraDefs, auroraProgs);
    renderAuroraII(a2Def, a2Prog);
  }

  // --- Main load ---
  async function load(opts) {
    opts = opts || {};
    if (loading) return;
    if (opts.refresh && !opts.auto && refreshRemaining() > 0) return; // safety double-check

    const key = (el.apiKey.value || '').trim();
    if (!key) {
      setStatus('Enter an API key to load progress.', 'err');
      return;
    }

    // basic sanity check (don't be too strict)
    if (key.length < 20) {
      setStatus('That does not look like a valid GW2 API key.', 'err');
      return;
    }
    loading = true;

    el.saveKey.disabled = true;
    el.refresh.disabled = true;
    if (!opts.refresh) el.saveKey.textContent = 'Loading...';
    setStatus(opts.refresh ? 'Refreshing achievements and materials...' : 'Fetching achievement definitions and account progress...', '');

    try {
      const [defs, prog] = await Promise.all([
        fetchDefinitions(),
        fetchAccountProgress(key),
      ]);

      const defsById = {};
      for (const d of defs) defsById[d.id] = d;

      // Resolve item/skin names for collection bits
      await resolveNames(defs);

      const progById = {};
      if (Array.isArray(prog)) {
        for (const p of prog) {
          if (p && typeof p.id === 'number') progById[p.id] = p;
        }
      } else if (prog && typeof prog === 'object') {
        // unlikely, but handle
        if (prog.id) progById[prog.id] = prog;
      }

      renderAll(defsById, progById);

      // Persist key on successful load
      localStorage.setItem(STORAGE_KEY, key);

      await loadMaterials(key);

      // A successful explicit load starts the 15-minute refresh cooldown.
      // The silent auto-load on page open does not.
      if (opts.explicit) markRefresh();
    } catch (err) {
      console.error(err);
      const msg = (err && err.message) ? err.message : String(err);
      // Friendly messages for common cases
      if (/invalid access token/i.test(msg) || /Invalid key/i.test(msg)) {
        setStatus('Invalid API key. Check the key and try again.', 'err');
      } else if (/requires scope|permission/i.test(msg)) {
        setStatus('API key is missing required permissions (needs "progression").', 'err');
      } else if (/Failed to fetch|NetworkError/i.test(msg)) {
        setStatus('Network error. Check your connection and that api.guildwars2.com is reachable.', 'err');
      } else {
        setStatus(`Error: ${msg}`, 'err');
      }
    } finally {
      loading = false;
      el.saveKey.disabled = false;
      el.saveKey.textContent = 'Save & Load';
      updateRefreshUI();
    }
  }

  // --- Wire up UI ---
  el.saveKey.addEventListener('click', () => load({ explicit: true }));
  el.refresh.addEventListener('click', () => load({ explicit: true, refresh: true }));

  el.autoRefresh.addEventListener('change', () => {
    const on = el.autoRefresh.checked;
    localStorage.setItem(AUTO_KEY, on ? '1' : '0');
    if (on) {
      localStorage.setItem(AUTO_NEXT_KEY, String(Date.now() + REFRESH_MS));
      scheduleAuto();
      setStatus('Auto-refresh enabled — data will refresh every 15 minutes.', 'ok');
    } else {
      scheduleAuto();
      setStatus('Auto-refresh disabled.', '');
    }
    updateRefreshUI();
  });

  el.apiKey.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      load({ explicit: true });
    }
  });

  el.toggleKey.addEventListener('click', () => {
    const isHidden = el.apiKey.type === 'password';
    el.apiKey.type = isHidden ? 'text' : 'password';
    el.toggleKey.textContent = isHidden ? 'Hide' : 'Show';
  });

  // Hover/click image popups (delegated globally so they work in every section)
  document.addEventListener('click', (e) => {
    const mediaBtn = e.target.closest('.media-btn');
    if (mediaBtn) {
      const wrap = mediaBtn.closest('.insight-media');
      const isOpen = wrap.classList.toggle('open');
      mediaBtn.setAttribute('aria-expanded', String(isOpen));
      return;
    }
    if (!e.target.closest('.media-pop')) {
      document.querySelectorAll('.insight-media.open').forEach((wrap) => {
        wrap.classList.remove('open');
        const b = wrap.querySelector('.media-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      });
    }
  });

  // Checklist + copy-waypoint handlers (delegated so re-renders keep working)
  el.vision2.addEventListener('change', (e) => {
    const box = e.target.closest('input[data-i]');
    if (!box) return;
    const idx = Number(box.dataset.i);
    if (box.checked) checkedInsights.add(idx); else checkedInsights.delete(idx);
    saveInsights();
    box.closest('.insight').classList.toggle('checked', box.checked);
    const counter = document.getElementById('checkCount');
    if (counter) counter.textContent = `${Math.min(checkedInsights.size, 20)} / 20 checked`;
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.wp-copy');
    if (!btn) return;
    const text = `[&${btn.dataset.code}]`;
    copyText(text).then((ok) => {
      const old = btn.dataset.originalText || btn.textContent;
      btn.dataset.originalText = old;
      if (ok) {
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => { btn.textContent = old; btn.classList.remove('copied'); }, 1300);
        setStatus(`Copied waypoint ${text} to clipboard.`, 'ok');
      } else {
        btn.textContent = 'Select & copy';
        setTimeout(() => { btn.textContent = old; }, 1800);
        setStatus(`Clipboard is blocked in this browser — the code is selected below, press Ctrl/⌘+C.`, 'err');
        showCopyFallback(text);
      }
    });
  });

  el.clearKey.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REFRESH_KEY);
    el.apiKey.value = '';
    el.apiKey.type = 'password';
    el.toggleKey.textContent = 'Show';
    setStatus('Saved API key cleared.', '');
    // reset UI
    el.overallValue.textContent = '—';
    el.v1Value.textContent = '—';
    el.v2Value.textContent = '—';
    el.overallBar.style.width = '0%'; el.overallBar.className = 'progress-bar';
    el.v1Bar.style.width = '0%'; el.v1Bar.className = 'progress-bar';
    el.v2Bar.style.width = '0%'; el.v2Bar.className = 'progress-bar';
    [el.overallPct, el.v1Pct, el.v2Pct, el.a1Pct, el.a2Pct, el.auroraPct].forEach(p => { p.textContent = '—'; p.classList.remove('full'); });
    el.overallNote.textContent = 'Enter an API key to load progress.';
    el.v1Note.textContent = '6 collections';
    el.v2Note.textContent = '20 mastery insights (/kneel)';
    el.v1Meta.textContent = '—'; el.v1Meta.className = 'meta-pill';
    el.v2Meta.textContent = '—'; el.v2Meta.className = 'meta-pill';
    el.vision1.innerHTML = '<div class="placeholder">Progress will appear here after loading.</div>';
    el.vision2.innerHTML = '<div class="placeholder">Progress will appear here after loading.</div>';
    el.materials.innerHTML = '<div class="placeholder">Progress will appear here after loading.</div>';
    el.materialsMeta.textContent = '—'; el.materialsMeta.className = 'meta-pill';
    el.a1Value.textContent = '—'; el.a2Value.textContent = '—'; el.auroraValue.textContent = '—';
    el.a1Bar.style.width = '0%'; el.a1Bar.className = 'progress-bar aqua';
    el.a2Bar.style.width = '0%'; el.a2Bar.className = 'progress-bar aqua';
    el.auroraBar.style.width = '0%'; el.auroraBar.className = 'progress-bar aqua';
    el.a1Note.textContent = '6 collections'; el.a2Note.textContent = '21 electrum insights';
    el.auroraNote.textContent = '7 major steps';
    el.a1Meta.textContent = '—'; el.a1Meta.className = 'meta-pill';
    el.a2Meta.textContent = '—'; el.a2Meta.className = 'meta-pill';
    el.aurora1.innerHTML = '<div class="placeholder">Progress will appear here after loading.</div>';
    el.aurora2.innerHTML = '<div class="placeholder">Progress will appear here after loading.</div>';
    el.auroraMaterials.innerHTML = '<div class="placeholder">Progress will appear here after loading.</div>';
    el.auroraMaterialsMeta.textContent = '—'; el.auroraMaterialsMeta.className = 'meta-pill';
    updateRefreshUI();
  });

  // --- Init ---
  function init() {
    restoreSections();
    el.autoRefresh.checked = autoEnabled();
    scheduleAuto();
    updateRefreshUI();
    setInterval(updateRefreshUI, 1000);

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      el.apiKey.value = saved;
      setStatus('Saved API key found. Loading...', '');
      load(); // silent auto-load — does not start the refresh cooldown
    } else {
      setStatus('Enter your API key and click "Save & Load".', '');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
