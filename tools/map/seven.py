"""Borders of 1756, before the partitions of Poland: provinces cut out of the finished map, so that both 1803 and the Seven Years' War fit on it.
splits.py calls carve() after everything else: the outlines of the other provinces stay as they are."""
from shapely.geometry import MultiPolygon, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from lines import Rivers, bends, features

# a scrap smaller than this stays where it was
CRUMB = 0.006


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-5]


def multi(g):
    return MultiPolygon([orient(p, -1.0) for p in polygons(g)])


def moves(folder):
    """[(from, to, area)], one after another. A name that is not on the map yet is a new province, listed right after the first one it was cut from"""
    rivers = Rivers(folder, box(12, 43, 38, 58))
    regions = features(folder, 'ne_10m_admin_1_states_provinces')
    out = []

    def region(country, *names):
        found = [shape(f['geometry']) for f in regions if f['properties']['admin'] == country and f['properties']['name'] in names]
        assert len(found) == len(names), names
        return unary_union([g.buffer(0.004) for g in found]).simplify(0.02)

    def area(*parts):
        return Polygon([p for part in parts for p in part]).buffer(0)

    def line(pts, seed, amp=0.1):
        return bends(pts, 700 + seed, amp)

    def ring(pts, seed, amp=0.08):
        return Polygon(bends(pts + [pts[0]], 700 + seed, amp)).buffer(0)

    def move(old, new, where):
        out.append((old, new, where))

    # ---------- the Commonwealth and Russia: the border of 1667-1772 ----------
    # the Dnieper parted them; Kiev with Vasylkiv and Trypillia was the only Russian land on the right bank
    DNIEPER = rivers.stream((30.6, 51.35), (33.4, 49.05), 0.02)
    LEFT = area(DNIEPER, [(36, 48.8), (36, 51.8), (30.6, 51.8)])
    KIEV = area(line([(30.62, 50.85), (30.33, 50.72), (30.2, 50.45), (30.08, 50.2), (30.2, 50.02), (30.55, 50.0), (31.1, 49.98)], 1), [(31.6, 49.98), (31.6, 50.3), (31.0, 50.85)])
    move('ukr', 'bct', box(28, 48, 34, 52).difference(LEFT).difference(KIEV))
    move('chk', 'ukr', LEFT)
    # west of the Syniukha is Polish Podolia, east of it New Serbia
    move('eli', 'vin', area(line([(30.85, 48.95), (30.9, 48.6), (30.87, 48.3), (30.86, 48.05), (30.9, 47.8)], 2), [(29, 47.8), (29, 48.95)]))
    # Ochakov with the steppe up to the Southern Bug is Ottoman, the Cossack lands begin beyond it
    move('nik', 'nov', area(line([(30.85, 48.05), (31.1, 47.76), (31.33, 47.56), (31.6, 47.4), (31.8, 47.28), (31.9, 47.1), (31.97, 46.93)], 27, 0.06), [(31.95, 46.7), (31.75, 46.55), (31.7, 46.2), (29, 46.2), (29, 48.4), (30.8, 48.4)]))
    # Polish Livonia behind the Aiviekste, with Dunaburg; Sebezh, Nevel and Velizh belong to Vitebsk
    INFLANTY = area(line([(25.75, 56.52), (26.1, 56.72), (26.55, 56.85), (26.95, 56.9), (27.2, 57.12), (27.75, 57.3), (28.4, 57.35)], 3), [(28.6, 55.6), (26.35, 55.6), (26.3, 55.95), (25.9, 56.3)])
    move('ost', 'ltg', INFLANTY)
    move('kur', 'ltg', INFLANTY.intersection(box(26.2, 55, 29, 57)))
    move('psk', 'vit', area(line([(27.9, 56.45), (28.35, 56.5), (28.9, 56.42), (29.5, 56.3), (30.1, 56.28), (30.55, 56.12), (30.8, 55.95), (31.0, 55.6)], 4), [(31.0, 55.2), (27.6, 55.2)]))
    move('smo', 'vit', area(line([(31.0, 56.0), (31.45, 55.75), (31.5, 55.45), (31.35, 55.1), (31.42, 54.85), (31.25, 54.6), (31.2, 54.35)], 5), [(30, 54.35), (30, 56.0)]))
    # ---------- Prussia and Poland ----------
    # Ermland was Polish and reached the lagoon, so ducal Prussia bends around it
    move('epr', 'erm', ring([(19.3, 54.33), (19.62, 54.5), (19.98, 54.47), (20.12, 54.33), (20.6, 54.28), (21.02, 54.18), (21.32, 54.08), (21.22, 53.85), (20.88, 53.67), (20.42, 53.62), (20.2, 53.76), (20.14, 53.98), (19.88, 54.07), (19.72, 54.2), (19.3, 54.22)], 6))
    # Prussian Lithuania with Memel and Gumbinnen, the Oberland with Osterode and Marienwerder
    move('epr', 'gum', area(line([(20.3, 55.6), (20.85, 55.1), (21.15, 54.93), (21.45, 54.68), (21.62, 54.42), (21.72, 54.15), (21.68, 53.9), (21.6, 53.65), (21.65, 53.3)], 7), [(24, 53.3), (24, 56.5), (20.3, 56.5)]))
    move('epr', 'obl', area(line([(19.4, 54.3), (20.15, 54.05), (20.6, 53.8), (21.0, 53.72), (21.35, 53.75), (21.75, 53.7)], 8), [(21.75, 53.0), (18.8, 53.0), (18.8, 54.3)]))
    move('wpr', 'obl', ring([(18.82, 53.55), (18.85, 53.8), (19.05, 53.92), (19.3, 53.93), (19.55, 54.0), (19.95, 53.95), (20.1, 53.2), (19.6, 53.15), (19.3, 53.38)], 9))
    # Buetow was a Prussian fief; Deutsch Krone, Meseritz and Fraustadt were Polish
    move('wpr', 'pom', ring([(16.9, 53.95), (17.0, 54.35), (17.7, 54.32), (17.78, 54.15), (17.55, 54.03)], 10))
    move('brb', 'poz', area(line([(16.0, 53.6), (15.98, 53.25), (15.93, 52.98), (15.75, 52.8), (15.55, 52.65), (15.45, 52.45), (15.55, 52.33), (15.75, 52.25), (15.85, 51.95)], 11), [(18, 51.95), (18, 53.6)]))
    move('sil', 'poz', ring([(15.95, 51.95), (16.1, 51.82), (16.4, 51.7), (16.65, 51.72), (16.75, 52.05), (16.2, 52.1)], 12))
    # the duchy of Teschen was Austrian up to the Biala, Oswiecim and Zator behind it Polish
    move('apl', 'mor', area(line([(19.03, 50.0), (19.06, 49.85), (19.03, 49.7), (18.97, 49.5), (18.95, 49.3)], 13, 0.05), [(18.2, 49.3), (18.2, 50.0)]))
    move('sil', 'apl', area(line([(19.04, 49.8), (19.05, 49.95), (19.1, 50.05), (19.25, 50.14)], 14, 0.05), [(19.8, 50.14), (19.8, 49.8)]))
    # ---------- Prussia inside: the theatres of the war ----------
    move('sil', 'glz', ring([(16.2, 50.45), (16.4, 50.68), (16.7, 50.62), (16.92, 50.45), (17.0, 50.1), (16.6, 50.0), (16.2, 50.3)], 15))
    move('sil', 'usl', area(line([(17.0, 50.1), (17.15, 50.38), (17.25, 50.62), (17.5, 50.85), (17.85, 51.0), (18.3, 51.1), (18.7, 51.2)], 16), [(20, 51.2), (20, 49.5), (17.0, 49.5)]))
    move('brb', 'nmk', area(line([(14.75, 51.9), (14.7, 52.12), (14.62, 52.35), (14.65, 52.57), (14.35, 52.77), (14.18, 52.93), (14.38, 53.12), (14.4, 53.4)], 17, 0.06), [(17.2, 53.4), (17.2, 51.9)]))
    move('pom', 'klb', area(line([(15.35, 52.9), (15.3, 53.3), (15.15, 53.65), (15.05, 53.95), (14.95, 54.3)], 18), [(14.95, 55.2), (18.4, 55.2), (18.4, 52.9)]))
    move('rhl', 'klv', area(line([(5.7, 51.32), (6.1, 51.28), (6.4, 51.36), (6.6, 51.34), (7.0, 51.36)], 19, 0.06), [(7.0, 52.2), (5.7, 52.2)]))
    move('enk', 'ans', box(10, 48.9, 12.3, 50.55))
    # the enclaves are plain polygons on the map of 1803; two principalities of their own need living borders
    ANSBACH = ring([(10.0, 49.2), (10.02, 49.4), (10.22, 49.56), (10.4, 49.72), (10.62, 49.7), (10.78, 49.6), (11.0, 49.54), (11.04, 49.42), (11.2, 49.36), (11.16, 49.2), (11.0, 49.06), (11.02, 48.95), (10.75, 48.9), (10.5, 48.93), (10.3, 48.92), (10.18, 49.05)], 28)
    BAYREUTH = ring([(12.0, 50.3), (12.2, 50.02), (12.0, 49.9), (11.85, 49.7), (11.55, 49.64), (11.3, 49.71), (11.12, 49.7), (11.2, 49.92), (11.1, 50.08), (11.28, 50.2), (11.42, 50.34), (11.62, 50.45)], 29)
    for k in ('frk', 'obp'):
        move(k, 'ans', ANSBACH.union(BAYREUTH))
    for k in ('aug', 'wur'):
        move(k, 'ans', ANSBACH)
    # ---------- the German states ----------
    BRUNSWICK = ring([(10.12, 52.05), (10.2, 52.35), (10.45, 52.52), (10.85, 52.5), (11.1, 52.2), (10.95, 51.9), (10.7, 51.65), (10.3, 51.7)], 20)
    for k in ('wes', 'han'):
        move(k, 'brw', BRUNSWICK)
    move('hes', 'hdm', area(line([(7.3, 50.42), (7.9, 50.45), (8.4, 50.43), (8.9, 50.36), (9.4, 50.3), (9.9, 50.35), (10.4, 50.3)], 21), [(10.4, 49), (7.3, 49)]))
    move('wes', 'old', box(7.5, 52.62, 8.78, 53.8))
    move('sax', 'lpz', area(line([(13.25, 51.9), (13.2, 51.5), (13.08, 51.25), (13.1, 51.0), (13.2, 50.78), (13.3, 50.4)], 22), [(10, 50.0), (10, 51.9)]))
    move('oen', 'inn', area(line([(13.75, 48.65), (13.7, 48.42), (13.62, 48.2), (13.45, 48.05), (13.15, 47.95), (12.9, 47.85)], 23), [(12.5, 47.85), (12.5, 48.65)]))
    move('bad', 'fbg', area(line([(7.4, 48.28), (7.8, 48.25), (8.15, 48.2), (8.45, 48.1), (8.9, 48.12)], 24), [(9.6, 48.1), (9.6, 47.2), (7.4, 47.2)]))
    # ---------- France, Belgium, the Mediterranean ----------
    move('blg', 'lie', region('Belgium', 'Liege', 'Limburg').buffer(0.04))
    move('shm', 'nan', region('France', 'Meurthe-et-Moselle', 'Meuse', 'Vosges').buffer(0.03))
    move('dau', 'svy', region('France', 'Savoie', 'Haute-Savoie').buffer(0.03))
    move('prv', 'nic', area(line([(7.19, 43.4), (7.19, 43.75), (7.1, 43.9), (6.9, 43.98), (6.85, 44.15), (6.8, 44.4)], 25, 0.05), [(8, 44.4), (8, 43.4)]))
    move('val', 'mnr', box(3.6, 39.7, 4.5, 40.2))
    move('ita', 'bgm', region('Italy', 'Bergamo', 'Brescia').buffer(0.03))
    move('ita', 'prm', region('Italy', 'Piacenza', 'Parma', 'Reggio Emilia', 'Modena').buffer(0.004))
    move('ill', 'dlm', area(line([(13.8, 44.15), (14.6, 44.22), (15.0, 44.4), (15.35, 44.33), (15.7, 44.28), (16.1, 44.25), (16.4, 44.3)], 26), [(20, 44.3), (20, 42), (13.8, 42)]))
    return out


