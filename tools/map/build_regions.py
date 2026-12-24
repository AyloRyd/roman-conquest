import json, os, sys
import split_austria
from malta import MALTA
import numpy as np
from shapely.geometry import shape, mapping, box, LineString, MultiLineString, Polygon, MultiPolygon, Point
from shapely.ops import linemerge, nearest_points, unary_union, transform
from shapely.geometry.polygon import orient

H = sys.argv[1]
def smooth(pts, n=3):
    """a hand-drawn line without its corners (Chaikin); the ends stay where they are"""
    for _ in range(n):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out += [(.75 * x0 + .25 * x1, .75 * y0 + .25 * y1), (.25 * x0 + .75 * x1, .25 * y0 + .75 * y1)]
        pts = out + [pts[-1]]
    return pts
# the whole world east to Chukotka: the Ottoman and Russian empires are kept whole, not cut at the map's edge
WIN = box(-80, -5, 200, 85)


def load(g):
    g = shape(g)
    parts = list(g.geoms) if hasattr(g, 'geoms') else [g]
    good = []
    for p in parts:
        b = p.bounds
        if b[2] - b[0] > 300:  # crosses antimeridian -> shift west part
            p = transform(lambda x, y, z=None: (np.where(np.asarray(x) < -100, np.asarray(x) + 360, x), y), p)
        if not p.is_valid:
            if not p.intersects(WIN) or (p.bounds[2] - p.bounds[0]) > 250:
                continue
            p = p.buffer(0)
        good.append(p)
    return unary_union(good).intersection(WIN) if good else Polygon()


hist = [(f['properties'].get('NAME'), f['properties'].get('SUBJECTO'), load(f['geometry']))
        for f in json.load(open(H + '/world_1800.geojson'))['features'] if f['geometry']]
hist = [(n, s, g) for n, s, g in hist if not g.is_empty]
cnt = {f['properties']['name']: load(f['geometry']) for f in json.load(open(H + '/countries50.geojson'))['features']}
land = unary_union([load(f['geometry']) for f in json.load(open(H + '/land50.geojson'))['features']])


def Hn(names, cond=None):
    return unary_union([g for n, s, g in hist if n in names and (cond is None or cond(n, s))])


def C(*names):
    for n in names:
        assert n in cnt, n
    return unary_union([cnt[n] for n in names])


def NN(x0, y0, x1, y1):
    return unary_union([g for n, s, g in hist if not n and box(x0, y0, x1, y1).contains(g.centroid)])


# --- Rhine: everything west of it (outside the Batavian & Helvetic republics) was French by 1800
RHINE = [(7.59, 47.56), (7.62, 47.9), (7.70, 48.3), (7.80, 48.58), (8.0, 48.8), (8.20, 48.97), (8.33, 49.05), (8.44, 49.32),
         (8.46, 49.49), (8.40, 49.63), (8.36, 49.85), (8.27, 50.0), (7.90, 49.97), (7.75, 50.1), (7.62, 50.35), (7.35, 50.55),
         (7.10, 50.74), (6.96, 50.94), (6.77, 51.23), (6.73, 51.43), (6.62, 51.66), (6.25, 51.84), (5.9, 51.85)]
WEST_OF_RHINE = Polygon(RHINE + [(4.5, 51.85), (4.5, 47.3), (7.59, 47.3)]).buffer(0)

RE = Hn(['Russian Empire'])
OE = Hn(['Ottoman Empire'])
# Russian Empire sub-regions (internal lines only; the empire's outer border is 1800's)
crimea = unary_union([p for p in getattr(cnt['Russia'], 'geoms', [cnt['Russia']])
                      if 32 < p.centroid.x < 37 and 44 < p.centroid.y < 46.5])
m_ukr = unary_union([C('Ukraine', 'Moldova'), crimea]).buffer(0.01)
m_bel = C('Belarus', 'Poland').buffer(0.01)
m_lit = C('Lithuania').buffer(0.01)
m_ost = C('Latvia', 'Estonia').buffer(0.01)
# Ottoman split at the straits (Dardanelles / Marmara / Bosporus), not at modern borders
AFRICA_SIDE = Polygon([(20, 33), (34.22, 31.32), (34.9, 29.49), (34.7, 28.0), (35.6, 26.0), (37.2, 22.5), (38.4, 19.5), (39.5, 15), (20, 15)])
EUROPE_SIDE = Polygon([(10, 50), (10, 30), (26.0, 30), (26.1, 39.6), (26.4, 40.25), (27.3, 40.6), (28.6, 40.95),
                       (29.05, 41.05), (29.15, 41.3), (29.6, 50)])

order = [
    ('fra', unary_union([Hn(['France', 'Austrian Netherlands', 'Luxembourg']),
                         Hn(['Kingdom of Sardinia'], lambda n, s: s == 'France'),
                         unary_union([g for n, s, g in hist if n not in ('Batavian Republic', 'Helvetic Republic')]).intersection(WEST_OF_RHINE)])),
    ('ned', Hn(['Batavian Republic'])),
    ('swi', Hn(['Helvetic Republic'])),
    ('spa', Hn(['Spain'])), ('por', Hn(['Portugal'])),
    ('gbr', Hn(['United Kingdom', 'Kingdom of Ireland']) | NN(-9, 53, 0, 63)),
    ('rhe', Hn(['Swabia', 'Bavaria', 'Baden', 'Württemberg', 'Saxony', 'Thuringia', 'Hohenzollern', 'Waldeck', 'Lippe-Detmold',
                'Brunswick', 'Anhalt', 'Lübeck', 'Oldenburg', 'Bremen', 'Cuxhaven', 'Hamburg', 'Schaumburg-Lippe',
                'Mecklenburg-Strelitz', 'Mecklenburg-Schwerin', 'Hanover'])),
    ('ita', Hn(['Lombardy', 'Venetia', 'Parma', 'Papal States', 'Tuscany', 'Modena', 'Lucca', 'Massa', 'Pontremoli', 'Fivizzano'])
     | Hn(['Kingdom of Sardinia'], lambda n, s: s != 'France')),
    ('nap', Hn(['Kingdom of the Two Sicilies'])),
    ('den', Hn(['Denmark-Norway', 'Holstein', 'Finnmark'])),
    ('swe', Hn(['Sweden']) | NN(18, 57, 20, 59)),
    ('pru', Hn(['Prussia'])),
    ('aut', Hn(['Austrian Empire']) | NN(14, 44, 16, 46)),
    ('ukr', RE.intersection(m_ukr)),
    ('ost', RE.intersection(m_ost)),
    ('lit', RE.intersection(m_lit)),
    ('bel', RE.intersection(m_bel)),
    ('rus', RE),  # remainder after the above are subtracted
    # Egypt as the 1800 data draws it (the Nile valley, not today's desert box); cut from the rest of the empire
    # along today's Sinai border (Rafah - Taba) and down the middle of the Red Sea
    # (south of 21.9N the empire's Red Sea ports belonged to Habesh, not Egypt; the coarse 1800 coast is widened to the sea)
    ('egy', (OE.intersection(AFRICA_SIDE) | OE.intersection(AFRICA_SIDE).buffer(0.25).intersection(box(25, 30.5, 34.3, 32))
             | C('Egypt').intersection(AFRICA_SIDE).intersection(box(32.2, 27.5, 35, 31.5))).intersection(box(20, 21.9, 37, 33))),
    ('bal', OE.intersection(EUROPE_SIDE).intersection(box(10, 34.5, 30, 50))),
    ('ott', OE.difference(EUROPE_SIDE.intersection(box(10, 34.5, 30, 50))) | NN(26, 35, 29, 37.5)),
]
REG = {}
taken = Polygon()
for k, g in order:
    g = g.buffer(0).difference(taken)
    REG[k] = g
    taken = taken.union(g)


# ---------- hand-corrected 1800 borders, following real rivers ----------
import heapq, random
from collections import defaultdict
def _rivers(B=box(3,43,33,57)):
    adj=defaultdict(list); ends=[]
    for fn in ('ne_10m_rivers_lake_centerlines','ne_10m_rivers_europe'):
        for f in json.load(open(H+'/'+fn+'.geojson'))['features']:
            if not f['geometry']: continue
            g=shape(f['geometry'])
            if not g.intersects(B): continue
            for l in getattr(g,'geoms',[g]):
                c=[(round(p[0],4),round(p[1],4)) for p in l.coords]
                for a,b in zip(c,c[1:]):
                    d=((a[0]-b[0])**2+(a[1]-b[1])**2)**.5
                    adj[a].append((b,d)); adj[b].append((a,d))
                ends+= [c[0],c[-1]]
    nodes=list(adj); arr=np.array(nodes)
    for e in set(ends):
        d=np.hypot(arr[:,0]-e[0],arr[:,1]-e[1])
        for i in np.where((d<.12)&(d>0))[0]:
            adj[e].append((nodes[i],d[i]*4)); adj[nodes[i]].append((e,d[i]*4))
    return adj,nodes,arr
ADJ_,NODES,ARR=_rivers()
def near(p):
    d=np.hypot(ARR[:,0]-p[0],ARR[:,1]-p[1]); i=int(d.argmin()); return NODES[i],float(d[i])
def river(*pts):
    out=[]
    for a,b in zip(pts,pts[1:]):
        (s0,da),(t0,db)=near(a),near(b)
        dist={s0:0}; prev={}; q=[(0,s0)]
        while q:
            d,u=heapq.heappop(q)
            if u==t0: break
            if d>dist[u]: continue
            for v,w in ADJ_[u]:
                if d+w<dist.get(v,1e9): dist[v]=d+w; prev[v]=u; heapq.heappush(q,(d+w,v))
        straight=((a[0]-b[0])**2+(a[1]-b[1])**2)**.5
        ok=t0 in dist
        print('river',a,b,'snap',round(da,2),round(db,2),'ratio',round(dist[t0]/straight,2) if ok else 'NO PATH',file=sys.stderr)
        path=[t0]
        while path[-1]!=s0: path.append(prev[path[-1]])
        out+=path[::-1]
    return out
def poly(*parts):
    c=[]
    for p in parts: c+=p
    return Polygon(c).buffer(0)
def assign(k,g):
    for j in REG:
        if j!=k: REG[j]=REG[j].difference(g)
    REG[k]=REG[k].union(g)

admin=[f for f in json.load(open(H+'/ne_10m_admin_1_states_provinces.geojson'))['features'] if f['properties']['admin']=='Netherlands']
NLp={f['properties']['name']:shape(f['geometry']).buffer(0) for f in admin}

# Prussia / Russia (1795): Memelland, then the Neman to Grodno, then south to Nemirow on the Bug
PR_RU=[(20.9,55.87),(21.05,55.87),(21.35,55.82),(21.37,55.70),(21.57,55.52),(21.68,55.38),(22.05,55.32),(22.10,55.22),(22.58,55.08)] \
  + river((22.77,55.07),(23.85,54.89)) + river((23.95,54.75),(23.80,53.72)) \
  + [(23.72,53.60),(23.80,53.40),(23.92,53.15),(23.88,52.93),(23.65,52.75),(23.45,52.50)]
