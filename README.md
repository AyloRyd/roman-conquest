# Роман: Завоевание Европы

Пошаговая стратегия на карте Европы 1800 года. Вместо Наполеона — император Роман.
React + TypeScript + Vite, карта — SVG. Работает офлайн, партия сохраняется сама.

## Команды

```sh
npm install
npm run dev           # разработка
npm test              # правила игры и баланс
npm run build         # dist/ — сайт с офлайн-режимом (GitHub Pages)
npm run build:single  # dist-single/index.html — вся игра одним файлом
```

## Структура

```
src/
  game/         правила, без React
    data.ts       земли, соседи, числа баланса
    engine.ts     reduce(состояние, действие) -> новое состояние
    texts.ts      все тексты
    storage.ts    автосохранение и рекорд
  hooks/        useGame — партия, useMapView — масштаб и жесты
  components/   интерфейс
  assets/       портрет и контуры земель
  styles/
tools/map/      скрипты, которыми построена карта
```

Поменять баланс — `BALANCE` в `src/game/data.ts`, шутки — `src/game/texts.ts`.

## Публикация

Каждый пуш в `main` прогоняет тесты и выкладывает сайт (`.github/workflows/deploy.yml`).
Один раз нужно включить: Settings → Pages → Source → **GitHub Actions**.

## Карта

`npm run map` переводит `tools/map/regions1800.geojson` в SVG-контуры `src/assets/map1800.json`.
Сами границы строит `tools/map/build_regions.py <папка с данными> tools/map/regions1800.geojson` (нужны `shapely` и `numpy`).
В папке должны лежать `world_1800.geojson`, `countries50.geojson` и `land50.geojson` (world-atlas в GeoJSON)
и три файла Natural Earth: `ne_10m_rivers_lake_centerlines`, `ne_10m_rivers_europe`, `ne_10m_admin_1_states_provinces`.

- Границы 1800 года: [historical-basemaps](https://github.com/aourednik/historical-basemaps), GPL-3.0 (текст лицензии — `tools/map/COPYING`), с ручными исправлениями
- Берега, реки, провинции: [Natural Earth](https://www.naturalearthdata.com/), public domain

Мелкие прусские владения в Германии и участки границ не по рекам проведены приблизительно.
Линии между землями внутри России — современные.
