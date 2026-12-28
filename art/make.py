"""Draws the skyline, the ridge edge and the contour-line background in docs/."""
import numpy as np, contourpy, pathlib
D=pathlib.Path(__file__).parent.parent/'docs'; R=np.random.default_rng(14)
def ridge(w,base,amp,peaks,rough,seed,n=161):
    r=np.random.default_rng(seed); x=np.linspace(0,w,n); y=np.zeros(n)
    for c,h,s in peaks: y=np.maximum(y,h*np.clip(1-np.abs(x-c*w)/(s*w),0,None)**1.15)
    k=np.zeros(n)
    for f,a in((4,.5),(9,.3),(21,.16),(43,.09)): k+=a*np.interp(x,np.linspace(0,w,f*2+1),r.uniform(-1,1,f*2+1))
    return x,base-amp*y-rough*k
def path(x,y,h): return 'M0 %g'%h+''.join('L%.0f %.1f'%p for p in zip(x,y))+'L%g %gz'%(x[-1],h)
W,H=1200,360
layers=[('#5662bd',ridge(W,235,150,[(.12,.62,.16),(.3,.86,.13),(.47,.55,.12),(.66,.72,.12),(.8,1,.14),(.95,.66,.14)],16,3)),
        ('#3f4aa3',ridge(W,275,120,[(.05,.8,.16),(.22,.5,.12),(.4,.66,.13),(.58,.5,.12),(.72,.8,.14),(.9,.6,.14)],15,8)),
        ('#2f3988',ridge(W,312,90,[(.14,.7,.17),(.34,.42,.13),(.53,.7,.15),(.78,.5,.15),(.97,.8,.14)],13,21))]
snow=[]
x,y=layers[0][1]
for c,h in((.12,.62),(.3,.86),(.66,.72),(.8,1),(.95,.66)):
    i=int(np.argmin(np.where(abs(x-c*W)<60,y,9e9))); j=range(max(0,i-4),min(len(x),i+5)); lo=y[i]+30
    p=[(x[a],y[a]) for a in j if y[a]<lo]
    if len(p)<3: continue
    b=[(p[-1][0]-(p[-1][0]-p[0][0])*t, lo-9*(k%2)-3) for k,t in enumerate(np.linspace(.12,.88,6))]
    snow.append('M'+'L'.join('%.0f %.1f'%q for q in p+b)+'z')
s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" preserveAspectRatio="xMidYMax slice">'%(W,H)
s+='<path fill="%s" d="%s"/><path fill="#cdd3fb" d="%s"/>'%(layers[0][0],path(*layers[0][1],H),''.join(snow))
s+=''.join('<path fill="%s" d="%s"/>'%(c,path(*r,H)) for c,r in layers[1:])
(D/'peaks.svg').write_text(s+'</svg>')
x,y=ridge(600,30,24,[(.08,.6,.13),(.25,.95,.13),(.42,.5,.11),(.6,.8,.13),(.78,.45,.1),(.93,.85,.12)],4,5,101); y[-1]=y[0]
(D/'ridge.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 34" preserveAspectRatio="none"><path d="%s"/></svg>'%path(x,y,34))
# contour lines that tile: sums of whole-number waves repeat at the edges
N=61; g=np.linspace(0,1,N); X,Y=np.meshgrid(g,g); Z=0
for _ in range(9):
    a,b=R.integers(-3,4,2); Z=Z+R.uniform(.4,1)/(1+abs(a)+abs(b))*np.cos(2*np.pi*(a*X+b*Y)+R.uniform(0,6.3))
c=contourpy.contour_generator(g*600,g*600,Z); d=''
for l in np.linspace(Z.min(),Z.max(),15)[1:-1]:
    for q in c.lines(l):
        if len(q)>5: q=q[::2] if len(q)>12 else q; d+='M'+'L'.join('%.0f %.0f'%tuple(p) for p in np.vstack([q,c.lines(l)[0][:0]]))
for n,col in(('lines.svg','#3b4bb8'),('lines-dark.svg','#aab4ff')):
    (D/n).write_text('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><path fill="none" stroke="%s" stroke-width="1.3" stroke-linejoin="round" stroke-opacity=".17" d="%s"/></svg>'%(col,d))