BUG_N=river((23.20,52.29),(21.55,52.58))           # Bug, Nemirow -> Kamienczyk
VIST=[(21.35,52.32),(21.20,52.10)]+river((21.22,52.05),(21.28,51.86))
PILICA=river((21.28,51.86),(19.68,50.50))
PR_AT=BUG_N+VIST+PILICA+[(19.45,50.32),(19.22,50.05)]
PRZ=poly(PR_RU,PR_AT,[(18.95,50.10),(18.6,50.6),(18.3,52),(18.3,54.0),(20,54.4),(20.6,55.1),(20.9,55.5)])
# Austria / Russia: Bug up to Sokal, watershed, Zbruch, Dniester
AT_RU=river((23.20,52.29),(23.60,51.50),(24.03,50.80))+[(24.10,50.62),(24.45,50.55),(24.80,50.33),(25.18,50.15),(25.45,50.00),(25.85,49.88),(26.05,49.72),
  (26.17,49.53),(26.22,49.30),(26.18,49.05),(26.28,48.80),(26.38,48.56)]
# Bukovina (Austrian since 1775)
BUK=[(26.05,48.52),(26.12,48.35),(26.30,48.20),(26.45,47.98),(26.30,47.70),(26.22,47.50),(25.85,47.45),(25.60,47.25),(25.10,47.40)]
ATZ=poly(AT_RU,BUK,[(24.5,47.9),(23,49.0),(20.5,49.5),(19.3,49.8)],PR_AT[::-1])
# Ottoman / Russia: the Dniester (1792)
# (its bends smoothed: at this scale every meander looked like a torn edge)
# straight from the river named so: the search through all rivers used to cut the corner along the Raut
_dn=[c for f in json.load(open(H+'/ne_10m_rivers_lake_centerlines.geojson'))['features'] if f['properties'].get('name')=='Dniester' and shape(f['geometry']).bounds[0]<25
     for l in getattr(shape(f['geometry']),'geoms',[shape(f['geometry'])]) for c in l.coords if 26.6<c[0]<30.3]
DN=[(26.38,48.56)]+smooth(list(LineString(_dn).simplify(0.06).coords),2)+[(30.40,46.24),(30.50,46.08),(30.9,45.9)]
RU_S=poly(DN,[(31.2,46.6),(30.5,48.5),(28,49.6),(26.4,49.5),(26.22,49.30),(26.18,49.05),(26.28,48.80)])
OT_N=poly(DN,[(30.2,45.2),(28.8,45.4),(27.5,46.5),(26.45,47.98),(26.30,48.20),(26.12,48.35),(26.05,48.52)])
strays=REG['pru'].intersection(box(20.9,52,27,57)).difference(PRZ)
EASTSTRIP=poly(PR_RU,[(23.20,52.29)],AT_RU,[(27,49.5),(27,56.3),(21.0,56.3)])
assign('pru',PRZ)
assign('aut',ATZ.difference(PRZ))
rz=EASTSTRIP.difference(PRZ).difference(ATZ)
hole=rz.difference(unary_union([REG['ost'],REG['lit'],REG['bel'],REG['ukr'],REG['rus']]))
for k,m in (('ukr',m_ukr),('ost',m_ost),('lit',m_lit),('bel',m_bel)): assign(k,hole.intersection(m))
assign('ukr',RU_S.difference(ATZ))
assign('bal',OT_N.difference(ATZ))

# Batavian Republic: without Zeelandic Flanders, Maastricht, Venlo (ceded to France 1795)
ZF=Polygon([(3.2,51.1),(3.2,51.385),(3.55,51.425),(3.8,51.37),(4.0,51.40),(4.22,51.375),(4.35,51.36),(4.35,51.1)])
NL=unary_union([g for n,g in NLp.items() if n!='Limburg' and g.bounds[0]>0]).difference(ZF)
RH=river((8.45,49.30),(6.12,51.86))   # Rhine down to Schenkenschanz
WR=poly([(7.59,47.56),(7.62,47.9),(7.70,48.3),(7.80,48.58),(8.0,48.8),(8.20,48.97),(8.33,49.05)],RH,[(5.8,51.95),(3.0,51.95),(3.0,49.5),(6.8,47.9),(7.3,47.6)])
oldned=REG['ned']
assign('ned',NL.buffer(0.004))
assign('fra',WR.difference(NL.buffer(0.004)))
# whatever the crude data called Dutch beyond the real border goes to its real neighbour
assign('rhe',oldned.difference(NL.buffer(0.004)).difference(WR).intersection(box(6,51.8,8,54)))

# Prussian lands in the west as of 1800 (Mark, Cleves, Minden-Ravensberg, Lingen, East Frisia, Ansbach, Bayreuth); the rest was other German states
rhine_r=RH[::-1]
W=box(5.9,49.8,9.9,53.0).intersection(REG['pru'])
assign('rhe',W)
KLEVE=poly(river((6.12,51.86),(6.72,51.36)),[(6.85,51.42),(6.90,51.58),(6.75,51.75),(6.45,51.85),(6.35,51.92)])
MARK=Polygon([(7.05,51.42),(7.10,51.60),(7.45,51.68),(7.80,51.75),(8.15,51.66),(8.20,51.58),(7.85,51.48),(7.80,51.30),(7.85,51.08),(7.55,51.03),(7.40,51.22)])
MINDEN=Polygon([(8.05,52.12),(8.35,52.22),(8.45,52.45),(8.75,52.50),(9.02,52.42),(9.05,52.25),(8.80,52.12),(8.75,51.95),(8.50,51.88),(8.30,51.95)])
LINGEN=Polygon([(7.25,52.50),(7.30,52.62),(7.65,52.55),(7.95,52.32),(7.90,52.18),(7.65,52.20),(7.55,52.40)])
FRISIA=Polygon([(6.9,53.75),(7.95,53.80),(7.92,53.50),(7.75,53.38),(7.65,53.20),(7.40,53.15),(7.21,53.18),(7.20,53.24),(6.95,53.38)])
ANSBACH=Polygon([(10.05,49.25),(10.25,49.50),(10.55,49.62),(10.95,49.50),(11.10,49.30),(10.95,49.05),(10.60,48.98),(10.25,49.05)])
BAYREUTH=Polygon([(11.20,49.75),(11.30,50.10),(11.60,50.40),(12.10,50.32),(12.15,50.05),(11.90,49.90),(11.70,49.72)])
assign('pru',unary_union([KLEVE,MARK,MINDEN,LINGEN,FRISIA,ANSBACH,BAYREUTH]).difference(WR).difference(NL))
HALLE=Polygon([(11.35,51.55),(11.7,51.75),(12.05,51.60),(12.05,51.45),(11.85,51.42)])
COTTBUS=Polygon([(14.05,51.72),(14.15,51.88),(14.45,51.88),(14.50,51.68),(14.25,51.62)])
assign('pru',HALLE.union(COTTBUS))
# Swedish Pomerania
assign('swe',Polygon([(12.45,54.25),(12.7,54.0),(12.95,53.92),(13.45,53.90),(13.72,53.95),(13.80,54.10),(13.85,54.75),(13.0,54.75),(12.5,54.45)]))

# ---------- new lands split out of old ones ----------
ADM = {(f['properties']['admin'], f['properties']['name']): shape(f['geometry']).buffer(0)
       for f in json.load(open(H + '/ne_10m_admin_1_states_provinces.geojson'))['features']
       if f['properties']['admin'] in ('Germany', 'Ukraine', 'Romania', 'Turkey', 'Saudi Arabia', 'Poland', 'Lithuania')}
def A(country, *names):
    return unary_union([ADM[(country, n)] for n in names])
# Prussian Poland (South Prussia, New East Prussia, the Netze district): the core of the Duchy of Warsaw of 1807
PPL = Polygon([(16.4, 51.6), (15.8, 52.3), (16.0, 52.9), (16.7, 53.2), (17.6, 53.35), (18.3, 53.2), (19.0, 53.2), (19.7, 53.3),
               (20.4, 53.2), (21.0, 53.3), (21.7, 53.45), (22.1, 53.7), (22.5, 54.3), (22.6, 55.1), (26, 55.1), (26, 49),
               (18.9, 49.5), (18.75, 50.15), (18.55, 50.85), (18.1, 51.15), (17.55, 51.3), (16.9, 51.55)])
REG['ppl'] = REG['pru'].intersection(PPL)
REG['pru'] = REG['pru'].difference(PPL)
# ...but its border with Prussia follows today's voivodeships instead of the hand-drawn line: Warmia-Masuria and
# Pomerania are old East and West Prussia, Greater Poland is the Prussian province of Posen; the Duchy also had
# Kuyavia with Torun, Masovia, Podlachia, Lodz and Czestochowa, and beyond the Neman the Marijampole country
allpru = REG['pru'].union(REG['ppl'])
DUCHY = unary_union([A('Poland', 'Greater Poland', 'Kuyavian-Pomeranian', 'Masovian', 'Podlachian', 'Łódź'),
                     A('Poland', 'Silesian').intersection(box(18, 50.55, 20, 51.3)),
                     A('Lithuania', 'Marijampoles', 'Alytaus', 'Kauno', 'Vilniaus'), C('Belarus')]).buffer(0.01)
REG['ppl'] = allpru.intersection(DUCHY)
REG['pru'] = allpru.difference(DUCHY)
# Galicia with Bukovina: everything Austrian in today's Poland, the Galician oblasts of Ukraine and Suceava/Botosani
# (all from one admin source, so no slivers along the Carpathians)
GAL = unary_union([C('Poland').intersection(box(18.5, 49, 25, 55)),
                   A('Ukraine', "L'viv", "Ternopil'", "Ivano-Frankivs'k", 'Chernivtsi'), A('Romania', 'Suceava', 'Botosani')]).buffer(0.01)
REG['apl'] = REG['aut'].intersection(GAL)
REG['aut'] = REG['aut'].difference(GAL)
# the border of 1809-1815 splits it: West Galicia (to the Duchy of Warsaw) north of the Vistula and the San,
# the Zamosc district up to the Bug; Austria keeps Galicia proper
VIS = river((19.35, 50.0), (21.82, 50.68))
SAN = river((21.82, 50.68), (22.30, 50.45))
WGAL = poly([(18.5, 49.95)], VIS, SAN, [(22.55, 50.38), (22.9, 50.33), (23.3, 50.35), (23.6, 50.38), (23.95, 50.4), (24.1, 50.55),
                                     (24.15, 50.8), (24.6, 50.8), (24.6, 53.2), (18.5, 53.2)])
REG['apo'] = REG['apl'].intersection(WGAL)
REG['apl'] = REG['apl'].difference(WGAL)
# German states: Bavaria, Saxony, Hanover (with the North German coast and Mecklenburg); the rest stays "Germany"
# the 1800 data has only a sliver of Brunswick; this is the duchy's core around Brunswick and Wolfenbuttel
BRUNSWICK = Polygon([(10.25, 52.0), (10.25, 52.45), (10.8, 52.45), (10.95, 52.2), (10.8, 51.9), (10.4, 51.85)])
GER = {
    'bav': A('Germany', 'Bayern'),
    'sax': unary_union([A('Germany', 'Sachsen'), Hn(['Saxony'])]),
    # the Electorate: today's Lower Saxony without Oldenburg, Brunswick and Schaumburg-Lippe
    'han': A('Germany', 'Niedersachsen').difference(Hn(['Oldenburg', 'Brunswick', 'Schaumburg-Lippe'])).difference(BRUNSWICK),
}
for k, g in GER.items():
    REG[k] = REG['rhe'].intersection(g.buffer(0.01))
    REG['rhe'] = REG['rhe'].difference(REG[k])

