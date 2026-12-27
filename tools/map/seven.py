"""Borders of 1618, 1700 and 1756: provinces cut out of the finished map, so that the older wars fit on it as well as 1803.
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
    # Kiev alone on its hills, Pereiaslav with Zolotonosha across the river
    move('ukr', 'prl', LEFT)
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
    # between Mehlsack and Zinten, Heilsberg and Bartenstein, Roessel and Rastenburg, Allenstein and Hohenstein, along the Passarge back to the lagoon
    move('epr', 'erm', ring([(19.4, 54.3), (19.4, 54.75), (19.8, 54.72), (19.9, 54.53), (19.98, 54.44), (20.1, 54.36), (20.22, 54.31), (20.3, 54.25), (20.42, 54.21), (20.55, 54.2), (20.68, 54.22), (20.78, 54.18), (20.88, 54.15), (21.0, 54.13),
                             (21.12, 54.13), (21.24, 54.09), (21.26, 54.02), (21.17, 53.96), (21.16, 53.88), (21.08, 53.8), (20.98, 53.74), (20.85, 53.71), (20.72, 53.7), (20.6, 53.66), (20.48, 53.68), (20.36, 53.69),
                             (20.27, 53.74), (20.22, 53.83), (20.21, 53.92), (20.17, 54.0), (20.08, 54.05), (20.0, 54.1), (19.96, 54.17), (19.87, 54.2), (19.8, 54.26), (19.72, 54.28), (19.64, 54.26)], 6, 0.06))
    # Prussian Lithuania with Memel and Gumbinnen, the Oberland with Osterode and Marienwerder
    move('epr', 'gum', area(line([(20.3, 55.6), (20.85, 55.1), (21.15, 54.93), (21.45, 54.68), (21.62, 54.42), (21.72, 54.15), (21.68, 53.9), (21.6, 53.65), (21.65, 53.3)], 7), [(24, 53.3), (24, 56.5), (20.3, 56.5)]))
    move('epr', 'obl', area(line([(19.4, 54.4), (19.9, 54.3), (20.15, 54.05), (20.6, 53.8), (21.0, 53.72), (21.35, 53.75), (21.75, 53.7)], 8), [(21.75, 53.0), (18.6, 53.0), (18.6, 54.4)]))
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
    # Gennep and the woods by Nijmegen stay with Holland: Cleves has no tail beyond the ridge
    GENNEP = area([(5.99, 51.95), (5.995, 51.83), (5.96, 51.785), (6.02, 51.72), (6.09, 51.675), (6.12, 51.6), (6.05, 51.555), (5.85, 51.555), (5.7, 51.6), (5.7, 51.95)])
    move('rhl', 'ned', GENNEP)
    move('blg', 'ned', GENNEP)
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
    # the scrap of Westphalia left between Hanover and Brunswick
    move('wes', 'han', box(10.2, 52.3, 10.45, 52.5))
    move('hes', 'hdm', area(line([(7.3, 50.42), (7.9, 50.45), (8.4, 50.43), (8.9, 50.36), (9.4, 50.3), (9.9, 50.35), (10.4, 50.3)], 21), [(10.4, 49), (7.3, 49)]))
    move('wes', 'old', box(7.5, 52.62, 8.78, 53.8))
    move('sax', 'lpz', area(line([(13.25, 51.9), (13.2, 51.5), (13.08, 51.25), (13.1, 51.0), (13.2, 50.78), (13.3, 50.4)], 22), [(10, 50.0), (10, 51.9)]))
    move('oen', 'inn', area(line([(13.75, 48.65), (13.7, 48.42), (13.62, 48.2), (13.45, 48.05), (13.15, 47.95), (12.9, 47.85)], 23), [(12.5, 47.85), (12.5, 48.65)]))
    move('bad', 'fbg', area(line([(7.4, 48.28), (7.8, 48.25), (8.15, 48.2), (8.45, 48.1), (8.9, 48.12)], 24), [(9.6, 48.1), (9.6, 47.2), (7.4, 47.2)]))
    # ---------- France, Belgium, the Mediterranean ----------
    move('blg', 'lie', region('Belgium', 'Liege', 'Limburg').buffer(0.04))
    # Limburg: Maastricht with Roermond and Venlo along the Meuse, and the old duchy behind Liege, with Limbourg, Herve and Eupen
    move('blg', 'lmb', box(5.55, 50.6, 6.5, 51.9))
    move('lie', 'lmb', area(line([(5.85, 50.99), (5.76, 50.95), (5.69, 50.9), (5.67, 50.84), (5.7, 50.76), (5.74, 50.7), (5.77, 50.64), (5.85, 50.59), (5.95, 50.56), (6.05, 50.55), (6.13, 50.52), (6.21, 50.52), (6.4, 50.5)], 30, 0.06), [(6.4, 50.99)]))
    move('shm', 'nan', region('France', 'Meurthe-et-Moselle', 'Meuse', 'Vosges').buffer(0.03))
    move('dau', 'svy', region('France', 'Savoie', 'Haute-Savoie').buffer(0.03))
    move('prv', 'nic', area(line([(7.19, 43.4), (7.19, 43.75), (7.1, 43.9), (6.9, 43.98), (6.85, 44.15), (6.8, 44.4)], 25, 0.05), [(8, 44.4), (8, 43.4)]))
    move('val', 'mnr', box(3.6, 39.7, 4.5, 40.2))
    move('ita', 'bgm', region('Italy', 'Bergamo', 'Brescia').buffer(0.03))
    move('ita', 'prm', region('Italy', 'Piacenza', 'Parma', 'Reggio Emilia', 'Modena').buffer(0.004))
    move('ill', 'dlm', area(line([(13.8, 44.15), (14.6, 44.22), (15.0, 44.4), (15.35, 44.33), (15.7, 44.28), (16.1, 44.25), (16.4, 44.3)], 26), [(20, 44.3), (20, 42), (13.8, 42)]))
    # ---------- scraps left behind by the cuts, each on the far side of a neighbour ----------
    move('shm', 'nan', box(7.1, 48.3, 7.3, 48.56))  # Champagne beyond Lorraine
    move('ita', 'prm', box(10.8, 44.05, 11.0, 44.27))  # Milan beyond Modena
    move('wes', 'old', box(7.9, 52.36, 8.4, 52.66))  # Vechta, Oldenburg's since 1803
    move('sco', 'abe', box(-3.8, 56.02, -3.3, 56.1))  # the north shore of the Forth
    # ---------- the Adriatic ----------
    # the island of Pag whole
    move('dlm', 'ill', box(15.0, 44.305, 15.27, 44.45))
    # Istria, Venetian until 1797, behind the ridge of Ucka
    move('ill', 'ist', area(line([(14.2, 45.62), (14.23, 45.52), (14.24, 45.45), (14.28, 45.4), (14.31, 45.345), (14.28, 45.2)], 33, 0.05), [(14.2, 44.95), (14.2, 44.6), (13.2, 44.6), (13.2, 45.8), (14.0, 45.8)]))
    # ---------- 1618 and 1700: the Thirty Years' War and the Great Northern War ----------
    # Swedish until 1721: Vyborg with Kexholm and Sortavala, Ingria with Narva and Noteburg; behind the Lava Ladoga and Tikhvin were always Russian
    move('ing', 'vyb', area(line([(29.5, 60.05), (29.95, 60.18), (30.3, 60.27), (30.65, 60.38), (31.1, 60.5)], 40, 0.06), [(32.0, 61.4), (32.0, 62.6), (26, 62.6), (26, 60.05)]))
    move('olo', 'vyb', area(line([(31.05, 62.7), (31.3, 62.3), (31.65, 62.0), (32.0, 61.75), (32.25, 61.45), (32.2, 61.0)], 41), [(29, 61.0), (29, 62.7)]))
    move('ing', 'ldg', area(line([(31.5, 60.6), (31.52, 59.95), (31.42, 59.6), (31.5, 59.3), (31.4, 58.8)], 42), [(37, 58.8), (37, 62), (31.5, 62)]))
    # Livonian Dorpat and Pernau, Polish before 1625, apart from Estonia with Reval
    move('est', 'drp', area(line([(23.45, 58.74), (24.4, 58.66), (25.1, 58.72), (25.8, 58.82), (26.5, 58.86), (27.6, 58.95)], 43), [(28.3, 57), (23.45, 57)]))
    # Bremen and Verden were Swedish, the heath of Lueneburg with Celle belonged to the Guelphs
    move('brm', 'lun', area(line([(9.85, 53.75), (9.78, 53.42), (9.6, 53.2), (9.55, 52.95), (9.45, 52.6)], 44), [(12, 52.3), (12, 53.75)]))
    move('han', 'lun', area(line([(9.35, 52.95), (9.55, 52.66), (9.85, 52.52), (10.15, 52.5), (10.4, 52.45), (10.7, 52.4)], 45), [(10.7, 53.1), (9.35, 53.1)]))
    # Swedish Stettin on the Oder, Stargard and Cammin behind it in Brandenburg's Pomerania
    move('pom', 'klb', area(line([(14.4, 52.9), (14.5, 53.2), (14.68, 53.42), (14.72, 53.6), (14.76, 53.8), (14.76, 54.2)], 46, 0.05), [(15.6, 54.2), (15.6, 52.9)]))
    # Azov and Taganrog at the mouth of the Don
    move('don', 'azv', area(line([(38.0, 47.62), (38.7, 47.64), (39.3, 47.48), (39.72, 47.25), (39.85, 46.9), (39.8, 46.5), (39.9, 46.1)], 47), [(37.8, 46.1)]))
    move('pel', 'krt', box(23, 34.5, 26.8, 35.9))
    # Artois, Lille and Cambrai, Spanish until 1659; Calais and the Boulonnais were French
    move('pic', 'art', area(line([(2.0, 51.2), (2.05, 50.9), (1.98, 50.65), (1.98, 50.42), (2.2, 50.24), (2.6, 50.14), (3.0, 50.06), (3.35, 50.02), (3.8, 50.02), (4.4, 49.98)], 48, 0.07), [(4.4, 51.2)]))
    # Mantua of the Gonzaga
    move('ita', 'mtu', area(line([(10.32, 45.6), (10.36, 45.3), (10.33, 45.1), (10.38, 44.85)], 49, 0.06), [(11.8, 44.85), (11.8, 45.6)]))
    # the archbishopric of Magdeburg with Halberstadt and Halle
    move('brb', 'mgd', area(line([(10.3, 52.42), (10.9, 52.4), (11.4, 52.38), (11.85, 52.42), (12.2, 52.4), (12.32, 52.2), (12.3, 51.9)], 50), [(12.3, 51.3), (10.3, 51.3)]))
    move('enk', 'mgd', box(11.2, 51.3, 12.2, 51.85))
    # Dutch Brabant south of the Meuse: Breda and 's-Hertogenbosch
    move('ned', 'nbr', area(line([(4.18, 51.67), (4.6, 51.69), (4.95, 51.73), (5.3, 51.76), (5.65, 51.8), (5.8, 51.76), (6.3, 51.74)], 51, 0.05), [(6.3, 51.1), (4.18, 51.1)]))
    # the Swedish coast of the gulf apart from Jaemtland, Norwegian until 1645; Danish Gotland and Halland
    move('jmt', 'hls', area(line([(15.0, 61.2), (15.35, 61.75), (15.55, 62.25), (15.85, 62.7), (16.1, 63.1), (16.45, 63.5), (16.8, 64.2)], 52), [(21, 64.2), (21, 60), (15.0, 60)]))
    move('sma', 'gtl', box(17.6, 56.8, 19.7, 58.2))
    move('got', 'skn', area(line([(11.6, 57.42), (12.3, 57.4), (12.65, 57.12), (12.95, 56.88), (13.2, 56.65), (13.7, 56.4)], 53), [(13.7, 56.0), (11.6, 56.0)]))
    # the part of Hungary beyond the Danube that the Turks never held: Gyoer, Sopron, Neuhaeusel
    move('zad', 'gyr', area(line([(15.8, 46.72), (16.6, 46.85), (17.2, 47.05), (17.6, 47.3), (18.0, 47.47), (18.35, 47.63), (18.6, 47.83), (19.3, 47.86)], 54), [(19.3, 48.6), (15.8, 48.6)]))
    return out


def prussia(geo, folder):
    """The border of ducal Prussia (with Ermland inside), the same from 1525 to 1772 and nearly so until 1919: in the east and the south
    today's regions still follow it, the lands of Memel and the Oberland are drawn by hand"""
    regions = features(folder, 'ne_10m_admin_1_states_provinces')
    today = [shape(f['geometry']) for f in regions if (f['properties']['admin'], f['properties']['name']) in (('Poland', 'Warmian-Masurian'), ('Russia', 'Kaliningrad'))]
    assert len(today) == 2
    # from the shore north of Memel past Garsden, Neustadt and Tauroggen, all Samogitian, to the Niemen at Schmalleningken
    memel = bends([(21.0, 55.9), (21.12, 55.885), (21.21, 55.845), (21.3, 55.8), (21.34, 55.74), (21.35, 55.68), (21.43, 55.62), (21.52, 55.56), (21.56, 55.47), (21.6, 55.38), (21.7, 55.33), (21.82, 55.33), (21.96, 55.29), (22.08, 55.24),
                   (22.22, 55.21), (22.34, 55.17), (22.46, 55.14), (22.6, 55.08)], 731, 0.07)
    # the lagoon - Muehlhausen and Preussisch Holland - Saalfeld, Riesenburg and Marienwerder on the Vistula - Garnsee, Bischofswerder, Deutsch Eylau - round Polish Loebau and Lautenburg - Soldau
    west = bends([(19.58, 54.35), (19.62, 54.28), (19.63, 54.21), (19.58, 54.16), (19.52, 54.1), (19.49, 54.03), (19.52, 53.97), (19.46, 53.92), (19.42, 53.86), (19.32, 53.83), (19.22, 53.83), (19.1, 53.81), (18.98, 53.83), (18.87, 53.82), (18.79, 53.78),
                  (18.77, 53.72), (18.8, 53.65), (18.83, 53.59), (18.93, 53.57), (19.05, 53.57), (19.18, 53.55), (19.27, 53.48), (19.39, 53.46), (19.46, 53.52), (19.56, 53.55), (19.68, 53.57), (19.78, 53.6), (19.89, 53.57), (19.94, 53.5), (19.9, 53.42),
                  (19.93, 53.35), (19.98, 53.28), (19.97, 53.2), (19.99, 53.1)], 732, 0.07)
    sea = Polygon([(19.58, 54.35), (20.6, 54.6), (20.6, 54.95), (21.1, 54.9), (21.35, 55.2), (21.3, 55.55), (21.12, 55.75), (21.0, 55.9), (20.0, 56.0), (19.58, 54.8)])
    whole = unary_union([g.buffer(0.004) for g in today] + [Polygon(memel + [(22.6, 54.9), (21.2, 54.9), (21.0, 55.5)]).buffer(0), box(18.7, 53.45, 19.6, 54.2), sea]).buffer(0.02).buffer(-0.045).buffer(0.025)
    whole = whole.intersection(Polygon(west + [(19.99, 52.9), (24, 52.9), (24, 56.5), (19.58, 56.5)]).buffer(0))
    whole = max(polygons(whole), key=lambda p: p.area).simplify(0.004)
    around = ('wpr', 'poz', 'plo', 'bia', 'lit', 'zmu')
    got = {k: [geo[k].difference(whole)] for k in around}
    for p in polygons(geo['epr'].difference(whole)):
        near = p.buffer(0.01)
        got[max(around, key=lambda k: near.intersection(geo[k]).area)].append(p.buffer(0.0006, join_style=2).difference(whole))
    geo['epr'] = multi(unary_union([geo[k] for k in ('epr', *around)]).buffer(0.0006).buffer(-0.0006).intersection(whole))
    # crumbs cut off from their own land go to the neighbour they touch
    for k in around:
        whole_k = polygons(unary_union(got[k]))
        big = [p for p in whole_k if p.area > CRUMB]
        for p in whole_k:
            if p.area <= CRUMB:
                other = max((q for q in around if q != k), key=lambda q: p.buffer(0.01).intersection(geo[q]).area)
                touch = p.buffer(0.01).intersection(geo[other]).area
                if touch > 1e-5:
                    got[other].append(p.buffer(0.0006, join_style=2).difference(whole))
                else:
                    big.append(p)
        got[k] = big
    # Loebau, Neumark and Lautenburg are the land of Kulm, with Thorn
    LOEBAU = Polygon([(18.85, 53.65), (20.05, 53.65), (20.05, 53.12), (19.92, 53.13), (19.84, 53.18), (19.76, 53.19), (19.68, 53.24), (19.58, 53.21), (18.85, 53.21)])
    got['poz'] += [g.intersection(LOEBAU).buffer(0.0006, join_style=2).difference(whole) for k in ('wpr', 'plo') for g in got[k]]
    for k in ('wpr', 'plo'):
        got[k] = [g.difference(LOEBAU) for g in got[k]]
    done = [geo['epr']]
    for k in around:
        geo[k] = multi(unary_union(got[k]).difference(unary_union(done)))
        done.append(geo[k])


def carve(geo, folder):
    """{province: geometry} -> the same with the lands moved and the new provinces added"""
    geo = dict(geo)
    prussia(geo, folder)
    return cut(geo, moves(folder))


def cut(geo, cuts):
    order = list(geo)
    for old, new, where in cuts:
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
