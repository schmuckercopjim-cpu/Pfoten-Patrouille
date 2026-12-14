#!/usr/bin/env python3
"""Wandelt einen OpenStreetMap-Export (map.osm) in kompakte Stadtdaten für das Spiel um.
Daten © OpenStreetMap-Mitwirkende, Lizenz ODbL 1.0 (https://www.openstreetmap.org/copyright).
Aufruf: python3 tools/osm_to_city.py tools/klosterneuburg.osm assets/city/klosterneuburg.json
"""
import sys, json, math, re, xml.etree.ElementTree as ET
from collections import defaultdict

src, dst = sys.argv[1], sys.argv[2]
root = ET.parse(src).getroot()
LAT0, LON0 = 48.30736, 16.32611            # Ursprung: Stiftskirche
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110540
R = 1300                                   # nur Punkte in diesem Umkreis (Meter) behalten

nodes, ntags = {}, {}
for n in root.findall('node'):
    la, lo = float(n.get('lat')), float(n.get('lon'))
    nodes[n.get('id')] = (round((lo - LON0) * KX, 1), round(-(la - LAT0) * KZ, 1))
    t = {x.get('k'): x.get('v') for x in n.findall('tag')}
    if t: ntags[n.get('id')] = t
ways = {}
for w in root.findall('way'):
    ways[w.get('id')] = ([nd.get('ref') for nd in w.findall('nd') if nd.get('ref') in nodes], {x.get('k'): x.get('v') for x in w.findall('tag')})
rels = []
for r in root.findall('relation'):
    rels.append(([(m.get('type'), m.get('ref'), m.get('role')) for m in r.findall('member')], {x.get('k'): x.get('v') for x in r.findall('tag')}))
b = root.find('bounds')
bounds = dict(minX=round((float(b.get('minlon')) - LON0) * KX), maxX=round((float(b.get('maxlon')) - LON0) * KX),
              minZ=round(-(float(b.get('maxlat')) - LAT0) * KZ), maxZ=round(-(float(b.get('minlat')) - LAT0) * KZ))

P = lambda ids: [list(nodes[i]) for i in ids]
inside = lambda p: abs(p[0]) < R and abs(p[1]) < R
def area(pts):
    a = 0
    for i in range(len(pts)):
        x1, z1 = pts[i]; x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return a / 2
def ring(ids):
    pts = P(ids)
    if len(pts) > 1 and pts[0] == pts[-1]: pts = pts[:-1]
    return pts
def num(v, d=None):
    try: return float(re.findall(r'[-\d.]+', v)[0])
    except Exception: return d
def pip(x, z, poly):
    c = False
    for i in range(len(poly)):
        x1, z1 = poly[i]; x2, z2 = poly[i - 1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1 + 1e-9) + x1: c = not c
    return c
def join_rings(wids):
    segs = [list(ways[w][0]) for w in wids if w in ways and ways[w][0]]
    rings = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for s in segs:
                if s[0] == cur[-1]: cur += s[1:]; segs.remove(s); changed = True; break
                if s[-1] == cur[-1]: cur += s[::-1][1:]; segs.remove(s); changed = True; break
        if len(cur) > 3: rings.append(ring(cur))
    return rings

