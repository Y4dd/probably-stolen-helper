import sys
from ortools.sat.python import cp_model

W, H = 11, 14
ROT_MACHINES = '--rot' in sys.argv
SPARES = '--spares' in sys.argv  # treat the two black loose cells as chargeable

def rect(w, h):
    return [(x, y) for y in range(h) for x in range(w)]

def rots(shape, allow):
    out = {tuple(sorted(shape))}
    if allow:
        out.add(tuple(sorted((y, x) for x, y in shape)))
    return [list(s) for s in out]

PINK = rect(2, 3) + [(2, 1), (2, 2)]  # 2x3 box + canister on its right, lower 2 rows

# name, shape, rotatable, eligible-for-power
items = [
    ('Filter1', rect(3, 4), ROT_MACHINES, True),
    ('Filter2', rect(3, 4), ROT_MACHINES, True),
    ('Tube1', rect(3, 4), ROT_MACHINES, True),
    ('Tube2', rect(3, 4), ROT_MACHINES, True),
    ('Tube3', rect(3, 4), ROT_MACHINES, True),
    ('Grey', rect(3, 3), False, True),
    ('Pink', PINK, False, True),
    ('CellA', rect(2, 1), True, True),
    ('CellB', rect(2, 1), True, True),
    ('CellC', rect(2, 1), True, True),
    ('CellD', rect(2, 1), True, True),
    ('SpareBlack1', rect(1, 2), True, SPARES),
    ('SpareBlack2', rect(1, 2), True, SPARES),
    ('GreenCell1', rect(1, 2), True, False),
    ('GreenCell2', rect(1, 2), True, False),
    ('Floppy', rect(2, 1), True, False),
    ('Bracket', rect(1, 2), True, False),
    ('Device1', rect(1, 2), True, False),
    ('Device2', rect(1, 2), True, False),
    ('Seed1', rect(1, 1), False, False),
    ('Seed2', rect(1, 1), False, False),
    ('Seed3', rect(1, 1), False, False),
    ('Seed4', rect(1, 1), False, False),
]
NB = 6
if '--noclutter' in sys.argv:
    items = [it for it in items if it[3]]
blocs = [('PB%d' % (k + 1), rect(2, 2), False, False) for k in range(NB)]

def placements(shape_variants):
    out = []
    for s in shape_variants:
        mw = max(x for x, _ in s) + 1; mh = max(y for _, y in s) + 1
        for oy in range(H - mh + 1):
            for ox in range(W - mw + 1):
                out.append(frozenset((ox + x, oy + y) for x, y in s))
    return list(dict.fromkeys(out))

def edge_nbrs(cells):
    n = set()
    for (x, y) in cells:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            c = (x + dx, y + dy)
            if c not in cells and 0 <= c[0] < W and 0 <= c[1] < H:
                n.add(c)
    return n

m = cp_model.CpModel()
allitems = items + blocs
P = {}; X = {}
for name, shape, rot, _ in allitems:
    P[name] = placements(rots(shape, rot))
    X[name] = [m.NewBoolVar(f'{name}_{i}') for i in range(len(P[name]))]
    m.AddExactlyOne(X[name])

cells = [(x, y) for y in range(H) for x in range(W)]
cover = {c: [] for c in cells}
for name, *_ in allitems:
    for p, v in zip(P[name], X[name]):
        for c in p:
            cover[c].append(v)
for c in cells:
    m.Add(sum(cover[c]) <= 1)

def occ(name, c):
    return sum(v for p, v in zip(P[name], X[name]) if c in p)

nbexpr = {}
for b, *_ in blocs:
    for c in cells:
        nbexpr[(b, c)] = sum(v for p, v in zip(P[b], X[b]) if c in edge_nbrs(p))

# symmetry breaking for identical blocs: order by top-left index
def tl_index(name):
    return sum(min(y * W + x for x, y in p) * v for p, v in zip(P[name], X[name]))
for k in range(NB - 1):
    m.Add(tl_index(blocs[k][0]) < tl_index(blocs[k + 1][0]))

links = {}
targets = [it for it in items if it[3]]
for b, *_ in blocs:
    for t, *_ in targets:
        ands = []
        for c in cells:
            a = m.NewBoolVar('')
            m.Add(a <= occ(t, c)); m.Add(a <= nbexpr[(b, c)])
            ands.append(a)
        l = m.NewBoolVar(f'L_{b}_{t}')
        m.Add(l <= sum(ands))
        links[(b, t)] = l

# secondary: prefer machines over loose cells slightly (tie-break)
m.Maximize(100 * sum(links.values()) + sum(l for (b, t), l in links.items() if not t.startswith(('Cell', 'Spare'))))

import json
if '--hint' in sys.argv:
    st=json.load(open('best_sa.json'))['state']
    names=['Filter1','Filter2','Tube1','Tube2','Tube3','Grey','Pink','CellA','CellB','CellC','CellD','SpareBlack1','SpareBlack2']
    pbs=sorted(st[-6:], key=lambda p:min(p))
    for nm,p in list(zip(names,st[:13]))+list(zip(['PB%d'%(k+1) for k in range(6)],pbs)):
        if nm not in P: continue
        cs=frozenset((c%W,c//W) for c in p)
        for q,v in zip(P[nm],X[nm]): m.AddHint(v, q==cs)
s = cp_model.CpSolver()
s.parameters.max_time_in_seconds = float(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1][0].isdigit() else 120
s.parameters.num_workers = 2
r = s.Solve(m)
print(s.StatusName(r), 'links', sum(s.Value(l) for l in links.values()), 'bound', s.BestObjectiveBound() / 100)

grid = [['..'] * W for _ in range(H)]
abbr = {}
for name, *_ in allitems:
    for p, v in zip(P[name], X[name]):
        if s.Value(v):
            a = name[0] + name[-1] if not name.startswith('PB') else 'P' + name[-1]
            ab = {'Filter1': 'F1', 'Filter2': 'F2', 'Tube1': 'T1', 'Tube2': 'T2', 'Tube3': 'T3', 'Grey': 'GR', 'Pink': 'PK',
                  'CellA': 'cA', 'CellB': 'cB', 'CellC': 'cC', 'CellD': 'cD', 'SpareBlack1': 's1', 'SpareBlack2': 's2',
                  'GreenCell1': 'g1', 'GreenCell2': 'g2', 'Floppy': 'fl', 'Bracket': 'br', 'Device1': 'd1', 'Device2': 'd2'}.get(name)
            if ab is None:
                ab = ('##' if name.startswith('PB') else 'sd')
            for (x, y) in p:
                grid[y][x] = ab
for row in grid:
    print(' '.join(row))
per = {}
for (b, t), l in links.items():
    per[t] = per.get(t, 0) + 2 * s.Value(l)
print(per)
print('total kJ/night', 2 * sum(s.Value(l) for l in links.values()))
