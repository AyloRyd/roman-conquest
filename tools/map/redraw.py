"""Province borders inside Russia, Ukraine, Scandinavia, Turkey and Mesopotamia follow today's regions: those keep to rivers, watersheds and the
old governorates, so they look natural. The outline of the whole area, its coasts and state borders stay as they are."""
import shapely
from shapely.geometry import MultiPolygon, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from lines import Rivers, bends, features, ragged, smooth

RU, UA, TR, IQ, SY, SE, FI, NO = 'Russia', 'Ukraine', 'Turkey', 'Iraq', 'Syria', 'Sweden', 'Finland', 'Norway'
# {province: {country: its regions}}; None is the whole country. Lands of one group share their area anew
RUSSIA = {
    'rus': {RU: ['Moskva', 'Moskovskaya']},
    'smo': {RU: ['Smolensk', 'Kaluga']},
    'std': {RU: ['Bryansk']},
    'krs': {RU: ['Orel', 'Kursk']},
    'tul': {RU: ['Tula', 'Lipetsk']},
    'tam': {RU: ['Tambov']},
    'vrn': {RU: ['Voronezh']},
    'ryz': {RU: ["Ryazan'"]},
    'yar': {RU: ["Yaroslavl'", 'Kostroma']},
    'vla': {RU: ['Vladimir', 'Ivanovo']},
    'tve': {RU: ["Tver'"]},
    # the capital is only the city inside today's limits
    'spb': {RU: ['City of St. Petersburg']},
    'ing': {RU: ['Leningrad']},
    'psk': {RU: ['Pskov']},
    'nvg': {RU: ['Novgorod']},
    'olo': {RU: ['Karelia']},
    'kol': {RU: ['Murmansk']},
    'arh': {RU: ["Arkhangel'sk", 'Nenets', 'Komi']},
    'vlg': {RU: ['Vologda']},
    'niz': {RU: ['Nizhegorod', 'Mordovia']},
    'vol': {RU: ['Tatarstan', 'Mariy-El', 'Chuvash']},
    'vya': {RU: ['Kirov', 'Udmurt']},
    'sim': {RU: ["Ul'yanovsk", 'Samara']},
    'srt': {RU: ['Saratov', 'Penza'], 'Kazakhstan': ['West Kazakhstan']},
    'ast': {RU: ["Astrakhan'", 'Kalmyk'], 'Kazakhstan': ['Atyrau', 'Mangghystau']},
    'don': {RU: ['Rostov']},
    'vgd': {RU: ['Volgograd']},
    'kub': {RU: ['Krasnodar', 'Adygey']},
    'stv': {RU: ["Stavropol'", 'Karachay-Cherkess']},
    'kab': {RU: ['Kabardin-Balkar', 'North Ossetia', 'Ingush', 'Chechnya']},
    'dag': {RU: ['Dagestan'], 'Azerbaijan': None},
    'gru': {'Georgia': None, 'Armenia': None},
    'ura': {RU: ["Perm'", 'Sverdlovsk']},
    'orb': {RU: ['Orenburg', 'Bashkortostan', 'Chelyabinsk'], 'Kazakhstan': ['Aqtöbe', 'Qostanay']},
    'sib': {RU: ['Yamal-Nenets', 'Khanty-Mansiy', "Tyumen'", 'Kurgan', 'Omsk', 'Tomsk', 'Novosibirsk', 'Krasnoyarsk', 'Altay', 'Gorno-Altay', 'Kemerovo', 'Khakass', 'Tuva', 'Irkutsk', 'Buryat',
                 'Chita', 'Sakha (Yakutia)', 'Amur', 'Khabarovsk', "Primor'ye", 'Yevrey', 'Maga Buryatdan', 'Chukchi Autonomous Okrug', 'Kamchatka', 'Sakhalin'],
            'Kazakhstan': ['North Kazakhstan', 'Aqmola', 'Pavlodar', 'East Kazakhstan']},
    'bgd': {RU: ['Belgorod']},
    # Ukraine by its oblasts, some of them in pairs. Only the Russian part: Austrian Galicia, Bukovina and Ottoman Bessarabia
    # keep the state borders of 1803, so pieces of today's Ternopil and Chernivtsi oblasts and Transnistria are Russian
    'ukr': {UA: ['Kiev', 'Kiev City']},
    'chk': {UA: ['Cherkasy']},
    'eli': {UA: ['Kirovohrad']},
    'vln': {UA: ['Volyn', 'Rivne']},
    'zhi': {UA: ['Zhytomyr']},
    'pod': {UA: ["Khmel'nyts'kyy", "Ternopil'"]},
    'vin': {UA: ['Vinnytsya']},
    'lev': {UA: ['Poltava']},
    'chg': {UA: ['Chernihiv']},
    'sum': {UA: ['Sumy']},
    'slo': {UA: ['Kharkiv']},
    'stb': {UA: ["Luhans'k", "Donets'k"]},
    'ekt': {UA: ["Dnipropetrovs'k"]},
    'zap': {UA: ['Zaporizhzhya']},
    'nik': {UA: ['Mykolayiv']},
    'hrs': {UA: ['Kherson']},
    'nov': {UA: ['Odessa'], 'Moldova': None},
    'kry': {RU: ['Crimea', 'Sevastopol'], UA: ['Crimea', 'Sevastopol']},
    'bel': {'Belarus': ['Minsk', 'City of Minsk']},
    'grd': {'Belarus': ['Grodno']},
    'pol': {'Belarus': ['Brest']},
    'vit': {'Belarus': ['Vitebsk']},
    'mog': {'Belarus': ['Mogilev', 'Gomel']},
    'lit': {'Lithuania': ['Vilniaus', 'Utenos', 'Panevezio', 'Kauno', 'Alytaus', 'Marijampoles']},
    'zmu': {'Lithuania': ['Telšiai', 'Šiauliai', 'Taurages', 'Klaipedos']},
}
# the Austrian side of the same border: Galicia, Bukovina and the land beyond the Tisza inside their borders of 1803
AUSTRIA = {
    'ega': {UA: ["L'viv"]},
    'ter': {UA: ["Ternopil'"]},
    'sta': {UA: ["Ivano-Frankivs'k"]},
    'buk': {UA: ['Chernivtsi']},
    'suc': {'Romania': ['Suceava']},
    'uzh': {UA: ['Transcarpathia']},
    'zat': {'Hungary': None, 'Romania': None},
    # the tail between Slovakia and Transcarpathia: joins svk below
    'tail': {'Slovakia': None},
}
NORTH = {
    'swe': {SE: ['Stockholm', 'Uppsala', 'Södermanland']},
    'sve': {SE: ['Värmland', 'Orebro', 'Västmanland', 'Dalarna']},
    'got': {SE: ['Västra Götaland', 'Halland']},
    'sma': {SE: ['Jönköping', 'Kronoberg', 'Kalmar', 'Östergötland', 'Gotland']},
    'skn': {SE: ['Skåne', 'Blekinge']},
    'jmt': {SE: ['Jämtland', 'Västernorrland', 'Gävleborg']},
    'nrl': {SE: ['Västerbotten']},
    'nbt': {SE: ['Norrbotten']},
    'fin': {FI: ['Finland Proper', 'Satakunta']},
    'hel': {FI: ['Uusimaa', 'Kymenlaakso']},
    'tav': {FI: ['Pirkanmaa', 'Tavastia Proper', 'Päijät-Häme']},
    'vas': {FI: ['Ostrobothnia', 'Southern Ostrobothnia', 'Central Ostrobothnia', 'Central Finland']},
    'sav': {FI: ['Northern Savonia', 'Southern Savonia', 'North Karelia', 'South Karelia']},
    'oul': {FI: ['Northern Ostrobothnia', 'Kainuu']},
    'lap': {FI: ['Lapland']},
}
NORWAY = {
    'tro': {NO: ['Nord-Trøndelag', 'Sør-Trøndelag', 'Møre og Romsdal']},
    'nno': {NO: ['Nordland', 'Troms', 'Finnmark']},
}
EAST = {
    'brs': {TR: ['Bursa', 'Bilecik', 'Balikesir', 'Çanakkale', 'Sakarya', 'Kocaeli', 'Yalova', 'Düzce', 'Bolu', 'Eskisehir', 'Kütahya']},
    'izm': {TR: ['Izmir', 'Manisa', 'Aydin', 'Mugla', 'Denizli', 'Usak', 'Afyonkarahisar', 'Isparta', 'Burdur', 'Antalya']},
    'ana': {TR: ['Ankara', 'Çankiri', 'Kastamonu', 'Karabük', 'Bartın', 'Zinguldak', 'Kinkkale', 'Kirsehir', 'Yozgat', 'Çorum', 'Sinop', 'Amasya']},
    'krm': {TR: ['Konya', 'Karaman', 'Aksaray', 'Nevsehir', 'Nigde', 'Kayseri', 'Mersin', 'Adana', 'Osmaniye']},
    'trb': {TR: ['Trabzon', 'Rize', 'Giresun', 'Ordu', 'Samsun', 'Tokat', 'Sivas', 'Gümüshane', 'Artvin']},
    'arm': {TR: ['Erzurum', 'Erzincan', 'Bayburt', 'Kars', 'Ardahan', 'Agri', 'Iğdir'], 'Armenia': None},
    'diy': {TR: ['Diyarbakir', 'Elazig', 'Malatya', 'Adiyaman', 'Gaziantep', 'Kilis', 'Sanliurfa', 'Mardin', 'Batman', 'Siirt', 'Sirnak', 'Bitlis', 'Van', 'Hakkari', 'Tunceli', 'Bingöl', 'Mus', 'K. Maras']},
    'syr': {TR: ['Hatay'], SY: ['Aleppo', 'Ar Raqqah', "As Suwayda'", 'Damascus', 'Dar`a', 'Hamah', 'Homs (Hims)', 'Idlib', 'Lattakia', 'Quneitra', 'Rif Dimashq', 'Tartus', 'UNDOF']},
    'mos': {IQ: ['Ninawa', 'Dihok', 'Arbil', 'As-Sulaymaniyah', "At-Ta'mim"], SY: ['Hasaka (Al Haksa)', 'Dayr Az Zawr']},
    'mes': {IQ: ['Baghdad', 'Diyala', 'Sala ad-Din', 'Al-Anbar', 'Babil', "Karbala'", 'Wasit']},
    'bsr': {IQ: ['Al-Basrah', 'Dhi-Qar', 'Maysan', 'Al-Muthannia', 'Al-Qādisiyyah', 'An-Najaf'], 'Kuwait': None},
    'has': {'Saudi Arabia': ['Ash Sharqiyah']},
}


