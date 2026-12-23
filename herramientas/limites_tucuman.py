"""Arma limites_provincias.json: límites provinciales de Natural Earth y, para Tucumán, el contorno preciso
del TopoJSON de departamentos (arcos usados una sola vez = borde provincial). Uso:
python3 herramientas/limites_tucuman.py tucuman_topo.json limites_ne.json limites_provincias.json"""
import json, collections, math, sys
import numpy as np
sys.setrecursionlimit(100000)


def dp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy)
    dmax, i = 0, 0
    for k in range(1, len(pts) - 1):
        p = pts[k]; dd = abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / L if L else math.hypot(p[0] - a[0], p[1] - a[1])
        if dd > dmax: dmax, i = dd, k
    if dmax <= eps: return [a, b]
    return dp(pts[:i + 1], eps)[:-1] + dp(pts[i:], eps)


def densa(l, paso=0.005):
    out = []
    for p, q in zip(l, l[1:]):
        n = max(1, int(math.hypot(q[0] - p[0], q[1] - p[1]) / paso))
        out += [(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n) for k in range(n)]
    return out + [l[-1]]


topo, ne_f, sal = sys.argv[1:4]
d = json.load(open(topo))
sx, sy = d["transform"]["scale"]; tx, ty = d["transform"]["translate"]
arcs = []
for a in d["arcs"]:
    x = y = 0; pts = []
    for dx, dy in a: x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)
uso = collections.Counter()
for g in list(d["objects"].values())[0]["geometries"]:
    for r in g["arcs"]:
        for i in r: uso[i if i >= 0 else ~i] += 1
borde = [dp(arcs[i], 0.0004) for i in range(len(arcs)) if uso[i] == 1]
D = np.array([p for b in borde for p in densa(b)])
x0, x1, y0, y1 = D[:, 0].min() - 0.3, D[:, 0].max() + 0.3, D[:, 1].min() - 0.3, D[:, 1].max() + 0.3
nuevo = []
for l in json.load(open(ne_f)):
    tramo = []
    for lo, la in densa([(lo, la) for la, lo in l]):
        cerca = x0 < lo < x1 and y0 < la < y1 and np.hypot(D[:, 0] - lo, D[:, 1] - la).min() < 0.06
        if cerca:
            if len(tramo) > 1: nuevo.append(tramo)
            tramo = []
        else: tramo.append((lo, la))
    if len(tramo) > 1: nuevo.append(tramo)
largo = lambda t: sum(math.hypot(q[0] - p[0], q[1] - p[1]) for p, q in zip(t, t[1:]))
en_caja = lambda t: all(x0 < p[0] < x1 and y0 < p[1] < y1 for p in t)
nuevo = [dp(t, 0.004) for t in nuevo if not (en_caja(t) and largo(t) < 0.25)]   # restos sueltos junto al borde


def unir(t):
    """Si un extremo quedó cortado junto a Tucumán, se prolonga hasta el punto más cercano del contorno preciso."""
    t = list(t)
    for idx in (0, -1):
        p = t[idx]; dd = np.hypot(D[:, 0] - p[0], D[:, 1] - p[1]); k = int(dd.argmin())
        if dd[k] < 0.1:
            q = (float(D[k, 0]), float(D[k, 1]))
            t.insert(0, q) if idx == 0 else t.append(q)
    return t


nuevo = [unir(t) for t in nuevo]
out = [[[round(y, 4), round(x, 4)] for x, y in t] for t in nuevo] + [[[round(y, 5), round(x, 5)] for x, y in b] for b in borde]
json.dump(out, open(sal, "w"), separators=(",", ":"))
print(len(out), "líneas")
