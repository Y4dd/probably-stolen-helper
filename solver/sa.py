import random, math, sys, json

W, H = 11, 14
SPARES = '--spares' in sys.argv
ROT = '--rot' in sys.argv
seed = int(sys.argv[1]); random.seed(seed)
ITERS = int(sys.argv[2])

def rect(w, h): return [(x, y) for y in range(h) for x in range(w)]
def variants(shape, rot):
    out = {tuple(sorted(shape))}
    if rot: out.add(tuple(sorted((y, x) for x, y in shape)))
    return [list(s) for s in out]
PINK = rect(2, 3) + [(2, 1), (2, 2)]
spec = [('F1', rect(3, 4), ROT, 1), ('F2', rect(3, 4), ROT, 1), ('T1', rect(3, 4), ROT, 1), ('T2', rect(3, 4), ROT, 1),
        ('T3', rect(3, 4), ROT, 1), ('GR', rect(3, 3), False, 1), ('PK', PINK, False, 1),
        ('cA', rect(2, 1), True, 1), ('cB', rect(2, 1), True, 1), ('cC', rect(2, 1), True, 1), ('cD', rect(2, 1), True, 1),
        ('s1', rect(1, 2), True, SPARES), ('s2', rect(1, 2), True, SPARES),
        ('g1', rect(1, 2), True, 0), ('g2', rect(1, 2), True, 0), ('fl', rect(2, 1), True, 0), ('br', rect(1, 2), True, 0),
        ('d1', rect(1, 2), True, 0), ('d2', rect(1, 2), True, 0),
        ('e1', rect(1, 1), False, 0), ('e2', rect(1, 1), False, 0), ('e3', rect(1, 1), False, 0), ('e4', rect(1, 1), False, 0)]
spec += [('P%d' % k, rect(2, 2), False, 'bloc') for k in range(1, 7)]
N = len(spec)
PL = []
for name, shape, rot, kind in spec:
    ps = []
    for s in variants(shape, rot):
        mw = max(x for x, _ in s) + 1; mh = max(y for _, y in s) + 1
        for oy in range(H - mh + 1):
            for ox in range(W - mw + 1):
                ps.append(tuple(sorted((ox + x) + W * (oy + y) for x, y in s)))
    PL.append(list(dict.fromkeys(ps)))
blocs = [i for i in range(N) if spec[i][3] == 'bloc']
targets = [i for i in range(N) if spec[i][3] == 1]
NBR = {}
def nbrs(p):
    if p in NBR: return NBR[p]
    s = set(p); out = set()
    for c in p:
        x, y = c % W, c // W
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            X, Y = x + dx, y + dy
            if 0 <= X < W and 0 <= Y < H and X + W * Y not in s: out.add(X + W * Y)
    NBR[p] = out; return out

def score(state, grid):
    tot = 0
    for b in blocs:
        seen = set()
        for c in nbrs(state[b]):
            o = grid[c]
            if o >= 0 and spec[o][3] == 1: seen.add(o)
        tot += len(seen)
    return tot

def initial():
    while True:
        grid = [-1] * (W * H); state = [None] * N
        order = sorted(range(N), key=lambda i: -len(PL[i][0]))
        ok = True
        for i in order:
            cand = [p for p in PL[i] if all(grid[c] < 0 for c in p)]
            if not cand: ok = False; break
            p = random.choice(cand); state[i] = p
            for c in p: grid[c] = i
        if ok: return state, grid

state, grid = initial()
cur = score(state, grid); best = cur; bestst = list(state)
T0, T1 = 2.0, 0.05
for it in range(ITERS):
    T = T0 * (T1 / T0) ** (it / ITERS)
    r = random.random()
    if r < 0.6:
        i = random.randrange(N)
        for c in state[i]: grid[c] = -1
        p = random.choice(PL[i])
        if any(grid[c] >= 0 for c in p):
            for c in state[i]: grid[c] = i
            continue
        old = state[i]; state[i] = p
        for c in p: grid[c] = i
        new = score(state, grid)
        if new >= cur or random.random() < math.exp((new - cur) / T): cur = new
        else:
            for c in p: grid[c] = -1
            state[i] = old
            for c in old: grid[c] = i
    else:
        # swap/move: remove two items, re-place them (second may take first's spot area)
        i, j = random.sample(range(N), 2)
        olds = (state[i], state[j])
        for k in (i, j):
            for c in state[k]: grid[c] = -1
        ok = True; newp = {}
        for k in (i, j):
            other = state[j] if k == i else state[i]
            # try to place k at a placement overlapping the other's old area, else random
            cands = [p for p in PL[k] if set(p) & set(other)] if random.random() < 0.7 else PL[k]
            if not cands: cands = PL[k]
            p = random.choice(cands)
            if any(grid[c] >= 0 for c in p): ok = False; break
            newp[k] = p
            for c in p: grid[c] = k
        if not ok:
            for k in newp:
                for c in newp[k]: grid[c] = -1
            for k, p in zip((i, j), olds):
                state[k] = p
                for c in p: grid[c] = k
            continue
        state[i], state[j] = newp[i], newp[j]
        new = score(state, grid)
        if new >= cur or random.random() < math.exp((new - cur) / T): cur = new
        else:
            for k in (i, j):
                for c in state[k]: grid[c] = -1
            for k, p in zip((i, j), olds):
                state[k] = p
                for c in p: grid[c] = k
    if cur > best: best = cur; bestst = list(state)
print(json.dumps({'best': best, 'state': bestst}))
