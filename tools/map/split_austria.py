"""Tyrol and Salzburg cut out of Austria proper, by hand, along the borders of about 1800.
build_regions.py calls split(); run on its own, it patches regions1800.geojson in place."""
import json
from shapely.geometry import shape, mapping, LineString, MultiLineString, Polygon
from shapely.geometry.polygon import orient


def smooth(pts, n=2):
    for _ in range(n):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out += [(.75 * x0 + .25 * x1, .75 * y0 + .25 * y1), (.25 * x0 + .75 * x1, .25 * y0 + .75 * y1)]
        pts = out + [pts[-1]]
    return pts


# Kufstein - Zillertal - the main ridge - Grossglockner, then around East Tyrol to Venice
NORTH = [(12.72, 47.80), (12.68, 47.62), (12.45, 47.50), (12.38, 47.33), (12.12, 47.28), (12.10, 47.08), (12.40, 47.12), (12.69, 47.07)]
SOUTH = [(12.69, 47.07), (12.86, 46.93), (12.93, 46.78), (12.72, 46.70), (12.66, 46.50)]
# Grossglockner - the Tauern - Lungau - Salzkammergut - the Inn
SALZBURG = [(12.69, 47.07), (13.02, 47.03), (13.36, 47.10), (13.62, 46.98), (13.98, 47.06), (13.92, 47.26), (13.62, 47.36), (13.52, 47.55), (13.36, 47.74), (13.28, 47.92), (13.00, 48.06), (12.90, 48.20), (12.55, 48.24)]


def polygons(g):
    g = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-4]
    return g


def split(aut):
    """aut -> (aut, tir, slz, border lines)"""
    north, south, salz = smooth(NORTH), smooth(SOUTH), smooth(SALZBURG)
    west = Polygon(north + south[1:] + [(12.66, 44), (8, 44), (8, 49), (12.72, 49)])
    tir = aut.intersection(west)
    rest = aut.difference(west)
    slz = rest.intersection(Polygon(salz + [(12.2, 48.2), (12.3, 47.8)] + north))
    rest = rest.difference(slz)
    lines = [LineString(north + south[1:]).intersection(aut), LineString(salz).intersection(aut)]
    flat = [l for g in lines for l in getattr(g, 'geoms', [g]) if l.geom_type == 'LineString' and l.length > .05]
    return rest, tir, slz, flat


if __name__ == '__main__':
    path = 'tools/map/regions1800.geojson'
    data = json.load(open(path))
    feats = {f['id']: f for f in data['features']}
    if 'tir' in feats:
        raise SystemExit('already split')

    def fc(id, g):
        from shapely.geometry import MultiPolygon
        # winding for d3: exterior clockwise, as in build_regions.py
        return {'type': 'Feature', 'id': id, 'properties': {}, 'geometry': mapping(MultiPolygon([orient(p, -1) for p in polygons(g)]))}

    aut, tir, slz, lines = split(shape(feats['aut']['geometry']))
    feats['aut']['geometry'] = fc('aut', aut)['geometry']
    inner = feats['inner:AUT']
    inner['geometry'] = mapping(MultiLineString(list(shape(inner['geometry']).geoms) + lines))
    at = data['features'].index(feats['aut']) + 1
    data['features'][at:at] = [fc('tir', tir), fc('slz', slz)]
    json.dump(data, open(path, 'w'))
