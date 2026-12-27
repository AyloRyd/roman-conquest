"""Splits of the big provinces into smaller ones, and the outlines of the states made of them.
build_regions.py calls split() and borders(); run on its own, it splits an already built map:
python3 tools/map/splits.py <data folder> <old regions.geojson> <new regions.geojson>"""
import json, os, re, sys
import numpy as np
import shapely
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box, mapping, shape
from shapely.affinity import scale
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, unary_union
from lines import Rivers, bends, features, smooth
from coast import fit, ground
from redraw import apart, neighbour, redraw
from seven import carve


def area(*parts):
    return Polygon([p for part in parts for p in part]).buffer(0)


def cuts(folder):
    """[(old province, {new province: its area})]: the old one keeps what is left"""
    west = Rivers(folder, box(3, 43, 31, 58))
    REGIONS = features(folder, 'ne_10m_admin_1_states_provinces')
    B = bends
    out = []

    def region(country, *names):
        """today's regions, a little simplified"""
        found = [shape(f['geometry']) for f in REGIONS if f['properties']['admin'] in country and f['properties']['name'] in names]
        assert len(found) == len(names), names
        return unary_union([g.buffer(0.004) for g in found]).simplify(0.02)

    def cut(old, **new):
        out.append((old, new))

    # ---------- France, the Low Countries ----------
    # Dauphine with Savoy lies east of the Rhone
    cut('lyo', dau=area(west.stream((6.05, 46.15), (4.65, 44.1)), [(4.65, 43.5), (8, 43.5), (8, 46.6), (6.25, 46.45)]))
    cut('bur', frc=area(B([(5.9, 48.7), (5.85, 48.0), (5.55, 47.65), (5.35, 47.3), (5.3, 46.95), (5.35, 46.6), (5.3, 46.0)], 101), [(8, 46), (8, 48.7)]))
    # everything west of the Vosges: Lorraine is Metz alone, by the German border of 1871; Nancy and Epinal go with Champagne
    LORRAINE = area(B([(7.75, 50.3), (7.68, 49.05), (7.45, 48.9), (7.3, 48.7), (7.22, 48.45), (7.08, 48.25), (7.0, 48.0), (6.9, 47.8), (6.95, 47.6), (7.0, 47.2)], 102), [(3, 47.2), (3, 50.3)])
    cut('als', lor=region(('France',), 'Moselle').buffer(0.03).intersection(LORRAINE.buffer(0.1)), shm=LORRAINE)
    cut('blg', lux=area(B([(6.8, 50.22), (6.2, 50.2), (5.95, 50.33), (5.7, 50.32), (5.35, 50.2), (5.0, 50.03), (4.6, 49.97), (4.4, 49.6)], 103), [(4.4, 49.2), (6.8, 49.2)]))
    cut('loi', poi=area(B([(-2.9, 47.0), (-2.0, 46.95), (-1.4, 47.05), (-0.7, 47.02), (0.0, 47.05), (0.4, 46.95), (1.6, 46.9)], 104), [(1.6, 45), (-2.9, 45)]))
    cut('orl', lim=area(B([(-0.4, 46.9), (0.4, 46.95), (1.0, 47.0), (1.5, 47.1), (2.0, 47.2), (2.5, 47.35), (3.0, 47.45), (3.5, 47.5)], 105), [(3.5, 44.5), (-0.4, 44.5)]))
    # Gascony with Bayonne and Pau south of the Garonne country
    cut('gui', gsc=area(B([(-2.5, 44.25), (-1.2, 44.22), (-0.6, 44.15), (0.0, 44.2), (0.6, 44.0), (1.6, 43.9)], 173, 0.1), [(1.6, 42), (-2.5, 42)]))
    # Languedoc keeps Montpellier and Nimes; Roussillon with Foix lies on the Pyrenees, Rouergue inland, Toulouse in the west
    cut('lan', rou=area(B([(1.15, 42.2), (1.15, 42.8), (1.25, 43.1), (1.55, 43.25), (1.95, 43.36), (2.4, 43.42), (2.85, 43.36), (3.2, 43.2), (3.6, 43.05)], 174, 0.1), [(3.6, 42.2)]),
        rge=area(B([(0.4, 44.1), (1.0, 44.0), (1.5, 43.92), (2.1, 43.8), (2.7, 43.72), (3.0, 43.85), (3.12, 44.2), (3.1, 44.6), (3.2, 45.2)], 175, 0.1), [(0.4, 45.2)]),
        tls=area(B([(2.35, 43.2), (2.3, 43.5), (2.35, 44.0)], 176, 0.1), [(-0.6, 44.6), (-0.6, 42.2), (2.35, 42.2)]))
    # Holland with Zeeland and Brabant hangs on French Belgium: up the Rhine, then past Amsterdam to the Wadden Sea
    cut('ned', fri=area(smooth([(7.4, 51.70), (6.3, 51.72), (6.03, 51.78), (5.97, 51.89), (5.85, 51.95), (5.6, 51.96), (5.3, 51.95), (5.1, 52.05), (5.03, 52.2), (5.12, 52.35), (5.3, 52.6), (5.3, 53.0), (4.95, 53.12), (4.6, 53.35)], 2),
                        [(4.6, 54), (7.4, 54)]))
    # ---------- Germany ----------
    # the Palatinate with Mainz and Trier lies between the Moselle and the Rhine
    cut('rhl', pfz=area([(5.9, 49.45)], west.stream((6.36, 49.47), (7.6, 50.36)), [(8.0, 50.5), (9, 50.5), (9, 48.7), (5.9, 48.7)]))
    # Hesse with Nassau and Frankfurt; Siegen and Paderborn stay in Westphalia
    cut('wes', hes=area(B([(7.0, 50.6), (7.25, 50.6), (7.7, 50.72), (8.1, 50.78), (8.45, 50.98), (8.6, 51.2), (9.0, 51.42), (9.4, 51.5), (9.7, 51.45), (10.3, 51.45)], 168, 0.1), [(10.3, 49.3), (7.0, 49.3)]))
    # Bremen with Verden, Stade and Lueneburg north of the Weser and the Aller; the lands on the Ems go with Hanover
    cut('han', brm=area(B([(8.45, 53.05), (8.75, 52.99), (9.1, 52.87), (9.35, 52.79), (9.7, 52.74), (10.05, 52.68), (10.35, 52.59), (10.8, 52.55)], 169, 0.1), [(11.4, 52.55), (11.4, 54.1), (8.13, 54.1), (8.13, 53.05)]))
    # Augsburg west of the Lech, the Upper Palatinate with Regensburg and Nuremberg north of the Danube
    # today's Bavarian Swabia: past Fuessen and Kaufbeuren, then over the Lech to Aichach
    LECH = B([(10.95, 47.2), (10.88, 47.53), (10.78, 47.7), (10.7, 47.85), (10.8, 47.97), (10.77, 48.1), (10.87, 48.2), (11.03, 48.23), (11.1, 48.34), (11.27, 48.4),
              (11.28, 48.51), (11.12, 48.58), (11.05, 48.68), (10.9, 48.77), (10.9, 48.88), (10.75, 48.97), (10.8, 49.3)], 170, 0.1)
    cut('bav', aug=area(LECH, [(9.4, 49.3), (9.4, 47.2)]), obp=area(west.stream((10.7, 48.72), (13.6, 48.55)), [(14.2, 48.5), (14.2, 50.3), (10.7, 50.3)]))
    # Upper Swabia with the Black Forest: down the Neckar past Tuebingen, up the Fils and over the Alb to Ulm
    cut('wur', osw=area(B([(8.0, 48.5), (8.25, 48.58), (8.42, 48.52), (8.55, 48.56), (8.66, 48.45), (8.78, 48.48), (8.84, 48.56), (8.97, 48.6), (9.1, 48.56), (9.17, 48.62), (9.28, 48.62), (9.36, 48.71),
                                (9.5, 48.73), (9.62, 48.68), (9.74, 48.68), (9.83, 48.6), (9.82, 48.51), (9.93, 48.44), (10.03, 48.44), (10.12, 48.38), (10.7, 48.3)], 171, 0.12), [(10.7, 47.4), (8.0, 47.4)]))
    # ---------- Switzerland, Genoa, Corsica ----------
    # by the cantons; Bern keeps the Alps up to the Italian border
    CANTONS = {'gva': ['Genève', 'Vaud', 'Neuchâtel'], 'bsl': ['Basel-Stadt', 'Basel-Landschaft', 'Jura', 'Solothurn', 'Aargau'],
               'zur': ['Zürich', 'Schaffhausen', 'Thurgau', 'Sankt Gallen', 'Appenzell Ausserrhoden', 'Appenzell Innerrhoden', 'Glarus', 'Zug', 'Schwyz'],
               'grb': ['Uri', 'Ticino', 'Graubünden'],
               'swi': ['Bern', 'Fribourg', 'Lucerne', 'Obwalden', 'Nidwalden', 'Valais']}
    canton = {k: region(('Switzerland',), *names) for k, names in CANTONS.items()}
    # without the exclaves, the narrow hooks of the Jura and the spikes of Vaud
    canton['gva'] = canton['gva'].buffer(0.06).buffer(-0.13).buffer(0.07)
    canton['bsl'] = canton['bsl'].buffer(0.06).buffer(-0.12).buffer(0.06)
    cut('swi', **{k: g.union(g.buffer(0.15).difference(unary_union([x for j, x in canton.items() if j != k]))) for k, g in canton.items() if k != 'swi'})
    LIGURIA = region(('Italy',), 'Imperia', 'Savona', 'Genova', 'La Spezia')
    cut('pie', gen=LIGURIA.union(LIGURIA.buffer(0.2).difference(region(('Italy',), 'Cuneo', 'Asti', 'Alessandria', 'Piacenza', 'Parma', 'Pavia'))))
    cut('prv', cor=box(8.3, 41.2, 9.7, 43.2))
    # ---------- Spain, Britain ----------
    cut('spa', man=box(-82, 15, 1, 42).difference(area(B([(-4.45, 41.4), (-4.55, 40.5), (-4.45, 40.2), (-4.1, 40.05), (-3.6, 40.0), (-3.15, 40.12), (-3.05, 40.45), (-3.25, 40.9), (-3.3, 41.4)], 106))))
    cut('ocs', leo=area(B([(-4.7, 43.8), (-4.85, 43.1), (-5.1, 42.6), (-5.0, 42.1), (-4.85, 41.6), (-4.95, 41.1), (-5.1, 40.6), (-4.95, 39.9)], 107), [(-7.5, 39.9), (-7.5, 43.8)]),
        nav=area(B([(-3.45, 43.8), (-3.35, 43.2), (-3.05, 42.95), (-2.95, 42.65), (-3.1, 42.35), (-2.95, 42.05), (-2.5, 41.97), (-1.9, 41.9), (-1.2, 41.75), (-0.4, 41.7)], 108), [(-0.4, 43.8)]))
    cut('and', grn=area(B([(-3.3, 39.2), (-3.5, 38.3), (-3.75, 37.9), (-4.1, 37.5), (-4.2, 37.1), (-4.35, 36.8), (-4.5, 36.0)], 109), [(0, 36), (0, 39.2)]))
    cut('gal', asu=area(B([(-7.05, 44.1), (-7.05, 43.4), (-6.85, 43.0), (-6.8, 42.4), (-6.9, 41.8)], 110), [(-4, 41.8), (-4, 44.1)]))
    cut('mid', ean=area(B([(-0.5, 54.1), (-0.75, 53.4), (-0.75, 52.9), (-0.5, 52.5), (-0.6, 52.1), (-0.45, 51.3)], 111), [(2.2, 51.3), (2.2, 54.1)]))
    cut('nen', yrk=area(B([(-5.2, 54.5), (-3.8, 54.3), (-3.2, 54.32), (-2.6, 54.32), (-2.0, 54.45), (-1.4, 54.48), (-0.9, 54.62), (-0.3, 54.75)], 112), [(0.6, 53), (-5.2, 53)]))
    # Scotland: the Highlands beyond the Great Glen, Edinburgh with the Lowlands south of the Forth and the Clyde
    GLEN = smooth([(-8.5, 56.2), (-6.3, 56.25), (-5.65, 56.45), (-5.1, 56.82), (-4.45, 57.25), (-4.1, 57.55), (-3.6, 57.8), (-2.4, 58.4), (-0.3, 59.0)], 2)
    FORTH = B([(-5.32, 54.9), (-5.3, 55.6), (-5.1, 55.85), (-4.85, 55.98), (-4.5, 56.02), (-4.1, 56.12), (-3.8, 56.08), (-3.3, 56.0), (-2.7, 56.08), (-1.4, 56.2)], 113, 0.08)
    cut('sco', hig=area(GLEN, [(-0.3, 61.5), (-8.5, 61.5)]), abe=area(FORTH, [(0, 56.2), (0, 60), (-9, 60), (-9, 54.9)]))
    # ---------- Scandinavia ----------
    # Copenhagen has Zealand, Lolland, Falster and Bornholm; Jutland the rest
    ZEALAND = Polygon([(11.0, 54.4), (10.97, 55.0), (10.93, 55.35), (10.85, 55.7), (10.95, 55.95), (11.4, 56.2), (12.5, 56.2), (12.9, 55.5), (12.7, 54.3)]).union(box(14.5, 54.8, 15.4, 55.5))
    # Funen stays with Jutland
    # the Eider and the canal of Kiel part Holstein from Schleswig, today's border of Germany parts Schleswig from Jutland
    cut('den', hol=area(B([(8.4, 54.22), (8.85, 54.28), (8.95, 54.34), (9.08, 54.37), (9.2, 54.31), (9.35, 54.3), (9.5, 54.34), (9.66, 54.31), (9.8, 54.36), (9.97, 54.38), (10.12, 54.41), (10.2, 54.55)], 182, 0.1),
                        [(11.05, 54.6), (11.4, 54.55), (11.4, 53), (8.4, 53)]),
        sch=area(B([(7.9, 55.05), (8.45, 55.03), (8.6, 54.91), (8.82, 54.91), (8.95, 54.9), (9.1, 54.86), (9.24, 54.81), (9.36, 54.82), (9.44, 54.8), (9.55, 54.84), (9.66, 54.85), (9.85, 54.83)], 181, 0.1),
                 [(10.2, 54.8), (10.6, 54.6), (10.6, 53), (7.9, 53)]),
        grl=box(-80, 58, -10, 85), jut=box(-80, 50, 40, 85).difference(ZEALAND))
    cut('nor', opl=box(4, 57, 14, 63).difference(area(B([(9.95, 58.5), (9.7, 59.1), (9.75, 59.6), (10.1, 60.0), (10.3, 60.4), (10.9, 60.55), (11.4, 60.45), (11.9, 60.35), (12.9, 60.3)], 114), [(12.9, 58.5)])))
    cut('fin', hel=area(B([(23.2, 59.5), (23.45, 60.05), (23.9, 60.35), (24.3, 60.62), (25.0, 60.8), (25.8, 60.85), (26.9, 60.9)], 115), [(26.9, 59.5)]))
    # ---------- Italy, Austria, Prussia ----------
    # the Marches with Perugia: the border with Rome runs down the middle of the peninsula, where Umbria meets Latium
    cut('rom', anc=region(('Italy',), 'Pesaro e Urbino', 'Ancona', 'Macerata', 'Fermo', 'Ascoli Piceno', 'Perugia').buffer(0.02)
        # the whole Adriatic coast is Ancona's: Rome has only the Tyrrhenian one
        .union(area(B([(13.1, 42.66), (13.2, 42.55), (13.41, 42.35)], 182, 0.1), [(14.5, 42.3), (14.5, 43.0), (13.1, 43.0)])))
    # Inner Austria: Styria and Carinthia, over the mountains from the Danube
    cut('aut', sty=area(B([(12.6, 47.45), (13.3, 47.5), (13.8, 47.55), (14.3, 47.65), (14.8, 47.65), (15.3, 47.75), (15.8, 47.6), (16.1, 47.4), (16.5, 47.3), (17.4, 47.2)], 117), [(17.4, 46), (12.6, 46)]),
        # Vienna between the Vienna Woods, the Danube and the Leitha lies inside Austria
        oen=box(12, 47, 18, 49.5).difference(area(B([(15.92, 48.02), (15.78, 48.16), (15.9, 48.33), (16.12, 48.36), (16.28, 48.5), (16.55, 48.44), (16.7, 48.3), (16.8, 48.13), (16.55, 48.07), (16.45, 47.92), (16.2, 47.87), (15.92, 48.02)], 179, 0.2))))
    # The papal legations: Bologna, Ferrara and Romagna; Milan keeps Modena and Mantua
    # Tuscany: Pisa with Lucca, Leghorn and Elba on the coast, Siena with the Maremma in the south, Florence with Arezzo
    cut('flo', pis=area(B([(10.75, 44.3), (10.72, 43.95), (10.8, 43.75), (10.93, 43.55), (10.97, 43.35), (10.9, 43.15), (10.75, 43.02), (10.62, 42.85)], 186, 0.12), [(10.6, 42.6), (9.5, 42.6), (9.5, 44.8), (10.75, 44.8)]),
        sie=area(B([(10.6, 43.52), (11.0, 43.5), (11.35, 43.5), (11.58, 43.4), (11.72, 43.22), (11.95, 43.17), (12.3, 43.1)], 187, 0.12), [(12.6, 42.0), (10.4, 42.0)]))
    cut('ita', bol=area(B([(10.75, 43.9), (10.95, 44.3), (11.05, 44.55), (11.1, 44.8), (11.35, 44.95), (11.9, 44.96), (12.7, 44.95)], 180, 0.1), [(13.2, 44.9), (13.2, 43.5), (10.75, 43.5)]))
    # Hungary by its rivers: Transdanubia with Komarno across the Danube up to the Ipel, the lands beyond the Tisza, the Banat with Backa; Buda with Pest keeps the middle
    KOMARNO = area(B([(18.98, 48.3), (18.94, 48.08), (18.84, 47.97), (18.84, 47.8), (18.84, 47.7)], 167, 0.1), [(16.9, 47.7), (16.9, 48.6), (18.98, 48.6)])
    DANUBE = west.stream((17.25, 48.0), (18.80, 45.90))
    TISZA = west.stream((21.40, 48.12), (20.15, 46.30))
    BANAT_N = B([(20.2, 46.3), (20.7, 46.36), (21.4, 46.34), (22.0, 46.27), (23.0, 46.2)], 118)
    cut('hun', zad=area(DANUBE, [(18.7, 45.2), (15.5, 45.2), (15.5, 48.6), (17.0, 48.3)]).union(KOMARNO),
        zat=area([(21.95, 49.3), (21.85, 48.6), (21.5, 48.2)], TISZA, BANAT_N, [(25.5, 46.2), (25.5, 49.3)]),
        ban=area(B([(18.3, 46.05), (19.2, 46.1), (19.7, 46.15), (20.15, 46.3)], 119), BANAT_N, [(23, 44), (18.3, 44)]))
    # Slovenia by its own border, but Istria with Koper stays in Illyria; Croatia with Slavonia ends at the Kapela mountains, the coast is Illyria
    slovenia = next(shape(f['geometry']) for f in json.load(open(f'{folder}/countries50.geojson'))['features'] if f['properties']['name'] == 'Slovenia')
    CROATIA = area(B([(14.3, 45.55), (14.65, 45.45), (14.95, 45.28), (15.2, 45.1), (15.45, 44.98), (15.7, 44.85), (16.1, 44.7)], 166, 0.1), [(20, 44.7), (20, 47), (14.3, 47)])
    # the thin western tip of Croatia between them goes to Slovenia
    TIP = Polygon([(14.3, 45.8), (14.87, 45.8), (14.86, 45.44), (14.79, 45.3), (14.3, 45.3)]).intersection(CROATIA)
    cut('ill', slv=slovenia.buffer(0.03).difference(area(B([(13.4, 45.72), (13.75, 45.68), (13.98, 45.62), (14.2, 45.5), (14.35, 45.42)], 165, 0.1), [(14.35, 45), (13.2, 45)])).union(TIP), cro=CROATIA)
    # Berlin with the Mittelmark reaches down to Saxony; Brandenburg goes round it, with Magdeburg and the western enclaves
    # Saxony keeps Dresden and Leipzig; Wittenberg and Lower Lusatia lie beyond today's border with Brandenburg
    cut('sax', luz=area(B([(11.8, 51.5), (12.25, 51.55), (12.6, 51.63), (13.0, 51.66), (13.2, 51.56), (13.3, 51.42), (13.6, 51.37), (13.95, 51.38), (14.15, 51.5), (14.45, 51.56), (14.75, 51.57), (15.1, 51.5), (15.6, 51.52)], 177, 0.1), [(15.6, 53), (11.8, 53)]))
    # Prague with Central Bohemia lies inside Bohemia
    # the outline of Central Bohemia, but only as big as the land of Vienna
    cut('boh', prg=scale(region(('Czech Republic', 'Czechia'), 'Prague', 'Středočeský'), 0.55, 0.55, origin=(14.42, 50.08)))
    # Austrian Poland along the Vistula: Cracow to the west, Lublin to the east
    LUBLIN = area(west.stream((21.05, 52.3), (21.75, 50.68)), [(21.9, 50.2), (25, 50.2), (25, 53.2), (21.05, 53.2)])
    # the north is Podlachia with Siedlce, down the Wieprz and the Tysmenica to the Bug; the south keeps Lublin and Zamosc
    PODLACHIA = area(B([(21.2, 51.7), (21.8, 51.56), (22.05, 51.62), (22.35, 51.53), (22.6, 51.62), (22.85, 51.55), (23.1, 51.45), (23.35, 51.52), (23.65, 51.5), (24.6, 51.45)], 183, 0.12), [(24.6, 53.2), (21.0, 53.2)])
    cut('apo', sdl=LUBLIN.intersection(PODLACHIA), lub=LUBLIN)
    # Prussian lands scattered over western and southern Germany are a province of their own
    cut('pru', enk=box(6, 51, 9.1, 53.75) | box(10, 48.9, 12.2, 50.5) | box(11.3, 51.4, 12.1, 51.76) | box(14.0, 51.6, 14.55, 51.885),
        brb=box(5, 48, 18, 55).difference(area(B([(12.5, 51.3), (12.7, 52.0), (12.75, 52.4), (12.95, 52.75), (13.4, 52.95), (13.9, 52.85), (14.1, 52.5), (14.0, 52.15), (13.8, 51.9), (13.75, 51.3)], 120))))
    # Posen as in the German Empire of 1871: the Drweca, the plains west of Konin, the Prosna by Kalisz; Bialystok beyond the Narew
    cut('ppl', poz=area(B([(19.95, 53.9), (19.65, 53.3), (19.35, 53.12), (19.0, 53.05), (18.72, 52.93), (18.5, 52.8), (18.32, 52.6), (18.2, 52.45), (17.95, 52.3), (17.72, 52.12), (17.83, 51.95), (17.97, 51.8), (18.05, 51.6), (18.16, 51.4), (18.1, 51.2), (17.9, 50.9)], 121, 0.1),
                         [(15, 50.9), (15, 53.9)]),
        # down to the tip of Austrian Poland, so that no tail of Warsaw is left between the two
        bia=area(B([(21.35, 54.0), (21.65, 53.45), (21.75, 53.12), (21.66, 52.95), (21.72, 52.78), (21.6, 52.4)], 122), [(25, 52), (25, 55.6), (21.35, 55.6)]),
        # Plock north of the Vistula and the Bug, Kalisz with Lodz and Czestochowa in the west; Warsaw keeps the middle
        plo=area(B([(18.0, 52.62), (18.6, 52.72), (18.95, 52.66), (19.25, 52.6), (19.6, 52.5), (19.95, 52.42), (20.25, 52.4), (20.6, 52.42), (20.85, 52.5), (21.15, 52.53), (21.6, 52.62), (22.2, 52.6)], 184, 0.1), [(22.2, 54.2), (18.0, 54.2)]),
        kal=area(B([(19.35, 53.2), (19.42, 52.6), (19.5, 52.3), (19.62, 52.1), (19.85, 51.95), (19.95, 51.75), (19.85, 51.55), (20.0, 51.35), (20.2, 51.2)], 185, 0.12), [(20.2, 49.8), (17.0, 49.8), (17.0, 53.2)]))
    # ---------- the Balkans ----------
    # Rumelia south of the Balkan mountains in three: Sofia with the Struma, Thrace beyond the Rhodopes, Plovdiv with Burgas;
    # Dobruja down to today's border of Romania and Bulgaria
    RUMELIA = area(B([(22.0, 43.3), (22.7, 43.25), (23.0, 43.08), (23.4, 43.1), (23.75, 42.84), (24.1, 42.8), (24.5, 42.68), (24.9, 42.78), (25.3, 42.7), (25.7, 42.8), (26.1, 42.93), (26.4, 42.82), (26.9, 42.97), (27.35, 42.8), (28.6, 42.72)], 123, 0.22), [(28.6, 40), (22, 40)])
    cut('bul', thr=RUMELIA & area(B([(22.8, 41.3), (23.2, 41.36), (23.6, 41.45), (24.0, 41.56), (24.3, 41.5), (24.6, 41.36), (25.0, 41.4), (25.25, 41.24), (25.6, 41.33), (25.95, 41.35), (26.1, 41.58), (26.35, 41.7), (27.0, 41.8)], 183, 0.22), [(27.0, 40), (22.8, 40)]),
        sof=RUMELIA & area(B([(24.0, 43.2), (24.05, 42.78), (23.75, 42.55), (23.92, 42.33), (23.65, 42.15), (23.87, 41.95), (23.75, 41.7), (24.0, 41.3)], 184, 0.22), [(22, 41.0), (22, 43.4)]),
        rum=RUMELIA,
        dob=area(B([(26.9, 44.12), (27.27, 44.12), (27.4, 44.02), (27.65, 44.04), (27.73, 43.95), (27.91, 44.0), (28.02, 43.84), (28.22, 43.76), (28.58, 43.74), (29.2, 43.74)], 124, 0.05), [(31, 43.74), (31, 46), (26.9, 46)]))
    cut('ser', mac=area(B([(19.7, 42.1), (20.55, 42.05), (20.9, 42.12), (21.3, 42.2), (21.7, 42.3), (22.4, 42.35), (23.4, 42.3)], 125, 0.1), [(23.4, 40), (19.7, 40)]),
        # over the Golija and Kopaonik mountains, across the Morava north of Nis
        kos=area(B([(18.8, 43.45), (19.3, 43.44), (19.65, 43.36), (19.95, 43.5), (20.25, 43.42), (20.5, 43.2), (20.85, 43.26), (21.0, 43.48), (21.3, 43.62), (21.6, 43.52), (21.85, 43.72), (22.15, 43.7), (22.4, 43.5), (23.4, 43.5)], 126, 0.22), [(23.4, 41.9), (18.8, 41.9)]))
    # Herzegovina from the end of Dalmatia by the Neretva and over the mountains to the Drina, up to the corner of Slavonia
    cut('bos', hrz=area(B([(17.35, 42.85), (17.56, 43.08), (17.53, 43.34), (17.7, 43.56), (18.05, 43.66), (18.4, 43.73), (18.63, 43.92), (18.64, 44.18), (18.8, 44.45), (18.82, 44.7), (18.95, 45.0)], 127, 0.22), [(20.5, 45), (20.5, 42), (17.35, 42)]))
    cut('alb', mng=area(smooth([(18.7, 41.7), (19.33, 41.85), (19.38, 42.1), (19.28, 42.2), (19.48, 42.5), (19.8, 42.5), (20.1, 42.55), (20.6, 42.8)], 2), [(20.6, 44), (18, 44), (18, 41.7)]))
    cut('wal', olt=area(B([(25.25, 46.2), (25.1, 45.4), (25.2, 44.9), (25.0, 44.4), (25.15, 43.9), (25.1, 43.2)], 128), [(21.5, 43.2), (21.5, 46.2)]))
    # Bessarabia begins at the Prut
    cut('mol', bes=area([(25.5, 48.25)], west.stream((26.35, 48.20), (28.20, 45.46)), [(28.3, 45.2), (31.5, 44.8), (31.5, 49), (25.5, 49)]))
    # ---------- Russia, the west ----------
    # Courland south of the Dvina, Estonia, Riga between them
    cut('ost', kur=area(west.stream((24.02, 57.06), (28.0, 55.80)), [(28.4, 55), (20.5, 55), (20.5, 57.82), (23.2, 57.82), (23.8, 57.2)]),
        est=area([(20.5, 57.82), (23.4, 57.82)], B([(24.3, 57.87), (24.9, 58.0), (25.4, 58.05), (26.0, 57.85), (26.5, 57.58), (27.4, 57.5), (28.5, 57.4)], 129, 0.1), [(28.8, 60), (20.5, 60)]))
    cut('lit', zmu=area(B([(24.35, 56.8), (24.3, 56.1), (24.1, 55.6), (24.3, 55.2), (24.25, 54.8), (24.0, 54.3)], 130), [(20.5, 54.3), (20.5, 56.8)]))
    cut('bel', grd=area(B([(24.4, 54.75), (25.3, 54.6), (25.95, 54.35), (25.9, 53.9), (26.1, 53.4), (25.8, 52.9), (25.4, 52.4), (25.3, 51.9), (25.4, 51.1)], 131), [(22.8, 51.1), (22.8, 54.75)]),
        pol=area(B([(25.0, 52.62), (26.2, 52.7), (27.0, 52.75), (27.8, 52.7), (28.6, 52.85), (29.4, 52.75), (31, 52.7)], 132), [(31, 51), (25, 51)]))
    cut('vit', mog=area(B([(27.8, 54.55), (29.0, 54.5), (29.8, 54.6), (30.6, 54.55), (31.5, 54.65), (33, 54.6)], 133), [(33, 51), (27.8, 51)]))
    KIEV_W = B([(28.9, 52.4), (28.75, 51.6), (29.05, 51.0), (28.9, 50.4), (29.1, 49.9), (29.0, 49.3), (29.4, 48.7), (29.3, 48.2), (29.6, 47.4)], 134)
    cut('ukr', vln=area(KIEV_W, [(23, 47.4), (23, 52.4)]).difference(area(B([(24.5, 49.95), (25.9, 49.85), (26.6, 49.8), (27.4, 49.85), (28.1, 49.8), (30, 49.75)], 135), [(30, 47), (24.5, 47)])),
        pod=area(KIEV_W, [(23, 47.4), (23, 52.4)]))
    cut('lev', chg=area(B([(30.0, 50.75), (31.0, 50.7), (31.9, 50.75), (32.7, 50.6), (33.4, 50.7), (34.2, 50.6), (35.3, 50.7)], 136), [(35.3, 53), (30, 53)]))
    cut('slo', stb=area(B([(37.3, 51.6), (37.2, 50.6), (37.45, 50.1), (37.25, 49.5), (37.5, 49.0), (37.4, 48.3)], 137), [(41, 48.3), (41, 51.6)]))
    # the Crimea ends at Perekop and the Sivash; Ekaterinoslav has the Dnieper bend and the steppe by the Azov Sea
    cut('nov', kry=Polygon([(31.8, 44.0), (31.8, 45.85), (33.2, 46.08), (33.7, 46.13), (34.2, 46.02), (34.6, 45.95), (35.0, 45.75), (35.4, 45.45), (36.9, 45.55), (36.9, 44.0)]),
        ekt=area(B([(33.9, 49.8), (34.0, 48.9), (33.9, 48.4), (34.1, 47.9), (33.9, 47.4), (33.6, 46.95), (33.1, 46.68), (32.5, 46.53), (31.5, 46.5), (30.9, 46.2)], 138, 0.1), [(30.9, 45), (41, 45), (41, 49.8)]))
    # ---------- Russia proper ----------
    MOSCOW = area(B([(35.4, 55.2), (35.5, 55.9), (36.2, 56.45), (37.2, 56.75), (38.3, 56.5), (39.3, 56.2), (39.8, 55.6), (39.3, 55.0), (38.6, 54.5), (37.4, 54.35), (36.2, 54.6), (35.4, 55.2)], 139))
    SMOLENSK = area(B([(29, 56.1), (31, 55.95), (32.3, 56.0), (33.6, 56.1), (34.6, 56.05), (35.4, 56.0)], 140), [(36, 55.9), (36, 55.1)],
                    B([(35.4, 55.0), (35.0, 54.0), (34.8, 53.4), (34.9, 52.7), (34.5, 52.1), (34.3, 51.2)], 141), [(29, 51.2)])
    SOUTH = area(B([(34.9, 54.9), (36.2, 54.7), (37.6, 54.8), (39.2, 54.95), (40.5, 55.2), (41.5, 55.15), (42.4, 55.3), (44.5, 55.2)], 142), [(47, 55.2), (47, 49), (34, 49), (34, 54.9)])
    TAMBOV = area(B([(38.35, 55.3), (38.2, 54.0), (38.5, 53.2), (38.2, 52.4), (38.5, 51.6), (38.3, 50.8), (38.6, 49.3)], 143), [(47, 49.3), (47, 55.3)])
    cut('rus', smo=SMOLENSK.difference(MOSCOW), tam=SOUTH.intersection(TAMBOV).difference(MOSCOW), krs=SOUTH.difference(MOSCOW), yar=box(28, 49, 50, 61).difference(MOSCOW))
    # Petersburg has Ingria and Vyborg
    PETERSBURG = area(B([(25.5, 59.0), (27.9, 58.95), (28.8, 58.9), (29.8, 58.85), (30.8, 58.95), (31.6, 59.2), (32.4, 59.5), (32.6, 60.0), (32.3, 60.7), (31.4, 61.3), (30.9, 61.75), (30.2, 61.95), (29.5, 62.4)], 144), [(25.5, 62.4)])
    cut('spb', psk=area(B([(30.95, 59.4), (30.7, 58.4), (30.9, 57.8), (31.2, 57.2), (31.0, 56.6), (31.5, 56.0), (32.3, 55.3)], 145), [(26, 55.3), (26, 59.4)]).difference(PETERSBURG),
        olo=area(B([(32.0, 60.0), (33.5, 59.72), (34.4, 59.9), (35.3, 59.6), (36.2, 59.75), (37.0, 59.4), (38.0, 59.5), (40, 59.3)], 146), [(40, 64), (28, 64), (28, 61.5)]).difference(PETERSBURG),
        nvg=box(25, 55, 41, 61).difference(PETERSBURG))
    cut('arh', kol=area(B([(27, 65.9), (30, 66.0), (31.5, 66.3), (33, 66.5), (34.5, 66.4)], 147), [(38, 66.0), (41.6, 66.6), (42, 70.5), (27, 70.5)]),
        vlg=area(B([(35, 61.7), (38.5, 61.5), (40, 61.7), (42, 61.4), (44, 61.7), (46, 61.9), (48, 62.3), (50, 62.7), (52.5, 63.0), (55, 63.4), (58, 63.7), (63, 64)], 148), [(63, 58), (35, 58)]))
    VOLGA_N = B([(41, 54.35), (43, 54.4), (44.5, 54.55), (46, 54.4), (47.5, 54.6), (49, 54.5), (50.5, 54.7), (52, 54.6), (55, 54.7)], 149)
    cut('vol', ast=area(B([(42, 50.15), (44.5, 50.2), (45.5, 50.35), (46.5, 50.1), (47.5, 50.3), (49, 50.1), (53, 50.2)], 150), [(53, 44), (42, 44)]),
        srt=area(VOLGA_N, [(55, 48), (41, 48)]),
        niz=area(B([(43.5, 58.75), (44.7, 58.6), (45.7, 58.3), (46.4, 58.0), (46.8, 57.5), (46.4, 56.6), (46.6, 55.6), (46.3, 54.0)], 151), [(41, 54), (41, 58.75)]))
    # Georgia lies behind the main ridge of the Caucasus
    cut('don', gru=area(B([(38.5, 43.6), (40.3, 43.55), (41.8, 43.25), (43.0, 43.0), (44.2, 42.75), (45.2, 42.65), (46.2, 42.0), (46.7, 41.5)], 152), [(46.7, 40), (38.5, 40)]),
        kub=area(B([(36, 46.4), (38.5, 46.75), (39.5, 46.7), (40.5, 46.5), (41.5, 46.6), (42.5, 46.2), (43.5, 46.35), (44.5, 46.0), (45.5, 46.1), (49, 45.7)], 153), [(49, 41), (36, 41)]))
    cut('ura', sib=area(B([(69, 74), (67, 69.5), (66, 68), (62.5, 66), (60.3, 64), (59.6, 62), (59.8, 60), (60.5, 58.5), (61.5, 57.5), (62.5, 56.3), (62.3, 54.8), (62.2, 53)], 154), [(62.2, 40), (181, 40), (181, 82), (69, 82)]),
        orb=area(B([(50, 55.95), (53.5, 56.0), (55, 56.1), (56.5, 55.9), (58, 56.0), (59.5, 55.8), (61, 56.0), (64, 55.9)], 155), [(64, 43), (50, 43)]))
    # ---------- the Ottoman east ----------
    # Constantinople has Thrace and both shores of the Bosporus
    STAMBUL = area(smooth([(25.6, 42.6), (25.6, 40.0), (26.15, 39.98), (26.45, 40.25), (27.2, 40.55), (28.2, 40.72), (28.9, 40.74), (29.4, 40.62), (30.0, 40.55), (30.5, 40.7), (30.65, 41.0), (30.6, 41.7), (29, 42.6)], 1))
    cut('ott', brs=area(B([(25.8, 39.42), (26.8, 39.3), (27.6, 39.35), (28.5, 39.2), (29.3, 39.3), (30.2, 39.15), (31.0, 39.25), (33, 39.1)], 156), [(33, 42.5), (25.8, 42.5)]).difference(STAMBUL), izm=box(20, 10, 45, 40).difference(STAMBUL))
    cut('ana', trb=area(B([(35.9, 43), (35.8, 41.6), (36.0, 40.9), (35.6, 40.2), (35.9, 39.5), (36.2, 39.0), (36.8, 38.6), (38.5, 38.4)], 157), [(43, 38.4), (43, 43)]),
        krm=area(B([(30.5, 38.6), (32.0, 38.75), (33.0, 38.6), (34.0, 38.75), (35.0, 38.55), (36.2, 38.7), (38.5, 38.6)], 158), [(38.5, 34), (30.5, 34)]))
    cut('arm', diy=area(B([(36, 39.0), (38.4, 38.92), (39.5, 38.95), (40.5, 38.75), (41.5, 38.8), (42.3, 38.5), (43.2, 38.55), (46, 38.3)], 159), [(46, 36), (36, 36)]))
    cut('mes', mos=area(B([(37, 34.6), (39.5, 34.9), (41, 34.8), (42.5, 34.95), (43.8, 34.9), (45, 35.05), (47.5, 35.1)], 160), [(47.5, 38), (37, 38)]),
        has=area(B([(45, 29.05), (46.5, 28.9), (47.5, 28.72), (48.6, 28.62), (50, 28.7)], 161), [(53, 28.7), (53, 23), (45, 23)]),
        bsr=area(B([(41, 31.85), (43, 31.9), (44.5, 31.95), (45.5, 32.1), (46.5, 32.3), (49, 32.35)], 162), [(49, 28), (41, 28)]))
    # Egypt lives on the Nile: Cairo with the Delta and the road to El Arish, then a narrow strip up the river, and a desert on each side
    nile = Rivers(folder, box(28, 20, 36, 32)).stream((31.24, 30.1), (31.3, 21.8), 0.06)
    strip = LineString(nile).buffer(0.52).simplify(0.05)
    strip = Polygon(smooth(list(strip.exterior.coords), 2)).buffer(0)
    DELTA = area(B([(28.6, 31.6), (28.95, 30.85), (29.7, 30.3), (30.4, 29.75), (31.0, 29.6), (31.75, 29.6), (32.2, 30.05), (32.7, 30.45), (33.4, 30.6), (34.0, 30.68), (35.2, 30.75)], 163, 0.08), [(35.2, 33), (28.6, 33)])
    south = area(B([(29.5, 27.0), (31.0, 26.85), (32.6, 27.0)], 164, 0.1), [(36, 27.0), (36, 20), (28, 20), (28, 27.0)])
    cut('egy', ueg=strip.intersection(south).difference(DELTA), meg=strip.difference(south).difference(DELTA),
        lib=area(nile, [(31.3, 20), (22, 20), (22, 33), (31.24, 33)]).difference(DELTA), sin=box(20, 20, 40, 33).difference(DELTA))
    # Greece: Salonica in the north, the Morea with Crete behind the Isthmus, Attica with the Cyclades; the rest is Central Greece
    cut('gre', sal=area(B([(20.6, 40.45), (20.95, 40.28), (21.35, 40.05), (21.65, 39.92), (21.95, 39.95), (22.25, 40.05), (22.5, 39.98), (22.8, 39.93)], 190, 0.1), [(23.3, 39.7), (25.2, 39.7), (25.2, 41.8), (20.6, 41.8)]),
        pel=area([(20.4, 38.0), (21.2, 38.23), (21.6, 38.34), (21.82, 38.355), (22.1, 38.34), (22.5, 38.25), (22.9, 38.06), (22.93, 38.0), (23.1, 37.87), (23.35, 37.7), (23.62, 37.5), (23.6, 37.0), (23.6, 35.9), (26.5, 35.75), (26.5, 34.4), (20.4, 34.4)]),
        att=area(B([(23.0, 38.08), (23.15, 38.13), (23.35, 38.2), (23.55, 38.25), (23.75, 38.31)], 191, 0.05), [(23.95, 38.36), (24.1, 38.28), (24.25, 38.05), (24.45, 37.92), (24.62, 37.95), (24.68, 38.1), (26.0, 38.1), (26.0, 36.2), (23.6, 36.2), (23.6, 37.0), (23.62, 37.5), (23.35, 37.7), (23.1, 37.87), (22.93, 38.0)]))
    return out


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-5]