# the Levant of the Egyptian campaign, by today's borders: Palestine (Gaza, Jaffa, Acre, Jerusalem) and Syria
REG['pal'] = REG['ott'].intersection(C('Israel', 'Palestine', 'Jordan').buffer(0.01))
# Syria: the coastal eyalets (Aleppo, Tripoli, Damascus) with Antioch (today's Hatay), not the desert to the Euphrates
SYR_EAST = [(38.0, 37.5), (38.1, 36.8), (38.3, 36.2), (38.6, 35.7), (38.7, 35.2), (38.5, 34.6), (38.0, 34.0), (37.6, 33.4), (37.2, 32.6), (36.9, 32.0)]
SYR_WEST = Polygon([(30, 37.5)] + SYR_EAST + [(30, 32)])
REG['syr'] = REG['ott'].difference(REG['pal']).intersection(
    unary_union([C('Syria', 'Lebanon'), A('Turkey', 'Hatay')]).buffer(0.01)).intersection(SYR_WEST)
# Hejaz with Mecca and Medina: today's Tabuk, Medina, Mecca and Al Bahah provinces
REG['hej'] = REG['ott'].difference(REG['pal']).intersection(
    unary_union([A('Saudi Arabia', 'Tabuk', 'Al Madinah', 'Makkah', 'Al Bahah'), box(34.5, 27.5, 37.5, 30.0)]).buffer(0.01))
REG['ott'] = REG['ott'].difference(REG['pal']).difference(REG['syr']).difference(REG['hej'])

out = {k: land.intersection(v) for k, v in REG.items()}
out['spa'] = out['spa'].union(land.intersection(box(1, 38.5, 4.6, 40.3)))  # Balearics
# the Pyrenees border has not moved since 1659: nothing French south of today's border
PYR = box(-2.5, 41.5, 3.6, 43.7)
pyr = land.intersection(PYR).intersection(unary_union([out['fra'], out['spa'], land.difference(unary_union(list(out.values())))]))
spa_side = pyr.intersection(C('Spain', 'Andorra').buffer(0.2)).difference(C('France'))
out['spa'] = out['spa'].difference(PYR).union(spa_side)
out['fra'] = out['fra'].difference(PYR).union(pyr.difference(spa_side))
# The desert edge from Palestine to the Gulf is one smooth line: Syria's and Mesopotamia's south, then the Ottoman
# coast strip of Kuwait and al-Hasa that belongs to Mesopotamia
DESERT = smooth([(36.95, 32.0), (37.35, 32.7), (37.85, 33.5), (38.45, 34.15), (39.3, 34.4), (40.2, 34.1), (41.2, 33.3), (42.65, 31.95), (44.0, 30.75),
                 (45.3, 29.95), (46.5, 29.2), (47.3, 28.4), (48.1, 27.2), (49.0, 25.9), (49.7, 24.6), (50.5, 23.9)])
desert = Polygon(DESERT + [(50.5, 20), (36.95, 20)]).buffer(0)
gulf_strip = Polygon(DESERT + [(51.2, 23.9), (51.2, 27), (49, 30.2), (47, 33), (40, 36), (36.95, 36)]).buffer(0)
free = land.difference(unary_union(list(out.values())))
fertile = unary_union([C('Iraq', 'Kuwait', 'Syria'), C('Saudi Arabia').intersection(box(46, 23.9, 51.2, 30))]).buffer(0.01)
levant = out['ott'].union(out['syr']).union(free.intersection(fertile).intersection(
    gulf_strip.union(C('Iraq', 'Syria', 'Kuwait')))).difference(desert)
# Syria: a smooth arc from the coast above Iskenderun round to the desert, down to today's border with Jordan and Israel
SYR_E = smooth([(36.1, 36.95), (36.4, 37.05), (37.0, 37.0), (37.6, 36.95), (38.1, 36.75), (38.45, 36.3), (38.62, 35.7), (38.62, 35.0), (38.45, 34.15), (38.3, 33.6)])
syr_area = Polygon(SYR_E + [(38.3, 31.8), (35.0, 31.8), (35.0, 34.5), (35.6, 36.0), (35.85, 36.6), (36.0, 36.85)]).buffer(0)
out['syr'] = levant.intersection(syr_area)
out['ott'] = levant.difference(syr_area)
for k in out:
    if k not in ('ott', 'syr'):
        out[k] = out[k].difference(out['ott']).difference(out['syr'])
# Russia's steppe frontier of 1800: the Ural river and the Orenburg and Siberian lines along the Tobol, Ishim and Irtysh
STEPPE = [(51.92, 47.1), (51.6, 48.0), (51.4, 49.0), (51.37, 50.3), (51.37, 51.2), (52.5, 51.5), (54.0, 51.6), (55.1, 51.77), (56.5, 51.6),
          (57.5, 51.0), (58.55, 51.2), (59.5, 52.0), (60.2, 53.0), (61.0, 53.5), (61.55, 54.1), (63.2, 54.3), (64.85, 54.46), (66.5, 54.8),
          (68.0, 54.7), (69.15, 54.87), (71.0, 55.0), (72.3, 54.9), (73.37, 54.98), (74.5, 54.0), (75.6, 53.2), (76.95, 52.3), (78.3, 51.5),
          (79.4, 50.9), (80.25, 50.4), (81.4, 50.1), (82.6, 49.95), (84.0, 49.5), (85.5, 49.2), (87.5, 49.1), (95, 49.1)]
steppe_s = Polygon([(50.0, 46.0)] + STEPPE + [(95, 30), (50.0, 30)]).buffer(0)
free = land.difference(unary_union(list(out.values())))
out['rus'] = out['rus'].difference(steppe_s).union(free.intersection(box(50, 44, 180, 80)).difference(steppe_s))
# the Channel Islands (Jersey, Guernsey, Alderney, Sark) are British
CHANNEL = land.intersection(box(-2.75, 49.1, -2.0, 49.8))
out['gbr'] = out['gbr'].union(CHANNEL)
out['fra'] = out['fra'].difference(CHANNEL)

# only small coastal slivers go to the nearest historical owner
allhist = unary_union([g for n, s, g in hist])
nongame = allhist.difference(unary_union(list(REG.values())))
claimed = unary_union(list(out.values()))
left = land.difference(claimed).intersection(box(-12, 12, 60, 72))  # down to the Red Sea coasts
added = 0
for p in getattr(left, 'geoms', [left]):
    if p.is_empty or p.area > 1.2:
        continue
    best = min(((v.distance(p), k) for k, v in REG.items()))
    if best[0] < 0.4 and best[0] <= nongame.distance(p):
        out[best[1]] = out[best[1]].union(p); added += 1
claimed = unary_union(list(out.values()))
rest = land.difference(claimed).intersection(box(-11, 35, 45, 71))
lakes = []
for p in getattr(rest, 'geoms', [rest]):
    if p.area > 0.3 and p.bounds[1] > 55 and p.bounds[0] > 10:
        lakes.append(orient(p.simplify(0.02), sign=-1.0))
    elif p.area > 0.3:
        print('UNCLAIMED', [round(c, 1) for c in p.bounds], round(p.area, 1), file=sys.stderr)
print('slivers', added, file=sys.stderr)
# no Ottoman lands in Africa but Egypt (the Red Sea ports of Habesh are dropped), and Egypt ends at 22N
out['ott'] = out['ott'].difference(AFRICA_SIDE)
out['hej'] = out['hej'].difference(AFRICA_SIDE)
out['egy'] = out['egy'].intersection(box(20, 21.9, 37, 33))

# ---------- provinces: the big states are split along today's borders and regions ----------
ADM2 = {}
for f in json.load(open(H + '/ne_10m_admin_1_states_provinces.geojson'))['features']:
    pp = f['properties']
    if pp['admin'] in ('Portugal', 'France', 'Spain', 'Italy', 'Romania', 'Germany', 'Czechia', 'Czech Republic'):
        g = shape(f['geometry']).buffer(0)
        if pp['admin'].startswith('Czech'):
            pp['admin'] = 'Czechia'
        ADM2.setdefault((pp['admin'], pp['name']), []).append(g)
        if pp.get('region'):
            ADM2.setdefault((pp['admin'], pp['region']), []).append(g)
UK = {}
for f in json.load(open(H + '/ne_10m_admin_1_states_provinces.geojson'))['features']:
    if f['properties']['admin'] == 'United Kingdom':
        UK.setdefault(f['properties']['geonunit'], []).append(shape(f['geometry']).buffer(0))
UK = {k: unary_union(v) for k, v in UK.items()}
def RG(country, *names):
    return unary_union([g for n in names for g in ADM2[(country, n)]]).buffer(0.02)
def take(k, g, *srcs):
    for src in srcs:
        piece = out[src].intersection(g)
        out[k] = out[k].union(piece) if k in out else piece
        out[src] = out[src].difference(piece)
# Britain: Scotland, Wales, Ireland; England keeps the id 'gbr' with the Channel Islands
take('irl', box(-11, 51, -5.3, 55.5).intersection(unary_union([C('Ireland'), UK['Northern Ireland']]).buffer(0.1)), 'gbr')
take('sco', UK['Scotland'].buffer(0.02), 'gbr')
take('wls', UK['Wales'].buffer(0.02), 'gbr')
# England in three by hand: the north down to the Mersey and the Humber, the Midlands with East Anglia, Wessex south of the Thames, and London between them
MERSEY = smooth([(-3.9, 53.42), (-3.05, 53.42), (-2.75, 53.35), (-2.35, 53.40), (-1.95, 53.50), (-1.68, 53.36), (-1.30, 53.42), (-0.95, 53.52), (-0.70, 53.69), (-0.3, 53.68), (0.1, 53.58), (0.6, 53.6)], 2)
THAMES = smooth([(-3.0, 51.45), (-2.62, 51.60), (-2.3, 51.66), (-1.95, 51.58), (-1.6, 51.66), (-1.25, 51.58), (-0.95, 51.62), (-0.6, 51.55), (-0.1, 51.52), (0.4, 51.47), (0.9, 51.5), (2.2, 51.5)], 2)
LONDON = Polygon(smooth([(-0.72, 51.40), (-0.80, 51.62), (-0.62, 51.82), (-0.25, 51.88), (0.15, 51.80), (0.50, 51.84), (0.85, 51.74), (1.3, 51.70), (1.3, 51.49), (0.55, 51.46),
                         (0.30, 51.30), (-0.05, 51.24), (-0.42, 51.27), (-0.72, 51.40)], 2)).buffer(0)
