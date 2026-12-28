# Roman: The Conquest of Europe

**Version 2.21.0**

**Play:** https://roman-conquest.pages.dev

![The game on a computer](docs/game.jpg)

A turn-based strategy game on a map of Europe in the spring of 1803, on the eve of war. Instead of Napoleon, Emperor Roman.
React + TypeScript + Vite, the map is drawn on canvas in background threads, so dragging and zooming stay smooth. Works offline and saves the game automatically.
The interface is Roman's campaign tent: striped canvas, green leather and brass, with blue velvet curtains and Napoleon's golden bees on the title screen (drawn by `tools/art/curtains.py`). It has five layouts (`src/hooks/useLayout.ts`): phone, phone
on its side, tablet, computer and wide screen. Orders sit in one side panel with tabs for powers, headquarters and chronicle (and the chat online); one button slides it away.
Every army on the map is a flag with its strength next to it; allied armies in one province stand in a column, the biggest at the bottom.
On a zoomed-out map the armies are added up into one label per large region (`src/map/groups.ts`: France, Austria, the Balkans, Turkey…), like clusters on a property search map;
zoom in or tap the label and it flies apart into provinces. When enemies stand in one region, its label is divided by a vertical line: each camp gets its own column, on the side it came from. The small German, Dutch, Italian and Swiss armies show up only close by.
Close up only countries are named, next to their capitals; tap a province to read its name in the panel.
The game itself is in Russian.

305 provinces of 25 states in 1803, from Ireland to Mecca. A turn is a month. An attack across the sea takes two turns: the landing force first puts to sea, where everyone can see it,
and goes ashore on the next turn unless it is called back. Three unions proclaim themselves once Roman holds all of their lands (allied lands count for the Confederation of the Rhine) and give extra
recruits every turn while they last: the Duchy of Warsaw (Prussian Poland; Austrian Poland is optional and joins once taken), the Kingdom of Italy (Milan, Bologna, Venice, Tuscany, Rome, Ancona) and the Confederation of the Rhine
(Germany, Bavaria, Saxony, Hanover; the Prussian enclaves and Swedish Pomerania are optional and join once taken). While the Confederation lasts, Roman also drafts troops in the lands of its minor allied members, such as Bavaria, Baden and Württemberg, and gets their recruits.

Several provinces can strike one target together: switch on "Несколько провинций" (several provinces), mark your lands, then tap the enemy one. An army may cross one province of its own, or an occupied one that borders its own land, in a single move; through allied lands and by right of passage it goes one province a turn.
A game opens with the armies where they stood in 1803, on the borders, in the capitals and in a few big cities; the other provinces are empty and carry no label. Every soldier may leave a province, but an enemy takes an empty one without a fight.
To raise recruits, tap your province, set the number with the slider and press "Рекрутировать" (recruit); a tap on the map alone hires no one. The same slider sets how many soldiers march, in steps of 10,000. How many recruits a province can raise in a turn depends on its population.
Half of a beaten garrison retreats to a neighbouring friendly land, unless the province was ordered to stand to the death: then all of it falls, but the attacker pays more. With nowhere to retreat, it always stands.
Attackers have an order too: by default they fall back and save half of the army when the assault fails; told to fight to the end, they all die in a failed attack, but kill more, and a garrison ordered to retreat gives way sooner.

Every army is fed by a supply line: a chain of provinces from the capital through your own lands, those of allies or of anyone who lets you through, or by sea. An allied power feeds its guests too, and the lands of its friend that it can reach.
The longer the line, the weaker the army: the number next to its strength (×0,85) is the share that counts in battle. Your own provinces cost under a percent each, occupied ones near the enemy five. Select an army and press "Показать линию снабжения" (show the supply line) to see it on the map, and "Проложить самому" (lay it yourself) to choose its route; otherwise it follows the army and moves to a better road on its own.
Cut the line and the army is encircled, even if another road exists: the line has to be laid again, growing from both surviving ends at the speed of a march. Until they meet, a part of the army dies every turn, it attacks and defends a quarter weaker still, and its province can only raise its own recruits. If the capital is taken or besieged alone, the richest remaining part of the country feeds the army (`src/game/supply.ts`).