# ------------------------------------------------------------ Gebäude
OLD = lambda x, z: math.hypot(x + 120, z + 180) < 260 or math.hypot(x + 20, z - 230) < 200  # Altstadt (Unter- + Oberstadt)
def building(pts, holes, t, name_hint=None):
    if len(pts) < 3 or not any(inside(p) for p in pts): return None
    kind = t.get('building') or ('part' if t.get('building:part') else 'yes')
    a = abs(area(pts)); cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
    lv = num(t.get('building:levels', ''), None); minlv = num(t.get('building:min_level', ''), 0)
    h = num(t.get('height', ''), None); minh = num(t.get('min_height', ''), None)
    roofh = num(t.get('roof:height', ''), None)
    if h is None:
        if lv is not None: h = lv * 3.3 + (1.0 if lv else 0)
        elif kind in ('garage', 'garages', 'carport', 'shed', 'service'): h = 3.0
        elif kind == 'roof': h = 4.0
        elif kind == 'house' or kind == 'detached': h = 7.0
        elif kind == 'apartments': h = 13.0
        elif kind in ('church', 'chapel'): h = 18.0
        elif kind == 'monastery': h = 16.0
        else: h = (10.5 if OLD(cx, cz) else 7.5) if a > 60 else 4.0
    if minh is None: minh = minlv * 3.3
    shape = t.get('roof:shape')
    if not shape:
        if kind in ('garage', 'garages', 'carport', 'roof', 'commercial', 'retail', 'service', 'school', 'hospital', 'train_station', 'apartments') or a > 900: shape = 'flat'
        else: shape = 'auto'
    out = dict(p=[[round(x, 1), round(z, 1)] for x, z in pts], h=round(h, 1), k=kind)
    if holes: out['holes'] = [[[round(x, 1), round(z, 1)] for x, z in hl] for hl in holes]
    if minh: out['min'] = round(minh, 1)
    if shape != 'flat': out['roof'] = shape
    if roofh: out['rh'] = roofh
    for k, key in (('roof:colour', 'rc'), ('building:colour', 'c')):
        if t.get(k): out[key] = t[k]
    if t.get('name') or name_hint: out['name'] = t.get('name') or name_hint
    if kind == 'roof' or t.get('building') == 'roof': out['open'] = 1
    if OLD(cx, cz): out['old'] = 1
    if t.get('addr:housenumber'): out['hn'] = t['addr:housenumber']; out['st'] = t.get('addr:street', '')
    return out

buildings, parts = [], []
for wid, (ids, t) in ways.items():
    if ('building' in t or 'building:part' in t) and len(ids) > 3 and ids[0] == ids[-1]:
        bb = building(ring(ids), None, t)
        if bb: (parts if 'building:part' in t and 'building' not in t else buildings).append(bb)
for mem, t in rels:
    if 'building' in t or 'building:part' in t:
        outers = join_rings([r for ty, r, role in mem if ty == 'way' and role == 'outer'])
        inners = join_rings([r for ty, r, role in mem if ty == 'way' and role == 'inner'])
        for o in outers:
            hs = [i for i in inners if pip(i[0][0], i[0][1], o)]
            bb = building(o, hs, t)
            if bb: buildings.append(bb)
# Teile (z. B. Kirchtürme) nur, wenn sie höher sind als das umgebende Gebäude oder frei stehen
def host(part):
    cx = sum(p[0] for p in part['p']) / len(part['p']); cz = sum(p[1] for p in part['p']) / len(part['p'])
    for bb in buildings:
        if pip(cx, cz, bb['p']) and not any(pip(cx, cz, hl) for hl in bb.get('holes', [])): return bb
    return None
for pt in parts:
    hb = host(pt)
    if hb is None or pt['h'] > hb['h'] + 1.5 or pt.get('min'): buildings.append(pt)
    elif pt.get('roof') and not hb.get('roof'): pass

# ------------------------------------------------------------ Straßen, Wege, Flächen
W = dict(motorway=12, trunk=10, primary=9, secondary=8.5, tertiary=7.5, unclassified=6, residential=6, living_street=5.5, service=4,
         pedestrian=5, footway=2.2, path=1.6, cycleway=2.5, steps=2.2, track=3, bridleway=2, primary_link=6)
