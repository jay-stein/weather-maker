"""Makes data/season/ for the season-ahead report from the runs saved by cfs_runs.py. usage: season_data.py SITE RUNS YEAR MONTH OBSERVED
RUNS holds rYEAR.npz for the newest forecasts and the eight years before. MONTH is when they started. OBSERVED is as for season_check.py.
meta.json: the ocean indices run by run, how past chances did, and the map scales. maps.bin: world maps of the first three months, 1.5 degrees, one signed byte a cell.
pN.bin: 64 places a file, 790 bytes a place, in the order of `keys`: 40 runs x 9 months of temperature (tenths of a degree against the eight years) and of rain (percent of the eight years, halved),
then each of the eight past forecasts of the season (temperature and rain, each against the other seven), then sunshine, soil water and moisture in the air for all nine forecasts, tenths of a percent against the eight years (16 bits)."""
import sys,json,os,glob,numpy as np
S,D,Y,M0,O=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),sys.argv[5];YR=list(range(Y-8,Y+1));C={y:np.load(f'{D}/r{y}.npz') for y in YR};N=C[Y];os.makedirs(S+'/data/season',exist_ok=True)
for f in glob.glob(S+'/data/season/*'): os.remove(f)
base={n:np.mean([C[y][n+'_mean'] for y in YR[:8]],0) for n in('t','p','sst','sun','soil','moist','mslp','z500')}
def smooth(A):   # about 100 km, as in seas_apply.py
    A=(np.roll(A,1,-1)+2*A+np.roll(A,-1,-1))/4;B=A.copy();B[...,1:-1,:]=(A[...,:-2,:]+2*A[...,1:-1,:]+A[...,2:,:])/4;return B
