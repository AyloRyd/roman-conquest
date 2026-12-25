"""Fits the coasts of the provinces to the background map (Natural Earth, 1:50m): what lies in the sea is cut off, and the islands, spits and
strips of the shore that belonged to nobody join the nearest province."""
import numpy as np
import shapely
from shapely import make_valid
from shapely.affinity import translate
from shapely.geometry import MultiPolygon, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from lines import features, smooth

# the Zuiderzee inside today's shores of the IJsselmeer, but open to the sea as it was before the dam
ZUIDERZEE = Polygon(smooth([(5.0, 53.0), (5.06, 52.93), (5.1, 52.85), (5.11, 52.775), (5.22, 52.745), (5.29, 52.71), (5.17, 52.64), (5.07, 52.635), (5.08, 52.5), (5.07, 52.44), (4.97, 52.375), (5.07, 52.335), (5.16, 52.37),
                            (5.33, 52.43), (5.43, 52.51), (5.6, 52.57), (5.8, 52.59), (5.66, 52.62), (5.59, 52.67), (5.62, 52.76), (5.71, 52.84), (5.53, 52.845), (5.36, 52.885), (5.4, 52.95), (5.41, 53.05), (5.38, 53.16), (5.1, 53.1), (5.0, 53.0)], 2)).buffer(0)
# Svalbard with Bear Island is not on the map
SVALBARD = box(8, 73.5, 35, 82)
# whole islands far from every province or nearer to a wrong one: (a point of it, the owner)
ISLANDS = {(11.99, 36.8): 'sic', (20.51, 60.05): 'swe', (35.78, 65.02): 'olo', (49.23, 69.26): 'arh'}
FAROES = box(-8, 61, -6, 63)
JAN_MAYEN = box(-10, 70.5, -7, 71.5)
FRANZ_JOSEF = box(40, 79.5, 67, 82.5)
# only here are the coasts looked after: America, Africa beyond Egypt, Arabia and Asia stay as they are
NEAR = box(-32, 20, 75, 84)
GREENLAND = box(-61, 59, -10, 84)
REACH = 0.62


def polygons(g, least=1e-6):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > least]


def multi(g):
    return MultiPolygon([orient(p, -1.0) for p in polygons(g)])


def whole(p):
    """a polygon that crosses the 180th meridian comes with lines right across the world: cut it there instead"""
    def turn(ring):
        out, by = [], 0
        for a, b, *_ in ring.coords:
            if out and abs(a + by - out[-1][0]) > 180:
                by += 360 if a + by < out[-1][0] else -360
            out.append((a + by, b))
        return out
    ring = turn(p.exterior)
    if max(x for x, _ in ring) <= 180 and min(x for x, _ in ring) >= -180:
        return [p]
    if min(x for x, _ in ring) < -180:
        ring = [(x + 360, y) for x, y in ring]
    turned = Polygon(ring, [turn(h) for h in p.interiors])
    turned = make_valid(turned)
    return [turned.intersection(box(-180, -90, 180, 90)), translate(turned.intersection(box(180, -90, 360, 90)), -360)]


def ground(folder):
    """the land of the background"""
    land = []
    for f in features(folder, 'land50'):
        parts = [q for p in shape(f['geometry']).geoms for q in whole(p)]
        for p in polygons(unary_union([make_valid(q) for q in parts])):
            if not SVALBARD.contains(p) and p.bounds[3] > -60:
                land.append(p)
    return multi(unary_union(land).difference(ZUIDERZEE))


def clip(g, p, by=0.01):
    """only the part of g around p: a continent has thousands of points"""
    x0, y0, x1, y1 = p.bounds
    return shapely.clip_by_rect(g, x0 - by, y0 - by, x1 + by, y1 + by).buffer(0)


def fit(geo, land):
    geo = dict(geo)
    names = [k for k in geo if k != 'mlt']  # Malta is drawn larger than life
    grid = shapely.STRtree(land.geoms)

    def dry(g):
        out = []
        for p in polygons(g):
            under = [land.geoms[i] for i in grid.query(p, 'intersects')]
            kept = polygons(unary_union([p.intersection(clip(q, p)) for q in under])) if under else []
            # an islet that the background does not have stays, unless it is the same coast drawn a little aside
            if sum(q.area for q in kept) < 0.05 * p.area and grid.query(p, 'dwithin', distance=0.12).size == 0:
                kept = [p]
            out += kept
        return unary_union(out)
    for k in names:
        geo[k] = dry(geo[k])
    # the Faroes were Danish, like the rest of Norway
    more = {k: [] for k in names}
    more['ber'] += polygons(geo['gbr'].intersection(FAROES))
    geo['gbr'] = geo['gbr'].difference(FAROES)
    taken = unary_union([*geo.values(), FAROES])
    tree = shapely.STRtree([geo[k] for k in names])

    def near(p, reach):
        found = tree.query(p, 'dwithin', distance=reach)
        far = shapely.distance(tree.geometries[found], p)
        return [(names[found[i]], far[i]) for i in np.argsort(far)]

    for isle in land.geoms:
        spot = isle.representative_point()
        if not (NEAR.contains(spot) or GREENLAND.contains(spot) or NEAR.intersects(isle)):
            continue
        rest = isle.difference(taken)
        if isle.area > 30:
            rest = rest.intersection(NEAR.union(GREENLAND))
        if rest.is_empty:
            continue
        given = next((k for at, k in ISLANDS.items() if isle.contains(Point(at))), 'arh' if FRANZ_JOSEF.contains(isle) else 'nno' if JAN_MAYEN.contains(isle) else None)
        if given:
            more[given].append(rest)
            continue
        if rest.area > 0.97 * isle.area:
            close = near(isle, REACH) if isle.area < 2 or GREENLAND.contains(isle) else []
            if close:
                more[close[0][0]].append(isle)
            continue
        # the wide part of what is left is a foreign country; its thin edges are strips of our shore
        core = rest.buffer(-0.12).buffer(0.14) if isle.area > 30 and not GREENLAND.contains(spot) else Polygon()
        for p in polygons(rest.difference(core), 1e-5):
            if not core.is_empty and p.distance(core) < 1e-6 and p.boundary.intersection(core.buffer(0.001)).length > 0.25 * p.length:
                continue
            for reach in (0.01, 0.03, 0.06, 0.1, 0.15, 0.22, 0.3, 0.45, REACH):
                for k, _ in near(p, reach):
                    # the inlets between the provinces were not theirs: only the nearest part of the strip goes to each
                    # only the nearby part of the province is widened: the whole of it would take a minute
                    x0, y0, x1, y1 = p.bounds
                    wide = shapely.clip_by_rect(geo[k], x0 - 1, y0 - 1, x1 + 1, y1 + 1).buffer(reach)
                    more[k] += polygons(p.intersection(wide))
                    p = p.difference(wide)
                    if p.is_empty:
                        break
                if p.is_empty:
                    break
    shore = land.buffer(0.0002)
    for k in names:
        if more[k]:
            mine = unary_union([geo[k], *(p.buffer(0.0006, join_style=2) for g in more[k] for p in polygons(g))])
            geo[k] = mine.intersection(clip(shore, mine))
    return {k: multi(g) if k in more else g for k, g in geo.items()}