take('nen', Polygon(MERSEY + [(1, 56.5), (-5, 56.5), (-5, 53.42)]).buffer(0), 'gbr')
take('mid', Polygon(THAMES + [(2.2, 53.6)] + MERSEY[::-1] + [(-3.9, 51.45)]).buffer(0), 'gbr')
take('wsx', land.intersection(Polygon(THAMES + [(2.2, 49.5), (-7, 49.5), (-7, 51.45)]).buffer(0)), 'gbr')
take('gbr', LONDON.intersection(land), 'mid', 'wsx')
take('mid', box(-3, 51.5, 2.2, 53).difference(LONDON), 'gbr')
take('wsx', box(-7, 49.5, 2.2, 51.6).difference(LONDON), 'gbr')
# Ireland in three: Ulster, Munster with Connacht, and Leinster with Dublin
ULST = smooth([(-9.2, 54.52), (-8.55, 54.44), (-8.15, 54.44), (-7.9, 54.18), (-7.5, 54.10), (-7.15, 53.95), (-6.8, 53.93), (-6.5, 54.02), (-6.1, 53.96), (-5.2, 53.9)], 2)
SHANNON = smooth([(-7.9, 54.3), (-8.02, 53.95), (-7.9, 53.6), (-8.05, 53.3), (-7.85, 53.05), (-7.95, 52.8), (-7.6, 52.55), (-7.5, 52.35), (-7.15, 52.25), (-6.95, 52.1), (-6.95, 51.5)], 2)
take('uls', Polygon(ULST + [(-5.2, 56), (-9.2, 56)]).buffer(0), 'irl')
take('mun', Polygon(SHANNON + [(-11.5, 51), (-11.5, 54.6)]).buffer(0), 'irl')
# France: Belgium (with the Dutch bits ceded in 1795), the left bank of the Rhine, Alsace-Lorraine with Champagne, Burgundy
take('blg', C('Belgium', 'Luxembourg', 'Netherlands').buffer(0.02), 'fra')
take('rhl', C('Germany').buffer(0.02), 'fra')
take('als', RG('France', 'Grand Est'), 'fra')
take('bur', RG('France', 'Bourgogne-Franche-Comté'), 'fra')
# the Swiss lands France held in 1800 (the bishopric of Basel) go with Burgundy next to them;
# Geneva hangs on Savoy
take('bur', C('Switzerland').buffer(0.03).intersection(box(6, 46.7, 8, 48)), 'fra')
# the old data left a French island between Piedmont and Milan (Asti, Alessandria): it is Piedmont
take('pie', box(8.0, 44.4, 9.1, 45.4), 'fra')
take('nmd', RG('France', 'Normandie'), 'fra')
take('bre', RG('France', 'Bretagne'), 'fra')
# Guyenne with Gascony: Bordeaux down to the Pyrenees
take('gui', RG('France', 'Gironde', 'Dordogne', 'Lot-et-Garonne', 'Landes', 'Pyrénées-Atlantiques'), 'fra')
# Picardy with Flanders, the Loire (Anjou, Poitou), Languedoc, Provence with Corsica, Lyon with Auvergne, Dauphine and Savoy;
# 'orl' the Orleanais, Berry and the Limousin; 'fra' is Paris with the Ile-de-France
take('orl', RG('France', 'Centre-Val de Loire', 'Haute-Vienne', 'Corrèze', 'Creuse'), 'fra')
take('pic', RG('France', 'Hauts-de-France'), 'fra')
take('loi', RG('France', 'Pays de la Loire', 'Deux-Sèvres', 'Vienne', 'Charente', 'Charente-Maritime'), 'fra')
take('lan', RG('France', 'Occitanie'), 'fra')
take('prv', RG('France', "Provence-Alpes-Côte-d'Azur", 'Corse'), 'fra')
take('lyo', box(2, 44, 8, 46.9).difference(RG('France', 'Centre-Val de Loire', 'Nouvelle-Aquitaine')).difference(C('Italy')), 'fra')
# Italy: Piedmont with Liguria and Sardinia (occupied by France), Venice, Tuscany, the Papal States; Milan keeps the id 'ita'
take('pie', RG('Italy', 'Piemonte', "Valle d'Aosta", 'Liguria'), 'ita', 'fra')
# the island stayed with its king when France took the mainland
take('sar', box(7.8, 38.5, 10.2, 41.34), 'ita', 'fra', 'pie')
take('ven', RG('Italy', 'Veneto', 'Friuli-Venezia Giulia'), 'ita', 'aut')
take('flo', RG('Italy', 'Toscana'), 'ita')
take('rom', RG('Italy', 'Lazio', 'Umbria', 'Marche'), 'ita', 'nap')
# what the old data gave Austria's Italy south of the Romagna (the Adriatic coast down to Abruzzo) is Papal
take('rom', box(12.4, 41.4, 16.5, 43.85), 'ita')
# Austria: Bohemia, Illyria (Carniola, Croatia, Dalmatia), Hungary with Slovakia and Transylvania
take('boh', C('Czechia').buffer(0.02), 'aut')
take('ill', C('Slovenia', 'Croatia', 'Bosnia and Herz.', 'Montenegro').buffer(0.02), 'aut')
take('hun', C('Hungary', 'Slovakia', 'Romania', 'Serbia', 'Ukraine').buffer(0.02), 'aut')
# Bukovina (Chernivtsi and Suceava) apart from Galicia
take('buk', unary_union([A('Ukraine', 'Chernivtsi'), A('Romania', 'Suceava')]).buffer(0.01), 'apl')
# where Prussia, Prussian Poland, Austrian Poland and Galicia meet west of Krakow, by lines drawn by hand on the game map:
# Prussian Poland narrows to a tip at one point, with Silesia west of it and Austrian Poland east of it
KTIP = (19.28, 50.07)
K_W = smooth([(18.55, 50.72), (18.92, 50.61), (19.09, 50.45), (19.25, 50.28), KTIP])
K_E = smooth([(19.89, 51.3), (19.8, 50.88), (19.93, 50.6), (19.75, 50.36), (19.44, 50.12), KTIP])
K_S = smooth([(18.29, 49.88), (18.48, 49.7), (18.72, 49.63), (18.92, 49.74), (19.02, 49.9), KTIP])
K_G = smooth([KTIP, (19.44, 50.06), (19.73, 49.97), (20.1, 50.0), (20.47, 50.12)])
KZONE = {'pru': Polygon(K_W + K_S[::-1] + [(18.29, 50.72)]), 'ppl': Polygon(K_W + K_E[::-1] + [(18.7, 51.3), (18.7, 50.9)]),
         'apo': Polygon(K_E + K_G + [(20.47, 51.3)]), 'apl': Polygon(K_S + K_G + [(20.47, 49.7), (18.72, 49.45), (18.4, 49.62)])}
KSRC = ('pru', 'ppl', 'apo', 'apl', 'boh', 'aut', 'hun')
for k, g in KZONE.items():
    take(k, g.buffer(0), *[x for x in KSRC if x != k and not (k == 'apl' and x in ('boh', 'aut', 'hun'))])
    if k != 'apl':
        out[k] = out[k].union(land.intersection(g.buffer(0)))  # no seams inside the zone
# the Balkans by today's countries; Moldavia with Bessarabia, Dobruja with Bulgaria, Macedonia with Serbia
# a bit of Suceava county that the old data left Ottoman is Austrian Bukovina
take('buk', A('Romania', 'Suceava').buffer(0.03), 'bal')
# the Ottomans keep Eastern Thrace with Constantinople; Bulgaria reaches the Aegean east of the Strymon
take('ott', C('Turkey').buffer(0.02), 'bal')
take('gre', C('Greece').buffer(0.02).difference(Polygon(smooth([(22.95, 41.6), (22.97, 41.34), (23.44, 41.2), (23.8, 41.0), (24.07, 40.7)]) + [(24.5, 40.45), (26.8, 40.3), (26.8, 42.0)])), 'bal')
take('bos', C('Bosnia and Herz.').buffer(0.02), 'bal')
take('alb', C('Albania', 'Montenegro').buffer(0.02), 'bal')
take('ser', C('Serbia', 'Kosovo', 'Macedonia').buffer(0.02), 'bal')
# Romania by today's counties, so the Austrian border runs along the Carpathians, not along the old data's ragged line:
# Transylvania with the Banat is Hungarian (Austrian), Wallachia and Moldavia (with Botosani) are Ottoman vassals
MORAVIA = ['Jihomoravský', 'Zlínský', 'Olomoucký', 'Moravskoslezský']
TRANSYLVANIA = ['Satu Mare', 'Arad', 'Bihor', 'Timis', 'Caras-Severin', 'Maramures', 'Cluj', 'Bistrita-Nasaud', 'Salaj',
                'Hunedoara', 'Covasna', 'Brasov', 'Sibiu', 'Mures', 'Harghita', 'Alba']
WALLACHIA = ['Mehedinti', 'Dolj', 'Calarasi', 'Teleorman', 'Giurgiu', 'Olt', 'Dâmbovita', 'Ilfov', 'Arges', 'Gorj', 'Vâlcea',
             'Prahova', 'Buzau', 'Braila', 'Ialomita', 'Bucharest']
MOLDAVIA = ['Iasi', 'Neamt', 'Bacau', 'Vaslui', 'Vrancea', 'Galati', 'Botosani']
ro_land = land.intersection(C('Romania').buffer(0.05))
take('hun', ro_land.intersection(RG('Romania', *TRANSYLVANIA)), 'bal', 'aut', 'apl')
take('wal', ro_land.intersection(RG('Romania', *WALLACHIA)), 'bal', 'hun', 'aut')
take('mol', ro_land.intersection(RG('Romania', *MOLDAVIA)), 'bal', 'hun', 'apl', 'buk', 'aut')
take('mol', C('Moldova', 'Ukraine').buffer(0.02), 'bal')
out['bul'] = out.pop('bal')
# Moravia with Austrian Silesia apart from Bohemia, Ukrainian Galicia apart from the Polish one, Slovakia and Transylvania from Hungary
take('mor', RG('Czechia', *MORAVIA).union(box(17.2, 48.6, 19.0, 50.4)), 'boh')
take('ega', C('Ukraine').buffer(0.02), 'apl')
# Hungary's inner borders are drawn by hand in the spirit of 1800, not along today's states:
# Slovakia is the highlands down to the foothills (Komarno and Nove Zamky stay on the Hungarian plain);
SVK_S = smooth([(16.7, 48.02), (17.0, 48.03), (17.22, 48.05), (17.45, 48.18), (17.72, 48.17), (17.95, 48.26), (18.2, 48.20), (18.42, 48.08), (18.75, 48.15),
                (18.98, 48.09), (19.25, 48.21), (19.5, 48.15), (19.75, 48.27), (20.02, 48.23), (20.3, 48.42), (20.6, 48.44), (20.85, 48.57),
                (21.1, 48.50), (21.4, 48.56), (21.65, 48.44), (21.9, 48.57), (22.02, 48.78), (22.25, 48.92), (22.3, 49.3)], 2)
take('svk', Polygon(SVK_S + [(22.3, 49.8), (16.7, 49.8)]).buffer(0), 'hun')
# Transylvania ends at the Meses and Apuseni mountains: the Banat, Arad, Oradea and Maramures are Hungary;
TRA_W = smooth([(25.3, 47.60), (24.95, 47.56), (24.6, 47.60), (24.3, 47.47), (23.95, 47.52), (23.65, 47.38), (23.35, 47.36), (23.15, 47.18), (22.85, 47.02),
                (22.78, 46.80), (22.58, 46.68), (22.68, 46.48), (22.48, 46.30), (22.52, 46.10), (22.28, 45.97), (22.42, 45.78), (22.38, 45.58),
                (22.62, 45.45), (22.60, 45.28), (22.85, 45.05)], 2)
take('tra', Polygon(TRA_W + [(27.5, 44.9), (27.5, 47.7)]).buffer(0), 'hun')
# Illyria reaches the Drava and the Danube, with Syrmia; the land between the Mura and the Drava is Hungary.
ILL_N = smooth([(15.95, 46.85), (16.02, 46.66), (16.2, 46.55), (16.18, 46.42), (16.45, 46.33), (16.85, 46.31), (17.1, 46.17), (17.25, 46.02), (17.55, 45.92),
                (17.8, 45.80), (18.1, 45.80), (18.4, 45.74), (18.65, 45.62), (18.92, 45.58), (19.0, 45.38), (19.25, 45.26), (19.55, 45.28), (19.85, 45.22),
                (20.1, 45.17), (20.28, 45.02), (20.45, 44.88), (20.5, 44.6)], 2)