DRIVE = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'primary_link'}
WALK = {'pedestrian', 'footway', 'path', 'steps', 'living_street', 'residential', 'cycleway', 'track', 'service', 'tertiary', 'unclassified'}
roads, areas, barriers = [], [], []
for wid, (ids, t) in ways.items():
    hw = t.get('highway')
    closed = len(ids) > 3 and ids[0] == ids[-1]
    if hw and hw in W and len(ids) > 1:
        if t.get('area') == 'yes' or (hw == 'pedestrian' and closed and t.get('area') != 'no'):
            if any(inside(p) for p in P(ids)): areas.append(dict(k='paving', p=ring(ids)))
            continue
        pts = P(ids)
        if not any(inside(p) for p in pts): continue
        if t.get('service') in ('parking_aisle', 'driveway') and hw == 'service': w = 3.2
        else: w = W[hw]
        if t.get('width'): w = num(t['width'], w) or w
        r = dict(id=wid, t=hw, w=w, p=pts)
        if t.get('surface'): r['sf'] = t['surface']
        if t.get('sidewalk'): r['sw'] = t['sidewalk']
        if t.get('oneway') == 'yes': r['ow'] = 1
        r['nodes'] = ids
        if t.get('name'): r['name'] = t['name']
        if t.get('bridge') and t['bridge'] != 'no': r['bridge'] = 1
        if t.get('tunnel') and t['tunnel'] != 'no': r['tunnel'] = 1
        if t.get('junction') in ('roundabout', 'circular'): r['rb'] = 1
        roads.append(r)
    kind = None
    if t.get('leisure') in ('park', 'garden', 'playground', 'dog_park') or t.get('landuse') in ('grass', 'village_green', 'meadow', 'recreation_ground', 'allotments') or t.get('natural') in ('scrub', 'grassland'): kind = 'park'
    if t.get('landuse') == 'flowerbed': kind = 'flowerbed'
    if t.get('leisure') == 'pitch': kind = 'pitch'
    if t.get('leisure') in ('swimming_pool',) or t.get('amenity') == 'swimming_pool': kind = 'pool'
    if t.get('natural') == 'water' or t.get('landuse') in ('basin', 'reservoir'): kind = 'water'
    if t.get('landuse') == 'forest' or t.get('natural') == 'wood': kind = 'forest'
    if t.get('amenity') == 'parking' and 'building' not in t: kind = 'parking'
    if t.get('leisure') == 'track': kind = 'track'
    if t.get('railway') == 'platform' and closed: kind = 'platform'
    if kind and closed and any(inside(p) for p in P(ids)):
        a = dict(k=kind, p=ring(ids))
        if t.get('name'): a['name'] = t['name']
        areas.append(a)
    if t.get('railway') == 'platform' and not closed: barriers.append(dict(k='platform', p=P(ids)))
    bar = t.get('barrier')
    if bar in ('wall', 'city_wall', 'retaining_wall', 'fence', 'hedge', 'guard_rail', 'railing') and len(ids) > 1 and any(inside(p) for p in P(ids)):
        barriers.append(dict(k={'city_wall': 'wall', 'guard_rail': 'fence', 'railing': 'fence'}.get(bar, bar), p=P(ids)))
for mem, t in rels:
    kind = None
    if t.get('landuse') == 'forest' or t.get('natural') == 'wood': kind = 'forest'
    if t.get('landuse') in ('grass', 'meadow') or t.get('leisure') == 'park': kind = 'park'
    if t.get('leisure') == 'track': kind = 'track'
    if t.get('natural') == 'water': kind = 'water'
    if not kind: continue
    outers = join_rings([r for ty, r, role in mem if ty == 'way' and role == 'outer'])
    inners = join_rings([r for ty, r, role in mem if ty == 'way' and role == 'inner'])
    for o in outers:
        if any(inside(p) for p in o):
            a = dict(k=kind, p=o)
            hs = [i for i in inners if pip(i[0][0], i[0][1], o)]
            if hs: a['holes'] = hs
            areas.append(a)