**Diplomacy:** every power and every minor state is a side of its own, at war, at peace or allied with each of the others. The game opens in the last
spring of the Peace of Amiens: the great wars are still ahead. You can only attack a side you are at war with; declaring war pulls in the allies of both sides, peace brings
an eighteen-turn truce, armies cross allied lands (and neutral ones that agree to it; the German states outside the French alliance let Prussia and Austria through from the start) and may stay in allied lands to defend them together, land taken back from an enemy returns to an allied lawful owner while the whole army that freed it stays there as a guest, and neutral powers may join a coalition against Roman. A neutral country that was conquered comes back to the map once an enemy of the conqueror retakes at least half of its provinces: it gets them back and grants the liberator the right of passage.
Peace is made with the whole enemy alliance at once, or with one country. The talks are drawn on a map of both sides that zooms and drags: the lands you occupy are marked from the start, and you may demand more (the computer gives up a few at most) or hand some back. An enemy that is not losing demands lands of yours, outlined in red; click one to refuse it. It asks for what the powers really fought over (`src/game/designs.ts`): occupied land back first, its own and that of third countries, then the borders of 1789 from France, Silesia or Bohemia between Austria and Prussia, Hungary between the Ottomans and Austria; only when there is nothing of the kind, rich lands at the border. Once history has turned, computer powers at war with you also send envoys with such terms from time to time, and answer your counter-terms at once. Another player can answer with terms of their own. A land can be lent to an allied power, recruits included.
A button in the top left corner of the map lists your wars: the troops of both sides and the share of land you have taken (green) or lost (red) since each war began. Peace is offered there too, even to a country you hold entirely: keep its lands or hand some back and it returns to the map.
A power that loses its capital loses part of its army at once and half of its recruits until it is retaken.
In 1803 any of the nine powers can be played alone too; without a human Roman the computer leads France. Once history has turned, the player wins when all of Europe belongs to him and his allies. The map has a diplomacy mode: it shows your friends and enemies, and a tap there picks a whole country instead of one province and repaints the map with that country's own friends and enemies.

**The Napoleonic Wars** (1803–1815): the main map keeps to history as long as the people at the table do. The computer declares wars, takes and leaves provinces and signs treaties on the dates in `src/game/napoleon.ts`: Ulm and Austerlitz, Jena, Tilsit, Spain, Wagram, Moscow, Leipzig, Elba, the Hundred Days and Waterloo.
"Штаб" (headquarters) shows the aim of your power and what it is expected to do next. Reach November 1815 (turn 153) on course, and every power that has met its aim wins. While history runs and no enemy stands at the border, a human's army is capped at 1.3 times the historical one.
Attack before your time, take a wrong province or keep one you should have lost, and history turns for good: the powers fight by the situation, there is no deadline any more, and the goal is all of Europe. If that happens before the autumn of 1805, the Third Coalition gathers against Roman at once. Left alone, the computer reaches the peace of 1815 as it was in 80–95% of the games.

**The Seven Years' War** (1756–1763): a separate scenario with its own borders, 82 turns from May 1756 to February 1763. The Commonwealth is not partitioned yet, East Prussia is cut off from Berlin, Hanover shares its king with Britain, Germany and Italy are full of small states.
Ten powers can be played, each with its own aim. While the people at the table fight the war as it was, the computer does the same: it declares wars, takes and leaves provinces and makes peace on the dates in `src/game/seven.ts`, and "Штаб" (headquarters) tells you what your power is expected to do next.
Start a war that never was, take a wrong province, make an early peace or miss your part, and history turns: from then on every power fights by the situation (`src/game/history.ts`). Battles are still decided by troops and luck, so left alone the computer reaches the historical peace in 80–95% of the games.

**The Thirty Years' War and the Deluge** (1618–1660): from the Defenestration of Prague in May 1618 to the Peace of Oliva, 169 turns of three months each, twelve powers to play. White Mountain, Gustavus Adolphus landing in Germany, the sack of Magdeburg, the Peace of Westphalia, Khmelnytsky's rising,
the Swedish Deluge in Poland and Charles X marching over the ice to Copenhagen come on the dates in `src/game/thirty.ts`; the borders are in `src/game/states1618.json`.

**The Great Northern War and the Spanish Succession** (1700–1721): two great wars on one map, from the Saxons before Riga in February 1700 to the Peace of Nystad, 260 turns of a month each, thirteen powers to play. Peter I and his allies fight Charles XII while the rest of Europe fights over Spain:
Narva, the founding of Petersburg, Blenheim, Poltava, the Pruth, Gangut, Belgrade (`src/game/north.ts`, borders in `src/game/states1700.json`). In both, the computer follows history while the players do, and once it turns, everyone is on their own.