def split(geo, folder):
    """{province: geometry} -> the same with the new provinces, each right after the one it was cut from"""
    res = {}
    todo = dict(cuts(folder))
    for old, g in geo.items():
        if old not in todo:
            res[old] = g
            continue
        parts = {old: []}
        parts.update({k: [] for k in todo[old]})
        # every island is cut on its own: a scrap cut off by a line goes back to the bigger piece it hangs on
        for whole in polygons(g):
            pieces, rest = [], whole
            if whole.area < 0.25:
                # a small island or an enclave stays in one piece
                areas = {k: whole.intersection(a).area for k, a in todo[old].items()}
                best = max(areas, key=areas.get)
                parts[best if areas[best] > whole.area / 2 else old].append(whole)
                continue
            for k, a in todo[old].items():
                pieces += [(k, p) for p in polygons(rest.intersection(a))]
                rest = rest.difference(a)
            pieces += [(old, p) for p in polygons(rest)]
            pieces.sort(key=lambda q: -q[1].area)
            keep = []
            for k, p in pieces:
                host = neighbour(keep, p)
                main = max((q.area for j, q in keep if j == k), default=0)
                if host and p.area < 0.15 and (p.area < 0.1 * whole.area) and (main > p.area or p.area < 0.03):
                    host[1] = host[1].union(p.buffer(0.0005, join_style=2)).intersection(whole)
                else:
                    keep.append([k, p])
            for k, p in keep:
                parts[k].append(p)
        for k, ps in parts.items():
            assert ps, ('nothing left', k)
            mine = unary_union(ps)
            others = unary_union([q for j, qs in parts.items() if j != k and j in res for q in qs])
            res[k] = MultiPolygon([orient(p, -1.0) for p in polygons(mine.difference(others))])
    land = ground(folder)
    return trim(carve(tidy(seams(fit(mend(steppe(redraw(res, folder), folder, land)), land), land)), folder))