# ------------------------------------------------------------ Graphen (Autos / Fußgänger)
def graph(allowed):
    sel = [(wid, ids, t) for wid, (ids, t) in ways.items() if t.get('highway') in allowed and t.get('area') != 'yes' and len(ids) > 1 and any(inside(nodes[i]) for i in ids)]
    use = defaultdict(int)
    for _, ids, _t in sel:
        for i in ids: use[i] += 1
        use[ids[0]] += 1; use[ids[-1]] += 1
    nid, nlist, edges = {}, [], []
    def node(i):
        if i not in nid: nid[i] = len(nlist); nlist.append(list(nodes[i]))
        return nid[i]
    for wid, ids, t in sel:
        start = 0
        for k in range(1, len(ids)):
            if use[ids[k]] > 1 or k == len(ids) - 1:
                seg = ids[start:k + 1]
                pts = P(seg)
                L = sum(math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]) for j in range(len(pts) - 1))
                if L > 0.5:
                    e = dict(a=node(seg[0]), b=node(seg[-1]), p=pts, w=W.get(t['highway'], 5), t=t['highway'])
                    if t.get('name'): e['name'] = t['name']
                    edges.append(e)
                start = k
    # größte zusammenhängende Komponente
    adj = defaultdict(list)
    for i, e in enumerate(edges): adj[e['a']].append(i); adj[e['b']].append(i)
    seen, best = set(), []
    for s in range(len(nlist)):
        if s in seen or s not in adj: continue
        comp, stack = [], [s]; seen.add(s)
        while stack:
            u = stack.pop(); comp.append(u)
            for ei in adj[u]:
                v = edges[ei]['b'] if edges[ei]['a'] == u else edges[ei]['a']
                if v not in seen: seen.add(v); stack.append(v)
        if len(comp) > len(best): best = comp
    keep = set(best)
    edges = [e for e in edges if e['a'] in keep]
    return dict(nodes=nlist, edges=edges)

# ------------------------------------------------------------ Bahn, Bach, Bäume, Sehenswürdigkeiten
rails = [P(ids) for ids, t in ways.values() if t.get('railway') == 'rail' and len(ids) > 1]
def chain(wlist):
    segs = [list(ids) for ids in wlist]
    best = []
    for s0 in range(len(segs)):
        cur = list(segs[s0]); used = {s0}; grow = True
        while grow:
            grow = False
            for i, s in enumerate(segs):
                if i in used: continue
                if s[0] == cur[-1]: cur += s[1:]; used.add(i); grow = True
                elif s[-1] == cur[0]: cur = s[:-1] + cur; used.add(i); grow = True
        if len(cur) > len(best): best = cur
    return P(best)
train = chain([ids for ids, t in ways.values() if t.get('railway') == 'rail'])
creek = []
for ids, t in ways.values():
    if t.get('waterway') == 'stream' and t.get('name') == 'Kierlingbach':
        creek = [p for p in P(ids) if inside(p)]
trees = [list(nodes[i]) for i, t in ntags.items() if t.get('natural') == 'tree' and inside(nodes[i])]
pois = []
for i, t in ntags.items():
    k = None
    if t.get('historic') in ('monument', 'wayside_shrine', 'memorial', 'column'): k = 'column' if 'säule' in t.get('name', '').lower() else 'shrine'
    if t.get('amenity') == 'fountain': k = 'fountain'
    if t.get('railway') in ('halt', 'station'): k = 'station'
    if t.get('amenity') == 'bench': k = 'bench'
    if t.get('amenity') == 'taxi': k = 'taxi'
    if t.get('shop') == 'supermarket': k = 'supermarket'
    if k and inside(nodes[i]): pois.append(dict(k=k, name=t.get('name', ''), x=nodes[i][0], z=nodes[i][1]))

# Straßenmöbel und Verkehrseinrichtungen (Punkte)
FURN = {('highway', 'crossing'): 'crossing', ('highway', 'traffic_signals'): 'signals', ('highway', 'street_lamp'): 'lamp', ('amenity', 'bicycle_parking'): 'bikepark',
        ('amenity', 'waste_basket'): 'bin', ('amenity', 'bench'): 'bench', ('highway', 'bus_stop'): 'busstop', ('emergency', 'fire_hydrant'): 'hydrant',
        ('barrier', 'bollard'): 'bollard', ('amenity', 'drinking_water'): 'water', ('advertising', 'column'): 'litfass', ('amenity', 'post_box'): 'postbox',
        ('amenity', 'telephone'): 'phone', ('leisure', 'picnic_table'): 'picnic', ('highway', 'stop'): 'stop', ('highway', 'give_way'): 'giveway', ('amenity', 'recycling'): 'recycling'}