take('hun', Polygon(ILL_N + [(21, 44.6), (21, 47.5), (15.95, 47.5)]).buffer(0), 'ill')
take('ill', Polygon(ILL_N + [(16, 44.6)]).buffer(0), 'hun')
# Mesopotamia: Iraq, the Jazira east of Syria and the Gulf coast
take('mes', unary_union([C('Iraq', 'Kuwait', 'Syria').buffer(0.03), box(38.3, 23, 51.5, 34), box(44.5, 34, 51.5, 36.3)]), 'ott')
# Spain: Catalonia, the Crown of Aragon (Aragon, Valencia, the Balearics), Galicia with Asturias, Andalusia with Murcia
take('cat', RG('Spain', 'Cataluña'), 'spa')
# Portugal: Porto with the north, Alentejo with the Algarve, Lisbon with Estremadura keeps the rest
take('opo', RG('Portugal', 'Viana do Castelo', 'Braga', 'Porto', 'Vila Real', 'Bragança', 'Aveiro', 'Viseu', 'Guarda', 'Coimbra'), 'por')
take('ale', RG('Portugal', 'Portalegre', 'Évora', 'Beja', 'Faro'), 'por')
take('ale', box(-8.2, 36.8, -6.8, 38.3), 'por')  # a scrap of the coarser old border along the Guadiana
take('ara', RG('Spain', 'Aragón'), 'spa')
take('val', RG('Spain', 'Valenciana', 'Islas Baleares'), 'spa')
# Castile: the Old one with the Basque lands and Navarre, Extremadura, and the New one around Madrid
take('ocs', RG('Spain', 'Castilla y León', 'Cantabria', 'La Rioja', 'País Vasco', 'Foral de Navarra'), 'spa')
take('ext', RG('Spain', 'Extremadura'), 'spa')
# Anatolia by hand: the west with Constantinople, the middle with Angora and Trebizond, the east with Erzurum
ANA_W = smooth([(31.6, 43), (31.75, 41.2), (31.95, 40.7), (31.45, 40.3), (31.6, 39.8), (31.15, 39.3), (31.35, 38.8), (31.05, 38.4), (31.5, 37.9), (31.85, 37.4), (31.7, 37.0), (32.15, 36.5), (32.2, 35.6), (32.0, 34)], 2)
# from the coast by Georgia down to the gulf of Alexandretta, where Syria begins
ANA_E = smooth([(42.24, 41.76), (41.89, 41.31), (41.02, 40.68), (40.12, 40.27), (39.23, 40.05), (38.64, 39.69), (38.2, 39.22), (37.82, 38.21), (37.32, 37.66), (36.64, 37.15), (36.09, 36.88), (35.69, 36.67)], 2)
take('arm', Polygon(ANA_E + [(36.2, 34), (48, 34), (48, 44), (ANA_E[0][0], 44)]).buffer(0), 'ott')
take('ana', Polygon(ANA_W + [(36, 34), (45, 44), (31.6, 44)]).buffer(0), 'ott')
take('gal', RG('Spain', 'Galicia', 'Asturias'), 'spa')
take('and', RG('Spain', 'Andalucía', 'Murcia'), 'spa')
# Denmark-Norway and Sweden-Finland
take('ice', C('Iceland').buffer(0.05), 'den')
NORTH = box(4, 57.95, 33, 72)
# today's borders (Norway-Sweden is the treaty of 1751), so no Danish or Swedish scraps are left between them
FINLAND = unary_union([shape(f['geometry']).buffer(0) for f in json.load(open(H + '/ne_10m_admin_1_states_provinces.geojson'))['features']
                       if f['properties']['admin'] == 'Finland'])
# ...but the south-east with Vyborg, Lappeenranta and Savonlinna is Russian by the peace of Abo (1743): up the Kymi, past Puumala
ABO = smooth([(26.44, 59.9), (26.46, 60.42), (26.50, 60.55), (26.72, 60.72), (26.85, 60.85), (26.76, 60.97), (26.95, 61.07), (27.2, 61.13), (27.45, 61.25),
              (27.7, 61.31), (27.95, 61.42), (28.2, 61.53), (28.42, 61.68), (28.48, 61.85), (28.65, 61.97), (28.95, 62.03), (29.25, 61.97),
              (29.55, 62.01), (29.85, 61.93), (30.4, 61.8)], 2)
OLD_FINLAND = Polygon(ABO + [(31, 61), (31, 59.9)]).buffer(0)
fin_area = FINLAND.difference(OLD_FINLAND)
take('nor', land.intersection(NORTH).intersection(C('Norway')), 'den', 'swe', 'rus')
take('fin', land.intersection(fin_area), 'swe', 'den', 'rus', 'nor')
take('fin', box(21.4, 59.5, 26.4, 64.6), 'swe', 'den')
take('swe', C('Sweden').buffer(0.05).intersection(NORTH), 'den')
take('nor', NORTH.intersection(box(4, 57.95, 26, 72)), 'den')
# Bornholm is missing from the source borders and belongs to Denmark
out['den'] = out['den'].union(land.intersection(box(14.6, 54.9, 15.3, 55.4)))
# Malta is British since 1800
out['mlt'] = MALTA
# Tyrol and Salzburg: separate provinces of Austria
out['aut'], out['tir'], out['slz'], _ = split_austria.split(out['aut'])
take('rus', box(24.6, 59.9, 33, 72), 'swe', 'den')
# the lines inside Ukraine and White Russia follow the rivers; where there is none, a line is bent at random (the same every time)
def ragged(pts, seed, n=3, amp=0.16):
    rnd = random.Random(seed)
    for _ in range(n):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            d = rnd.uniform(-amp, amp)
            out += [((x0 + x1) / 2 - (y1 - y0) * d, (y0 + y1) / 2 + (x1 - x0) * d), (x1, y1)]
        pts = out
    return pts
ADJ_, NODES, ARR = _rivers(box(24, 43, 44, 58))
def stream(a, b):
    return list(LineString(river(a, b)).simplify(0.035).coords)
# Ukraine in four: New Russia with the Crimea (the Synyukha, Tyasmyn, Orel and Donets), the Sloboda around Kharkov (the Vorskla),
# the left bank of the Dnieper and the right one
STEPPE = ragged([(27.8, 47.85), (28.9, 47.95), (29.5, 48.12), (30.1, 47.98), (30.83, 48.08)], 1) + stream((30.85, 48.10), (30.95, 48.95)) \
    + ragged([(31.0, 49.0), (31.5, 48.78), (31.9, 48.86)], 2) + stream((31.95, 48.87), (32.75, 49.28)) + stream((32.95, 49.17), (34.30, 48.90)) \
    + stream((34.45, 48.85), (36.2, 49.38)) + ragged([(36.25, 49.36), (36.6, 49.1), (37.0, 49.22), (37.35, 49.12)], 3) + stream((37.4, 49.1), (39.9, 48.57)) + [(41, 48.5)]
SLOBODA = ragged([(34.3, 53), (34.1, 51.9), (34.45, 51.3), (34.25, 50.9), (34.75, 50.6), (34.9, 50.35)], 4) + stream((34.95, 50.25), (34.32, 48.92)) + [(34.2, 48.5)]
DNIEPER = ragged([(30.9, 53), (30.6, 52.2), (30.75, 51.7), (30.58, 51.25)], 5) + stream((30.52, 51.15), (33.4, 49.05)) + [(33.6, 48.6)]
take('nov', Polygon(STEPPE + [(41, 43), (27.8, 43)]).buffer(0), 'ukr')
take('slo', Polygon(SLOBODA + [(41, 48.5), (41, 53)]).buffer(0), 'ukr')
take('lev', Polygon(DNIEPER + [(36, 48.6), (36, 53)]).buffer(0), 'ukr')
# White Russia in two along the Berezina: Minsk and Grodno in the west, Vitebsk and Mogilev in the east
BEL_E = ragged([(28.0, 56.9), (28.3, 56.1), (28.6, 55.65), (28.35, 55.25), (28.3, 54.95)], 6) + stream((28.3, 54.85), (30.2, 52.62)) \
    + ragged([(30.22, 52.55), (30.0, 52.2), (30.35, 51.8), (30.2, 51.4), (30.4, 50.8)], 7)
take('vit', Polygon(BEL_E + [(34, 50.8), (34, 56.9)]).buffer(0), 'bel')
# Russia in six, roughly along the old governorates, with natural bends: the Don with the Caucasus, the Urals and beyond,
# Petersburg (Pskov, Novgorod, Olonets), the north (Archangel, Vologda), the Volga; Moscow keeps the middle
def bends(pts, seed, amp=0.17):
    return smooth(ragged(pts, seed, 3, amp), 1)
DON_N = bends([(36.8, 49.9), (39.0, 49.9), (39.8, 50.1), (40.4, 49.85), (41.0, 50.4), (41.8, 50.6), (42.3, 50.95), (42.9, 50.4), (43.6, 50.2), (43.4, 49.6), (44.0, 49.1),
               (43.7, 48.6), (44.5, 48.2), (44.4, 47.7), (45.4, 47.5), (45.7, 46.9), (46.6, 46.8), (46.5, 46.2), (47.3, 45.8), (47.6, 45.1), (49.5, 44.4)], 31)
URAL_W = bends([(60, 48), (52.6, 50.5), (52.2, 51.4), (51.8, 51.9), (52.3, 52.5), (53.2, 52.9), (53.3, 53.6), (52.6, 54.2), (52.4, 54.9), (53.2, 55.5), (53.9, 56.1),
                (53.8, 56.8), (53.0, 57.2), (52.2, 57.7), (52.0, 58.5), (52.2, 59.3), (53.0, 59.9), (54.6, 60.7), (56.4, 61.3), (57.4, 62.4), (59.2, 63.2), (59.4, 64.4),
                (60.8, 65.2), (62, 66.5), (65.5, 68.8), (67, 70), (67, 81)], 42, 0.14)
NORTH_S = bends([(26.0, 56.0), (28.2, 56.0), (29.5, 55.75), (30.8, 55.85), (31.8, 56.05), (32.4, 56.55), (32.0, 57.05), (32.6, 57.5), (33.5, 57.8), (34.3, 57.7), (34.9, 58.1),
                 (35.7, 58.35), (36.6, 58.2), (37.3, 58.5), (37.9, 58.8), (38.7, 58.5), (39.3, 58.95), (40.2, 58.7), (40.9, 59.0), (41.7, 58.6), (42.4, 59.1), (43.4, 59.3),
                 (44.2, 58.95), (45.0, 59.35), (45.8, 59.05), (46.6, 59.4), (47.5, 59.75), (48.6, 59.35), (49.6, 59.95), (50.6, 59.6), (51.6, 60.1), (55, 60.2)], 33)
VOLGA_W = bends([(42.3, 49.6), (42.5, 50.6), (43.0, 51.2), (42.7, 51.9), (42.9, 52.5), (43.5, 53.0), (43.3, 53.6), (42.5, 54.0), (42.4, 54.6), (42.9, 55.0), (42.6, 55.5),
                 (41.9, 55.9), (42.2, 56.4), (43.2, 56.7), (43.8, 57.2), (43.6, 57.6), (44.4, 57.9), (45.3, 58.1), (45.5, 58.6), (46.4, 59.0), (46.3, 60.5)], 44, 0.14)
