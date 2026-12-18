# Legendary Journey - Guild Wars 2 tracker


## What it is

A tracker for Guild Wars 2 legendaries and achievements. It reads your progress
from the official game API and shows what is done, what is left, where to go,
who to talk to, what to buy and when timed events start.

## How to run it

Easiest: download this repository (green Code button > Download ZIP, or git clone),
unzip it anywhere and double-click index.html. It opens in
your browser. Chrome, Edge or Firefox all work.

If something does not load that way, run it through a small local server:
- Windows: double-click start.bat
- Mac / Linux: run ./start.sh in a terminal
Both need Python 3 (python.org). They open http://localhost:8137 for you.
Close the black window to stop it.

## Seeing your own account

1. In the game's account page (account.arena.net > Applications) create an
   API key. Tick: account, progression, inventories, wallet, unlocks.
2. In the tracker click Settings (top right), paste the key, Save.
The key is stored only in your own browser on your own PC. It is sent only to
api.guildwars2.com. It is not in this folder, so the repository contains nobody's key.

To look around without a key, add ?demo to the address
(index.html?demo). That shows made-up sample data.

## Good to know

- Your key and ticks are kept per browser and per address. If you switch
  between double-clicking index.html and using start.bat, paste the key again.
- Settings has a Calm mode that turns the animation off.
- Vendor, waypoint, event-timer and "what to do" information was collected
  from the official Guild Wars 2 wiki in December 2026. The game changes, so
  double-check anything that looks off.
- Every legendary weapon, trinket, back item and relic page has a "What you
  need" section: the full recipe down to raw materials, counted against your
  bank, material storage, shared slots and wallet. Items sitting in character
  bags are not counted. Legendary armour sets and four single items (Strife
  Unending, Ancora Pax, Ancora Bellum, Prismatic Champion's Regalia) have no
  breakdown yet and link to the wiki instead.
- Guild Wars 2 artwork and icons belong to ArenaNet. This is a fan-made tool
  for personal use and is not affiliated with ArenaNet.