**Egyptian campaign** (1798): a separate mode on the same map. Sail from Toulon, take Egypt, Palestine and Syria in
18 turns. On the way: the Battle of the Pyramids, Nelson burning the fleet at Aboukir (no more reinforcements from
France), the Rosetta Stone, the plague in Jaffa, the fortress of Acre and an Ottoman landing.
Egypt is a chain of narrow provinces along the Nile between two deserts that give no recruits.
Mecca and Medina are optional: across the Red Sea from Egypt, they add recruits. Run out of turns and Roman
sails home for 18 Brumaire.

**Online multiplayer:** create a room, send the link, everyone picks a power (Roman, Britain, Austria, Prussia,
Russia, Spain or the Ottomans; in Egypt, Roman or the Sultan; in the older wars, any of their powers), the computer plays the rest. Players move in turn,
then the computer. The last power standing, or an alliance of players that holds all of Europe, wins. Peace and alliance offers
to another player can be answered out of turn. The server runs the same engine,
so moves are checked there, and a player who reloads the page or loses the connection comes back to the same game.
The game menu has a personal code and link that open the same seat on another device. A friend can also join in the middle of a game: take over a power
played by the computer, or ask for the seat of a player who has left.
The room has a chat, in the lobby and during the game (a permanent sidebar on a computer, a tab on a phone), with an emoji picker and reactions to messages.

## Commands

```sh
npm install
npm run dev           # development
npm test              # game rules and balance (about ten minutes)
npm run test:fast     # game rules only (about a minute)
npm run test:balance  # balance only
npm run build         # dist/ — the website with offline mode (GitHub Pages)
npm run build:single  # dist-single/index.html — the whole game in one file
```

## Structure

```
src/
  game/         rules, no React
    data.ts       lands, neighbours, balance numbers
    engine.ts     reduce(state, action) -> new state
    seven.ts      the Seven Years' War: armies, wars, schedule and events of 1756–1763
    napoleon.ts   the same for the Napoleonic Wars, 1803–1815
    course.ts     what such a schedule consists of
    history.ts    is history still on course, and what each power has to do next
    diplomacy.ts  sides, relations, the computer's answers
    texts.ts      all texts
    storage.ts    autosave and high score
  map/          the map on screen, no React
    view.ts       gestures, zoom, the frame loop
    camera.ts     what part of the map is visible, line and label sizes
    scene.ts      what to draw for this state of the game
    tiles.ts      ready-made pieces of the map; painter.ts, worker.ts and studio.ts paint them in the background
    pins.ts       army labels, sea routes and arrows; labels.ts keeps them from covering each other
    snow.ts       falling snow
  hooks/        useGame — the game, useMapView — the map in React, usePanel — the sliding side panel, useLayout — screen layout
  components/   interface
  assets/       portrait, land outlines, fonts (Noto, OFL)
  styles/
  net/          online.ts — rooms and the WebSocket connection
tools/map/      scripts that built the map
server/         Cloudflare Worker: one Durable Object per room
  src/room.ts     room rules: seats, powers, whose turn
  src/index.ts    HTTP and WebSocket, storage
```

To change the balance, edit `BALANCE` in `src/game/data.ts` (lands, neighbours and unions are there too);
the jokes live in `src/game/texts.ts`. `npm test` plays 200 games of each mode with a simple bot and expects it to win regularly but not always:
in the European campaign between 40% and 62% of the games. It also plays 100 Seven Years' Wars and 60 Napoleonic Wars without a player: 80–95% must end as in history.

## Publishing

Every push to `main` runs the tests and deploys the server and the site to Cloudflare (`.github/workflows/deploy.yml`);
it needs the repository secret `CLOUDFLARE_API_TOKEN` (permissions: Cloudflare Pages Edit, Workers Scripts Edit).
The site lives on Cloudflare Pages at https://roman-conquest.pages.dev (project `roman-conquest`). By hand:

```sh
VITE_SERVER_URL=https://roman-conquest.roman-conquest-server.workers.dev npm run build
npx wrangler pages deploy dist --project-name roman-conquest --branch main
```

The multiplayer server is a Cloudflare Worker (the free plan is enough):