ARH_W = bends([(28, 63.4), (30.2, 63.3), (31.2, 63.0), (32.3, 63.25), (33.2, 62.9), (34.2, 63.1), (34.9, 62.7), (35.9, 62.85), (36.6, 62.3), (37.7, 62.4), (38.3, 61.9), (39.3, 61.6),
               (39.0, 61.1), (38.1, 60.9), (38.5, 60.4), (37.7, 60.1), (38.1, 59.7), (38.9, 59.45), (38.6, 59.1), (39.0, 58.7), (38.9, 58.0)], 35)
take('don', Polygon(DON_N + [(49.5, 40), (36, 40), (36, 49.9)]).buffer(0), 'rus')
take('ura', Polygon(URAL_W + [(190, 81), (190, 40), (60, 40)]).buffer(0), 'rus')
take('spb', Polygon(NORTH_S + [(70, 60.2), (70, 82), (20, 82), (20, 59.75), (26, 59.75)]).buffer(0), 'rus')
take('ost', box(21, 57.5, 24.3, 59.4), 'rus', 'spb')  # the Moon Sound islands
take('arh', Polygon(ARH_W + [(70, 58.0), (70, 82), (20, 82), (20, 63.4)]).buffer(0), 'spb')
take('vol', Polygon(VOLGA_W + [(55, 60.5), (55, 43), (42.3, 43)]).buffer(0), 'rus')
# Germany: Mecklenburg, Thuringia, Baden, Wurttemberg, Franconia; the rest of the small states is Westphalia
# Baden and Wurttemberg: the border of 1810-1945 from Lake Constance to the Main, drawn between the towns of either side
# (checked against them below); Hohenzollern in the middle counts as Wurttemberg
BAD_WUR = [(9.42, 47.50), (9.41, 47.66), (9.37, 47.72), (9.41, 47.79), (9.36, 47.85), (9.40, 47.91), (9.33, 47.97), (9.24, 47.97), (9.20, 48.03),
           (9.08, 48.06), (8.99, 48.03), (8.97, 47.96), (8.89, 47.91), (8.79, 47.90), (8.72, 47.93), (8.66, 47.91), (8.62, 47.97), (8.56, 48.00),
           (8.55, 48.03), (8.49, 48.05), (8.49, 48.09), (8.44, 48.12), (8.40, 48.10), (8.34, 48.14), (8.30, 48.19), (8.31, 48.25), (8.37, 48.27),
           (8.38, 48.31), (8.33, 48.33), (8.32, 48.38), (8.25, 48.41), (8.22, 48.47), (8.24, 48.53), (8.20, 48.60), (8.27, 48.63), (8.36, 48.62),
           (8.42, 48.66), (8.46, 48.70), (8.43, 48.76), (8.48, 48.80), (8.50, 48.86), (8.57, 48.88), (8.64, 48.86), (8.70, 48.84), (8.77, 48.86),
           (8.79, 48.91), (8.74, 48.95), (8.75, 49.01), (8.79, 49.06), (8.86, 49.08), (8.94, 49.09), (9.01, 49.12), (9.01, 49.18), (9.06, 49.22),
           (9.09, 49.27), (9.17, 49.28), (9.22, 49.31), (9.31, 49.32), (9.37, 49.35), (9.44, 49.36), (9.50, 49.41), (9.56, 49.42), (9.62, 49.44),
           (9.70, 49.46), (9.70, 49.51), (9.74, 49.55), (9.81, 49.56), (9.86, 49.62), (9.95, 49.70)]
WURT = Polygon(BAD_WUR + [(10.9, 49.7), (10.9, 47.3), (9.42, 47.3)]).buffer(0)
# Franconia ends at the narrowest gap between the Prussian enclaves Ansbach and Bayreuth: the inner Bavarian border
# is the shortest line from one to the other
def enclave(pt):
    return min(getattr(out['pru'], 'geoms', [out['pru']]), key=lambda q: q.distance(Point(pt)))
ANSBACH, BAYREUTH = enclave((10.57, 49.3)), enclave((11.68, 50.08))
P1, P2 = nearest_points(ANSBACH, BAYREUTH)
print('Franconia gap', P1.coords[0], P2.coords[0], file=sys.stderr)
CA, CB = ANSBACH.centroid.coords[0], BAYREUTH.centroid.coords[0]
FRANK = Polygon([(8.9, 51), (8.9, CA[1]), CA, P1.coords[0], P2.coords[0], CB, (12.7, 50.2), (12.7, 51)])
take('mec', RG('Germany', 'Mecklenburg-Vorpommern'), 'rhe', 'han')
take('thu', RG('Germany', 'Thüringen'), 'rhe')
take('wur', RG('Germany', 'Baden-Württemberg').intersection(WURT), 'rhe')
take('bad', RG('Germany', 'Baden-Württemberg'), 'rhe')
take('bav', RG('Germany', 'Bayern'), 'rhe')
take('frk', FRANK, 'bav')
# Prussia in five by hand: Silesia, Pomerania, West Prussia with Danzig, East Prussia; Brandenburg keeps the rest
SIL_N = ragged([(14.55, 50.7), (14.6, 51.35), (14.8, 51.62), (15.0, 51.78), (15.12, 51.98), (15.5, 52.08), (15.9, 52.10), (17.0, 52.3)], 11, amp=0.12)
POM_S = ragged([(12.6, 53.70), (13.2, 53.70), (13.7, 53.52), (14.1, 53.42), (14.35, 53.18), (14.65, 53.03), (15.15, 53.05), (15.6, 53.15), (16.1, 53.32), (16.45, 53.5), (16.85, 53.6)], 12, amp=0.12)
POM_E = ragged([(16.85, 53.6), (16.95, 53.95), (17.35, 54.12), (17.55, 54.35), (17.95, 54.5), (18.0, 55.1)], 13, amp=0.12)
VISTULA = ragged([(19.7, 55.0), (19.62, 54.4), (19.72, 54.15), (19.5, 53.92), (19.35, 53.68), (19.62, 53.45), (19.8, 53.2), (19.75, 52.6)], 15, amp=0.12)
take('sil', Polygon(SIL_N + [(19.6, 52.3), (19.6, 49.3), (14.55, 49.3)]).buffer(0), 'pru')
take('epr', Polygon(VISTULA + [(24, 52.6), (24, 56.5), (19.7, 56.5)]).buffer(0), 'pru')
take('pom', Polygon(POM_S + POM_E[1:] + [(12.6, 55.1)]).buffer(0), 'pru')
take('wpr', box(16.85, 52.3, 20.5, 55.2), 'pru')
# Norway in three: Trondheim with the north, Bergen with the west coast; Christiania keeps the south-east
TRO_S = ragged([(3, 62.3), (6.0, 62.35), (7.2, 62.15), (8.2, 62.3), (9.2, 62.2), (10.3, 62.45), (11.2, 62.25), (12.5, 62.2), (33, 62.2)], 21, amp=0.1)
BER_E = ragged([(8.2, 62.6), (8.1, 61.9), (8.0, 61.4), (7.6, 60.9), (7.5, 60.4), (7.2, 59.8), (7.1, 59.2), (6.7, 58.8), (6.5, 58.3), (6.3, 57.5)], 22, amp=0.12)
take('tro', Polygon(TRO_S + [(33, 74), (3, 74)]).buffer(0), 'nor')
take('ber', Polygon(BER_E + [(3, 57.5), (3, 62.6)]).buffer(0), 'nor')
# Sweden in four: Norrland, Gotaland with Swedish Pomerania, Svealand; Stockholm keeps Uppland and Sodermanland
NRL_S = ragged([(10.5, 61.65), (12.6, 61.6), (13.6, 61.75), (14.6, 61.6), (15.4, 61.35), (15.8, 60.95), (16.2, 60.6), (16.8, 60.42), (17.4, 60.55), (18.6, 60.9)], 23, amp=0.12)
GOT_N = ragged([(10.5, 59.15), (11.9, 59.25), (12.6, 59.05), (13.2, 58.85), (14.0, 58.75), (14.6, 58.7), (15.2, 58.85), (16.0, 58.95), (16.5, 58.72), (17.0, 58.58), (17.8, 58.4), (20, 58.3)], 24, amp=0.12)
STO_W = ragged([(16.8, 60.6), (16.6, 60.1), (16.25, 59.75), (16.2, 59.35), (16.0, 58.9)], 25, amp=0.12)
take('nrl', Polygon(NRL_S + [(18.6, 62), (26, 65), (26, 70), (10.5, 70)]).buffer(0), 'swe')
take('got', Polygon(GOT_N + [(20, 53), (10.5, 53)]).buffer(0), 'swe')
take('sve', Polygon(STO_W + [(16.0, 58.0), (10.5, 58.0), (10.5, 62.5), (16.8, 62.5)]).buffer(0), 'swe')
# Finland in three: Ostrobothnia with Lapland, Savolax with Karelia; Abo keeps the south-west
OUL_S = ragged([(19.5, 61.95), (21.8, 62.1), (22.8, 62.35), (23.9, 62.7), (24.9, 63.2), (25.8, 63.6), (27.0, 63.75), (28.2, 63.6), (29.4, 63.55), (33, 63.6)], 26, amp=0.12)
SAV_W = ragged([(24.9, 63.5), (25.3, 62.8), (25.6, 62.3), (25.8, 61.7), (26.2, 61.2), (26.4, 60.8), (26.5, 60.3), (26.5, 59.3)], 27, amp=0.12)
take('oul', Polygon(OUL_S + [(33, 71), (19.5, 71)]).buffer(0), 'fin')
take('sav', Polygon(SAV_W + [(33, 59.3), (33, 64.5), (24.9, 64.5)]).buffer(0), 'fin')
# the Kingdom of Naples in four: Sicily, Apulia, Calabria; Naples keeps Campania and the Abruzzi
SICILY = unary_union([q for q in getattr(out['nap'], 'geoms', [out['nap']]) if q.centroid.y < 38.8 and q.centroid.x < 15.6])
APU_W = ragged([(15.0, 42.6), (15.05, 41.8), (15.1, 41.45), (15.4, 41.1), (15.8, 40.95), (16.2, 40.75), (16.55, 40.55), (16.8, 40.35), (17.0, 39.9)], 28, amp=0.12)
CAL_N = ragged([(15.0, 39.95), (15.75, 40.02), (16.0, 40.2), (16.3, 40.32), (16.6, 40.55), (17.2, 40.6)], 29, amp=0.12)
take('sic', SICILY.buffer(0.001), 'nap')
take('apu', Polygon(APU_W + [(19.5, 39.5), (19.5, 42.6)]).buffer(0), 'nap')
take('cal', Polygon(CAL_N + [(19, 40.6), (19, 37), (15.0, 37)]).buffer(0), 'nap')
out['wes'] = out.pop('rhe')
for k in list(out):
    if out[k].area < 0.01:
        print('EMPTY', k, out[k].area, file=sys.stderr)

res = []
final = {}
for k, g in out.items():
    g = g.buffer(0).buffer(-0.03, join_style=2).buffer(0.03, join_style=2).simplify(0.01, preserve_topology=True)
    final[k] = [g] if isinstance(g, Polygon) else [x for x in getattr(g, 'geoms', []) if isinstance(x, Polygon)]