def polygons(g):
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-6]


def apart(a, b, gap=0.0):
    """cheap test by the bounding boxes: the two are certainly further from each other than the gap"""
    ax0, ay0, ax1, ay1 = a.bounds
    bx0, by0, bx1, by1 = b.bounds
    return ax0 > bx1 + gap or bx0 > ax1 + gap or ay0 > by1 + gap or by0 > ay1 + gap


def neighbour(keep, p):
    """the piece [province, polygon] with the longest common border with p; the first one if nothing touches it"""
    near = p.buffer(0.002)
    return max(keep, key=lambda q: 0 if apart(q[1], near) else q[1].boundary.intersection(near).length, default=None)


def bent(p, edge):
    """long straight borders (deserts, tundra) bend a little; both neighbours get the same bends. The outer edge stays"""
    def ring(c):
        out = [c[0]]
        for a, b in zip(c, c[1:]):
            line = [a, b]
            if Point(a).distance(Point(b)) > 0.45 and edge.distance(Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) > 0.01:
                lo, hi = sorted((a, b))
                line = ragged([lo, hi], round(lo[0] * 1000) * 100003 + round(hi[1] * 1000), 3, 0.12)
                line = line if lo == a else line[::-1]
            out += line[1:]
        return out
    # specks left between the sources are filled
    return Polygon(ring(list(p.exterior.coords)), [ring(list(h.coords)) for h in p.interiors if Polygon(h).area > 0.02])


