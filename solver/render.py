cur = """F1 F1 F1 cA cA T1 T1 T1 .. g1 s1
F1 F1 F1 ## ## T1 T1 T1 .. g1 s1
F1 F1 F1 ## ## T1 T1 T1 .. s2 g2
F1 F1 F1 cB cB T1 T1 T1 .. s2 g2
F2 F2 F2 ## ## T2 T2 T2 .. fl fl
F2 F2 F2 ## ## T2 T2 T2 .. br sd
F2 F2 F2 cC cC T2 T2 T2 .. br d1
F2 F2 F2 ## ## T2 T2 T2 .. .. d1
GR GR GR ## ## ## ## .. .. .. sd
GR GR GR cD cD ## ## .. .. .. sd
GR GR GR ## ## T3 T3 T3 .. .. sd
PK PK .. ## ## T3 T3 T3 .. .. ..
PK PK PK ## ## T3 T3 T3 .. .. d2
PK PK PK ## ## T3 T3 T3 .. .. d2"""
opt = """sd .. GR GR GR fl fl PK PK d2 d2
sd .. GR GR GR g2 g2 PK PK PK ..
.. .. GR GR GR ## ## PK PK PK ..
.. ## ## cD cD ## ## cB cB ## ##
.. ## ## T3 T3 T3 T2 T2 T2 ## ##
T1 T1 T1 T3 T3 T3 T2 T2 T2 cA cC
T1 T1 T1 T3 T3 T3 T2 T2 T2 cA cC
T1 T1 T1 T3 T3 T3 T2 T2 T2 ## ##
T1 T1 T1 ## ## ## ## .. .. ## ##
.. .. br ## ## ## ## F2 F2 F2 s2
.. sd br g1 F1 F1 F1 F2 F2 F2 s2
.. .. .. g1 F1 F1 F1 F2 F2 F2 sd
.. .. s1 .. F1 F1 F1 F2 F2 F2 ..
d1 d1 s1 .. F1 F1 F1 .. .. .. .."""
W,H=11,14
TARGET={'F1','F2','T1','T2','T3','GR','PK','cA','cB','cC','cD'}
def parse(t):
    g=[r.split() for r in t.splitlines()]
    assert all(len(r)==W for r in g) and len(g)==H
    lab={}
    seen=set(); items=[]
    for y in range(H):
        for x in range(W):
            if (x,y) in seen or g[y][x]=='..': continue
            L=g[y][x]; comp=[]; st=[(x,y)]; seen.add((x,y))
            while st:
                a,b=st.pop(); comp.append((a,b))
                for dx,dy in((1,0),(-1,0),(0,1),(0,-1)):
                    c=(a+dx,b+dy)
                    if 0<=c[0]<W and 0<=c[1]<H and c not in seen and g[c[1]][c[0]]==L:
                        seen.add(c); st.append(c)
            if L=='##':  # split into 2x2 blocks
                cs=set(comp)
                while cs:
                    a,b=min(cs,key=lambda c:(c[1],c[0]))
                    blk={(a,b),(a+1,b),(a,b+1),(a+1,b+1)}; assert blk<=cs; cs-=blk
                    items.append(('##',blk))
            elif L=='sd':
                for c in comp: items.append(('sd',{c}))
            else: items.append((L,set(comp)))
    return items
def score(items):
    own={}
    for i,(L,cs) in enumerate(items):
        for c in cs: own[c]=i
    res=[];tot=0;per={}
    for i,(L,cs) in enumerate(items):
        if L!='##': continue
        t=set()
        for (x,y) in cs:
            for dx,dy in((1,0),(-1,0),(0,1),(0,-1)):
                c=(x+dx,y+dy)
                if c in own and own[c]!=i and items[own[c]][0] in TARGET: t.add(own[c])
        res.append((i,len(t))); tot+=len(t)
        for j in t: per[items[j][0]]=per.get(items[j][0],0)+2
    return res,tot,per
A=parse(cur); B=parse(opt)
for n,it in (('cur',A),('opt',B)):
    r,t,p=score(it); print(n,t*2,'kJ',p)
import json
json.dump({'cur':[(L,sorted(cs)) for L,cs in A],'opt':[(L,sorted(cs)) for L,cs in B],
 'curs':score(A)[0],'opts':score(B)[0]},open('layouts.json','w'))