def trim(geo):
    """hair-thin tails of a province between two others go to the one they lie along: otherwise its outline sticks out as a stray line"""
    geo = dict(geo)
    coast = unary_union(list(geo.values())).boundary
    for k in geo:
        g = geo[k]
        tails = g.difference(g.buffer(-0.0015, join_style=2).buffer(0.0024, join_style=2))
        # not polygons(): it drops the thinnest ones
        for tail in getattr(tails, 'geoms', [tails]):
            # thin spits by the sea are real
            if tail.length < 0.1 or tail.distance(coast) < 0.003:
                continue
            rim = tail.buffer(0.001)
            along = {x: o.boundary.intersection(rim).length for x, o in geo.items() if x != k and o.intersects(rim)}
            if along:
                x = max(along, key=along.get)
                geo[k] = MultiPolygon([orient(p, -1.0) for p in polygons(geo[k].difference(tail.buffer(0.0001, join_style=2)))])
                rest = unary_union([o for y, o in geo.items() if y != x and o.intersects(rim)])
                geo[x] = MultiPolygon([orient(p, -1.0) for p in polygons(unary_union([geo[x], tail.buffer(0.0008, join_style=2).difference(rest)]))])
    return geo


def tidy(geo):
    """no pinholes inside a province and no crumbs of it inside another one"""
    geo = dict(geo)
    # Vaud is one piece along the lake: the Valais does not cut it at Montreux
    wedge = geo['swi'].intersection(Polygon(smooth([(6.55, 46.3), (6.62, 46.62), (6.95, 46.58), (7.4, 46.5), (7.2, 46.2), (6.88, 46.27), (6.55, 46.3)])))
    geo['swi'], geo['gva'] = geo['swi'].difference(wedge), unary_union([geo['gva'], wedge.buffer(0.0008, join_style=2).difference(unary_union([geo['dau'], geo['frc']]))])
    geo['swi'] = geo['swi'].difference(geo['gva'])
    for k in list(geo):
        parts = sorted(polygons(geo[k]), key=lambda p: -p.area)
        for p in parts[1:]:
            if p.area > 0.002:
                continue
            rim = p.buffer(0.003)
            along = {j: g.intersection(rim).area for j, g in geo.items() if j != k and not apart(g, rim) and g.intersects(rim)}
            # a crumb lies almost wholly inside others; an islet does not
            if along and sum(along.values()) > 0.6 * (rim.area - p.area):
                j = max(along, key=along.get)
                geo[j] = unary_union([geo[j], p.buffer(0.0008, join_style=2).difference(unary_union([g for i, g in geo.items() if i not in (j, k) and not apart(g, rim)]))])
                parts = [q for q in parts if q is not p]
        geo[k] = MultiPolygon(parts)
    for k, g in geo.items():
        # holes with nobody in them
        geo[k] = MultiPolygon([orient(Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 0.004 or any(i != k and x.intersects(Polygon(h).representative_point()) for i, x in geo.items())]), -1.0) for p in polygons(g)])
    return geo


