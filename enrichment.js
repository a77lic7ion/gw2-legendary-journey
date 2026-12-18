/* Acquisition enrichment: wiki notes, waypoint codes, recipes and source tags. */
(function (global) {
  'use strict';
  const TIPS = {
 "vision of enemies: warden amala": {
  "name": "Vision of Enemies: Warden Amala",
  "note": "META: defeat Warden Amala in the Defeat Warden Amala event at the Mordant Crescent Great Hall at Plaza of Resurgence — the story fight does NOT count. Buy a Memory Essence Encapsulator from the Volatile Magic Collector at Chalon Docks [&BAkLAAA=] (50 Unbound Magic + 10 Kralkatite Ore + 1 Difluorite Crystal + 3 Inscribed Shards) and hold it in your inventory."
 },
 "vision of equipment: astral weapons": {
  "name": "Vision of Equipment: Astral Weapons",
  "note": "CRAFT / TIME-GATE: finish Brandstone Research (7 days), buy the six Astral Weapon recipes from Yasna at The Astralarium [&BPoKAAA=], craft the weapons, then purchase this item from Yasna for 5 gold."
 },
 "vision of allies: taimi": {
  "name": "Vision of Allies: Taimi",
  "note": "Interact with the Partially Corrupted Data Entry behind the Volatile Magic Collector at Chalon Docks [&BAkLAAA=], south of the waypoint next to Alaleh on a barrel."
 },
 "vision of dragons: aurene (istan)": {
  "name": "Vision of Dragons: Aurene (Istan)",
  "note": "SKYSCALE: Memory Fragment above the Plaza of Resurgence [&BAcLAAA=] in the Mordant Crescent Great Hall. Fly onto the gate and ascend, then use the Special Action Key."
 },
 "vision of landscapes: domain of istan": {
  "name": "Vision of Landscapes: Domain of Istan",
  "note": "SKYSCALE / RIFT: rift on top of the big telescope at The Astralarium [&BPoKAAA=], right next to the vista. Follow the volatile-magic orbs to the end."
 },
 "vision of action: domain of istan": {
  "name": "Vision of Action: Domain of Istan",
  "note": "META: stop the Champion Corpse Caravan before it reaches the Great Hall. Watch for the on-screen spawn notification and check waypoints toward the hall."
 },
 "bloodstone crown (heavy skin)": {
  "name": "Bloodstone Crown (heavy skin)",
  "note": "Complete Out of the Shadows Mastery. Alternatively, complete the Bloodstone Fen Reward Track or Living World Season 3 Reward Track and choose this item."
 },
 "bloodstone chip": {
  "name": "Bloodstone Chip",
  "note": "Mined from bloodstone crystals."
 },
 "hablion's dignity": {
  "name": "Hablion's Dignity",
  "note": "Obtained after defeating ghostly Justiciar Hablion."
 },
 "white mantle crest": {
  "name": "White Mantle Crest",
  "note": "Dropped by White Mantle in Bloodstone Fen."
 },
 "jade core": {
  "name": "Jade Core",
  "note": "Dropped by jade constructs in Bloodstone Fen."
 },
 "aged ectoplasm": {
  "name": "Aged Ectoplasm",
  "note": "Dropped by ghosts in Bloodstone Fen."
 },
 "living bloodstone": {
  "name": "Living Bloodstone",
  "note": "Dropped by bloodstone elementals in Bloodstone Fen."
 },
 "pristine blood ruby": {
  "name": "Pristine Blood Ruby",
  "note": "Sold by Natto in Bloodstone Fen."
 },
 "strange residue": {
  "name": "Strange Residue",
  "note": "Gathered from unbound magic nodes in Bloodstone Fen."
 },
 "aerial assault": {
  "name": "Aerial Assault",
  "note": "Obtained by killing enemies with gliding skills in Bloodstone Fen."
 },
 "rift residue": {
  "name": "Rift Residue",
  "note": "Dropped from enemies near unstable rifts."
 },
 "shattered guardian binding": {
  "name": "Shattered Guardian Binding",
  "note": "Obtained after defeating the Unbound Guardian."
 },
 "heavy houndskin mantle (skin)": {
  "name": "Heavy Houndskin Mantle (skin)",
  "note": "Complete Flashpoint Mastery. Alternatively, complete the Draconis Mons Reward Track or Living World Season 3 Reward Track and choose this item."
 },
 "the wayfarer's henge (skin)": {
  "name": "The Wayfarer's Henge (skin)",
  "note": "Complete the Wayfarer's Henge achievement."
 },
 "scouting party supporter": {
  "name": "Scouting Party Supporter",
  "note": "Help the scouting party in Draconis Mons."
 },
 "fiery liberator": {
  "name": "Fiery Liberator",
  "note": "Help the prisoners in Draconis Mons."
 },
 "enemy of the inquest": {
  "name": "Enemy of the Inquest",
  "note": "Infiltrate the inquest in Draconis Mons."
 },
 "friend of golems": {
  "name": "Friend of Golems",
  "note": "Assist the ancient golems in Draconis Mons."
 },
 "searing ascender": {
  "name": "Searing Ascender",
  "note": "Complete the Searing Ascent in Draconis Mons."
 },
 "ancient asuran wrench": {
  "name": "Ancient Asuran Wrench",
  "note": "Defeat the devourer champion, located inside Burial Chamber in Draconis Mons."
 },
 "depleted power source": {
  "name": "Depleted Power Source",
  "note": "Found in Zinn's stashes in Draconis Mons."
 },
 "ignis heart": {
  "name": "Ignis Heart",
  "note": "Obtained after defeating the legendary destroyer Ignis in Draconis Mons."
 },
 "aestus heart": {
  "name": "Aestus Heart",
  "note": "Obtained after defeating the legendary destroyer Aestus in Draconis Mons."
 },
 "bloodstone-charged lava wurm scale": {
  "name": "Bloodstone-Charged Lava Wurm Scale",
  "note": "Obtained after defeating the bloodstone-charged lava wurm in Draconis Mons."
 },
 "spirit bough": {
  "name": "Spirit Bough",
  "note": "Obtained after defeating the greater spirit of nature in Draconis Mons."
 },
 "albino orchid blossom": {
  "name": "Albino Orchid Blossom",
  "note": "Gathered from primordial orchids in Draconis Mons."
 },
 "heavy dragonscale epaulets (skin)": {
  "name": "Heavy Dragonscale Epaulets (skin)",
  "note": "Complete Rising Flames Mastery. Alternatively, complete the Ember Bay Reward Track or Living World Season 3 Reward Track and choose this item."
 },
 "petrified burl": {
  "name": "Petrified Burl",
  "note": "Gathered from petrified stumps."
 },
 "pyroclastic core": {
  "name": "Pyroclastic Core",
  "note": "Obtained after defeating the pyroclastic jade construct."
 },
 "flask of tears": {
  "name": "Flask of Tears",
  "note": "Obtained from the Chalice of Tears jumping puzzle."
 },
 "friend of the circus": {
  "name": "Friend of the Circus",
  "note": "Win the favor of the circus in Ember Bay."
 },
 "friend of the researchers": {
  "name": "Friend of the Researchers",
  "note": "Assist the asuran researchers in Ember Bay."
 },
 "friend of the skritt": {
  "name": "Friend of the Skritt",
  "note": "Help the skritt encampment in Ember Bay."
 },
 "friend of science": {
  "name": "Friend of Science",
  "note": "Assist Scientist Vratt in Ember Bay."
 },
 "mursaat investigator": {
  "name": "Mursaat Investigator",
  "note": "Investigate the mursaat fortress in Ember Bay."
 },
 "shiny rock": {
  "name": "Shiny Rock",
  "note": "Hidden in skritt stashes."
 },
 "tarnished coin": {
  "name": "Tarnished Coin",
  "note": "Assist in Skrilla's treasure hunt."
 },
 "volcanic scale": {
  "name": "Volcanic Scale",
  "note": "Obtained after defeating Vermignus."
 },
 "bottle of skritt spirits": {
  "name": "Bottle of Skritt Spirits",
  "note": "Dropped by Pirate Captain Huuhes."
 },
 "slubling tail": {
  "name": "Slubling Tail",
  "note": "Obtained after defeating the sloth queen."
 },
 "molten domination": {
  "name": "Molten Domination",
  "note": "Obtained after defeating the molten dominator."
 },
 "white mantle elite guard mask (heavy skin)": {
  "name": "White Mantle Elite Guard Mask (heavy skin)",
  "note": "Complete Head of the Snake Mastery. Alternatively, complete the Lake Doric Reward Track or Living World Season 3 Reward Track and choose this item."
 },
 "seraph protector": {
  "name": "Seraph Protector",
  "note": "Bought from Lieutenant Bran in Doric's Landing."
 },
 "bloodstone savant's staff": {
  "name": "Bloodstone Savant's Staff",
  "note": "Bought from Exemplar Ylan in Fort Evennia."
 },
 "heavy mursaat brogans (skin)": {
  "name": "Heavy Mursaat Brogans (skin)",
  "note": "Complete One Path Ends Mastery. Alternatively, complete the Siren's Landing Reward Track or Living World Season 3 Reward Track and choose this item."
 },
 "supporter of the gods": {
  "name": "Supporter of the Gods",
  "note": "Purchase a god's relic backpack in Siren's Landing."
 },
 "favor of dwayna": {
  "name": "Favor of Dwayna",
  "note": "Free the magic flow in Dwayna's reliquary in Siren's Landing."
 },
 "favor of balthazar": {
  "name": "Favor of Balthazar",
  "note": "Free the magic flow in Balthazar's reliquary in Siren's Landing."
 },
 "favor of grenth": {
  "name": "Favor of Grenth",
  "note": "Free the magic flow in Grenth's reliquary in Siren's Landing."
 },
 "favor of melandru": {
  "name": "Favor of Melandru",
  "note": "Free the magic flow in Melandru's reliquary in Siren's Landing."
 },
 "favor of lyssa": {
  "name": "Favor of Lyssa",
  "note": "Free the magic flow in Lyssa's reliquary in Siren's Landing."
 },
 "ancient cipher": {
  "name": "Ancient Cipher",
  "note": "Obtained from chests inside Abaddon's Reliquary."
 },
 "unchained heart": {
  "name": "Unchained Heart",
  "note": "Obtained after defeating the unchained wyvern in Siren's Landing."
 },
 "horrid residue": {
  "name": "Horrid Residue",
  "note": "Obtained after defeating the horrid illusion in Siren's Landing."
 },
 "colossal brazier": {
  "name": "Colossal Brazier",
  "note": "Ascend the Arm of Abaddon in Siren's Landing."
 },
 "orrian nacre": {
  "name": "Orrian Nacre",
  "note": "Gathered from Orrian oysters in Siren's Landing."
 },
 "orrian gorilla sinew": {
  "name": "Orrian Gorilla Sinew",
  "note": "Defeat the champion Risen gorilla in Siren's Landing."
 },
 "orrian venom glands": {
  "name": "Orrian Venom Glands",
  "note": "Defeat the champion Risen spider in Siren's Landing."
 },
 "orrian wraith bindings": {
  "name": "Orrian Wraith Bindings",
  "note": "Defeat the champion Risen wraith in Siren's Landing."
 },
 "orrian drake scale": {
  "name": "Orrian Drake Scale",
  "note": "Defeat the champion Risen drake in Siren's Landing."
 },
 "heavy corsair boots (skin)": {
  "name": "Heavy Corsair Boots (skin)",
  "note": "Complete \"War Eternal\" Mastery or Dragonfall Reward Track."
 },
 "vision of dragons: aurene (dragonfall)": {
  "name": "Vision of Dragons: Aurene (Dragonfall)",
  "note": "The Memory Fragment is located on top of the tall pillar next to the Pact Command Waypoint, above General Almorra Soulkeeper, next to the airship. It can be reached from the top of the airship."
 },
 "vision of allies: zafirah": {
  "name": "Vision of Allies: Zafirah",
  "note": "Interact with the Torn Journal Page next to the volatile magic collectorTraveling Elonian Trader."
 },
 "vision of enemies: ley-infused enemy": {
  "name": "Vision of Enemies: Ley-Infused Enemy",
  "note": "Complete any subevent of Bonus Event: Defeat the ley-infused champion"
 },
 "vision of landscapes: dragonfall": {
  "name": "Vision of Landscapes: Dragonfall",
  "note": "West of Wailing Basin on the island at water level, near the lonely tree. You'll have to follow the volatile magic till the end rift. The magic must be collected in order."
 },
 "vision of action: dragonfall": {
  "name": "Vision of Action: Dragonfall",
  "note": "Complete one of: Collect Eternal Embers, Collect Melandru's Tears throughout Melandru's Lost Domain, Collect Soul Binders throughout the Underworld."
 },
 "heavy corsair turban (skin)": {
  "name": "Heavy Corsair Turban (skin)",
  "note": "Complete \"Daybreak\" Mastery or Domain of Istan Reward Track"
 },
 "updated record of joko's deeds": {
  "name": "Updated Record of Joko's Deeds",
  "note": "Available to purchase from Trader Hyacinth upon completion of the \"A Star to Guide Us\" Mastery achievement."
 },
 "vision of dragons: aurene (jahai)": {
  "name": "Vision of Dragons: Aurene (Jahai)",
  "note": "High above the Venta Pass waypoint."
 },
 "vision of allies: braham": {
  "name": "Vision of Allies: Braham",
  "note": "Interact with the Undelivered Letter north-east of Mirza's Rest at the base of the tree in the water."
 },
 "vision of landscapes: jahai bluffs": {
  "name": "Vision of Landscapes: Jahai Bluffs",
  "note": "Very top of the tower at Displaced Vizier's Tower."
 },
 "heavy corsair jerkin (skin)": {
  "name": "Heavy Corsair Jerkin (skin)",
  "note": "Complete \"Long Live the Lich\" Mastery. Choosing one weight unlocks the others, you don't need to take heavy specifically. Can also be obtained by completing Domain of Kourna Reward Track and choosing Corsair Jerkin Box. You don't need to choose heavy specifically using this method either."
 },
 "vision of dragons: aurene (kourna)": {
  "name": "Vision of Dragons: Aurene (Kourna)",
  "note": "Almost directly above Lady Camilla, just north of the Allied Encampment Waypointid=2903."
 },
 "vision of allies: blish": {
  "name": "Vision of Allies: Blish",
  "note": "Interact with the Data Log Printout directly west of Lady Camilla."
 },
 "vision of enemies: olori ogun": {
  "name": "Vision of Enemies: Olori Ogun",
  "note": "Defeat Troopmarshal Olori Ogun in the Domain of Kourna while holding a Memory Essence Encapsulator in your inventory."
 },
 "vision of landscapes: domain of kourna": {
  "name": "Vision of Landscapes: Domain of Kourna",
  "note": "Right above the Domain of Kourna Insight: Allied Encampment."
 },
 "banner of the commander (skin)": {
  "name": "Banner of the Commander (skin)",
  "note": "-"
 },
 "vision of action: domain of kourna": {
  "name": "Vision of Action: Domain of Kourna",
  "note": "Complete Dance with the choya to assist Tebb's research."
 },
 "olmakhan mantle (heavy skin)": {
  "name": "Olmakhan Mantle (heavy skin)",
  "note": "Complete \"A Bug in the System\" Mastery or Sandswept Isles Reward Track."
 },
 "vision of dragons: aurene (sandswept isles)": {
  "name": "Vision of Dragons: Aurene (Sandswept Isles)",
  "note": "Located on top of the cliff directly north of Atholma Waypoint, in the air near a tree."
 },
 "vision of allies: rox": {
  "name": "Vision of Allies: Rox",
  "note": "Acquired by interacting with Unfinished Field Report located slightly north-west of Atholma Waypoint, on top of a crate directly across of Olmakhan Villager and the Repair Anvil."
 },
 "vision of landscapes: sandswept isles": {
  "name": "Vision of Landscapes: Sandswept Isles",
  "note": "Located above The Iron Whale, easily reached from Atholma Waypoint. This is not to be mistaken with the rift to the north of The Iron Whale."
 },
 "vision of equipment: olmakhan bandolier": {
  "name": "Vision of Equipment: Olmakhan Bandolier",
  "note": "If not awarded retroactively, the player needs to buy Vision of Equipment: Olmakhan Bandolier from Ethall, after acquiring the Reinforced Olmakhan Bandolier."
 },
 "heavy corsair leggings (skin)": {
  "name": "Heavy Corsair Leggings (skin)",
  "note": "Complete \"All or Nothing\" Mastery or Thunderhead Peaks Reward Track."
 },
 "vision of dragons: aurene (thunderhead peaks)": {
  "name": "Vision of Dragons: Aurene (Thunderhead Peaks)",
  "note": "Directly above The Forge."
 },
 "vision of allies: caithe": {
  "name": "Vision of Allies: Caithe",
  "note": "Interact with the Torn Page just southwest of the History's End Waypoint."
 },
 "vision of landscapes: thunderhead peaks": {
  "name": "Vision of Landscapes: Thunderhead Peaks",
  "note": "Begins in a cave to the southeast of The Weeping Sisters."
 },
 "vision of equipment: dragonsblood weapons": {
  "name": "Vision of Equipment: Dragonsblood Weapons",
  "note": "Craft six different Dragonsblood weapons. You will need 360 Branded Mass and 18 Exquisite Serpentite Jewels to craft the necessary amount of weapons. You need to buy Vision of Equipment: Dragonsblood Weapons from Forge Master Hilina after completing the six weapons."
 }
};
  const WAYPOINTS = {
 "champion's dawn waypoint": "BBoLAAA=",
 "the astralarium waypoint": "BPoKAAA=",
 "astralarium waypoint": "BPoKAAA=",
 "atholma waypoint": "BEMLAAA=",
 "anniogel encampment waypoint": "BCULAAA=",
 "allied encampment waypoint": "BFcLAAA=",
 "reclaimed chantry waypoint": "BJkLAAA=",
 "soul's vendetta waypoint": "BIMLAAA=",
 "yatendi village waypoint": "BH4LAAA=",
 "venta pass waypoint": "BJMLAAA=",
 "revolution's heart waypoint": "BKYLAAA=",
 "history's end waypoint": "BLsLAAA=",
 "observation deck waypoint": "BLkLAAA=",
 "moorage waypoint": "BLoLAAA=",
 "pact command waypoint": "BN4LAAA=",
 "the underworld waypoint": "BNELAAA=",
 "burning forest waypoint": "BOYLAAA=",
 "chalon docks waypoint": "BAkLAAA=",
 "plaza of resurgence": "BAcLAAA=",
 "bokoss prison ruins": "BFYLAAA=",
 "path of the exalted": "BLYLAAA=",
 "brechnar's gauntlet": "BKALAAA=",
 "crystal cavern": "BJQLAAA=",
 "barricade camp waypoint": "BK0AAAA=",
 "remanda waypoint": "BKcBAAA=",
 "white paper hill waypoint": "BE8CAAA=",
 "the grey road waypoint": "BFoCAAA=",
 "pig iron mine waypoint": "BBcCAAA=",
 "bloodfin lake waypoint": "BOMBAAA=",
 "magmatic waypoint": "BNYCAAA=",
 "caer brier waypoint": "BLMDAAA=",
 "pagga's waypoint": "BKYCAAA=",
 "mellaggan's valor waypoint": "BNUHAAA=",
 "pact encampment waypoint": "BAgIAAA=",
 "westwatch waypoint": "BAYIAAA=",
 "northwatch waypoint": "BN0HAAA=",
 "ley-line confluence waypoint": "BPUHAAA=",
 "order of whispers camp waypoint": "BA4IAAA=",
 "depths of the maw waypoint": "BD8JAAA=",
 "castaway circus waypoint": "BHgJAAA=",
 "sorrow's eclipse waypoint": "BH0JAAA=",
 "lakeside bazaar waypoint": "BLQJAAA=",
 "ancient hollow waypoint": "BNUJAAA=",
 "camp reclamation waypoint": "BO8JAAA=",
 "earthshake waypoint": "BHoCAAA=",
 "wizard's tower": "BA8OAAA=",
 "astral ward moon camp": "BBEPAAA=",
 "heart of the mists": "BNgJAAA=",
 "lion's arch aerodrome": "BCAJAAA=",
 "lion's arch mystic forge": "BBAEAAA=",
 "temple of balthazar": "BPoCAAA=",
 "glorious victory waypoint": "BPoCAAA=",
 "champion's dawn": "BBoLAAA=",
 "mordant crescent great hall": "BAcLAAA=",
 "the astralarium": "BPoKAAA=",
 "astralarium": "BPoKAAA=",
 "the forge": "BLkLAAA=",
 "doric's landing": "BKQJAAA=",
 "fort evennia": "BJdJAAA=",
 "harvest cascades": "BJcJAAA=",
 "lakeside bazaar": "BLQJAAA=",
 "new loamhurst": "BNdJAAA=",
 "saidra's haven": "BNYJAAA=",
 "mordant crescent": "BAcLAAA="
};
  const RECIPES = {
 "astral weapons": {
  "wiki": "Astral_weapons",
  "text": "Craft 6 Astral Weapons after the time-gated Brandstone Research achievement (7 days). Buy the recipes from Yasna at The Astralarium [&BPoKAAA=], then buy the Vision of Equipment item from her for 5 gold."
 },
 "dragonsblood weapons": {
  "wiki": "Dragonsblood_weapons",
  "text": "Craft six different Dragonsblood weapons (needs ~360 Branded Mass) before buying the Vision of Equipment item."
 },
 "elegy armor": {
  "wiki": "Elegy_armor_(armor)",
  "text": "Craft the Elegy armour set (Elegy Mosaics + Amalgamated Gemstones + Glob of Ectoplasm) to complete this step."
 },
 "olmakhan bandolier": {
  "wiki": "Olmakhan_Bandolier",
  "text": "Craft the Olmakhan Bandolier, or buy it from the Trading Post if it was not awarded retroactively."
 },
 "dragon champion armor": {
  "wiki": "Dragon_Champion_armor",
  "text": "Craft the Dragon Champion armour set for this Vision of Equipment step."
 },
 "heavy corsair turban (skin)": {
  "wiki": "Heavy_Corsair_Turban_(skin)",
  "text": "Unlock via the Daybreak Mastery achievement or the Domain of Istan / LWS4 PvP-WvW reward track."
 },
 "heavy corsair jerkin (skin)": {
  "wiki": "Corsair_Jerkin_Box",
  "text": "Unlock via the Long Live the Lich Mastery or the Domain of Kourna / LWS4 reward track — any weight unlocks the others."
 },
 "heavy corsair leggings (skin)": {
  "wiki": "Heavy_Corsair_Leggings_(skin)",
  "text": "Unlock via the All or Nothing Mastery or the Thunderhead Peaks / LWS4 reward track."
 },
 "heavy corsair boots (skin)": {
  "wiki": "Heavy_Corsair_Boots_(skin)",
  "text": "Unlock via the War Eternal Mastery or the Dragonfall / LWS4 reward track."
 },
 "olmakhan mantle (heavy skin)": {
  "wiki": "Olmakhan_Mantle",
  "text": "Unlock via the A Bug in the System Mastery or the Sandswept Isles / LWS4 reward track."
 },
 "bloodstone crown (heavy skin)": {
  "wiki": "Bloodstone_Crown",
  "text": "Unlock via Out of the Shadows Mastery or the Bloodstone Fen / LWS3 reward track."
 },
 "heavy dragonscale epaulets (skin)": {
  "wiki": "Heavy_Dragonscale_Epaulets",
  "text": "Unlock via Rising Flames Mastery or the Ember Bay / LWS3 reward track."
 },
 "heavy mursaat brogans (skin)": {
  "wiki": "Heavy_Mursaat_Brogans",
  "text": "Unlock via One Path Ends Mastery or the Siren's Landing / LWS3 reward track."
 },
 "white mantle elite guard mask (heavy skin)": {
  "wiki": "White_Mantle_Elite_Guard_Mask",
  "text": "Unlock via Head of the Snake Mastery or the Lake Doric / LWS3 reward track."
 },
 "heavy houndskin mantle (skin)": {
  "wiki": "Heavy_Houndskin_Mantle",
  "text": "Unlock via Flashpoint Mastery or the Draconis Mons / LWS3 reward track."
 },
 "heavy glacial gauntlets": {
  "wiki": "Heavy_Glacial_Gauntlets",
  "text": "Unlock via A Crack in the Ice Mastery or the Bitterfrost Frontier / LWS3 reward track."
 }
};
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function norm(s){return String(s||'').toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ').trim();}
  function infoFor(name){return TIPS[norm(name).replace(' (skin)','')] || TIPS[norm(name)] || null;}
  function recipeFor(name){
    const n=norm(name);
    if(RECIPES[n]) return RECIPES[n];
    if(RECIPES[n+' (skin)']) return RECIPES[n+' (skin)'];
    // "Vision of Equipment: Astral Weapons" -> "astral weapons"
    const after=n.split(': ').pop();
    if(RECIPES[after]) return RECIPES[after];
    for(const k of Object.keys(RECIPES)){if(n.endsWith(k) || n.includes(': '+k)) return RECIPES[k];}
    return null;
  }
  const ALIASES={
    'chalon docks':'BAkLAAA=','volatile magic collector':'BAkLAAA=',
    'yasna':'BPoKAAA=','the astralarium':'BPoKAAA=',
    'rojan the penitent':'BHoCAAA=','miyani':'BBAEAAA=',
    'lyhr':'BA8OAAA=','ward crafter lucirae':'BBEPAAA=',
    'trader hyacinth':'BH4LAAA=','alaleh':'BAkLAAA=',
    'mordant crescent great hall':'BAcLAAA=','plaza of resurgence':'BAcLAAA=',
    'the forge':'BLkLAAA=','well of forgetfulness':'BLkLAAA=',
    'chair of the star':'BLkLAAA=','dragonfall':'BN4LAAA='
  };
  function codeFor(name){
    if(!name) return null;
    const n=norm(name);
    if(ALIASES[n]) return ALIASES[n];
    if(WAYPOINTS[n]) return WAYPOINTS[n];
    for(const k of Object.keys(WAYPOINTS)){if(n.includes(k)) return WAYPOINTS[k];}
    return null;
  }
  function chip(name,label){
    const code=codeFor(name);
    if(!code) return '';
    return `<button type="button" class="wp-copy wp-chip" data-code="${code}" title="Copy waypoint code for ${esc(name)}">▧ ${esc(label||name)} [&amp;${code}]</button>`;
  }
  function enrichText(text){
    if(!text) return '';
    text=String(text).replace(/’/g,"'");
    const names=Object.keys(WAYPOINTS).concat(Object.keys(ALIASES)).sort((a,b)=>b.length-a.length);
    const re=new RegExp('('+names.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','ig');
    let out='', last=0, m;
    while((m=re.exec(text))!==null){
      out+=esc(text.slice(last,m.index));
      out+=chip(m[0],m[0]);
      last=m.index+m[0].length;
    }
    return (out+esc(text.slice(last))).replace(/\[&(?:amp;)?[A-Za-z0-9+/=]+\]/g,'');
  }
  function tagsFor(text){
    const t=norm(text); const tags=[];
    if(/mastery/.test(t)) tags.push(['mastery','MASTERY']);
    if(/reward track/.test(t)) tags.push(['track','TRACK']);
    if(/sold by|purchased from|bought from|vendor/.test(t)) tags.push(['vendor','VENDOR']);
    if(/defeat|event|meta|champion/.test(t)) tags.push(['meta','META / BOSS']);
    if(/craft|recipe/.test(t)) tags.push(['craft','CRAFT']);
    if(/gathered|mined|node|gather/.test(t)) tags.push(['gather','GATHER']);
    if(/jumping puzzle|chasm/.test(t)) tags.push(['jp','JUMPING PUZZLE']);
    if(/skyscale|rift/.test(t)) tags.push(['skyscale','SKYSCALE']);
    return tags.map(([c,l])=>`<span class="acq-tag ${c}">${l}</span>`).join('');
  }
  global.GW2_ENRICH={TIPS,WAYPOINTS,RECIPES,infoFor,recipeFor,codeFor,chip,enrichText,tagsFor,esc};
})(window);