```sh
cd server
npm install
npx wrangler dev      # local server on http://localhost:8787
npx wrangler login    # once
npx wrangler deploy   # prints the server URL
```

The site finds the server through `VITE_SERVER_URL` at build time (set in `deploy.yml`; for local play
`VITE_SERVER_URL=http://localhost:8787 npm run dev`). Without it the online button is hidden.

## Map

`npm run map` turns `tools/map/regions1800.geojson` into the SVG outlines in `src/assets/map1800.json`.
The borders themselves are built by `tools/map/build_regions.py <data folder> tools/map/regions1800.geojson` (needs `shapely` and `numpy`).
The cuts inside the old lands (capitals, governorates, half-regions) live in `tools/map/splits.py`; `tools/map/lines.py` draws the lines along rivers.
The borders of 1756 are cut by `tools/map/seven.py`, called from there: 41 provinces such as Ermland, Polish Livonia, Limburg, Glatz or Savoy, so that one map serves all the eras; who owns what in 1756 is in `src/game/states1756.json`.
To change only the cuts, run `python3 tools/map/splits.py <data folder> <old.geojson> tools/map/regions1800.geojson`: it takes about half a minute.
`<old.geojson>` is the borders before the cuts: `git show e4a1c5f:tools/map/regions1800.geojson`.
The folder must contain `world_1800.geojson`, `countries50.geojson` and `land50.geojson` (world-atlas `countries-50m` and `land-50m` converted to GeoJSON)
and three Natural Earth files: `ne_10m_rivers_lake_centerlines`, `ne_10m_rivers_europe`, `ne_10m_admin_1_states_provinces`.

- Base borders of 1800 (brought to 1803 by hand): [historical-basemaps](https://github.com/aourednik/historical-basemaps), GPL-3.0 (licence text in `tools/map/COPYING`), with manual corrections
- Coastlines, rivers, provinces: [Natural Earth](https://www.naturalearthdata.com/), public domain
- Flags: [Wikimedia Commons](https://commons.wikimedia.org); authors and licences in `src/assets/flags/README.md`; the arms of 1756 are drawn by `tools/art/flags1756.py`

After the outlines of the snowy Russian provinces change, redraw the snow mask: `python3 tools/map/snow_mask.py`.

The Ottoman and Russian empires are drawn whole, to the Persian Gulf and the Pacific, not cut at the edge of Europe.

In 1756 Gibraltar, Avignon, Holstein-Gottorp, Neuchâtel, Ragusa and the Ionian islands are not shown apart, Istria is Venetian as a whole, and scattered Liège is one piece.
Small Prussian holdings in Germany and border sections that do not follow rivers are approximate.
Egypt is the Ottoman part of Africa in the 1800 data, cut off from Palestine along today's Sinai border.
Switzerland is split by cantons into Geneva, Basel, Zurich and Bern with the Alps; Genoa is today's Liguria. Bavaria reaches Switzerland at Lindau, so Austria borders neither Baden nor Swabia.
Palestine (today's Israel, Palestine and Jordan) is cut from the Ottoman Empire by modern borders. Syria is today's Syria
and Lebanon west of the desert, plus Hatay (old Antioch). Mecca and Medina are the Hejaz: today's Tabuk, Medina, Mecca
and Al Bahah provinces. No Ottoman lands in Africa besides Egypt.
Bavaria follows today's Bayern; Hanover is today's Lower Saxony without Oldenburg, Brunswick and Schaumburg-Lippe.
Prussian Poland is drawn by hand after the Duchy of Warsaw of 1807. Austria's Polish lands are split along the 1809–1815
border (the Vistula, the San, then east to the Bug): Austrian Poland to the north, halved along the Vistula into Cracow and Lublin, Galicia with Bukovina to the south.
The Moon Sound islands (Saaremaa, Hiiumaa, Muhu) belong to Estland (Эстляндия). Where data sources disagree, a land
gets small crumbs inside its neighbours; the script hands each one to the neighbour it shares the longest border with.
The lines between lands inside Russia are modern, but its border with Austria and the Ottomans is the one of 1803. Petersburg is the city inside today's limits. The smaller provinces follow rivers and old regional borders where they can;
the rest are drawn by eye. Posen is cut from Prussian Poland along the German Empire's border, Holland is cut along the Rhine and past Amsterdam.