def steppe(geo, folder, land):
    """Russia ends in the steppe where it did in 1800: at the Ural river up to its bend at Verkhneuralsk, then at the forts
    of the Uy, Tobol and Ishim lines as far as Omsk, and then at the Irtysh"""
    rivers = Rivers(folder, box(48, 46, 86, 56))
    ural = rivers.stream((51.9, 46.95), (59.2, 53.85), 0.06)
    irtysh = rivers.stream((73.75, 54.6), (82.6, 49.95), 0.06)
    forts = bends([ural[-1], (60.2, 54.0), (61.55, 54.06), (62.7, 54.25), (63.9, 54.3), (64.87, 54.44), (66.5, 54.72), (68.0, 54.78), (69.15, 54.85), (71.0, 54.95), (72.3, 54.92), (73.2, 54.85), irtysh[0]], 192, 0.07)
    line = smooth(ural, 1) + forts[1:-1] + smooth(irtysh, 1)
    south = Polygon([(51.75, 45.5), (51.8, 46.7)] + line + [(84.0, 49.5), (85.5, 49.2), (87.5, 49.1), (87.5, 40), (51.75, 40)]).buffer(0)
    geo = dict(geo)
    ids = ('ast', 'srt', 'orb', 'sib')
    old = {k: geo[k] for k in ids}
    for k in ids:
        geo[k] = MultiPolygon(polygons(geo[k].difference(south)))
    # land on the Russian bank goes to the province it lies along
    others = unary_union([g for g in geo.values() if g.intersects(box(45, 44, 90, 58))])
    zone = Polygon([(50.0, 46.5)] + line + [(84.0, 58), (50.0, 58)]).buffer(0)
    bank = land.intersection(zone).difference(south).difference(others)
    # Astrakhan and Saratov meet at the river where they met before
    lat = max(c[1] for g in polygons(old['ast']) for c in g.exterior.coords if c[0] > 50.7)
    for p in polygons(bank.intersection(box(50, 40, 90, lat))) + polygons(bank.intersection(box(50, lat, 90, 60))):
        rim = p.buffer(0.002)
        k = max(ids, key=lambda k: old[k].boundary.intersection(rim).length)
        if p.area > 1e-5:
            geo[k] = MultiPolygon(polygons(unary_union([geo[k], p.buffer(0.0008, join_style=2).difference(south)])))
    # the tongue of Saratov between Simbirsk and the river is Orenburg's
    tongue = geo['srt'].intersection(box(51.75, 51, 53, 52.3))
    geo['srt'], geo['orb'] = geo['srt'].difference(tongue.buffer(0.0005)), unary_union([geo['orb'], tongue.buffer(0.0008, join_style=2).difference(unary_union([south, geo['sim']]))])
    for k in ids:
        # scraps cut off on the far bank or at the bends are not islands
        geo[k] = MultiPolygon([orient(p, -1.0) for p in polygons(geo[k]) if p.area > 0.02 or not p.intersects(box(50.5, 47.5, 87, 56))])
    return geo


