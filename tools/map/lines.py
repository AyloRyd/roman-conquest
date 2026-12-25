"""Lines for the province borders: along real rivers, or drawn by hand and bent a little so that they look natural."""
import functools, heapq, json, random
from collections import defaultdict
import numpy as np
from shapely.geometry import LineString, shape


@functools.cache
def features(folder, name):
    """the sources are big and needed more than once: read each file only once"""
    with open(f'{folder}/{name}.geojson') as f:
        return json.load(f)['features']


def smooth(pts, n=3):
    """a hand-drawn line without its corners (Chaikin); the ends stay where they are"""
    for _ in range(n):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out += [(.75 * x0 + .25 * x1, .75 * y0 + .25 * y1), (.25 * x0 + .75 * x1, .25 * y0 + .75 * y1)]
        pts = out + [pts[-1]]
    return pts


def ragged(pts, seed, n=3, amp=0.16):
    """a line bent at random, the same way every time"""
    rnd = random.Random(seed)
    for _ in range(n):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            d = rnd.uniform(-amp, amp)
            out += [((x0 + x1) / 2 - (y1 - y0) * d, (y0 + y1) / 2 + (x1 - x0) * d), (x1, y1)]
        pts = out
    return pts


def bends(pts, seed, amp=0.15):
    return smooth(ragged(pts, seed, 3, amp), 1)


class Rivers:
    """Real rivers inside the box: the shortest way along the water from one point to another."""

    def __init__(self, folder, area):
        links, ends = defaultdict(list), set()
        for name in ('ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe'):
            for f in features(folder, name):
                if not f['geometry']:
                    continue
                g = shape(f['geometry'])
                if not g.intersects(area):
                    continue
                for part in getattr(g, 'geoms', [g]):
                    c = [(round(p[0], 4), round(p[1], 4)) for p in part.coords]
                    for a, b in zip(c, c[1:]):
                        d = ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5
                        links[a].append((b, d))
                        links[b].append((a, d))
                    ends |= {c[0], c[-1]}
        self.links, self.nodes = links, list(links)
        self.at = np.array(self.nodes)
        # the sources break off at confluences: bridge the small gaps
        for e in sorted(ends):
            d = np.hypot(self.at[:, 0] - e[0], self.at[:, 1] - e[1])
            for i in np.where((d < .12) & (d > 0))[0]:
                links[e].append((self.nodes[i], d[i] * 4))
                links[self.nodes[i]].append((e, d[i] * 4))

    def near(self, p):
        return self.nodes[int(np.hypot(self.at[:, 0] - p[0], self.at[:, 1] - p[1]).argmin())]

    def path(self, a, b):
        start, goal = self.near(a), self.near(b)
        dist, prev, queue = {start: 0}, {}, [(0, start)]
        while queue:
            d, u = heapq.heappop(queue)
            if u == goal:
                break
            if d > dist[u]:
                continue
            for v, w in self.links[u]:
                if d + w < dist.get(v, 1e9):
                    dist[v], prev[v] = d + w, u
                    heapq.heappush(queue, (d + w, v))
        assert goal in dist, ('no way along the rivers', a, b)
        line = [goal]
        while line[-1] != start:
            line.append(prev[line[-1]])
        return line[::-1]

    def stream(self, a, b, detail=0.035):
        """without the smallest meanders: at this scale they look like a torn edge"""
        return list(LineString(self.path(a, b)).simplify(detail).coords)