def carve(geo, folder):
    """{province: geometry} -> the same with the lands moved and the new provinces added"""
    geo = dict(geo)
    order = list(geo)
    for old, new, where in moves(folder):
        pieces, rest = [], []
        for whole in polygons(geo[old]):
            inside = polygons(whole.intersection(where))
            took = [p for p in inside if p.area > CRUMB or p.area > 0.5 * whole.area]
            left = polygons(whole.difference(unary_union(took))) if took else [whole]
            # what the cut leaves hanging on the far side goes along
            main = max(left, key=lambda p: p.area, default=None)
            for p in left:
                (pieces if took and p is not main and p.area < CRUMB else rest).append(p)
            pieces += took
        assert pieces and rest, ('nothing to cut', old, new)
        if new not in geo:
            order.insert(order.index(old) + 1, new)
        glue = 0.0006 if new in geo else 0
        rest = unary_union(rest)
        moved = unary_union([p.buffer(glue, join_style=2).difference(rest) if glue else p for p in pieces])
        others = [g for k, g in geo.items() if k not in (old, new) and g.intersects(moved)] if glue else []
        if others:
            moved = moved.difference(unary_union(others))
        geo[old], geo[new] = multi(rest), multi(unary_union([geo[new], moved]) if new in geo else moved)
    return {k: geo[k] for k in order}