def seams(geo, land):
    """narrow strips of land left between two provinces go to the one they lie along: otherwise the border there is drawn as two lines"""
    geo = dict(geo)
    # where two provinces overlap, the smaller one keeps the land
    order = sorted(geo, key=lambda k: geo[k].area)
    tree = shapely.STRtree([geo[k] for k in order])
    for i, j in sorted(zip(*tree.query([geo[k] for k in order], predicate='intersects').tolist())):
        if i < j and geo[order[i]].intersection(geo[order[j]]).area > 0:
            geo[order[j]] = MultiPolygon([orient(p, -1.0) for p in polygons(geo[order[j]].difference(geo[order[i]]))])
    u = unary_union(list(geo.values()))
    gaps = u.buffer(0.03, join_style=2).buffer(-0.03, join_style=2).intersection(land).difference(u)
    for gap in polygons(gaps):
        if gap.area < 1e-6:
            continue
        rim = gap.buffer(0.001)
        along = {k: g.boundary.intersection(rim).length for k, g in geo.items() if g.envelope.intersects(rim) and g.intersects(rim)}
        # a strip along the sea is coast, not a seam
        if len(along) > 1:
            k = max(along, key=along.get)
            others = unary_union([geo[x] for x in along if x != k])
            geo[k] = MultiPolygon([orient(p, -1.0) for p in polygons(unary_union([geo[k], gap.buffer(0.0008, join_style=2).difference(others)]))])
    return geo


def mend(geo):
    """small holes where three provinces meet are filled: otherwise the outline of the country shows through"""
    geo = dict(geo)
    land = unary_union(list(geo.values()))
    wide = {k: g.buffer(0.03) for k, g in geo.items()}
    known = {}
    names, boxes = list(geo), shapely.bounds(list(geo.values()))

    def touch(a, b):
        key = tuple(sorted((a, b)))
        if key not in known:
            known[key] = wide[a].intersection(wide[b]).area > 0.002
        return known[key]
    for p in polygons(land):
        for hole in (Polygon(h) for h in p.interiors):
            if not 1e-5 < hole.area < 0.06:
                continue
            x0, y0, x1, y1 = hole.buffer(0.06).bounds
            close = np.flatnonzero((boxes[:, 0] <= x1) & (boxes[:, 2] >= x0) & (boxes[:, 1] <= y1) & (boxes[:, 3] >= y0))
            far = {k: geo[k].distance(hole) for k in (names[i] for i in close)}
            rim = hole.buffer(0.002)
            near = {k: geo[k].boundary.intersection(rim).length for k, d in far.items() if d < 0.002}
            around = [k for k, d in far.items() if d < 0.06]
            # the hole must not make neighbours of two lands that did not touch
            fit = [k for k in near if all(touch(k, x) for x in around if x != k)]
            if not fit:
                continue
            k = max(fit, key=near.get)
            geo[k] = MultiPolygon([orient(q, -1.0) for q in polygons(unary_union([geo[k], hole.buffer(0.0005, join_style=2)]))])
            boxes[names.index(k)] = geo[k].bounds
    return geo


