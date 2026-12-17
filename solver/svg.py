import json
d=json.load(open('layouts.json'))
C=24
names={'F1':'Filter','F2':'Filter','T1':'Grow tube','T2':'Grow tube','T3':'Grow tube','GR':'Grey unit','PK':'Pink unit'}
def draw(items,scores,ox,oy):
    sc={i:n for i,n in scores}
    out=[f'<rect x="{ox}" y="{oy}" width="{11*C}" height="{14*C}" rx="4" fill="none" stroke="var(--b)" stroke-width="0.5"/>']
    for x in range(1,11): out.append(f'<line x1="{ox+x*C}" y1="{oy}" x2="{ox+x*C}" y2="{oy+14*C}" stroke="var(--b)" stroke-width="0.5"/>')
    for y in range(1,14): out.append(f'<line x1="{ox}" y1="{oy+y*C}" x2="{ox+11*C}" y2="{oy+y*C}" stroke="var(--b)" stroke-width="0.5"/>')
    for i,(L,cs) in enumerate(items):
        cs=[tuple(c) for c in cs]
        if L=='PK':
            xs=[c[0] for c in cs]; ys=[c[1] for c in cs]; x0,y0=min(xs),min(ys)
            rects=[(x0,y0,2,3),(x0+2,y0+1,1,2)]
        else:
            xs=[c[0] for c in cs]; ys=[c[1] for c in cs]
            rects=[(min(xs),min(ys),max(xs)-min(xs)+1,max(ys)-min(ys)+1)]
        if L=='##': cls='c-amber'; lab='+%d'%(2*sc[i]); tc='th'
        elif L in names: cls='c-teal'; lab=names[L]; tc='ts'
        elif L in ('cA','cB','cC','cD'): cls='c-purple'; lab='Cell'; tc='ts'
        else: cls='c-gray'; lab=''; tc='ts'
        g=[f'<g class="{cls}">']
        for (x,y,w,h) in rects:
            g.append(f'<rect x="{ox+x*C+2}" y="{oy+y*C+2}" width="{w*C-4}" height="{h*C-4}" rx="3" stroke-width="0.5"/>')
        x,y,w,h=rects[0]
        if lab:
            if L in ('cA','cB','cC','cD') and w==1: lab='C'
            g.append(f'<text class="{tc}" x="{ox+x*C+w*C/2}" y="{oy+y*C+h*C/2}" text-anchor="middle" dominant-baseline="central">{lab}</text>')
        g.append('</g>'); out+=g
    return out
parts=['<svg width="100%" viewBox="0 0 680 480" role="img"><title>Machine bay: current vs optimized layout</title><desc>Two 11 by 14 grids. Current layout gives 42 kJ per night; optimized layout gives 52 kJ per night. Amber squares are PowerBlocs labeled with energy they hand out.</desc>']
parts.append('<text class="th" x="182" y="50" text-anchor="middle">Current: 42 kJ/night</text>')
parts.append('<text class="th" x="498" y="50" text-anchor="middle">Optimized: 52 kJ/night</text>')
parts+=draw(d['cur'],d['curs'],50,70)
parts+=draw(d['opt'],d['opts'],366,70)
ly=438
leg=[('c-amber','PowerBloc (+kJ given)'),('c-teal','Machine'),('c-purple','Energy cell'),('c-gray','Other items')]
x=60
for cls,t in leg:
    parts.append(f'<g class="{cls}"><rect x="{x}" y="{ly}" width="14" height="14" rx="3" stroke-width="0.5"/></g><text class="ts" x="{x+20}" y="{ly+7}" dominant-baseline="central">{t}</text>')
    x+=20+len(t)*7+24
parts.append('</svg>')
open('layout.svg','w').write('\n'.join(parts))
print(len('\n'.join(parts)), x)