furn = []
for i, t in ntags.items():
    for (k, v), kind in FURN.items():
        if t.get(k) == v and inside(nodes[i]):
            f = dict(k=kind, x=nodes[i][0], z=nodes[i][1], id=i)
            if kind == 'crossing': f['c'] = t.get('crossing', 'marked')
            if kind == 'busstop' and t.get('name'): f['name'] = t['name']
            furn.append(f)
# Buslinien (VOR): Haltestellen in Reihenfolge + Linienweg, nur der Teil im Kartenausschnitt
def route_path(mem):
    segs = [list(ways[r][0]) for ty, r, role in mem if ty == 'way' and role in ('', 'forward', 'backward') and r in ways]
    if not segs: return []
    cur = segs[0][:]
    for sg in segs[1:]:
        if not sg: continue
        if sg[0] == cur[-1]: cur += sg[1:]
        elif sg[-1] == cur[-1]: cur += sg[::-1][1:]
        elif sg[0] == cur[0] and len(cur) == len(segs[0]): cur = cur[::-1] + sg[1:]
        elif sg[-1] == cur[0] and len(cur) == len(segs[0]): cur = cur[::-1] + sg[::-1][1:]
        else: cur += sg
    return cur
lines = {}
for mem, t in rels:
    if t.get('type') != 'route' or t.get('route') not in ('bus', 'train'): continue
    ids = route_path(mem)
    pts = [list(nodes[i]) for i in ids]
    # nur zusammenhängendes Stück im Ausschnitt (größter Abschnitt)
    best, cur = [], []
    for p in pts:
        if abs(p[0]) < 760 and -520 < p[1] < 640: cur.append(p)
        else:
            if len(cur) > len(best): best = cur
            cur = []
    if len(cur) > len(best): best = cur
    if len(best) < 2: continue
    stops = []
    for ty, r, role in mem:
        if ty == 'node' and r in nodes and role.startswith(('stop', 'platform')):
            x, z = nodes[r]
            if abs(x) < 760 and -520 < z < 640:
                nm = ntags.get(r, {}).get('name', '')
                if not any(math.hypot(x - s2['x'], z - s2['z']) < 25 for s2 in stops): stops.append(dict(name=nm, x=x, z=z))
    key = (t.get('route'), t.get('ref'), t.get('to'))
    L = sum(math.hypot(best[i + 1][0] - best[i][0], best[i + 1][1] - best[i][1]) for i in range(len(best) - 1))
    if key in lines and lines[key]['len'] >= L: continue
    lines[key] = dict(mode=t.get('route'), ref=t.get('ref'), name=t.get('name'), frm=t.get('from'), to=t.get('to'), op=t.get('operator'), path=[[round(x, 1), round(z, 1)] for x, z in best], stops=stops, len=round(L))
addr = [dict(hn=t['addr:housenumber'], st=t.get('addr:street', ''), x=nodes[i][0], z=nodes[i][1]) for i, t in ntags.items() if 'addr:housenumber' in t and inside(nodes[i])]
out = dict(lines=sorted(lines.values(), key=lambda l: (l['mode'], l['ref'] or '')), furn=furn, addr=addr, attribution='Kartendaten © OpenStreetMap-Mitwirkende (ODbL)', origin=dict(lat=LAT0, lon=LON0), bounds=bounds,
           buildings=buildings, roads=roads, areas=areas, barriers=barriers, drive=graph(DRIVE), walk=graph(WALK),
           rails=rails, train=train, creek=creek, trees=trees, pois=pois)
json.dump(out, open(dst, 'w'), separators=(',', ':'), ensure_ascii=False)
print('Gebäude', len(buildings), 'Straßen', len(roads), 'Flächen', len(areas), 'Mauern/Zäune', len(barriers),
      'Auto-Kanten', len(out['drive']['edges']), 'Fuß-Kanten', len(out['walk']['edges']), 'Bäume', len(trees), 'POIs', len(pois), 'Zug', len(train))