def lines(g):
    return [x for x in getattr(g, 'geoms', [g]) if x.geom_type == 'LineString' and x.length > 0]


def outlines(geo, states, land, era=''):
    """state:X and inner:X for the states of one scenario"""
    res = []
    for st, info in states.items():
        # close the seams between the provinces, so that a gap between two data sources is not drawn as a thick dot
        g = unary_union([geo[k].buffer(0.03, join_style=2) for k in info['parts']]).buffer(-0.03, join_style=2)
        # but the straits stay open
        g = unary_union([g.intersection(land), *(geo[k] for k in info['parts'])])
        alien = unary_union([geo[k] for k in geo if k not in info['parts']])
        # closing also fills small notches that belong to a neighbour: without this the border there is drawn twice
        g = g.difference(alien)
        polys = []
        for p in getattr(g, 'geoms', [g]):
            if isinstance(p, Polygon) and p.area > 0.002:
                holes = [h for h in p.interiors if Polygon(h).intersection(alien).area > 0.02 or Polygon(h).area > 0.3]
                polys.append(orient(Polygon(p.exterior, holes), sign=-1.0))
        res.append({'type': 'Feature', 'id': f'state{era}:{st}', 'properties': {}, 'geometry': mapping(MultiPolygon(polys))})
        if inner := between(geo, info['parts']):
            res.append({'type': 'Feature', 'id': f'inner{era}:{st}', 'properties': {}, 'geometry': mapping(MultiLineString(inner))})
    return res


def borders(geo, states, land):
    """features state:X (one outline per state, drawn thicker), inner:X (the borders between its provinces, each drawn once)
    and union:X (the same for the lands Roman can unite)"""
    res = [{'type': 'Feature', 'id': 'base:land', 'properties': {}, 'geometry': mapping(land)}, *outlines(geo, states, land)]
    # the same for the states of 1756: state7:X, inner7:X
    res += outlines(geo, load_states('states1756.json'), land, '7')
    # and for the scenarios of src/game/chapters.ts: state@thirty:X, inner@thirty:X
    for era, name in (('thirty', 'states1618.json'), ('north', 'states1700.json')):
        res += outlines(geo, load_states(name), land, '@' + era)
    for union, (parts, extra) in unions().items():
        sets = {union: between(geo, parts)}
        # an optional land has its borders apart, union:X:land, and so has a pair of them: the game shows them once both are in
        for i, k in enumerate(extra):
            sets[f'{union}:{k}'] = [x for p in parts for x in between(geo, [p, k])]
            sets.update({f'{union}:{k}:{j}': between(geo, [k, j]) for j in extra[i + 1:]})
        for name, inner in sets.items():
            if inner:
                res.append({'type': 'Feature', 'id': 'union:' + name, 'properties': {}, 'geometry': mapping(MultiLineString(inner))})
    return res


def between(geo, parts):
    """the borders between these provinces, each once"""
    res = []
    for i, a in enumerate(parts):
        for b in parts[i + 1:]:
            if apart(geo[a], geo[b], 0.1):
                continue
            near_b = geo[a].boundary.intersection(geo[b].buffer(0.04))
            if near_b.is_empty:
                continue
            merged = linemerge(lines(near_b)) if len(lines(near_b)) > 1 else near_b
            res += [x for x in lines(merged) if x.length > 0.12]
    return res