def share(geo, group, regions):
    """the area of the group's provinces, divided anew"""
    units = {k: unary_union([g for c, names in want.items() for (country, name), gs in regions.items()
                             if country == c and (names is None or name in names) for g in gs]) for k, want in group.items()}
    for k, want in group.items():
        for c, names in want.items():
            lost = [n for n in names or [] if (c, n) not in regions]
            assert not lost or c == UA, ('no such region', k, lost)
    parts = {k: [] for k in group}
    big = []
    grown = {}

    def around(k, reach):
        # the same outlines are needed for every piece of land: widen each only once
        if (k, reach) not in grown:
            grown[k, reach] = units[k].buffer(reach) if reach else units[k]
        return grown[k, reach]
    for k in group:
        # a province that is new here has no land yet
        for p in polygons(geo.get(k, Polygon())):
            if p.area < 0.25 or k == 'krm' and p.bounds[3] < 35.9:
                # islands and enclaves stay whole; they leave their province only for the new one they lie in
                fresh = [j for j in group if j not in geo and units[j].intersection(p).area > p.area / 2]
                # Petersburg is the city alone: the islands of the Finnish lakes belong to the land around it
                parts[fresh[0] if fresh else 'ing' if k == 'spb' else k].append(p)
            else:
                big.append(p)
    for whole in polygons(unary_union([p.buffer(0.004, join_style=2) for p in big])):
        rest, mine = whole, {k: [] for k in group}
        # what lies beyond these regions (old coasts, old state borders) goes to the nearest one
        for reach in (0, 0.03, 0.08, 0.2, 0.5, 1, 2, 5):
            for k, u in units.items():
                if rest.is_empty:
                    break
                # far away nothing is cut off, so the wide outline is not needed; the cut itself stays, it sets the order of the points
                near = u if apart(rest, u, reach) else around(k, reach)
                mine[k] += polygons(rest.intersection(near))
                rest = rest.difference(near)
        pieces = [[k, p] for k, ps in mine.items() for p in polygons(unary_union(ps))]
        # scraps join the neighbour with the longest common border
        pieces.sort(key=lambda q: -q[1].area)
        keep = []
        for k, p in pieces:
            main = max((q.area for j, q in keep if j == k), default=0)
            host = neighbour(keep, p)
            if host and (main > p.area or p.area < 0.1) and p.area < 0.6:
                host[1] = unary_union([host[1], p.buffer(0.0005, join_style=2)])
            else:
                keep.append([k, p])
        ids = [k for k in group if any(j == k for j, _ in keep)]
        cover, taken = [], None
        for k in ids:
            g = unary_union([p for j, p in keep if j == k])
            cover.append(g if taken is None else g.difference(taken))
            taken = g if taken is None else unary_union([taken, g])
        for k, g in zip(ids, shapely.coverage_simplify(cover, 0.07, simplify_boundary=False)):
            parts[k] += [bent(p, whole.boundary) for p in polygons(g) if p.area > 0.02]
    for k, ps in parts.items():
        assert ps, ('nothing left', k)
    return {k: MultiPolygon([orient(p, -1.0) for p in polygons(unary_union(ps))]) for k, ps in parts.items()}


