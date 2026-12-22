# Roman: The Conquest of Europe

**Play:** https://ayloryd.github.io/roman-conquest/

A turn-based strategy game on a map of Europe in 1800. Instead of Napoleon, Emperor Roman.
React + TypeScript + Vite, the map is SVG. Works offline and saves the game automatically.
The game itself is in Russian.

## Commands

```sh
npm install
npm run dev           # development
npm test              # game rules and balance
npm run build         # dist/ — the website with offline mode (GitHub Pages)
npm run build:single  # dist-single/index.html — the whole game in one file
```

## Structure

```
src/
  game/         rules, no React
    data.ts       lands, neighbours, balance numbers
    engine.ts     reduce(state, action) -> new state
    texts.ts      all texts
    storage.ts    autosave and high score
  hooks/        useGame — the game, useMapView — zoom and gestures
  components/   interface
  assets/       portrait and land outlines
  styles/
tools/map/      scripts that built the map
```

To change the balance, edit `BALANCE` in `src/game/data.ts`; the jokes live in `src/game/texts.ts`.

## Publishing

Every push to `main` runs the tests and deploys the site (`.github/workflows/deploy.yml`) to
https://ayloryd.github.io/roman-conquest/. GitHub Pages is set to Settings → Pages → Source → **GitHub Actions**.

## Map

`npm run map` turns `tools/map/regions1800.geojson` into the SVG outlines in `src/assets/map1800.json`.
The borders themselves are built by `tools/map/build_regions.py <data folder> tools/map/regions1800.geojson` (needs `shapely` and `numpy`).
The folder must contain `world_1800.geojson`, `countries50.geojson` and `land50.geojson` (world-atlas as GeoJSON)
and three Natural Earth files: `ne_10m_rivers_lake_centerlines`, `ne_10m_rivers_europe`, `ne_10m_admin_1_states_provinces`.

- Borders of 1800: [historical-basemaps](https://github.com/aourednik/historical-basemaps), GPL-3.0 (licence text in `tools/map/COPYING`), with manual corrections
- Coastlines, rivers, provinces: [Natural Earth](https://www.naturalearthdata.com/), public domain

Small Prussian holdings in Germany and border sections that do not follow rivers are approximate.
The lines between lands inside Russia are modern.