# key cities of the provinces that were split: each must lie in its own province
CITIES = {
    'apo': {'Krakow': (19.94, 50.065), 'Kielce': (20.63, 50.87), 'Radom': (21.15, 51.4)}, 'lub': {'Lublin': (22.57, 51.25), 'Zamosc': (23.25, 50.72)}, 'sdl': {'Siedlce': (22.27, 52.17), 'Lukow': (22.38, 51.93)},
    'orl': {'Orleans': (1.9, 47.9), 'Tours': (0.69, 47.39)}, 'lim': {'Limoges': (1.26, 45.83), 'Chateauroux': (1.69, 46.81)}, 'loi': {'Nantes': (-1.5, 47.25), 'Angers': (-0.55, 47.47)},
    'poi': {'Poitiers': (0.34, 46.58), 'La Rochelle': (-1.1, 46.17)}, 'lyo': {'Lyon': (4.8, 45.76), 'Clermont': (3.08, 45.78)}, 'dau': {'Grenoble': (5.72, 45.19)},
    'als': {'Strasbourg': (7.70, 48.58), 'Colmar': (7.36, 48.08)}, 'lor': {'Metz': (6.18, 49.12), 'Thionville': (6.17, 49.36)}, 'shm': {'Reims': (4.03, 49.26), 'Troyes': (4.07, 48.3), 'Chaumont': (5.14, 48.11)}, 'bur': {'Dijon': (5.04, 47.32)}, 'frc': {'Besancon': (6.02, 47.24)},
    'blg': {'Antwerp': (4.4, 51.2), 'Brussels': (4.35, 50.85)}, 'lux': {'Luxembourg': (6.13, 49.61), 'Bastogne': (5.72, 50.0)},
    'ned': {'Amsterdam': (4.88, 52.35), 'Rotterdam': (4.6, 51.92), 'Middelburg': (3.61, 51.5), 'Nijmegen': (5.86, 51.84)},
    'fri': {'Utrecht': (5.12, 52.09), 'Groningen': (6.56, 53.2), 'Arnhem': (5.9, 51.99), 'Leeuwarden': (5.8, 53.2)},
    'rhl': {'Cologne': (6.9, 50.94), 'Aachen': (6.08, 50.78), 'Bonn': (7.05, 50.72)}, 'gva': {'Geneva': (6.15, 46.21), 'Lausanne': (6.64, 46.53)}, 'bsl': {'Basel': (7.6, 47.54), 'Solothurn': (7.54, 47.21)}, 'zur': {'Zurich': (8.54, 47.38), 'St. Gallen': (9.37, 47.42)},
    'gre': {'Larissa': (22.42, 39.64), 'Ioannina': (20.85, 39.67)}, 'sal': {'Thessaloniki': (22.94, 40.64)}, 'att': {'Athens': (23.73, 37.98)}, 'pel': {'Sparta': (22.43, 37.07)},
    'swi': {'Bern': (7.45, 46.95), 'Zermatt': (7.75, 46.02)}, 'grb': {'Lugano': (8.95, 46.03), 'Chur': (9.53, 46.85)}, 'flo': {'Florence': (11.25, 43.77), 'Arezzo': (11.88, 43.46)}, 'pis': {'Pisa': (10.4, 43.72), 'Lucca': (10.5, 43.84), 'Portoferraio': (10.25, 42.78)}, 'sie': {'Siena': (11.33, 43.32), 'Grosseto': (11.11, 42.76)}, 'gen': {'Genoa': (8.93, 44.43), 'Savona': (8.47, 44.32)}, 'pie': {'Turin': (7.69, 45.07), 'Alessandria': (8.61, 44.91)}, 'cor': {'Corte': (9.15, 42.31)}, 'prv': {'Aix': (5.45, 43.53)},
    'pfz': {'Mainz': (8.2, 49.95), 'Speyer': (8.4, 49.32), 'Saarbruecken': (7.0, 49.23), 'Kreuznach': (7.86, 49.84)},
    'wes': {'Muenster': (7.62, 51.96), 'Paderborn': (8.75, 51.72), 'Duesseldorf': (6.88, 51.23), 'Siegen': (8.02, 50.87)}, 'hes': {'Kassel': (9.49, 51.31)},
    'han': {'Hanover': (9.73, 52.37), 'Goettingen': (9.93, 51.53), 'Osnabrueck': (8.05, 52.28)}, 'brm': {'Bremen': (8.8, 53.08), 'Stade': (9.47, 53.6), 'Verden': (9.23, 52.92)},
    'bav': {'Munich': (11.58, 48.14), 'Landshut': (12.15, 48.54), 'Rosenheim': (12.13, 47.86)}, 'aug': {'Augsburg': (10.88, 48.37), 'Kempten': (10.32, 47.73), 'Lindau': (9.69, 47.55)}, 'obp': {'Regensburg': (12.1, 49.05), 'Nuremberg': (11.08, 49.45), 'Amberg': (11.86, 49.44)},
    'wur': {'Stuttgart': (9.18, 48.78), 'Heilbronn': (9.22, 49.14), 'Hall': (9.74, 49.11)}, 'osw': {'Tuebingen': (9.06, 48.52), 'Rottweil': (8.62, 48.17), 'Ravensburg': (9.61, 47.78)},
    'gui': {'Bordeaux': (-0.58, 44.84), 'Agen': (0.62, 44.2)}, 'gsc': {'Bayonne': (-1.45, 43.48), 'Pau': (-0.37, 43.3), 'Mont-de-Marsan': (-0.5, 43.89)}, 'lan': {'Montpellier': (3.88, 43.62), 'Nimes': (4.36, 43.84)},
    'rou': {'Perpignan': (2.87, 42.7), 'Foix': (1.6, 42.97), 'Carcassonne': (2.35, 43.21)}, 'rge': {'Rodez': (2.57, 44.35), 'Cahors': (1.44, 44.45), 'Albi': (2.15, 43.93)}, 'tls': {'Toulouse': (1.44, 43.6), 'Auch': (0.59, 43.65), 'Tarbes': (0.08, 43.23)},
    'spa': {'Madrid': (-3.7, 40.42)}, 'man': {'Toledo': (-4.02, 39.87), 'Cuenca': (-2.14, 40.07), 'Ciudad Real': (-3.93, 38.99)}, 'ocs': {'Burgos': (-3.7, 42.34), 'Valladolid': (-4.72, 41.65)},
    'leo': {'Leon': (-5.57, 42.6), 'Salamanca': (-5.66, 40.97)}, 'nav': {'Bilbao': (-2.93, 43.2), 'Pamplona': (-1.64, 42.82)}, 'and': {'Seville': (-5.98, 37.39), 'Cordoba': (-4.78, 37.88)},
    'grn': {'Granada': (-3.6, 37.18), 'Murcia': (-1.13, 37.99)}, 'gal': {'Santiago': (-8.54, 42.88)}, 'asu': {'Oviedo': (-5.85, 43.36)},
    'mid': {'Birmingham': (-1.9, 52.48), 'Oxford': (-1.26, 51.78)}, 'ean': {'Norwich': (1.29, 52.63), 'Cambridge': (0.12, 52.2)}, 'nen': {'Newcastle': (-1.61, 54.97), 'Durham': (-1.6, 54.78)},
    'yrk': {'York': (-1.08, 53.96), 'Manchester': (-2.24, 53.55)}, 'sco': {'Edinburgh': (-3.2, 55.9), 'Glasgow': (-4.25, 55.86)}, 'abe': {'Aberdeen': (-2.2, 57.15), 'Perth': (-3.43, 56.4)}, 'hig': {'Skye': (-6.2, 57.3), 'Ullapool': (-5.1, 57.9)},
    'den': {'Roskilde': (12.08, 55.64), 'Maribo': (11.5, 54.77)}, 'jut': {'Aarhus': (10.1, 56.15), 'Odense': (10.39, 55.4)}, 'sch': {'Schleswig': (9.55, 54.52), 'Husum': (9.05, 54.48)}, 'hol': {'Kiel': (10.13, 54.32), 'Itzehoe': (9.52, 53.93)}, 'nor': {'Oslo': (10.75, 59.95)}, 'opl': {'Kristiansand': (8.0, 58.2), 'Lillehammer': (10.46, 61.11)},
    'tro': {'Trondheim': (10.4, 63.3)}, 'nno': {'Narvik': (17.6, 68.35), 'Karasjok': (25.5, 69.47)},
    'fin': {'Turku': (22.27, 60.45), 'Pori': (21.8, 61.48)}, 'tav': {'Tampere': (23.76, 61.5), 'Lahti': (25.66, 60.98)}, 'vas': {'Vasa': (21.8, 63.05), 'Jyvaskyla': (25.75, 62.24)}, 'oul': {'Oulu': (25.6, 65.0)}, 'lap': {'Inari': (27.03, 68.9), 'Rovaniemi': (25.72, 66.5)}, 'sav': {'Mikkeli': (27.27, 61.69), 'Joensuu': (29.76, 62.6)},
    'swe': {'Uppsala': (17.64, 59.86), 'Nykoping': (17.0, 58.78)}, 'sve': {'Karlstad': (13.5, 59.45), 'Falun': (15.63, 60.6)}, 'got': {'Gothenburg': (12.05, 57.72)}, 'sma': {'Norrkoping': (16.1, 58.58), 'Vaxjo': (14.8, 56.88), 'Oland': (16.65, 56.75)}, 'skn': {'Lund': (13.2, 55.7)}, 'spo': {'Stralsund': (13.05, 54.28), 'Ruegen': (13.4, 54.42)},
    'jmt': {'Ostersund': (14.6, 63.2)}, 'nrl': {'Umea': (20.2, 63.85)}, 'nbt': {'Lulea': (22.0, 65.62), 'Kiruna': (20.23, 67.85)}, 'hel': {'Helsinki': (24.94, 60.25)}, 'rom': {'Rome': (12.5, 41.9)}, 'anc': {'Ancona': (13.4, 43.55)},
    'aut': {'Vienna': (16.37, 48.21)}, 'oen': {'Linz': (14.29, 48.31), 'St. Poelten': (15.62, 48.2)}, 'prg': {'Prague': (14.42, 50.08)}, 'luz': {'Wittenberg': (12.65, 51.87), 'Luebben': (13.9, 51.94)}, 'bol': {'Bologna': (11.34, 44.49), 'Ravenna': (12.2, 44.42), 'Ferrara': (11.62, 44.83)}, 'sty': {'Graz': (15.44, 47.07), 'Klagenfurt': (14.31, 46.72)}, 'hun': {'Pest': (19.1, 47.5), 'Balassagyarmat': (19.29, 48.05)}, 'zad': {'Pecs': (18.23, 46.07), 'Veszprem': (17.91, 47.09)},
    'zat': {'Debrecen': (21.63, 47.53), 'Oradea': (21.93, 47.06)}, 'uzh': {'Uzhhorod': (22.35, 48.6)}, 'suc': {'Suceava': (26.2, 47.65)}, 'buk': {'Chernivtsi': (25.94, 48.29)},
    'ega': {'Lviv': (24.03, 49.84)}, 'ter': {'Ternopil': (25.6, 49.55)}, 'sta': {'Stanislau': (24.71, 48.92)}, 'ban': {'Timisoara': (21.23, 45.75), 'Novi Sad': (19.8, 45.35)},
    'ist': {'Pula': (13.88, 44.9), 'Pazin': (13.94, 45.24)}, 'ill': {'Rijeka': (14.44, 45.36), 'Gospic': (15.37, 44.55), 'Pag': (15.05, 44.43)}, 'slv': {'Ljubljana': (14.5, 46.05), 'Maribor': (15.65, 46.53)}, 'cro': {'Zagreb': (15.98, 45.81), 'Karlovac': (15.55, 45.49), 'Osijek': (18.67, 45.53)},
    'pru': {'Berlin': (13.4, 52.52), 'Potsdam': (13.06, 52.4)}, 'brb': {'Stendal': (11.86, 52.6), 'Prenzlau': (13.86, 53.32)}, 'enk': {'Dortmund': (7.46, 51.51)},
    'ppl': {'Warsaw': (20.98, 52.23), 'Lowicz': (19.95, 52.1)}, 'plo': {'Plock': (19.7, 52.56), 'Ciechanow': (20.62, 52.88)}, 'kal': {'Kalisz': (18.09, 51.76), 'Lodz': (19.46, 51.77), 'Czestochowa': (19.12, 50.8)}, 'poz': {'Poznan': (16.93, 52.41), 'Bydgoszcz': (18.0, 53.12), 'Torun': (18.6, 53.01)}, 'bia': {'Bialystok': (23.1, 53.13), 'Suwalki': (22.93, 54.1)},
    'bul': {'Pleven': (24.61, 43.41), 'Ruse': (25.97, 43.83), 'Varna': (27.85, 43.21)}, 'rum': {'Plovdiv': (24.75, 42.15), 'Burgas': (27.4, 42.52)}, 'sof': {'Sofia': (23.32, 42.7)}, 'thr': {'Komotini': (25.4, 41.12)}, 'dob': {'Tulcea': (28.79, 45.17), 'Constanta': (28.55, 44.18)},
    'ser': {'Belgrade': (20.5, 44.75), 'Kragujevac': (20.92, 44.01)}, 'kos': {'Nis': (21.9, 43.32), 'Pristina': (21.17, 42.66)}, 'mac': {'Skopje': (21.43, 42.0), 'Bitola': (21.33, 41.03)},
    'bos': {'Sarajevo': (18.41, 43.86), 'Banja Luka': (17.19, 44.77), 'Travnik': (17.66, 44.23)}, 'hrz': {'Mostar': (17.81, 43.34)}, 'alb': {'Tirana': (19.82, 41.33)}, 'mng': {'Cetinje': (18.95, 42.4)},
    'wal': {'Bucharest': (26.1, 44.43)}, 'olt': {'Craiova': (23.8, 44.32)}, 'mol': {'Iasi': (27.5, 47.16)}, 'bes': {'Chisinau': (28.86, 47.0), 'Akkerman': (30.33, 46.18), 'Izmail': (28.85, 45.4), 'Khotyn': (26.48, 48.48)},
    'ost': {'Riga': (24.3, 57.0), 'Wenden': (25.27, 57.31)}, 'kur': {'Mitau': (23.7, 56.65), 'Libau': (21.05, 56.5)}, 'est': {'Reval': (24.75, 59.4), 'Arensburg': (22.6, 58.4)}, 'lit': {'Vilnius': (25.28, 54.69)}, 'zmu': {'Taurage': (22.4, 55.25), 'Siauliai': (23.3, 55.93)},
    'bel': {'Minsk': (27.56, 53.9)}, 'grd': {'Grodno': (23.9, 53.68)}, 'pol': {'Brest': (23.8, 52.1), 'Pinsk': (26.1, 52.12)}, 'vit': {'Vitebsk': (30.2, 55.19)}, 'mog': {'Mogilev': (30.33, 53.9), 'Gomel': (31.0, 52.45)},
    'ukr': {'Kyiv': (30.45, 50.45), 'Vasylkiv': (30.32, 50.18)}, 'prl': {'Pereiaslav': (31.45, 50.07), 'Zolotonosha': (32.04, 49.67)}, 'chk': {'Cherkasy': (31.95, 49.4), 'Uman': (30.2, 48.75)}, 'vln': {'Lutsk': (25.33, 50.75), 'Rivne': (26.25, 50.62)}, 'zhi': {'Zhytomyr': (28.66, 50.25)}, 'pod': {'Kamianets': (26.6, 48.75)}, 'vin': {'Vinnytsia': (28.47, 49.23)}, 'lev': {'Poltava': (34.5, 49.6)}, 'chg': {'Chernigov': (31.3, 51.5)}, 'sum': {'Konotop': (33.2, 51.24)},
    'slo': {'Kharkov': (36.23, 50.0)}, 'bgd': {'Belgorod': (36.6, 50.6)}, 'stb': {'Starobelsk': (38.9, 49.28), 'Bakhmut': (38.0, 48.6), 'Mariupol': (37.55, 47.15)}, 'nov': {'Odessa': (30.70, 46.55), 'Tiraspol': (29.62, 46.86)}, 'nik': {'Nikolaev': (32.12, 47.05)}, 'hrs': {'Kherson': (32.62, 46.65)}, 'zap': {'Melitopol': (35.37, 46.85)}, 'kry': {'Simferopol': (34.1, 44.95), 'Kerch': (36.35, 45.33)}, 'ekt': {'Ekaterinoslav': (35.0, 48.4)},
    'rus': {'Moscow': (37.6, 55.75)}, 'smo': {'Smolensk': (32.3, 54.78)}, 'std': {'Starodub': (32.76, 52.58), 'Bryansk': (34.37, 53.25)}, 'tve': {'Tver': (35.9, 56.9)}, 'yar': {'Yaroslavl': (39.9, 57.62)}, 'vla': {'Vladimir': (40.4, 56.13)}, 'krs': {'Kursk': (36.2, 51.73)}, 'tul': {'Tula': (37.62, 54.19)}, 'vrn': {'Voronezh': (39.2, 51.67)}, 'eli': {'Elisavetgrad': (32.26, 48.51)}, 'vya': {'Vyatka': (49.66, 58.6)}, 'sim': {'Simbirsk': (48.4, 54.32), 'Samara': (50.15, 53.2)}, 'grl': {'Godthab': (-50.5, 64.6)}, 'tam': {'Tambov': (41.4, 52.7)}, 'ryz': {'Ryazan': (39.74, 54.6)},
    'spb': {'Petersburg': (30.4, 59.9)}, 'ing': {'Gatchina': (30.13, 59.5)}, 'psk': {'Pskov': (28.6, 57.75), 'Velikie Luki': (30.52, 56.34)}, 'nvg': {'Novgorod': (31.3, 58.45)}, 'olo': {'Petrozavodsk': (34.0, 61.85)},
    'arh': {'Archangel': (41.0, 64.3)}, 'kol': {'Kola': (33.5, 68.5)}, 'vlg': {'Vologda': (39.9, 59.25), 'Cherepovets': (37.9, 59.12), 'Ustyug': (46.3, 60.76)}, 'vol': {'Kazan': (49.1, 55.7), 'Cheboksary': (47.25, 56.1)}, 'niz': {'Nizhny': (44.0, 56.2)}, 'srt': {'Saratov': (45.8, 51.6), 'Penza': (45.0, 53.2)}, 'ast': {'Astrakhan': (47.9, 46.5)},
    'don': {'Cherkassk': (40.0, 47.4)}, 'vgd': {'Tsaritsyn': (44.4, 48.75)}, 'kub': {'Ekaterinodar': (39.0, 45.03)}, 'stv': {'Stavropol': (42.0, 45.0)}, 'dag': {'Derbent': (48.05, 42.1)}, 'kab': {'Vladikavkaz': (44.67, 43.02)}, 'gru': {'Kutaisi': (42.7, 42.27)}, 'ura': {'Perm': (56.2, 57.9)}, 'orb': {'Orenburg': (55.1, 51.8), 'Ufa': (55.97, 54.74)}, 'sib': {'Tobolsk': (68.25, 58.2), 'Irkutsk': (104.3, 52.3), 'Okhotsk': (143.0, 59.5)},
    'ott': {'Istanbul': (28.9, 41.1), 'Istanbul-Asia': (29.15, 40.98)}, 'brs': {'Bursa': (29.06, 40.19)}, 'izm': {'Smyrna': (27.25, 38.4), 'Antalya': (30.7, 36.95)}, 'ana': {'Ankara': (32.85, 39.93)}, 'krm': {'Konya': (32.48, 37.87), 'Adana': (35.2, 37.05), 'Nicosia': (33.36, 35.17)}, 'trb': {'Trabzon': (39.7, 40.9), 'Sivas': (37.02, 39.75)},
    'arm': {'Erzurum': (41.27, 39.9)}, 'diy': {'Diyarbakir': (40.2, 37.92)}, 'mes': {'Baghdad': (44.4, 33.3)}, 'mos': {'Mosul': (43.13, 36.34)}, 'bsr': {'Basra': (47.78, 30.51), 'Kuwait': (47.8, 29.3)}, 'has': {'Hofuf': (49.6, 25.4)},
    'egy': {'Cairo': (31.24, 30.04), 'Alexandria': (29.92, 31.2), 'El Arish': (33.8, 31.1)}, 'meg': {'Minya': (30.75, 28.1), 'Asyut': (31.18, 27.18)}, 'ueg': {'Luxor': (32.64, 25.7), 'Aswan': (32.9, 24.09)},
    'lib': {'Kharga': (30.55, 25.45)}, 'sin': {'St. Catherine': (33.97, 28.56), 'Qusayr': (34.2, 26.12)},
    # the cuts of seven.py: the borders of 1756
    'bct': {'Bila Tserkva': (30.12, 49.8), 'Chornobyl': (30.22, 51.27)}, 'ltg': {'Dunaburg': (26.6, 55.9), 'Rositten': (27.33, 56.5)}, 'erm': {'Heilsberg': (20.58, 54.13), 'Allenstein': (20.48, 53.78), 'Braunsberg': (19.84, 54.36)},
    'epr': {'Koenigsberg': (20.5, 54.68)}, 'gum': {'Gumbinnen': (22.2, 54.59), 'Memel': (21.16, 55.7), 'Lyck': (22.36, 53.83)}, 'obl': {'Osterode': (19.97, 53.7), 'Marienwerder': (18.93, 53.73)}, 'wpr': {'Elbing': (19.4, 54.16), 'Danzig': (18.62, 54.33)},
    'usl': {'Oppeln': (17.93, 50.67)}, 'glz': {'Glatz': (16.65, 50.44)}, 'sil': {'Breslau': (17.03, 51.11), 'Schweidnitz': (16.49, 50.84)}, 'nmk': {'Kuestrin': (14.7, 52.6), 'Landsberg': (15.24, 52.73)}, 'klb': {'Kolberg': (15.58, 54.16)},
    'klv': {'Geldern': (6.32, 51.51)}, 'ans': {'Ansbach': (10.57, 49.3), 'Bayreuth': (11.57, 49.94)}, 'lie': {'Liege': (5.57, 50.63), 'Hasselt': (5.34, 50.93)}, 'lmb': {'Maastricht': (5.72, 50.85), 'Roermond': (6.0, 51.19), 'Venlo': (6.15, 51.37), 'Limbourg': (5.94, 50.61)}, 'nan': {'Nancy': (6.18, 48.69), 'Epinal': (6.45, 48.17)}, 'brw': {'Brunswick': (10.52, 52.26)},
    'hdm': {'Frankfurt': (8.68, 50.11), 'Darmstadt': (8.65, 49.87)}, 'old': {'Oldenburg': (8.21, 53.14)}, 'lpz': {'Leipzig': (12.37, 51.34)}, 'sax': {'Dresden': (13.74, 51.05), 'Goerlitz': (14.98, 51.15)}, 'inn': {'Braunau': (13.05, 48.24), 'Ried': (13.49, 48.21)},
    'fbg': {'Freiburg': (7.85, 48.0)}, 'svy': {'Chambery': (5.92, 45.57)}, 'nic': {'Nice': (7.24, 43.76)}, 'bgm': {'Bergamo': (9.67, 45.7), 'Brescia': (10.22, 45.54)}, 'prm': {'Parma': (10.33, 44.8), 'Modena': (10.92, 44.65)},
    # the cuts of 1618 and 1700
    'vyb': {'Vyborg': (28.75, 60.75), 'Kexholm': (30.05, 61.03)}, 'ing': {'Narva': (28.25, 59.35), 'Gatchina': (30.13, 59.5), 'Noteburg': (31.1, 59.9)}, 'ldg': {'Tikhvin': (33.52, 59.64), 'New Ladoga': (32.35, 60.05)},
    'drp': {'Dorpat': (26.72, 58.38), 'Pernau': (24.55, 58.4)}, 'lun': {'Lueneburg': (10.41, 53.25), 'Celle': (10.08, 52.62)}, 'pom': {'Stettin': (14.5, 53.42), 'Usedom': (14.1, 53.95)}, 'azv': {'Azov': (39.45, 47.05), 'Taganrog': (38.85, 47.3)},
    'krt': {'Heraklion': (25.13, 35.3)}, 'art': {'Lille': (3.06, 50.6), 'Arras': (2.78, 50.29), 'Cambrai': (3.23, 50.17), 'Dunkirk': (2.37, 51.0)}, 'pic': {'Amiens': (2.3, 49.9), 'Calais': (1.85, 50.9)}, 'mtu': {'Mantua': (10.79, 45.13)},
    'mgd': {'Magdeburg': (11.63, 52.13), 'Halberstadt': (11.05, 51.9), 'Halle': (11.9, 51.55)}, 'nbr': {'Breda': (4.78, 51.59), "'s-Hertogenbosch": (5.3, 51.69), 'Eindhoven': (5.47, 51.44)},
    'jmt': {'Ostersund': (14.6, 63.2)}, 'hls': {'Gavle': (17.05, 60.68), 'Sundsvall': (17.2, 62.39)}, 'gtl': {'Visby': (18.4, 57.6)}, 'gyr': {'Gyor': (17.63, 47.68), 'Komarno': (18.12, 47.77), 'Nove Zamky': (18.16, 47.98)},
    'dlm': {'Knin': (16.2, 44.04)}, 'mnr': {'Mahon': (4.2, 39.92)},
}


