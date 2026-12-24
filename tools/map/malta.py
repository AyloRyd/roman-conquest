"""Malta and Gozo, drawn by hand: too small for the source borders. Half as large again as in life, or they could not be seen.
build_regions.py uses MALTA; run on its own, it patches regions1800.geojson in place."""
import json
from shapely.geometry import shape, mapping, Polygon, MultiPolygon
from shapely.geometry.polygon import orient
from shapely.affinity import scale

ISLES = [
    Polygon([(14.33, 35.98), (14.37, 36.00), (14.42, 35.96), (14.50, 35.93), (14.53, 35.89), (14.57, 35.87), (14.56, 35.82), (14.50, 35.80), (14.43, 35.82), (14.36, 35.86), (14.33, 35.92)]),
    Polygon([(14.18, 36.06), (14.23, 36.08), (14.31, 36.07), (14.34, 36.03), (14.28, 36.01), (14.20, 36.02)]),
]
MALTA = MultiPolygon([orient(scale(p, 1.5, 1.5, origin=(14.37, 35.94)), -1) for p in ISLES])

if __name__ == '__main__':
    path = 'tools/map/regions1800.geojson'
    data = json.load(open(path))
    feats = {f['id']: f for f in data['features']}
    if 'mlt' in feats:
        raise SystemExit('already there')
    gbr = feats['state:GBR']
    gbr['geometry'] = mapping(MultiPolygon(list(shape(gbr['geometry']).geoms) + list(MALTA.geoms)))
    data['features'].insert(data['features'].index(feats['wls']) + 1, {'type': 'Feature', 'id': 'mlt', 'properties': {}, 'geometry': mapping(MALTA)})
    json.dump(data, open(path, 'w'))