def corners(geo, regions, folder):
    """places drawn by hand after the author of the game"""
    def move(old, area, new):
        piece = geo[old].intersection(area.buffer(0))
        geo[old] = geo[old].difference(area.buffer(0))
        geo[new] = unary_union([geo[new], piece.buffer(0.0008, join_style=2)])
        for k in (old, new):
            geo[k] = MultiPolygon([orient(p, -1.0) for p in polygons(geo[k])])

    # Lindau: a strip of Bavaria along Lake Constance reaches Switzerland and keeps Austria away from Baden and Swabia
    shore = smooth([(9.47, 47.4), (9.53, 47.47), (9.6, 47.5), (9.7, 47.515), (9.8, 47.54), (9.93, 47.53)])
    move('tir', Polygon([(9.0, 47.4), (9.0, 47.9), (9.43, 47.9), (9.43, 47.4)]), 'bad')
    move('tir', Polygon(shore + [(9.93, 47.8), (9.43, 47.8), (9.43, 47.4)]), 'aug')
    move('osw', Polygon(smooth([(9.38, 47.665), (9.48, 47.68), (9.56, 47.65), (9.66, 47.675), (9.75, 47.66), (9.86, 47.72), (9.95, 47.71)]) + [(9.95, 47.4), (9.38, 47.4)]), 'aug')
    # the city of Geneva was French in 1803, but the province is named after it; the lake goes with it
    move('dau', Polygon(smooth([(5.93, 46.13), (6.08, 46.12), (6.2, 46.15), (6.3, 46.25), (6.42, 46.32), (6.6, 46.35), (6.78, 46.33), (6.95, 46.28)]) + [(6.95, 46.6), (5.93, 46.6)]), 'gva')
    # the outer border of Switzerland by today's survey; Neuchatel and the Jura beyond Basel stay outside, as they were
    def hand(piece, ids):
        for reach in (0.005, 0.01, 0.02, 0.04, 0.08, 0.15, 0.3):
            for k in ids:
                if piece.is_empty:
                    return
                near = geo[k].intersection(piece.buffer(0.4).envelope).buffer(reach)
                geo[k] = unary_union([geo[k], piece.intersection(near).buffer(0.0008, join_style=2)])
                piece = piece.difference(near)
    swiss = ('swi', 'grb', 'gva', 'bsl', 'zur')
    outside = ('frc', 'als', 'bad', 'lyo', 'dau', 'pie', 'ita')
    survey = unary_union([g.buffer(0.001) for (c, name), gs in regions.items() if c == 'Switzerland' and name not in ('Neuchâtel', 'Jura') for g in gs]).buffer(-0.02).buffer(0.02).intersection(
        unary_union([geo[k] for k in swiss]).buffer(0.13))
    # neither Lake Geneva, drawn by hand, nor the Rhine at Lindau
    alps = Polygon([(5.8, 46.12), (5.8, 48.2), (9.33, 48.2), (9.33, 47.2), (10.7, 47.2), (10.7, 45.6), (6.95, 45.6), (6.95, 46.25), (6.5, 46.55), (6.15, 46.3)])
    old = unary_union([geo[k] for k in swiss])
    gain, loss = survey.difference(old).intersection(alps), old.difference(survey).intersection(alps)
    for k in outside + ('tir',):
        geo[k] = geo[k].difference(gain)
    for k in swiss:
        geo[k] = geo[k].difference(loss)
    hand(gain, swiss)
    hand(loss, outside + ('tir',))
    for k in swiss + outside + ('tir',):
        geo[k] = MultiPolygon([orient(p, -1.0) for p in polygons(geo[k]) if p.area > 0.0005])
    move('dau', Polygon([(6.55, 46.38), (6.6, 46.55), (6.95, 46.55), (6.86, 46.35)]), 'gva')
    # Swedish Pomerania with Ruegen lies across the sea from Scania
    geo['spo'] = Polygon()
    for k in ('skn', 'got'):
        move(k, Polygon([(12, 53.5), (14.3, 53.5), (14.3, 54.9), (12, 54.9)]), 'spo')
    # Westphalia sent a tail into Berlin, Limousin and Anjou sent theirs between Orleans and Poitou
    move('wes', Polygon([(12.9, 52.81), (13.5, 52.81), (13.5, 52.4), (12.9, 52.4)]), 'pru')
    move('wes', Polygon(smooth([(12.86, 52.945), (13.0, 52.985), (13.2, 52.965)]) + [(13.2, 52.76), (12.86, 52.76)]), 'brb')
    # the coast by Derbent
    coast = unary_union(regions[RU, 'Dagestan'])
    geo['dag'] = MultiPolygon([orient(p, -1.0) for p in polygons(unary_union([geo['dag'], coast.difference(unary_union([geo[k] for k in ('ast', 'stv', 'kab')]))]))])
    move('lim', Polygon([(0.2, 46.85), (0.2, 47.05), (0.66, 47.05), (0.66, 46.85)]), 'poi')
    move('loi', Polygon([(0.06, 46.9), (0.06, 47.06), (0.33, 47.03), (0.33, 46.9)]), 'orl')
    # the southern tip of Silesia is Austrian: the west of it Moravian, the east Galician
    edge = smooth([(18.2, 49.965), (18.2677, 49.9497), (18.4702, 49.8888), (18.707, 49.849), (18.8772, 49.8536), (19.0373, 49.8874), (19.154, 49.9583), (19.3, 50.08)], 2)
    middle = [(18.707, 49.849), (18.7138, 49.7247), (18.76, 49.64), (18.78, 49.5)]
    tip = Polygon(edge + [(19.4, 49.5), (18.2, 49.5)]).buffer(0)
    west = Polygon([(18.707, 50.1), *middle, (18.0, 49.5), (18.0, 50.1)])
    move('sil', tip.intersection(west), 'mor')
    move('sil', tip, 'apl')
    # Slovakia ends where Hungary, the land beyond the Tisza and Transcarpathia meet
    move('svk', Polygon([(21.7429, 48.4906), (21.86, 48.508), (21.975, 48.5094), (22.06, 48.485), (22.1442, 48.4508), (22.25, 48.44), (22.25, 48.1), (21.55, 48.1), (21.6, 48.34), (21.69, 48.46)]), 'zat')
    # Schaffhausen is a plain bulge: the Baden tongue under it and the thin cuts go to Zurich
    move('bad', Polygon([(8.455, 47.642), (8.442, 47.583), (8.5, 47.56), (8.65, 47.56), (8.65, 47.69), (8.5, 47.67)]), 'zur')
    healed = geo['zur'].buffer(0.012).buffer(-0.012).intersection(box(8.3, 47.5, 8.8, 47.85))
    geo['zur'] = unary_union([geo['zur'], healed.difference(unary_union([geo[k] for k in ('bsl', 'grb', 'swi')]))])
    geo['bad'] = geo['bad'].difference(geo['zur'])
    # New East Prussia against Russia, 1795-1807: down the Neman from Lithuania to Grodno, then between the Prussian districts of Sokolka,
    # Bialystok and Bielsk and the Russian ones of Grodno, Volkovysk, Pruzhany and Brest (Krynki, Jalowka, Lewkowo and Rogacze are Russian), to the Bug
    neman = Rivers(folder, box(22, 52, 26, 55)).stream((23.94, 54.02), (23.79, 53.7), 0.012)
    east = neman + bends([(23.78, 53.68), (23.74, 53.6), (23.72, 53.52), (23.78, 53.45), (23.79, 53.4), (23.75, 53.34), (23.71, 53.27), (23.72, 53.2), (23.76, 53.12), (23.75, 53.03), (23.68, 52.96),
                          (23.62, 52.88), (23.62, 52.8), (23.6, 52.73), (23.54, 52.66), (23.42, 52.59), (23.3, 52.55), (23.18, 52.54), (23.13, 52.47), (23.13, 52.38), (23.12, 52.2)], 193, 0.12)
    prussia, russia = (Polygon(east + [(x, 52.2), (x, east[0][1])]).buffer(0) for x in (22.6, 24.4))
    for k in ('grd', 'pol'):
        move(k, prussia, 'bia')
    move('bia', russia.intersection(box(22, 52.8, 25, 54.02)), 'grd')
    move('bia', russia, 'pol')
    # the last bit of Baden between Lake Constance and Lindau
    move('bad', Polygon([(9.41, 47.675), (9.329, 47.63), (9.3, 47.5), (9.46, 47.5), (9.46, 47.675)]), 'aug')
    geo['bad'] = MultiPolygon([orient(p, -1.0) for p in polygons(geo['bad']) if p.area > 0.001])
    for k in ('osw', 'aug'):
        move(k, Polygon([(9.402, 47.6705), (9.329, 47.63), (9.32, 47.675)]), 'bad')
    # the saw between Solothurn and Bern becomes a plain line
    move('bsl', Polygon([(7.36, 47.314), (7.354, 47.2), (7.28, 47.2), (7.28, 47.3)]), 'swi')
    move('swi', Polygon([(7.36, 47.314), (7.354, 47.2), (7.41, 47.2), (7.41, 47.31)]), 'bsl')
    # a speck of Tyrol north of Salzburg
    move('tir', box(12.6, 48.0, 12.8, 48.2), 'slz')
    # hair-thin hooks by Basel and Lindau; seams() hands them to the neighbours
    for k, spot in (('als', box(7.5, 47.5, 7.68, 47.65)), ('aug', box(9.3, 47.6, 9.45, 47.72))):
        thick = geo[k].buffer(-0.008, join_style=2).buffer(0.008, join_style=2)
        geo[k] = MultiPolygon([orient(p, -1.0) for p in polygons(geo[k].difference(geo[k].difference(thick).intersection(spot)))])
    nick = Polygon([(9.402, 47.6705), (9.329, 47.63), (9.34, 47.668)])
    geo['bad'] = MultiPolygon([orient(p, -1.0) for p in polygons(unary_union([geo['bad'], nick.difference(geo['osw'])]))])
    geo['aug'] = MultiPolygon([orient(p, -1.0) for p in polygons(geo['aug'].difference(nick))])


def redraw(geo, folder):
    regions = {}
    wanted = {c for group in (RUSSIA, AUSTRIA, NORTH, NORWAY, EAST) for want in group.values() for c in want} | {'Switzerland'}
    for f in features(folder, 'ne_10m_admin_1_states_provinces'):
        p = f['properties']
        if f['geometry'] and p['admin'] in wanted:
            regions.setdefault((p['admin'], p['name']), []).append(shape(f['geometry']).buffer(0))
    for group in (RUSSIA, AUSTRIA, NORTH, NORWAY, EAST):
        geo = {**geo, **share(geo, group, regions)}
    tail = geo.pop('tail').buffer(0.004, join_style=2)
    others = unary_union([g for k, g in geo.items() if k != 'svk' and not apart(g, tail, 0.1) and g.distance(tail) < 0.1])
    geo['svk'] = MultiPolygon([orient(Polygon(p.exterior), -1.0) for p in polygons(unary_union([geo['svk'], tail.difference(others)]))])
    corners(geo, regions, folder)
    return geo