def check(geo):
    """wrong cities, overlaps, and which lands share a border (to check LAND_EDGES in src/game/data.ts)"""
    bad = 0
    for k, cities in CITIES.items():
        for n, at in cities.items():
            spot = Point(at)
            where = [a for a, g in geo.items() if g.contains(spot)]
            if where != [k]:
                bad += 1
                print('WRONG', n, 'want', k, 'got', where, file=sys.stderr)
    print('wrong cities', bad, file=sys.stderr)
    ids, wide = list(geo), {k: g.buffer(0.03) for k, g in geo.items()}
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            if apart(wide[a], wide[b]):
                continue
            if wide[a].intersection(wide[b]).area > 0.002:
                print('TOUCH', a, b, file=sys.stderr)
            if (over := geo[a].buffer(0).intersection(geo[b].buffer(0)).area) > 0.08:
                print('OVERLAP', a, b, round(over, 2), file=sys.stderr)


def unions():
    """the unions of the game: {id: (provinces, optional provinces)}"""
    data = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'game', 'data.ts')).read()
    block = re.search(r'export const UNIONS\b.*?\n};', data, re.S).group()
    return {k: (re.findall(r"'(\w+)'", parts), re.findall(r"'(\w+)'", extra)) for k, parts, extra in re.findall(r"^  (\w+): \{.*?parts: \[(.*?)\](?:, extra: \[(.*?)\])?", block, re.M)}


def load_states(name='states.json'):
    return json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'game', name)))


if __name__ == '__main__':
    folder, src, dst = sys.argv[1:]
    old = {f['id']: f for f in json.load(open(src))['features']}
    geo = split({k: shape(f['geometry']) for k, f in old.items() if k != 'lakes' and ':' not in k}, folder)
    res = [{'type': 'Feature', 'id': k, 'properties': {}, 'geometry': mapping(g)} for k, g in geo.items()]
    # dumps, not dump: only the former uses the fast encoder
    text = json.dumps({'type': 'FeatureCollection', 'features': res + borders(geo, load_states(), ground(folder)) + [old['lakes']]})
    with open(dst, 'w') as out:
        out.write(text)
    check(geo)
