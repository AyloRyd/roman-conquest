# Роман: Завоевание Европы

Пошаговая стратегия на карте Европы 1800 года. Вместо Наполеона — император Роман.
Чистые HTML, CSS и JavaScript без фреймворков, карта — SVG. Вся игра в одном файле `index.html`, работает офлайн.

## Как играть

- **Набор**: ставь рекрутов на свои синие земли.
- **Поход**: выбери свою землю, потом соседнюю. Чужая — атака, своя — переброска.
- Захвати все 20 земель и не потеряй Францию.

## Сборка

`index.html` и `sw.js` собираются из `src/`, руками их не правь:

```sh
python3 tools/build.py
```

- `src/template.html` — вся игра: разметка, стили, логика
- `src/face.jpg` — портрет
- `src/map1800.json` — готовые SVG-контуры земель

### Пересобрать карту

```sh
npm install
npm run map      # src/regions1800.geojson -> src/map1800.json
npm run build
```

Сами границы строит `tools/build_regions.py <папка с данными> src/regions1800.geojson` (нужны `shapely` и `numpy`).
В папке должны лежать `world_1800.geojson`, `countries50.geojson` и `land50.geojson` (world-atlas, переведённый в GeoJSON)
и три файла Natural Earth: `ne_10m_rivers_lake_centerlines`, `ne_10m_rivers_europe`, `ne_10m_admin_1_states_provinces`.

## Данные

- Границы 1800 года: [historical-basemaps](https://github.com/aourednik/historical-basemaps) (GPL-3.0), с ручными исправлениями
- Берега, реки, провинции: [Natural Earth](https://www.naturalearthdata.com/) (public domain)

Мелкие прусские владения в Германии и участки границ не по рекам проведены приблизительно.
Линии между землями внутри России — современные.