# crumbs: bits of one land stuck in another where data sources disagree (Ottomans in Bessarabia, France in
# Catalonia, Austria beyond the Zbruch...). A small part that borders other lands goes to the neighbour it shares
# the longest border with. Real enclaves of 1800 (Ansbach, Bayreuth, Cottbus, Swedish Pomerania) are bigger and stay.
CRUMB = 0.06
FORCE = {'ott': [(29.50, 45.16)], 'den': [(9.38, 53.67)]}
# provinces that must be one piece on land: their enclaves go to the neighbour around them, whatever the size
ONEPIECE = {'pie', 'ita', 'ven', 'flo', 'rom', 'nap', 'bad', 'wur'}  # bigger crumbs: Danube delta, Danish land south of the Elbe
ISLAND = {'ott': [((40.04, 15.74), None)]}  # Dahlak off Africa
# the Moon Sound islands (Saaremaa, Hiiumaa, Muhu...) belong to the Ostsee province, not to Russia proper
MOONSUND = box(21.5, 57.7, 23.6, 59.2)
whole = {k: unary_union(ps) for k, ps in final.items()}
incoming = {k: [] for k in final}
moved = []
for k in list(final):
    polys = sorted(final[k], key=lambda q: -q.area)
    keep = [polys[0]]
    for q in polys[1:]:
        to = next((t for pt, t in ISLAND.get(k, []) if q.distance(Point(pt)) < 0.05), False)
        if to is False and k == 'rus' and MOONSUND.contains(q.representative_point()):
            to = 'ost'
        if to is False:
            near = [(q.boundary.intersection(whole[j].buffer(0.02)).length, j) for j in final if j != k]
            length, j = max(near)
            forced = any(q.distance(Point(pt)) < 0.05 for pt in FORCE.get(k, []))
            if length > 0 and sum(n for n, _ in near) >= 0.25 * q.boundary.length and (q.area < CRUMB or forced or k in ONEPIECE):
                to = j
        if to is False:
            keep.append(q)
            continue
        c = q.representative_point()
        moved.append(f'{k}->{to} {q.area:.3f} ({c.x:.2f},{c.y:.2f})')
        if to:
            incoming[to].append(q.buffer(0.015, join_style=2))
    final[k] = keep
kept = {k: unary_union(ps) for k, ps in final.items()}
for k in final:
    # a crumb, widened a little to close the seam, must not eat into the lands around it
    g = unary_union(final[k] + incoming[k]).difference(unary_union([kept[j] for j in final if j != k]).buffer(-0.001))
    final[k] = [x for x in getattr(g, 'geoms', [g]) if isinstance(x, Polygon)]
print('crumbs moved', len(moved), *moved, sep='\n  ', file=sys.stderr)
others = {k: unary_union([q for j, ps in final.items() if j != k for q in ps]) for k in final}
for k, polys in final.items():
    # tiny holes that no other land fills are gaps between data sources: close them
    def fill(p):
        keep = [h for h in p.interiors if Polygon(h).area > 0.03 or others[k].intersects(Polygon(h).buffer(-0.001))]
        return Polygon(p.exterior, keep)
    # zero-width slits left where a crumb was glued on
    g = unary_union(polys).buffer(0.015, join_style=2).buffer(-0.015, join_style=2)
    polys = [x for x in getattr(g, 'geoms', [g]) if isinstance(x, Polygon)]
    polys = [orient(fill(p), sign=-1.0) for p in polys if p.area > 0.002]
    b = MultiPolygon(polys).bounds
    print(k, len(polys), round(sum(p.area for p in polys), 1), [round(x) for x in b], 'holes', sum(len(p.interiors) for p in polys), file=sys.stderr)
    res.append({'type': 'Feature', 'id': k, 'properties': {}, 'geometry': mapping(MultiPolygon(polys))})
# states: one outline per state, drawn thicker than the province borders inside it
STATES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'game', 'states.json')))
ids = {f['id'] for f in res}
for st, info in STATES.items():
    missing = [x for x in info['parts'] if x not in ids]
    assert not missing, (st, missing)
for k in ids:
    assert sum(k in info['parts'] for info in STATES.values()) == 1, ('province in no state or in two', k)
geo = {f['id']: shape(f['geometry']) for f in res}
def lines(g):
    return [x for x in getattr(g, 'geoms', [g]) if x.geom_type == 'LineString' and x.length > 0]
for st, info in STATES.items():
    # close the seams between the provinces, so that a gap between two data sources is not drawn as a thick dot
    g = unary_union([geo[k].buffer(0.03, join_style=2) for k in info['parts']]).buffer(-0.03, join_style=2)
    alien = unary_union([geo[k] for k in geo if k not in info['parts']])
    polys = []
    for p in getattr(g, 'geoms', [g]):
        if isinstance(p, Polygon) and p.area > 0.002:
            holes = [h for h in p.interiors if Polygon(h).intersection(alien).area > 0.02 or Polygon(h).area > 0.3]
            polys.append(orient(Polygon(p.exterior, holes), sign=-1.0))
    res.append({'type': 'Feature', 'id': 'state:' + st, 'properties': {}, 'geometry': mapping(MultiPolygon(polys))})
    # the borders between its provinces, each drawn once
    inner = []
    for i, a in enumerate(info['parts']):
        for b in info['parts'][i + 1:]:
            near_b = geo[a].boundary.intersection(geo[b].buffer(0.04))
            if near_b.is_empty:
                continue
            merged = linemerge(lines(near_b)) if len(lines(near_b)) > 1 else near_b
            inner += [x for x in lines(merged) if x.length > 0.12]
    if inner:
        res.append({'type': 'Feature', 'id': 'inner:' + st, 'properties': {}, 'geometry': mapping(MultiLineString(inner))})
res.append({'type': 'Feature', 'id': 'lakes', 'properties': {}, 'geometry': mapping(MultiPolygon(lakes))})
json.dump({'type': 'FeatureCollection', 'features': res}, open(sys.argv[2], 'w'))