la,lo=N['t_lat'],N['t_lon']
def at(F,y,x,la=la,lo=lo):
    i=int(np.clip(np.searchsorted(-la,-y)-1,0,len(la)-2));u=float(np.clip((la[i]-y)/(la[i]-la[i+1]),0,1));d=360/len(lo);x=x%360;j=int(x//d)%len(lo);v=x/d-int(x//d);k=(j+1)%len(lo)
    return (1-u)*((1-v)*F[...,i,j]+v*F[...,i,k])+u*((1-v)*F[...,i+1,j]+v*F[...,i+1,k])
cut=lambda v,a=-127,b=127:np.clip(np.round(np.nan_to_num(v)),a,b)
o=[];
for c in json.load(open(f'{S}/data/cities.json'))['cities']: o.append((c['key'],c['lat'],c['lon']))
have={k for k,_,_ in o};o+=[(a[0],a[4],a[5]) for a in json.load(open(f'{S}/data/airports.json')) if a[0] not in have]
T=smooth(N['t_runs'].astype('f4')-base['t']);P=smooth(N['p_runs']);PB=smooth(base['p']*86400);TY=np.stack([smooth(C[y]['t_mean'][:3].mean(0)) for y in YR[:8]]);PY=np.stack([smooth(C[y]['p_mean'][:3].mean(0)*86400) for y in YR[:8]]);X={n:np.stack([smooth(C[y][n+'_mean'].mean(0)) for y in YR]) for n in('sun','soil','moist')}
loo=lambda z:z-(z.sum(0)-z)/7
rows=[]
for k,y,x in o:
    pb=np.maximum(at(PB,y,x),.02);ty=loo(at(TY,y,x));py=at(PY,y,x);py=py/np.maximum((py.sum()-py)/7,.02);b=[cut(at(T,y,x)*10).astype('i1').tobytes(),cut(at(P,y,x)/pb*50,0,255).astype('u1').tobytes(),cut(ty*10).astype('i1').tobytes(),cut(py*50,0,255).astype('u1').tobytes()]
    for n in X: v=at(X[n],y,x);b.append(cut((v/np.maximum(v[:8].mean(),1e-6)-1)*1000,-32000,32000).astype('<i2').tobytes())
    rows.append(b''.join(b))
SIZE=len(rows[0])
for i in range(0,len(rows),64): open(f'{S}/data/season/p{i//64}.bin','wb').write(b''.join(rows[i:i+64]))
# maps
gy=np.arange(89.25,-90,-1.5);gx=np.arange(-179.25,180,1.5)
def grid(F,la,lo):
    i=np.clip(np.searchsorted(-la,-gy)-1,0,len(la)-2);u=np.clip((la[i]-gy)/(la[i]-la[i+1]),0,1)[:,None];d=360/len(lo);x=(gx%360)/d;j=x.astype(int)%len(lo);v=(x-x.astype(int))[None];k=(j+1)%len(lo);return (1-u)*((1-v)*F[i][:,j]+v*F[i][:,k])+u*((1-v)*F[i+1][:,j]+v*F[i+1][:,k])
season=lambda n:(N[n+'_mean'][:3]-base[n][:3]).mean(0);runs=N['t_runs'][:,:3].astype('f4').mean(1)-base['t'][:3].mean(0);wet=base['p'][:3].mean(0)
M=dict(t=(season('t'),'t',.05),rain=(np.where(wet*86400>.15,season('p')/np.maximum(wet,1e-9)*100,0),'p',1),agree=(((runs>0).mean(0)-.5)*200,'t',1),sst=(season('sst'),'sst',.05),z500=(season('z500'),'z500',1),mslp=(season('mslp')/100,'mslp',.1))
order=list(M);open(S+'/data/season/maps.bin','wb').write(b''.join(cut(grid(f,N[g+'_lat'],N[g+'_lon'])/s).astype('i1').tobytes() for f,g,s in M.values()))
# the ocean, run by run, against the eight years
nb,db=np.mean([C[y]['nino'].mean(0) for y in YR[:8]],0),np.mean([C[y]['dipole'].mean(0) for y in YR[:8]],0)
off=json.load(open(S+'/data/official.json'));w=np.cos(np.radians(la))[:,None];land=lambda f:None
meta=dict(year=Y,month=M0,runs=40,hind=YR[:8],values=int(sum(int(C[y]['values']) for y in YR)),read=int(sum(int(C[y]['read']) for y in YR)),size=SIZE,keys=[k for k,_,_ in o],grid=[len(gy),len(gx),1.5],maps={n:v[2] for n,v in M.items()},
 nino=(N['nino']-nb).round(2).tolist(),ninoPast=[(C[y]['nino'].mean(0)-nb).round(2).tolist() for y in YR[:8]],dipole=(N['dipole']-db).round(2).tolist(),world=round(float((season('t')*w).sum()/(w.sum()*len(lo))),2),warmShare=int(round(100*float(((season('t')>0)*w).sum()/(w.sum()*len(lo))))))
# how chances like the page's did: temperature in the first season, near the equator, elsewhere and in Australia
import types
src=open(os.path.dirname(os.path.abspath(__file__))+'/season_check.py').read().split("if __name__")[0]
for y in YR[:8]: np.savez(f'{D}/c{y}.npz',t=C[y]['t_mean'],p=C[y]['p_mean']*86400,lat=la,lon=lo)
sys.argv=['x',S,D,str(M0),O];q={'__file__':__file__};exec(src,q);tr=off['outlook'];first=[(M0+i)%12 for i in range(3)]
z=q['rows'](q['T'],'t');z=z[z.b==0];e=np.clip((z.L-20)/7,0,1);g=lambda k:(np.mean([tr[k]['near'][m] for m in first])*(1-e)+np.mean([tr[k]['far'][m] for m in first])*e);z['f']=(g('trust')*z.x+(1-g('trust'))*z.u)*g('keep')
r=q['rows'](q['P'],'r');r=r[r.b==0];r['f']=r.u
def bins(v,e=(.5,.55,.6,.7,.8,1.01)):
    p=q['Phi']((v.f/v.sd).to_numpy());c=np.maximum(p,1-p);h=(p>=.5)==(v.o>0).to_numpy();return [[round(float(c[k].mean()),3),round(float(h[k].mean()),3),int(k.sum())] for a,b in zip(e,e[1:]) if (k:=(c>=a)&(c<b)).sum()>=30]
meta['test']=dict(near=bins(z[z.L<23.5]),far=bins(z[z.L>=23.5]),rain=bins(r),stations=int(len(z)//8),years=[int(z.y.min()),int(z.y.max())])
json.dump(meta,open(S+'/data/season/meta.json','w'),separators=(',',':'));print(SIZE,'bytes a place',len(rows),'places',meta['world'],meta['warmShare'],meta['test'],meta['values'],meta['read'])