# sanity: who owns key cities
fin = {f['id']: shape(f['geometry']) for f in res if f['id'] != 'lakes' and not f['id'].startswith(('state:', 'inner:'))}
exp = {'fra':{'Paris':(2.35,48.86),'Versailles':(2.13,48.8),'Melun':(2.66,48.54)},'orl':{'Orleans':(1.9,47.9),'Bourges':(2.4,47.08),'Limoges':(1.26,45.83)},'pic':{'Lille':(3.06,50.63),'Amiens':(2.3,49.89)},'loi':{'Nantes':(-1.5,47.25),'Poitiers':(0.34,46.58),'Angers':(-0.55,47.47)},
 'lan':{'Toulouse':(1.44,43.6),'Montpellier':(3.85,43.65)},'prv':{'Aix':(5.45,43.53),'Nice':(7.22,43.75),'Corte':(9.15,42.31)},'lyo':{'Lyon':(4.83,45.76),'Clermont':(3.08,45.78),'Grenoble':(5.72,45.19),'Chambery':(5.92,45.57)},
 'blg':{'Antwerp':(4.4,51.2),'Brussels':(4.35,50.85),'Maastricht':(5.69,50.85),'Venlo':(6.15,51.37),'Roermond':(6,51.19),'Terneuzen':(3.83,51.29),'Luxembourg':(6.13,49.61)},
 'rhl':{'Köln':(6.9,50.94),'Mainz':(8.2,49.95),'Aachen':(6.08,50.78),'Kleve':(6.13,51.77),'Trier':(6.64,49.75)},
 'nmd':{'Rouen':(1.1,49.44),'Caen':(-0.36,49.18)},'bre':{'Rennes':(-1.68,48.11),'Brest':(-4.4,48.4)},'gui':{'Bordeaux':(-0.58,44.84),'Pau':(-0.37,43.3)},
 'als':{'Strasbourg':(7.70,48.58),'Nancy':(6.18,48.69),'Reims':(4.03,49.26)},'bur':{'Delemont':(7.34,47.36),'Dijon':(5.04,47.32),'Besancon':(6.02,47.24)},
 'pie':{'Turin':(7.69,45.07),'Genoa':(8.93,44.41)},'sar':{'Cagliari':(9.11,39.28),'Sassari':(8.56,40.7)},'ita':{'Milan':(9.19,45.46),'Bologna':(11.34,44.49)},
 'ven':{'Padua':(11.88,45.41),'Verona':(10.99,45.44)},'flo':{'Florence':(11.25,43.77)},'rom':{'Rome':(12.5,41.9),'Ancona':(13.5,43.6)},
 'ned':{'Breda':(4.78,51.59),'Eindhoven':(5.47,51.44),'Nijmegen':(5.86,51.84),'Middelburg':(3.61,51.5),'Groningen':(6.56,53.2),'Amsterdam':(4.88,52.35)},
 'ppl':{'Warsaw':(20.98,52.23),'Bialystok':(23.16,53.13),'Suwalki':(22.93,54.1),'Marijampole':(23.35,54.56),'Czestochowa':(19.12,50.8),'Poznan':(16.93,52.41),'Kalisz':(18.09,51.76),'Bydgoszcz':(18.0,53.12),'Torun':(18.6,53.01),'Plock':(19.7,52.55)},
 'epr':{'Memel':(21.17,55.7),'Konigsberg':(20.5,54.7),'Allenstein':(20.48,53.78)},'sil':{'Breslau':(17.03,51.11),'Glogau':(16.08,51.66)},'wpr':{'Danzig':(18.62,54.3),'Marienwerder':(18.93,53.74)},'pom':{'Stettin':(14.62,53.45),'Koslin':(16.18,54.15)},
 'pru':{'Frankfurt':(14.5,52.35),'Magdeburg':(11.7,52.1),'Berlin':(13.4,52.52),'Dortmund':(7.46,51.51),'Emden':(7.25,53.38),'Bielefeld':(8.53,52.02),'Ansbach':(10.57,49.3),'Wesel':(6.65,51.67)},
 'apo':{'Krakow':(19.94,50.065),'Lublin':(22.57,51.25),'Siedlce':(22.27,52.17),'Radom':(21.15,51.4),'Kielce':(20.63,50.87),'Zamosc':(23.25,50.72),'Sandomierz':(21.75,50.68)},
 'ega':{'Ternopil':(25.6,49.55),'Lviv':(24.03,49.84),'Stanislau':(24.71,48.92)},'mor':{'Brno':(16.61,49.2),'Olomouc':(17.25,49.6),'Opava':(17.9,49.9)},'svk':{'Bratislava':(17.11,48.2),'Kosice':(21.26,48.72)},
 'por':{'Lisbon':(-9.13,38.78),'Santarem':(-8.68,39.24),'Setubal':(-8.85,38.55)},'opo':{'Porto':(-8.55,41.17),'Braga':(-8.42,41.55),'Coimbra':(-8.42,40.2)},'ale':{'Evora':(-7.9,38.57),'Beja':(-7.86,38.0),'Faro':(-7.95,37.1)},
 'tra':{'Cluj':(23.6,46.77),'Deva':(22.9,45.88),'Sibiu':(24.15,45.8)},'apl':{'Tarnow':(20.99,50.01),'Rzeszow':(22.0,50.04),'Przemysl':(22.77,49.78),'Bochnia':(20.43,49.93)},
 'buk':{'Chernivtsi':(25.94,48.29),'Suceava':(26.2,47.65)},
 'aut':{'Vienna':(16.37,48.21),'Linz':(14.29,48.31),'Klagenfurt':(14.31,46.72)},'tir':{'Innsbruck':(11.4,47.26),'Trento':(11.12,46.07),'Lienz':(12.75,46.83)},'slz':{'Salzburg':(13.05,47.75),'Zell':(12.8,47.32)},'boh':{'Prague':(14.42,50.08)},
 'hun':{'Budapest':(19.04,47.5),'Komarno':(18.12,47.8),'Oradea':(21.93,47.06),'Arad':(21.32,46.18),'Timisoara':(21.23,45.75),'Baia Mare':(23.57,47.66),'Novi Sad':(19.8,45.35),'Uzhhorod':(22.35,48.6),'Debrecen':(21.63,47.53)},'ill':{'Osijek':(18.69,45.54),'Varazdin':(16.34,46.29),'Ljubljana':(14.5,46.05),'Zagreb':(15.98,45.81)},
 'bel':{'Grodno':(23.86,53.68),'Brest':(23.75,52.1),'Minsk':(27.56,53.9)},'lit':{'Vilnius':(25.28,54.69),'Kaunas':(23.95,54.92),'Taurage':(22.29,55.25)},
 'ukr':{'Kamianets':(26.6,48.68),'Kyiv':(30.45,50.45),'Mohyliv':(27.85,48.52),'Lutsk':(25.33,50.75)},'nov':{'Odessa':(30.70,46.55),'Tiraspol':(29.64,46.86),'Simferopol':(34.1,44.95),'Ekaterinoslav':(35.0,48.4)},'lev':{'Poltava':(34.5,49.6),'Chernigov':(31.3,51.5)},'slo':{'Kharkov':(36.23,50.0)},'vit':{'Vitebsk':(30.2,55.19),'Mogilev':(30.33,53.9)},
 'mol':{'Soroca':(28.2,48.1),'Rezina':(28.88,47.72),'Balti':(27.92,47.76),'Khotyn':(26.48,48.48),'Chisinau':(28.86,47.0),'Akkerman':(30.33,46.18),'Izmail':(28.84,45.37),'Iasi':(27.6,47.16)},'wal':{'Bucharest':(26.1,44.43),'Craiova':(23.8,44.32)},
 'gre':{'Athens':(23.73,37.98),'Heraklion':(25.13,35.34),'Thessaloniki':(22.94,40.64)},'bul':{'Xanthi':(24.88,41.14),'Sofia':(23.32,42.7),'Varna':(27.91,43.21)},
 'ser':{'Skopje':(21.43,42.0),'Belgrade':(20.46,44.82),'Nis':(21.9,43.32)},'bos':{'Sarajevo':(18.41,43.86)},'alb':{'Tirana':(19.82,41.33)},
 'wes':{'Oldenburg':(8.21,53.14),'Braunschweig':(10.52,52.27),'Munster':(7.62,51.96),'Dusseldorf':(6.88,51.23),'Arnsberg':(8.06,51.4),'Frankfurt':(8.68,50.12),'Kassel':(9.5,51.32)},
 'mec':{'Schwerin':(11.41,53.63),'Rostock':(12.1,54.09)},'thu':{'Erfurt':(11.03,50.98)},'wur':{'Stuttgart':(9.18,48.78),'Ravensburg':(9.61,47.78),'Sigmaringen':(9.22,48.09),'Tuttlingen':(8.82,47.98),'Rottweil':(8.63,48.17),'Freudenstadt':(8.41,48.46),
  'Wildbad':(8.55,48.75),'Maulbronn':(8.81,49.0),'Heilbronn':(9.22,49.14),'Mergentheim':(9.77,49.49),'Ulm':(9.95,48.42)},
 'bad':{'Karlsruhe':(8.4,49.01),'Freiburg':(7.85,47.99),'Uberlingen':(9.17,47.8),'Pfullendorf':(9.25,47.92),'Donaueschingen':(8.5,47.95),'Villingen':(8.46,48.06),'Triberg':(8.23,48.13),
  'Offenburg':(7.94,48.47),'Pforzheim':(8.70,48.89),'Bretten':(8.7,49.04),'Sinsheim':(8.88,49.25),'Heidelberg':(8.69,49.4),'Mosbach':(9.15,49.35),'Tauberbischofsheim':(9.66,49.62)},
 'han':{'Hannover':(9.73,52.37),'Luneburg':(10.41,53.25),'Gottingen':(9.93,51.53),'Celle':(10.08,52.62)},'bav':{'Munich':(11.57,48.14),'Regensburg':(12.1,49.02)},'frk':{'Bamberg':(10.89,49.89),'Wurzburg':(9.93,49.79)},
 'sax':{'Dresden':(13.74,51.05),'Leipzig':(12.37,51.34)},
 'gbr':{'London':(-0.12,51.6)},'wsx':{'Exeter':(-3.53,50.75),'Winchester':(-1.31,51.06),'Dover':(1.25,51.15)},'mid':{'Birmingham':(-1.9,52.48),'Oxford':(-1.26,51.78),'Norwich':(1.29,52.63)},'nen':{'York':(-1.08,53.96),'Manchester':(-2.24,53.55),'Durham':(-1.6,54.78)},
 'uls':{'Omagh':(-7.3,54.6),'Belfast':(-6.05,54.55)},'mun':{'Cork':(-8.6,52.0),'Galway':(-8.8,53.35)},
 'ocs':{'Burgos':(-3.7,42.34),'Valladolid':(-4.72,41.65),'Bilbao':(-2.93,43.26),'Pamplona':(-1.64,42.82)},'ext':{'Badajoz':(-6.8,38.88),'Caceres':(-6.37,39.47)},'val':{'Valencia':(-0.5,39.5),'Palma':(2.65,39.57)},
 'ana':{'Ankara':(32.85,39.93),'Adana':(35.2,37.05),'Sivas':(37.02,39.75),'Trabzon':(39.7,40.9)},'arm':{'Erzurum':(41.27,39.9),'Diyarbakir':(40.2,37.92),'Antep':(37.38,37.07)},'wls':{'Builth':(-3.4,52.15)},'sco':{'Stirling':(-3.94,56.12),'Inverness':(-4.3,57.4)},'irl':{'Dublin':(-6.35,53.33),'Kilkenny':(-7.25,52.65)},
 'egy':{'Cairo':(31.24,30.04),'Alexandria':(29.92,31.2),'Aswan':(32.9,24.09),'ElArish':(33.8,31.1),'StCatherine':(33.97,28.56)},
 'ott':{'Istanbul':(28.9,41.1),'Edirne':(26.7,41.6),'Istanbul-Asia':(29.15,40.98),'Smyrna':(27.25,38.4)},'mes':{'Baghdad':(44.4,33.3),'Mosul':(43.13,36.34),'Deir ez-Zor':(40.14,35.33),'Basra':(47.78,30.51),'Kuwait':(47.8,29.3),'Hofuf':(49.6,25.4)},
 'hej':{'Mecca':(39.83,21.42),'Medina':(39.61,24.47),'Jeddah':(39.25,21.55),'Tabuk':(36.57,28.38)},
 'pal':{'Gaza':(34.45,31.5),'Jaffa':(34.76,32.05),'Acre':(35.08,32.93),'Jerusalem':(35.22,31.77),'Amman':(35.93,31.95)},
 'syr':{'Daraa':(36.2,32.7),'Damascus':(36.3,33.5),'Aleppo':(37.16,36.2),'Beirut':(35.53,33.87),'Homs':(36.72,34.73),'Antakya':(36.16,36.2),'Iskenderun':(36.2,36.58)},
 'spa':{'Madrid':(-3.7,40.42),'Toledo':(-4.02,39.87)},'cat':{'Barcelona':(2.17,41.39)},'ara':{'Zaragoza':(-0.88,41.65)},
 'gal':{'Santiago':(-8.54,42.88),'Oviedo':(-5.85,43.36)},'and':{'Seville':(-5.98,37.39),'Cordoba':(-4.78,37.88),'Murcia':(-1.13,37.99)},
 'nap':{'Naples':(14.3,40.95),'Chieti':(14.1,42.3),'Potenza':(15.8,40.64)},'apu':{'Bari':(16.8,41.05),'Lecce':(18.17,40.35),'Foggia':(15.55,41.46)},'cal':{'Cosenza':(16.25,39.3),'Reggio':(15.75,38.1)},'sic':{'Palermo':(13.35,38.03),'Catania':(15.0,37.5)},
 'den':{'Roskilde':(12.08,55.64),'Kiel':(10.13,54.32)},'nor':{'Oslo':(10.75,59.91),'Kristiansand':(8.0,58.2)},'ber':{'Bergen':(5.32,60.39),'Stavanger':(5.75,58.9)},'tro':{'Trondheim':(10.4,63.35),'Bardu':(18.6,68.8)},'ice':{'Iceland':(-19.0,64.8)},
 'swe':{'Uppsala':(17.64,59.86),'Sodertalje':(17.6,59.2),'Nykoping':(17.0,58.78)},'got':{'Stralsund':(13.05,54.28),'Gothenburg':(12.05,57.72),'Norrkoping':(16.1,58.58),'Lund':(13.2,55.7),'Visby':(18.4,57.6)},
 'sve':{'Karlstad':(13.5,59.45),'Falun':(15.63,60.6),'Orebro':(15.2,59.27)},'nrl':{'Umea':(20.2,63.85),'Gavle':(17.05,60.68),'Ostersund':(14.6,63.2)},'sav':{'Mikkeli':(27.27,61.69),'Joensuu':(29.76,62.6)},'oul':{'Oulu':(25.6,65.0),'Vaasa':(21.8,63.05),'Inari':(27.03,68.9),'Kuusamo':(29.18,65.96)},'fin':{'Helsinki':(24.94,60.25),'Turku':(22.27,60.45)},
 'rus':{'Moscow':(37.6,55.75),'Tver':(35.9,56.86),'Ostashkov':(33.2,57.1),'Yaroslavl':(39.9,57.62),'Kostroma':(40.93,57.77),'Smolensk':(32.3,54.78),'Tambov':(41.4,52.7),'Kursk':(36.2,51.73)},'ost':{'Riga':(24.4,56.9),'Arensburg':(22.6,58.4)},'spb':{'Vyborg':(28.75,60.75),'Lappeenranta':(28.3,61.0),'Hamina':(27.2,60.6),'Petersburg':(30.5,59.8),'Pskov':(28.6,57.75),'Velikie Luki':(30.52,56.34),'Cherepovets':(37.9,59.12),'Novgorod':(31.3,58.45),'Petrozavodsk':(34.0,61.85)},'arh':{'Archangel':(41.0,64.3),'Vologda':(39.9,59.25),'Kola':(33.5,68.5)},
 'vol':{'Kazan':(49.1,55.7),'Saratov':(45.8,51.6),'Nizhny':(44.0,56.2),'Astrakhan':(47.9,46.5)},'don':{'Cherkassk':(40.0,47.4),'Stavropol':(42.0,45.0)},'ura':{'Perm':(56.2,57.9),'Orenburg':(55.1,51.8),'Irkutsk':(104.3,52.3),'Yakutsk':(129.7,62.0),'Okhotsk':(143.0,59.5)}}
bad=0
for k,cs in exp.items():
    for n,pt in cs.items():
        o=[a for a,g in fin.items() if g.contains(Point(pt))]
        if o!=[k]: bad+=1; print('WRONG',n,'want',k,'got',o,file=sys.stderr)
print('wrong cities',bad,file=sys.stderr)
ks=list(fin)
# which lands share a land border (to check LAND_EDGES in src/game/data.ts)
for i,a in enumerate(ks):
    for b in ks[i+1:]:
        if fin[a].buffer(0.03).intersection(fin[b].buffer(0.03)).area>0.002: print('TOUCH',a,b,file=sys.stderr)
for i,a in enumerate(ks):
    for b in ks[i+1:]:
        ar=fin[a].buffer(0).intersection(fin[b].buffer(0)).area
        if ar>.08: print('OVERLAP',a,b,round(ar,2),file=sys.stderr)
